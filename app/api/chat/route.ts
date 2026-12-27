import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { getBotResponse } from '../../lib/bot-logic';
import { chatRatelimit } from '../../lib/ratelimit';
import { getIdentity, matchesIdentity } from '@/app/lib/identity';
import { trackPlatformEvent } from '@/app/lib/analytics';
import { sendDataPush } from '@/app/lib/push';
import { ADMIN_EMAILS } from '@/app/config';
import { processSplitPayment } from '@/app/lib/economics';

// Team chat API — persistent messages in KV, realtime via Ably
const TEAM_CHAT_KEY = 'team:chat:supertime';
const MAX_MESSAGES = 200;
const TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export async function POST(req: NextRequest) {
  try {
    const identity = await getIdentity();
    if (!identity) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id, message, from, to, type, meta, status, replyTo, source } = await req.json();

    if ((!message && !type) || !from) {
      return NextResponse.json({ error: 'Missing message or from' }, { status: 400 });
    }

    // Senders may only speak as themselves.
    if (!matchesIdentity(from, identity)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    const fromEmail = identity.email;

    const identifier = fromEmail || req.headers.get('x-forwarded-for') || 'anonymous';
    const { success } = await chatRatelimit.limit(identifier);
    if (!success) {
      return NextResponse.json({ error: 'Too many messages. Please slow down.' }, { status: 429 });
    }

    const sanitizedReplyTo =
      replyTo &&
      typeof replyTo === 'object' &&
      typeof replyTo.id === 'string' &&
      replyTo.id.trim() &&
      typeof replyTo.from === 'string' &&
      replyTo.from.trim()
        ? {
            id: replyTo.id.trim().slice(0, 80),
            from: replyTo.from.trim().slice(0, 64),
            text: typeof replyTo.text === 'string' ? replyTo.text.slice(0, 200) : '',
            ...(typeof replyTo.type === 'string' ? { type: replyTo.type.slice(0, 24) } : {}),
          }
        : undefined;

    const newMessage: Record<string, unknown> = {
      id: id || Math.random().toString(36).slice(2),
      from,
      fromEmail: fromEmail || '',
      text: message || '',
      timestamp: Date.now(),
      status: status || 'sent',
      ...(type && { type }),
      ...(meta && { meta }),
      ...(sanitizedReplyTo && { replyTo: sanitizedReplyTo }),
    };

    // Short human-readable summary used by both the in-app popup and the
    // background push when a message has no text (photos, files, voice notes).
    const messageText = typeof message === 'string' ? message.trim() : '';
    const messagePreview = messageText
      ? messageText.length > 120
        ? `${messageText.slice(0, 117)}...`
        : messageText
      : type === 'image'
        ? 'Sent a photo'
        : type === 'file'
          ? 'Sent a file'
          : type === 'video'
            ? 'Sent a video'
            : type === 'audio'
              ? 'Sent a voice message'
              : 'New message';

    // Determine target key and channel
    let chatKey = TEAM_CHAT_KEY;
    let channelName = 'team:supertime';
    let charged = 0;
    let remainingBalance: number | undefined;

    if (to) {
      const recipientUsername = String(to).trim().toLowerCase();
      const senderUsername = String(from).trim().toLowerCase();
      const senderEmail = (fromEmail || '').trim().toLowerCase();

      if (recipientUsername && recipientUsername !== senderUsername && recipientUsername !== 'supertime ai') {
        const recipientEmail = await kv.get<string>(`owner:${recipientUsername}`);
        const cleanRecipientEmail = typeof recipientEmail === 'string' ? recipientEmail.trim().toLowerCase() : '';

        if (cleanRecipientEmail && cleanRecipientEmail !== senderEmail) {
          const isAdmin = ADMIN_EMAILS.some((e) => e.toLowerCase() === senderEmail);
          if (!isAdmin) {
            const [rawPolicy, rawRate, subExpiry] = await kv.mget<[string | null, number | string | null, number | null]>(
              `user:${cleanRecipientEmail}:dmPolicy`,
              `user:${cleanRecipientEmail}:dmRate`,
              `subscription:${recipientUsername}:${senderEmail}`
            );

            const dmPolicy = rawPolicy === 'free' ? 'free' : 'paid';
            const parsedRate = Number(rawRate);
            const dmRate = Number.isFinite(parsedRate) && parsedRate >= 1 ? Math.round(parsedRate) : 10;
            const isBeliever = typeof subExpiry === 'number' && subExpiry > Date.now();
            const isFreeFromProfile = source === 'profile' && dmPolicy === 'free';

            if (!isBeliever && !isFreeFromProfile) {
              if (!senderEmail) {
                return NextResponse.json(
                  { error: 'Please sign in to send paid direct messages.', code: 'DM_PAYMENT_REQUIRED', cost: dmRate },
                  { status: 402 }
                );
              }
              try {
                const split = await processSplitPayment(senderEmail, cleanRecipientEmail, dmRate);
                charged = dmRate;
                remainingBalance = split.balance;
              } catch (payErr: unknown) {
                const payMsg = payErr instanceof Error ? payErr.message : '';
                if (payMsg.toLowerCase().includes('wallet is busy')) {
                  return NextResponse.json({ error: 'Wallet busy. Please retry.' }, { status: 409 });
                }
                return NextResponse.json(
                  {
                    error: `Direct messages to @${recipientUsername} cost ${dmRate} tokens. Top up your wallet to continue.`,
                    code: 'DM_PAYMENT_REQUIRED',
                    cost: dmRate,
                  },
                  { status: 402 }
                );
              }
            }
          }
        }
      }

      // Deterministic key for DMs: dm:chat:user1:user2 (sorted)
      const participants = [senderUsername, recipientUsername].sort();
      chatKey = `chat:dm:${participants.join(':')}`;
      channelName = `dm:${participants.join(':')}`;
    }

    const existing = await kv.get<any[]>(chatKey) || [];
    const updated = [...existing.slice(-(MAX_MESSAGES - 1)), newMessage];

    await kv.set(chatKey, updated, { ex: TTL_SECONDS });

    // Publish to Ably for real-time delivery
    try {
      const apiKey = process.env.ABLY_API_KEY;
      if (apiKey) {
        const ably = new (await import('ably')).Rest(apiKey);
        const channel = ably.channels.get(channelName);
        await channel.publish('message', newMessage);

        // If it's a DM, also publish a notification to the recipient's personal channel.
        // Keep type: 'dm' last so media messages (type: 'image') still trigger the
        // in-app message popup and unread badge.
        if (to) {
          const notifyChannel = ably.channels.get(`user:${to.toLowerCase()}`);
          await notifyChannel.publish('notification', {
            ...newMessage,
            text: newMessage.text || messagePreview,
            type: 'dm',
          });
        }
      }
    } catch (e) {
      console.error('[Chat API] Ably publish failed:', e);
    }

    // Background push for DMs (data-only using `caller` rather than reserved FCM key `from`).
    if (to) {
      try {
        const pushResult = await sendDataPush(
          to,
          {
            type: 'chat-message',
            title: `New message from @${from}`,
            body: messagePreview,
            caller: String(from),
            to: to.toLowerCase(),
            messageId: String(newMessage.id),
          },
          { ttlSeconds: 3600 }
        );
        if (pushResult.sent === 0) {
          console.warn(`[Chat API] Push not delivered for DM to @${to}:`, pushResult.errors);
        }
      } catch (fcmErr) {
        console.error('[Chat API] FCM push failed:', fcmErr);
      }
    }

    // --- Bot Hook ---
    if (message.includes('@Supertime AI')) {
      (async () => { // Async block so we don't block the user's response
        try {
          const botReply = await getBotResponse(message);
          const botMessage = {
            id: 'bot-' + Math.random().toString(36).slice(2),
            from: 'Supertime AI',
            fromEmail: 'bot@supertime.wtf',
            text: botReply,
            timestamp: Date.now() + 100 // Slight offset for sorting
          };

          // Persist bot reply to KV
          const current = await kv.get<any[]>(chatKey) || [];
          const updatedWithBot = [...current.slice(-(MAX_MESSAGES - 1)), botMessage];
          await kv.set(chatKey, updatedWithBot, { ex: TTL_SECONDS });

          // Publish bot reply to Ably
          const apiKey = process.env.ABLY_API_KEY;
          if (apiKey) {
            const ably = new (await import('ably')).Rest(apiKey);
            await ably.channels.get(channelName).publish('message', botMessage);
          }
        } catch (botErr) {
          console.error('[Chat API] Bot reply error:', botErr);
        }
      })();
    }

    void trackPlatformEvent({
      type: 'chat_message',
      path: to ? '/dashboard' : '/chat',
      actorEmail: fromEmail,
      actorUsername: from,
      targetUsername: to ? String(to) : undefined,
      label: to ? `DM → @${to}` : 'Team Chat',
    });

    return NextResponse.json({
      success: true,
      messageId: newMessage.id,
      charged,
      ...(typeof remainingBalance === 'number' ? { newBalance: remainingBalance } : {}),
    });
  } catch (error) {
    console.error('[Chat API] Error:', error);
    return NextResponse.json({ error: 'Failed to send message' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const identity = await getIdentity();
    if (!identity) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const since = parseInt(searchParams.get('since') || '0');
    const channel = searchParams.get('channel');
    const from = searchParams.get('from');
    const to = searchParams.get('to');

    // Determine target key
    let chatKey = TEAM_CHAT_KEY;

    if (channel && channel !== 'team:supertime') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    } else if (from && to) {
      // Only a participant of the DM may read its history.
      if (!matchesIdentity(from, identity) && !matchesIdentity(to, identity)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const participants = [from.toLowerCase(), to.toLowerCase()].sort();
      chatKey = `chat:dm:${participants.join(':')}`;
    }

    const messages = await kv.get<any[]>(chatKey) || [];
    
    // Mark received messages as opened
    let hasUpdates = false;
    const updatedMessages = messages.map(m => {
      if (from && to && m.from.toLowerCase() === to.toLowerCase() && m.status !== 'opened') {
        hasUpdates = true;
        return { ...m, status: 'opened' };
      }
      return m;
    });

    if (hasUpdates) {
      await kv.set(chatKey, updatedMessages, { ex: 60 * 60 * 24 * 7 });
    }

    const filtered = since ? updatedMessages.filter(m => m.timestamp > since) : updatedMessages;

    return NextResponse.json({ messages: filtered });
  } catch (error) {
    console.error('[Chat API] Error:', error);
    return NextResponse.json({ error: 'Failed to get messages' }, { status: 500 });
  }
}
