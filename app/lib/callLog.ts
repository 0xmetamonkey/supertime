import { kv } from '@vercel/kv';

const MAX_MESSAGES = 200;
const TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const hasKV = !!(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);

declare global {
  var mockLoggedCalls: Set<string>;
  var mockChatStore: Map<string, any[]>;
}
if (!global.mockLoggedCalls) global.mockLoggedCalls = new Set();
if (!global.mockChatStore) global.mockChatStore = new Map();

export type CallEventStatus = 'missed' | 'declined' | 'completed';

export interface RecordCallEventParams {
  channelName: string;
  from: string;
  fromEmail?: string;
  to: string;
  callType: 'audio' | 'video';
  callStatus: CallEventStatus;
  durationSeconds?: number;
}

function formatCallDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Idempotently records a missed, declined, or completed call in the DM thread
 * between caller and callee, publishes it over Ably, and pushes an FCM alert
 * for missed calls.
 */
export async function recordCallChatEvent(params: RecordCallEventParams) {
  const {
    channelName,
    from,
    fromEmail = '',
    to,
    callType,
    callStatus,
    durationSeconds = 0,
  } = params;

  if (!channelName || !from || !to) return null;

  const fromLower = from.toLowerCase().trim();
  const toLower = to.toLowerCase().trim();
  if (!fromLower || !toLower || fromLower === toLower) return null;

  // Idempotency guard so caller timeout + receiver disconnect never double-log
  const lockKey = `call_logged:${channelName}`;
  if (hasKV) {
    const claimed = await kv.set(lockKey, callStatus, { nx: true, ex: 300 });
    if (claimed === null) return null;
  } else {
    if (global.mockLoggedCalls.has(channelName)) return null;
    global.mockLoggedCalls.add(channelName);
  }

  const participants = [fromLower, toLower].sort();
  const chatKey = `chat:dm:${participants.join(':')}`;
  const dmChannelName = `dm:${participants.join(':')}`;
  const timestamp = Date.now();
  const isMissed = callStatus === 'missed' || callStatus === 'declined';

  const summaryText = isMissed
    ? `Missed ${callType} call`
    : `${callType === 'video' ? 'Video' : 'Audio'} call · ${formatCallDuration(durationSeconds)}`;

  const dmMessage = {
    id: `call-${channelName}`,
    from,
    fromEmail,
    text: summaryText,
    timestamp,
    status: 'sent' as const,
    type: 'call' as const,
    meta: {
      callType,
      callStatus,
      channelName,
      durationSeconds,
      from,
      to: toLower,
    },
  };

  if (hasKV) {
    try {
      const existing = (await kv.get<Record<string, unknown>[]>(chatKey)) || [];
      const updated = [...existing.slice(-(MAX_MESSAGES - 1)), dmMessage];
      await kv.set(chatKey, updated, { ex: TTL_SECONDS });
      // Ensure conversation surfaces in both inboxes even if previously closed
      await Promise.allSettled([
        kv.srem(`chat:deleted:${toLower}`, fromLower),
        kv.srem(`chat:deleted:${fromLower}`, toLower),
      ]);
    } catch (err) {
      console.error('[CallLog] KV persist error:', err);
    }
  } else {
    const existing = global.mockChatStore.get(chatKey) || [];
    global.mockChatStore.set(chatKey, [...existing.slice(-(MAX_MESSAGES - 1)), dmMessage]);
  }

  // Publish live DM bubble + inbox notifications via Ably REST
  try {
    const apiKey = process.env.ABLY_API_KEY;
    if (apiKey) {
      const ably = new (await import('ably')).Rest(apiKey);
      const notifyType = isMissed ? 'missed_call' : 'call_log';
      await Promise.allSettled([
        ably.channels.get(dmChannelName).publish('message', dmMessage),
        ably.channels.get(`user:${toLower}`).publish('notification', {
          ...dmMessage,
          type: notifyType,
          callType,
          callStatus,
          to: toLower,
        }),
        ably.channels.get(`user:${fromLower}`).publish('notification', {
          ...dmMessage,
          type: 'inbox_refresh',
          with: toLower,
        }),
      ]);
    }
  } catch (err) {
    console.error('[CallLog] Ably publish error:', err);
  }

  // Send background push notification for missed calls
  if (isMissed && hasKV) {
    try {
      const [directToken, userToken, ownerEmail] = await Promise.all([
        kv.get<string>(`fcm_token:${toLower}`),
        kv.get<string>(`user:${toLower}:fcm_token`),
        kv.get<string>(`owner:${toLower}`),
      ]);
      const emailToken = ownerEmail
        ? await kv.get<string>(`user:${ownerEmail.toLowerCase()}:fcm_token`)
        : null;
      const pushToken = directToken || userToken || emailToken;

      if (pushToken && typeof pushToken === 'string') {
        const { messaging } = await import('@/app/lib/firebase-admin');
        if (messaging) {
          await messaging.send({
            token: pushToken,
            notification: {
              title: `Missed ${callType} call from @${from}`,
              body: 'Tap to view in Inbox and call back.',
            },
            data: {
              type: 'missed-call',
              from,
              url: `/dashboard?tab=inbox&to=${encodeURIComponent(from)}`,
            },
          });
        }
      }
    } catch (fcmErr) {
      console.error('[CallLog] FCM missed call push error:', fcmErr);
    }
  }

  return dmMessage;
}
