import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@vercel/kv';
import { getIdentity, matchesIdentity } from '@/app/lib/identity';
import { trackPlatformEvent } from '@/app/lib/analytics';
import { recordCallChatEvent } from '@/app/lib/callLog';

// Fallback for local dev without Vercel KV keys
declare global {
  var mockSignalStore: Map<string, any>;
  var mockCallMetaStore: Map<string, any>;
}
if (!global.mockSignalStore) {
  global.mockSignalStore = new Map();
}
if (!global.mockCallMetaStore) {
  global.mockCallMetaStore = new Map();
}

const hasKV = !!(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);

interface CallMeta {
  channelName: string;
  from: string;
  fromName?: string;
  fromEmail?: string;
  to: string;
  type: 'audio' | 'video';
  status: 'ringing' | 'answered' | 'declined' | 'ended';
  startedAt: number;
  answeredAt?: number;
}

async function getCallMeta(channelName?: string | null): Promise<CallMeta | null> {
  if (!channelName) return null;
  if (hasKV) {
    const raw = await kv.get<CallMeta | string>(`call_meta:${channelName}`);
    if (!raw) return null;
    if (typeof raw === 'string') {
      try {
        return JSON.parse(raw) as CallMeta;
      } catch {
        return null;
      }
    }
    return raw;
  }
  return global.mockCallMetaStore.get(`call_meta:${channelName}`) || null;
}

async function setCallMeta(meta: CallMeta) {
  if (hasKV) {
    await kv.set(`call_meta:${meta.channelName}`, JSON.stringify(meta), { ex: 300 });
  } else {
    global.mockCallMetaStore.set(`call_meta:${meta.channelName}`, meta);
  }
}

async function resolvePushToken(usernameLower: string): Promise<string | null> {
  if (!hasKV) return null;
  const [directToken, userToken, ownerEmail] = await Promise.all([
    kv.get<string>(`fcm_token:${usernameLower}`),
    kv.get<string>(`user:${usernameLower}:fcm_token`),
    kv.get<string>(`owner:${usernameLower}`),
  ]);
  const emailToken = ownerEmail
    ? await kv.get<string>(`user:${ownerEmail.toLowerCase()}:fcm_token`)
    : null;
  const candidate = userToken || directToken || emailToken;
  return typeof candidate === 'string' && candidate ? candidate : null;
}

async function publishAblySignal(targetUsernameLower: string, eventName: string, data: Record<string, unknown>) {
  try {
    const apiKey = process.env.ABLY_API_KEY;
    if (!apiKey) return;
    const ably = new (await import('ably')).Rest(apiKey);
    await ably.channels.get(`user:${targetUsernameLower}`).publish(eventName, data);
  } catch (err) {
    console.error(`[Signal API] Ably publish (${eventName}) failed:`, err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const identity = await getIdentity();
    if (!identity) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { action, from, fromName, to, type, channelName: providedChannelName, durationSeconds } = await req.json();

    // Only a participant of the call may act on its signal.
    const isParticipant = matchesIdentity(from, identity) || matchesIdentity(to, identity);
    const isInitiator = matchesIdentity(from, identity);
    if (action === 'call' ? !isInitiator : !isParticipant) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const fromHandle = (typeof from === 'string' && from.trim()) || identity.usernames[0] || identity.email.split('@')[0];
    const fromLower = fromHandle.toLowerCase().trim();
    const toLower = typeof to === 'string' ? to.toLowerCase().trim() : '';
    const callType: 'audio' | 'video' = type === 'video' ? 'video' : 'audio';

    if (action === 'call') {
      if (!toLower) {
        return NextResponse.json({ error: 'Missing recipient "to"' }, { status: 400 });
      }
      const channelName =
        typeof providedChannelName === 'string' && providedChannelName.trim()
          ? providedChannelName.trim()
          : `supertime-${toLower}-${Date.now()}`;

      const signalData = {
        from: fromHandle,
        fromName: fromName || fromHandle,
        to: toLower,
        type: callType,
        timestamp: Date.now(),
        channelName,
      };

      const meta: CallMeta = {
        channelName,
        from: fromHandle,
        fromName: fromName || fromHandle,
        fromEmail: identity.email,
        to: toLower,
        type: callType,
        status: 'ringing',
        startedAt: Date.now(),
      };
      await setCallMeta(meta);

      if (hasKV) {
        await kv.set(`call_signal:${toLower}`, JSON.stringify(signalData), { ex: 60 });
      } else {
        global.mockSignalStore.set(`call_signal:${toLower}`, signalData);
        setTimeout(() => global.mockSignalStore.delete(`call_signal:${toLower}`), 60000);
      }

      // Broadcast incoming ring on Ably + FCM in parallel so receiver rings anywhere in the product
      await Promise.allSettled([
        publishAblySignal(toLower, 'call:incoming', signalData),
        (async () => {
          const fcmToken = await resolvePushToken(toLower);
          if (!fcmToken) return;
          const { messaging } = await import('@/app/lib/firebase-admin');
          if (!messaging) return;
          await messaging.send({
            token: fcmToken,
            notification: {
              title: `Incoming ${callType} Call`,
              body: `${fromName || fromHandle} is calling you...`,
            },
            data: {
              channelName,
              from: fromHandle,
              fromName: fromName || fromHandle,
              to: toLower,
              type: callType,
              action: 'incoming-call',
            },
          });
        })(),
      ]);

      void trackPlatformEvent({
        type: 'call_signal',
        path: `/${toLower}`,
        actorEmail: identity.email,
        actorUsername: fromHandle,
        targetUsername: toLower,
        label: callType,
      });

      return NextResponse.json({ success: true, channelName });
    }

    if (action === 'answer') {
      const targetUser = toLower || fromLower;
      if (providedChannelName) {
        const meta = await getCallMeta(providedChannelName);
        if (meta) {
          await setCallMeta({ ...meta, status: 'answered', answeredAt: Date.now() });
        }
      }

      if (hasKV) {
        await Promise.allSettled([
          kv.del(`call_signal:${targetUser}`),
          ...(fromLower ? [kv.del(`call_signal:${fromLower}`)] : []),
        ]);
      } else {
        global.mockSignalStore.delete(`call_signal:${targetUser}`);
        if (fromLower) global.mockSignalStore.delete(`call_signal:${fromLower}`);
      }

      if (fromLower && providedChannelName) {
        await publishAblySignal(fromLower, 'call:accepted', {
          from: toLower || identity.usernames[0],
          channelName: providedChannelName,
        });
      }

      return NextResponse.json({ success: true });
    }

    if (action === 'reject') {
      const receiverLower = toLower || identity.usernames[0] || '';
      const callerLower = fromLower;
      const rejectData = { rejected: true, timestamp: Date.now(), channelName: providedChannelName };

      if (hasKV) {
        await Promise.allSettled([
          kv.del(`call_signal:${receiverLower}`),
          ...(callerLower ? [kv.set(`call_signal:${callerLower}`, JSON.stringify(rejectData), { ex: 10 })] : []),
        ]);
      } else {
        global.mockSignalStore.delete(`call_signal:${receiverLower}`);
        if (callerLower) {
          global.mockSignalStore.set(`call_signal:${callerLower}`, rejectData);
          setTimeout(() => global.mockSignalStore.delete(`call_signal:${callerLower}`), 10000);
        }
      }

      const meta = await getCallMeta(providedChannelName);
      if (meta && meta.status === 'ringing') {
        await setCallMeta({ ...meta, status: 'declined' });
        await recordCallChatEvent({
          channelName: meta.channelName,
          from: meta.from,
          fromEmail: meta.fromEmail,
          to: meta.to,
          callType: meta.type,
          callStatus: 'declined',
        });
      } else if (providedChannelName && callerLower && receiverLower && callerLower !== receiverLower) {
        await recordCallChatEvent({
          channelName: providedChannelName,
          from: fromHandle,
          to: receiverLower,
          callType,
          callStatus: 'declined',
        });
      }

      if (callerLower) {
        await publishAblySignal(callerLower, 'call:rejected', {
          from: receiverLower,
          channelName: providedChannelName,
        });
      }

      return NextResponse.json({ success: true });
    }

    if (action === 'end' || action === 'cancel' || action === 'missed') {
      const targetLower = toLower || fromLower;
      let existingSignal: any = null;
      if (hasKV && toLower) {
        const raw = await kv.get(`call_signal:${toLower}`);
        existingSignal = typeof raw === 'string' ? JSON.parse(raw) : raw;
      } else if (toLower) {
        existingSignal = global.mockSignalStore.get(`call_signal:${toLower}`);
      }

      const activeChannel = providedChannelName || existingSignal?.channelName;
      const meta = await getCallMeta(activeChannel);

      if (hasKV) {
        await Promise.allSettled([
          ...(fromLower ? [kv.del(`call_signal:${fromLower}`)] : []),
          ...(toLower ? [kv.del(`call_signal:${toLower}`)] : []),
        ]);

        if (targetLower) {
          try {
            const fcmToken = await resolvePushToken(targetLower);
            if (fcmToken) {
              const { messaging } = await import('@/app/lib/firebase-admin');
              if (messaging) {
                await messaging.send({
                  token: fcmToken,
                  data: { action: 'cancel-call' },
                  android: { priority: 'high' },
                });
              }
            }
          } catch {}
        }
      } else {
        if (fromLower) global.mockSignalStore.delete(`call_signal:${fromLower}`);
        if (toLower) global.mockSignalStore.delete(`call_signal:${toLower}`);
      }

      // Record missed or completed call in DM chat & Inbox
      const safeDuration = typeof durationSeconds === 'number' && durationSeconds > 0 ? Math.floor(durationSeconds) : 0;
      if (meta) {
        const wasMissed = action === 'missed' || (meta.status === 'ringing' && safeDuration === 0);
        await setCallMeta({ ...meta, status: 'ended' });
        await recordCallChatEvent({
          channelName: meta.channelName,
          from: meta.from,
          fromEmail: meta.fromEmail,
          to: meta.to,
          callType: meta.type,
          callStatus: wasMissed ? 'missed' : 'completed',
          durationSeconds: wasMissed ? 0 : safeDuration,
        });
      } else if (activeChannel && fromHandle && toLower && fromLower !== toLower) {
        const wasMissed = action === 'missed' || safeDuration === 0;
        await recordCallChatEvent({
          channelName: activeChannel,
          from: fromHandle,
          fromEmail: identity.email,
          to: toLower,
          callType,
          callStatus: wasMissed ? 'missed' : 'completed',
          durationSeconds: wasMissed ? 0 : safeDuration,
        });
      }

      if (toLower) {
        await publishAblySignal(toLower, 'call:cancelled', {
          from: fromLower,
          channelName: activeChannel,
        });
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

  try {
    const identity = await getIdentity();
    if (!identity || !matchesIdentity(username, identity)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const usernameLower = username.toLowerCase().trim();
    let signal: any;

    if (hasKV) {
      const raw = await kv.get(`call_signal:${usernameLower}`);
      if (typeof raw === 'string') {
        try {
          signal = JSON.parse(raw);
        } catch {
          signal = null;
        }
      } else {
        signal = raw;
      }
    } else {
      signal = global.mockSignalStore.get(`call_signal:${usernameLower}`);
    }

    if (signal && !signal.rejected) {
      return NextResponse.json({
        incoming: {
          from: signal.from,
          fromName: signal.fromName,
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
