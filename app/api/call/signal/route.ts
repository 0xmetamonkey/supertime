import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { getIdentity, matchesIdentity } from '@/app/lib/identity';
import { publishAblyRest, sendDataPush } from '@/app/lib/push';
import { sendEmail } from '@/app/lib/email';
import { trackPlatformEvent } from '@/app/lib/analytics';

// Fallback for local dev without Vercel KV keys
declare global {
  var mockSignalStore: Map<string, Record<string, unknown>>;
}
if (!global.mockSignalStore) {
  global.mockSignalStore = new Map();
}

const hasKV = Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);

export async function POST(req: NextRequest) {
  try {
    const identity = await getIdentity();
    if (!identity) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { action, from, fromName, fromAvatar: bodyAvatar, to, type, channelName: providedChannel } = await req.json();

    // Only a participant of the call may act on its signal.
    const isParticipant = matchesIdentity(from, identity) || matchesIdentity(to, identity);
    const isInitiator = matchesIdentity(from, identity);
    if (action === 'call' ? !isInitiator : !isParticipant) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const normalizedTo = typeof to === 'string' ? to.trim().toLowerCase() : '';
    const normalizedFrom = typeof from === 'string' ? from.trim().toLowerCase() : '';

    if (action === 'call') {
      if (!normalizedTo) {
        return NextResponse.json({ error: 'Missing recipient' }, { status: 400 });
      }
      const callType = type === 'audio' ? 'audio' : 'video';
      const channelName =
        typeof providedChannel === 'string' && providedChannel.trim()
          ? providedChannel.trim()
          : `supertime-${normalizedTo}-${Date.now()}`;

      console.log('[Signal API] Creating call signal:', {
        from,
        to: normalizedTo,
        type: callType,
        channelName,
      });

      const serverAvatar =
        hasKV && identity.email
          ? (await kv.get<string>(`user:${identity.email}:profileImage`).catch(() => null)) || ''
          : '';
      const fromAvatar = serverAvatar || (typeof bodyAvatar === 'string' ? bodyAvatar : '');

      const signalData = {
        from,
        fromName,
        fromAvatar,
        type: callType,
        timestamp: Date.now(),
        channelName,
      };

      if (hasKV) {
        await kv.set(`call_signal:${normalizedTo}`, JSON.stringify(signalData), { ex: 60 });
      } else {
        console.log(`[MockKV] Setting signal for ${normalizedTo}:`, signalData);
        global.mockSignalStore.set(`call_signal:${normalizedTo}`, signalData);
        setTimeout(() => global.mockSignalStore.delete(`call_signal:${normalizedTo}`), 60000);
      }

      // Send high-urgency data-only FCM Push to all registered devices for the recipient
      const pushResult = await sendDataPush(
        normalizedTo,
        {
          action: 'incoming-call',
          title: `Incoming ${callType === 'video' ? 'Video' : 'Audio'} Call`,
          body: `${fromName || from || 'Someone'} is calling you on Supertime`,
          channelName,
          caller: String(from || ''),
          fromName: String(fromName || ''),
          fromAvatar,
          to: normalizedTo,
          callType,
        },
        { ttlSeconds: 45 }
      );

      // Also deliver incoming call over Ably REST for callers that only hit /api/call/signal (e.g. Inbox Chat)
      await publishAblyRest(`user:${normalizedTo}`, 'call:incoming', signalData).catch(() => {});

      console.log(`[Signal API] Push result for ${normalizedTo}:`, pushResult);

      let emailSent = false;
      if (pushResult.sent === 0 && hasKV) {
        try {
          const targetEmail = await kv.get<string>(`owner:${normalizedTo}`);
          if (targetEmail) {
            const hostHeader =
              req.headers.get('x-forwarded-host') || req.headers.get('host') || 'supertime.wtf';
            const protocol = req.headers.get('x-forwarded-proto') || 'https';
            const appUrl =
              hostHeader.includes('localhost') || hostHeader.includes('127.0.0.1')
                ? `http://${hostHeader}`
                : `${protocol}://${hostHeader}`;
            const answerParams = new URLSearchParams({
              call_channel: channelName,
              call_type: callType,
              call_from: String(from || ''),
              call_from_name: String(fromName || ''),
              auto_answer: '1',
            });
            const answerUrl = `${appUrl}/studio?${answerParams.toString()}`;
            const callerLabel = fromName || from || 'Someone';

            const emailRes = await sendEmail({
              to: targetEmail,
              subject: `Incoming ${callType} call from ${callerLabel} on Supertime`,
              html: `
                <div style="font-family:-apple-system,BlinkMacSystemFont,'Inter',sans-serif;max-width:480px;margin:0 auto;padding:32px 24px;background:#0a0a0a;color:#ffffff;border-radius:20px;">
                  <p style="font-size:12px;letter-spacing:0.1em;text-transform:uppercase;color:#a1a1aa;margin:0 0 12px;">Incoming ${callType.toUpperCase()} Call</p>
                  <h1 style="font-size:22px;margin:0 0 12px;">${callerLabel} is calling you on Supertime</h1>
                  <p style="font-size:14px;color:#d4d4d8;margin:0 0 24px;">Tap below to answer immediately, or enable notifications in your Supertime PWA so future calls ring straight on your screen.</p>
                  <a href="${answerUrl}" style="display:inline-block;background:#22c55e;color:#000000;font-weight:700;text-decoration:none;padding:14px 24px;border-radius:12px;font-size:15px;">Answer Call</a>
                </div>
              `,
            });
            emailSent = Boolean(emailRes?.success);
          }
        } catch (emailErr) {
          console.warn('[Signal API] Email fallback error:', emailErr);
        }
      }

      void trackPlatformEvent({
        type: 'call_signal',
        path: `/${normalizedTo}`,
        actorEmail: identity.email,
        actorUsername: typeof from === 'string' ? from : undefined,
        targetUsername: normalizedTo,
        label: callType,
      });

      return NextResponse.json({
        success: true,
        channelName,
        pushSent: pushResult.sent,
        pushTokens: pushResult.totalTokens,
        emailSent,
      });
    }

    if (action === 'reject') {
      const targetCaller = normalizedFrom || normalizedTo;
      const rejectData = { rejected: true, timestamp: Date.now() };

      if (hasKV) {
        if (normalizedTo) await kv.del(`call_signal:${normalizedTo}`);
        if (targetCaller) {
          await kv.set(`call_signal:${targetCaller}`, JSON.stringify(rejectData), { ex: 10 });
        }
      } else {
        if (normalizedTo) global.mockSignalStore.delete(`call_signal:${normalizedTo}`);
        if (targetCaller) {
          global.mockSignalStore.set(`call_signal:${targetCaller}`, rejectData);
          setTimeout(() => global.mockSignalStore.delete(`call_signal:${targetCaller}`), 10000);
        }
      }

      // Notify caller immediately over Ably REST (works even if receiver rejected from lock-screen SW)
      if (normalizedFrom) {
        await publishAblyRest(`user:${normalizedFrom}`, 'call:rejected', {
          from: normalizedTo || identity.usernames[0] || '',
        });
      }

      // Dismiss incoming notification on receiver's other devices
      if (normalizedTo) {
        await sendDataPush(normalizedTo, { action: 'cancel-call' }, { ttlSeconds: 15 }).catch(
          () => {}
        );
      }

      return NextResponse.json({ success: true });
    }

    if (action === 'answer' || action === 'end') {
      const targetUser = normalizedFrom || normalizedTo;
      const channelName = typeof providedChannel === 'string' ? providedChannel.trim() : '';

      if (hasKV) {
        if (targetUser) await kv.del(`call_signal:${targetUser}`);
        if (normalizedTo) await kv.del(`call_signal:${normalizedTo}`);
      } else {
        if (targetUser) global.mockSignalStore.delete(`call_signal:${targetUser}`);
        if (normalizedTo) global.mockSignalStore.delete(`call_signal:${normalizedTo}`);
      }

      // If caller ended/cancelled, immediately notify receiver's open foreground sessions over Ably REST
      if (action === 'end' && normalizedTo) {
        await publishAblyRest(`user:${normalizedTo}`, 'call:cancelled', {
          from: normalizedFrom || identity.usernames[0] || '',
          channelName,
        }).catch(() => {});
      }

      // Signal background SW and foreground push listeners to dismiss ringtone/notification on receiver's devices
      const cancelTarget = normalizedTo || normalizedFrom;
      if (cancelTarget) {
        await sendDataPush(
          cancelTarget,
          { action: 'cancel-call', channelName },
          { ttlSeconds: 15 }
        ).catch(() => {});
      }

      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error) {
    console.error('Signal POST Error:', error);
    return NextResponse.json({ error: 'Signal failed' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const username = req.nextUrl.searchParams.get('username');
  if (!username) return NextResponse.json({ error: 'Missing username' }, { status: 400 });

  const normalizedUsername = username.trim().toLowerCase();

  try {
    const identity = await getIdentity();
    if (!identity || !matchesIdentity(normalizedUsername, identity)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    let signal: Record<string, unknown> | null = null;

    if (hasKV) {
      const raw = await kv.get<Record<string, unknown> | string>(`call_signal:${normalizedUsername}`);
      if (typeof raw === 'string') {
        try {
          signal = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          signal = null;
        }
      } else if (raw && typeof raw === 'object') {
        signal = raw;
      }
    } else {
      signal = global.mockSignalStore.get(`call_signal:${normalizedUsername}`) ?? null;
    }

    if (signal && !signal.rejected) {
      return NextResponse.json({
        incoming: {
          from: signal.from,
          fromName: signal.fromName,
          fromAvatar: signal.fromAvatar,
          type: signal.type,
          channelName: signal.channelName,
        },
      });
    }

    return NextResponse.json({ active: false });
  } catch (error) {
    console.error('Signal GET Error:', error);
    return NextResponse.json({ error: 'Poll failed' }, { status: 500 });
  }
}
