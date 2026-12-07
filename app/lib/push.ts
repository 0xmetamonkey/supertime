import { kv } from '@vercel/kv';

const MAX_TOKENS_PER_USER = 8;

const hasKV = Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);

function normalizeIds(identifiers: Array<string | null | undefined>): string[] {
  const set = new Set<string>();
  for (const raw of identifiers) {
    if (typeof raw !== 'string') continue;
    const clean = raw.trim().toLowerCase();
    if (clean) set.add(clean);
  }
  return Array.from(set);
}

/**
 * FCM registration tokens are opaque long strings. Native Web Push subscription
 * endpoints are URLs (https://...) and can NOT be sent to via Firebase Admin -
 * attempting it returns messaging/invalid-argument. Filter those out so stale
 * fallback tokens never poison the send path.
 */
function isSendableFcmToken(token: unknown): token is string {
  if (typeof token !== 'string') return false;
  const clean = token.trim();
  if (!clean) return false;
  if (/^https?:\/\//i.test(clean)) return false;
  return true;
}

async function resolveRelatedIdentifiers(identifiers: string[]): Promise<string[]> {
  const expanded = new Set<string>(identifiers);
  if (!hasKV) return Array.from(expanded);

  await Promise.all(
    identifiers.map(async (id) => {
      try {
        if (id.includes('@')) {
          const username = await kv.get<string>(`user:${id}:username`);
          if (username) expanded.add(username.toLowerCase());
        } else {
          const ownerEmail = await kv.get<string>(`owner:${id}`);
          if (ownerEmail) expanded.add(ownerEmail.toLowerCase());
        }
      } catch {
        // Ignore lookup failures
      }
    })
  );

  return Array.from(expanded);
}

/**
 * Saves an FCM push token across all provided user identifiers (Clerk ID, email, username)
 * without overwriting tokens registered by the user's other devices.
 */
export async function savePushToken(
  identifiers: Array<string | null | undefined>,
  token: string
): Promise<string[]> {
  const cleanToken = token.trim();
  if (!isSendableFcmToken(cleanToken)) {
    console.warn('[Push] Rejecting non-FCM token (native endpoint URLs cannot be sent via Firebase Admin)');
    return [];
  }

  const ids = normalizeIds(identifiers);
  console.log('[Push] savePushToken ids:', ids, 'hasKV:', hasKV);
  if (ids.length === 0 || !hasKV) return ids;

  await Promise.all(
    ids.map(async (id) => {
      const listKey = `user:${id}:fcm_tokens`;
      const existing = await kv.get<string[]>(listKey).catch(() => null);
      const merged = [
        cleanToken,
        ...(Array.isArray(existing) ? existing : []).filter(
          (t) => isSendableFcmToken(t) && t !== cleanToken
        ),
      ].slice(0, MAX_TOKENS_PER_USER);

      await Promise.all([
        kv.set(listKey, merged),
        kv.set(`user:${id}:fcm_token`, cleanToken),
        kv.set(`fcm_token:${id}`, cleanToken),
      ]);
    })
  );

  return ids;
}

/**
 * Collects all deduplicated FCM push tokens known for a user across current and legacy keys.
 */
export async function getPushTokens(
  identifiers: string | Array<string | null | undefined>
): Promise<{ tokens: string[]; resolvedIds: string[] }> {
  const baseIds = normalizeIds(Array.isArray(identifiers) ? identifiers : [identifiers]);
  console.log('[Push] getPushTokens baseIds:', baseIds);
  if (baseIds.length === 0 || !hasKV) {
    console.log('[Push] getPushTokens: no baseIds or no KV, returning empty');
    return { tokens: [], resolvedIds: baseIds };
  }

  const resolvedIds = await resolveRelatedIdentifiers(baseIds);
  console.log('[Push] getPushTokens resolvedIds:', resolvedIds);
  const tokenSet = new Set<string>();

  await Promise.all(
    resolvedIds.map(async (id) => {
      const [listVal, legacyUserVal, legacyShortVal] = await Promise.all([
        kv.get<string[]>(`user:${id}:fcm_tokens`).catch(() => null),
        kv.get<string>(`user:${id}:fcm_token`).catch(() => null),
        kv.get<string>(`fcm_token:${id}`).catch(() => null),
      ]);

      if (Array.isArray(listVal)) {
        for (const t of listVal) {
          if (isSendableFcmToken(t)) tokenSet.add(t.trim());
        }
      }
      if (isSendableFcmToken(legacyUserVal)) {
        tokenSet.add(legacyUserVal.trim());
      }
      if (isSendableFcmToken(legacyShortVal)) {
        tokenSet.add(legacyShortVal.trim());
      }
    })
  );

  const finalTokens = Array.from(tokenSet);
  console.log('[Push] getPushTokens found tokens:', finalTokens.length, finalTokens.map(t => t.substring(0, 20) + '...'));
  return { tokens: finalTokens, resolvedIds };
}

async function pruneInvalidTokens(resolvedIds: string[], badTokens: string[]) {
  if (!hasKV || badTokens.length === 0 || resolvedIds.length === 0) return;
  const badSet = new Set(badTokens);

  await Promise.all(
    resolvedIds.map(async (id) => {
      const listKey = `user:${id}:fcm_tokens`;
      const existing = await kv.get<string[]>(listKey).catch(() => null);
      if (Array.isArray(existing)) {
        const filtered = existing.filter((t) => !badSet.has(t));
        await kv.set(listKey, filtered);
      }

      const [legacyUserVal, legacyShortVal] = await Promise.all([
        kv.get<string>(`user:${id}:fcm_token`).catch(() => null),
        kv.get<string>(`fcm_token:${id}`).catch(() => null),
      ]);
      if (typeof legacyUserVal === 'string' && badSet.has(legacyUserVal)) {
        await kv.del(`user:${id}:fcm_token`);
      }
      if (typeof legacyShortVal === 'string' && badSet.has(legacyShortVal)) {
        await kv.del(`fcm_token:${id}`);
      }
    })
  );
}

/**
 * Sends a high-urgency data-only Web Push / FCM message to every registered device for a user.
 * Data-only payloads ensure the Service Worker's onBackgroundMessage handler runs instead of
 * the browser showing a generic notification without Answer / Decline actions.
 */
export async function sendDataPush(
  identifiers: string | Array<string | null | undefined>,
  data: Record<string, string>,
  options?: { ttlSeconds?: number }
): Promise<{ sent: number; totalTokens: number; errors: string[] }> {
  const { tokens, resolvedIds } = await getPushTokens(identifiers);
  if (tokens.length === 0) {
    return { sent: 0, totalTokens: 0, errors: ['No push tokens registered for recipient'] };
  }

  const { messaging } = await import('@/app/lib/firebase-admin');
  if (!messaging) {
    return { sent: 0, totalTokens: tokens.length, errors: ['Firebase Admin is not initialized'] };
  }

  const ttlSeconds = options?.ttlSeconds ?? 45;
  const badTokens: string[] = [];
  const errors: string[] = [];
  let sent = 0;

  await Promise.all(
    tokens.map(async (token) => {
      try {
        await messaging.send({
          token,
          data,
          webpush: {
            headers: {
              Urgency: 'high',
              TTL: String(ttlSeconds),
            },
          },
          android: {
            priority: 'high',
            ttl: ttlSeconds * 1000,
          },
        });
        sent += 1;
      } catch (err: unknown) {
        const firebaseErr = err as { code?: string; errorInfo?: { code?: string }; message?: string };
        const code = firebaseErr?.code || firebaseErr?.errorInfo?.code || '';
        const msg = firebaseErr?.message || String(err);
        errors.push(code || msg);
        if (
          code === 'messaging/registration-token-not-registered' ||
          code === 'messaging/invalid-registration-token' ||
          code === 'messaging/invalid-argument'
        ) {
          badTokens.push(token);
        }
      }
    })
  );

  if (badTokens.length > 0) {
    await pruneInvalidTokens(resolvedIds, badTokens).catch(() => {});
  }

  return { sent, totalTokens: tokens.length, errors };
}

/**
 * Publishes an Ably event via REST API (used by server routes and SW actions).
 */
export async function publishAblyRest(
  channelName: string,
  eventName: string,
  data: Record<string, unknown>
): Promise<boolean> {
  try {
    const apiKey = process.env.ABLY_API_KEY;
    if (!apiKey) return false;
    const [keyId, keySecret] = apiKey.split(':');
    const credentials = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

    const res = await fetch(
      `https://rest.ably.io/channels/${encodeURIComponent(channelName)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${credentials}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: eventName, data }),
      }
    );
    return res.ok;
  } catch (e) {
    console.error('[Ably REST] Publish failed:', e);
    return false;
  }
}
