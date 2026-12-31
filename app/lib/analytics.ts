import { kv, hasKV } from '@/app/lib/kv';
import type Ably from "ably";

export type AnalyticsEvent =
  | "view"
  | "call_start"
  | "call_end"
  | "earning"
  | "stream_join"
  | "call_initiate";

export type PlatformEventCategory =
  | "navigation"
  | "presence"
  | "interaction"
  | "call"
  | "stream"
  | "chat"
  | "revenue"
  | "growth"
  | "system"
  | "error";

export interface PlatformEventInput {
  type: string;
  category?: PlatformEventCategory;
  path?: string;
  title?: string;
  label?: string;
  sessionId?: string;
  visitorId?: string;
  actorEmail?: string;
  actorUsername?: string;
  targetUsername?: string;
  amount?: number;
  device?: string;
  browser?: string;
  os?: string;
  country?: string;
  city?: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  loadMs?: number;
  userAgent?: string;
  metadata?: Record<string, unknown>;
  isHeartbeat?: boolean;
}

export interface LiveSession {
  sessionId: string;
  visitorId: string;
  email?: string;
  username?: string;
  path: string;
  title?: string;
  device: string;
  browser?: string;
  os?: string;
  country?: string;
  city?: string;
  referrer?: string;
  startedAt: number;
  lastSeenAt: number;
  pageViews: number;
  eventsCount: number;
  currentAction?: string;
}

export interface StreamEventRecord {
  id: string;
  ts: number;
  type: string;
  category: PlatformEventCategory;
  path: string;
  label?: string;
  actorEmail?: string;
  actorUsername?: string;
  targetUsername?: string;
  amount?: number;
  device?: string;
  browser?: string;
  os?: string;
  country?: string;
  city?: string;
  referrer?: string;
  sessionId?: string;
  metadata?: Record<string, unknown>;
}

// Avoid burning Upstash quota from local dev or when explicitly disabled.
const shouldWriteAnalyticsToKV =
  hasKV &&
  process.env.SKIP_KV_ANALYTICS !== "1" &&
  (process.env.NODE_ENV === "production" || process.env.ENABLE_DEV_KV_ANALYTICS === "1");
const TTL_45D = 60 * 60 * 24 * 45;
const TTL_72H = 60 * 60 * 72;
const TTL_LIVE_SESSION = 180; // 3 minutes

// Tracks keys whose TTL has already been set on this warm runtime instance so we
// don't send ~10 redundant EXPIRE commands on every single analytics write.
const ttlSetKeys = new Set<string>();
function expireOnce(pipe: ReturnType<typeof kv.pipeline>, key: string, seconds: number) {
  if (ttlSetKeys.has(key)) return;
  if (ttlSetKeys.size > 5000) ttlSetKeys.clear();
  ttlSetKeys.add(key);
  pipe.expire(key, seconds);
}

let cachedAblyRest: Ably.Rest | null = null;
function getAblyRest(): Ably.Rest | null {
  const apiKey = process.env.ABLY_API_KEY;
  if (!apiKey) return null;
  if (!cachedAblyRest) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const AblyLib = require("ably") as typeof Ably;
    cachedAblyRest = new AblyLib.Rest(apiKey);
  }
  return cachedAblyRest;
}

interface DevAnalyticsStore {
  liveSessions: Map<string, LiveSession>;
  recentEvents: StreamEventRecord[];
  daily: Map<string, Record<string, number>>;
  hourly: Map<string, Record<string, number>>;
  uv: Map<string, Set<string>>;
  dau: Map<string, Set<string>>;
  pages: Map<string, Map<string, number>>;
  events: Map<string, Map<string, number>>;
  clicks: Map<string, Map<string, number>>;
  devices: Map<string, Map<string, number>>;
  countries: Map<string, Map<string, number>>;
  referrers: Map<string, Map<string, number>>;
  creators: Map<string, Map<string, number>>;
  userMeta: Map<string, Record<string, unknown>>;
  userFeed: Map<string, StreamEventRecord[]>;
}

declare global {
  var __supertimeAnalytics: DevAnalyticsStore | undefined;
}

export function getDevAnalyticsStore(): DevAnalyticsStore {
  if (!globalThis.__supertimeAnalytics) {
    globalThis.__supertimeAnalytics = {
      liveSessions: new Map(),
      recentEvents: [],
      daily: new Map(),
      hourly: new Map(),
      uv: new Map(),
      dau: new Map(),
      pages: new Map(),
      events: new Map(),
      clicks: new Map(),
      devices: new Map(),
      countries: new Map(),
      referrers: new Map(),
      creators: new Map(),
      userMeta: new Map(),
      userFeed: new Map(),
    };
  }
  return globalThis.__supertimeAnalytics;
}

export function inferCategory(type: string): PlatformEventCategory {
  if (type === "page_view" || type === "profile_view") return "navigation";
  if (type === "heartbeat" || type === "session_end") return "presence";
  if (type === "ui_click") return "interaction";
  if (type === "client_error") return "error";
  if (type.startsWith("call_") || type.startsWith("booking_") || type.startsWith("talktime_") || type === "roulette_join") return "call";
  if (type.startsWith("stream_") || type === "go_live" || type === "go_offline") return "stream";
  if (type.startsWith("chat_") || type === "ping_sent" || type === "broadcast_chat") return "chat";
  if (
    type === "earning" ||
    type === "roulette_extend" ||
    type.startsWith("payment_") ||
    type === "tip_sent" ||
    type === "plan_upgraded" ||
    type === "subscription_purchased" ||
    type === "fundraise_donated" ||
    type.startsWith("wallet_") ||
    type === "withdrawal_requested"
  ) {
    return "revenue";
  }
  if (type === "user_onboarded" || type === "waitlist_join" || type === "feedback_submitted") return "growth";
  return "system";
}

function getDateKey(ts = Date.now()) {
  return new Date(ts).toISOString().slice(0, 10);
}

function getHourKey(ts = Date.now()) {
  return new Date(ts).toISOString().slice(0, 13);
}

function normalizePath(rawPath?: string): string {
  if (!rawPath) return "/";
  const clean = rawPath.split("?")[0].trim() || "/";
  return clean.length > 120 ? clean.slice(0, 120) : clean;
}

function extractRefHost(referrer?: string): string | null {
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    if (!host || host === "supertime.wtf" || host === "localhost") return null;
    return host;
  } catch {
    return null;
  }
}

function bumpMapCount(outer: Map<string, Map<string, number>>, bucket: string, member: string, by = 1) {
  let inner = outer.get(bucket);
  if (!inner) {
    inner = new Map();
    outer.set(bucket, inner);
  }
  inner.set(member, (inner.get(member) || 0) + by);
}

function bumpRecordCount(outer: Map<string, Record<string, number>>, bucket: string, field: string, by = 1) {
  let rec = outer.get(bucket);
  if (!rec) {
    rec = {};
    outer.set(bucket, rec);
  }
  rec[field] = (rec[field] || 0) + by;
}

export async function trackPlatformEvent(input: PlatformEventInput): Promise<void> {
  const now = Date.now();
  const dateKey = getDateKey(now);
  const hourKey = getHourKey(now);
  const type = (input.type || "unknown").toLowerCase().replace(/[^a-z0-9_:-]/g, "_").slice(0, 64);
  const category = input.category || inferCategory(type);
  const path = normalizePath(input.path);
  const device = (input.device || "unknown").toLowerCase();
  const country = (input.country || "Unknown").slice(0, 64);
  const actorEmail = input.actorEmail ? input.actorEmail.toLowerCase().trim() : undefined;
  const actorUsername = input.actorUsername ? input.actorUsername.toLowerCase().trim() : undefined;
  const targetUsername = input.targetUsername ? input.targetUsername.toLowerCase().trim() : undefined;
  const amount = typeof input.amount === "number" && Number.isFinite(input.amount) && input.amount > 0 ? Math.round(input.amount) : 0;
  const isHeartbeat = Boolean(input.isHeartbeat || type === "heartbeat");
  const refHost = input.utmSource ? `utm:${input.utmSource.toLowerCase()}` : extractRefHost(input.referrer);

  const eventRecord: StreamEventRecord | null = isHeartbeat
    ? null
    : {
        id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        ts: now,
        type,
        category,
        path,
        ...(input.label ? { label: input.label.slice(0, 120) } : {}),
        ...(actorEmail ? { actorEmail } : {}),
        ...(actorUsername ? { actorUsername } : {}),
        ...(targetUsername ? { targetUsername } : {}),
        ...(amount > 0 ? { amount } : {}),
        ...(device !== "unknown" ? { device } : {}),
        ...(input.browser ? { browser: input.browser } : {}),
        ...(input.os ? { os: input.os } : {}),
        ...(country !== "Unknown" ? { country } : {}),
        ...(input.city ? { city: input.city } : {}),
        ...(refHost ? { referrer: refHost } : {}),
        ...(input.sessionId ? { sessionId: input.sessionId } : {}),
        ...(input.metadata && Object.keys(input.metadata).length > 0 ? { metadata: input.metadata } : {}),
      };

  let sessionPayload: LiveSession | null = null;
  if (input.sessionId) {
    sessionPayload = {
      sessionId: input.sessionId,
      visitorId: input.visitorId || input.sessionId,
      ...(actorEmail ? { email: actorEmail } : {}),
      ...(actorUsername ? { username: actorUsername } : {}),
      path,
      ...(input.title ? { title: input.title.slice(0, 80) } : {}),
      device,
      ...(input.browser ? { browser: input.browser } : {}),
      ...(input.os ? { os: input.os } : {}),
      ...(country !== "Unknown" ? { country } : {}),
      ...(input.city ? { city: input.city } : {}),
      ...(refHost ? { referrer: refHost } : {}),
      startedAt: now,
      lastSeenAt: now,
      pageViews: type === "page_view" ? 1 : 0,
      eventsCount: isHeartbeat ? 0 : 1,
      currentAction: isHeartbeat ? "browsing" : type,
    };
  }

  try {
    if (shouldWriteAnalyticsToKV && !isHeartbeat && type !== "ui_click") {
      if (
        input.sessionId &&
        sessionPayload &&
        type !== "session_end" &&
        type !== "client_error"
      ) {
        const existingSess = await kv.get<LiveSession>(`analytics:live:sess:${input.sessionId}`).catch(() => null);
        if (existingSess) {
          sessionPayload.startedAt = existingSess.startedAt || now;
          sessionPayload.pageViews = (existingSess.pageViews || 0) + (type === "page_view" ? 1 : 0);
          sessionPayload.eventsCount = (existingSess.eventsCount || 0) + 1;
          sessionPayload.email = sessionPayload.email || existingSess.email;
          sessionPayload.username = sessionPayload.username || existingSess.username;
          sessionPayload.referrer = sessionPayload.referrer || existingSess.referrer;
          sessionPayload.country = sessionPayload.country || existingSess.country;
          sessionPayload.city = sessionPayload.city || existingSess.city;
          sessionPayload.browser = sessionPayload.browser || existingSess.browser;
          sessionPayload.os = sessionPayload.os || existingSess.os;
        }
      }

      const pipe = kv.pipeline();

      if (input.sessionId && sessionPayload) {
        if (type === "session_end") {
          pipe.zrem("analytics:live:zset", input.sessionId);
          pipe.del(`analytics:live:sess:${input.sessionId}`);
        } else if (type !== "client_error") {
          pipe.zadd("analytics:live:zset", { score: now, member: input.sessionId });
          pipe.set(`analytics:live:sess:${input.sessionId}`, sessionPayload, { ex: TTL_LIVE_SESSION });
          if (Math.random() < 0.05) {
            pipe.zremrangebyscore("analytics:live:zset", 0, now - 5 * 60 * 1000);
          }
        }
      }

      if (eventRecord) {
        pipe.lpush("analytics:stream:recent", JSON.stringify(eventRecord));
        if (Math.random() < 0.1) {
          pipe.ltrim("analytics:stream:recent", 0, 299);
        }

        const dailyKey = `analytics:daily:${dateKey}`;
        const hourlyKey = `analytics:hourly:${hourKey}`;

        pipe.hincrby(dailyKey, "total", 1);
        pipe.hincrby(dailyKey, `type:${type}`, 1);
        pipe.hincrby(dailyKey, `cat:${category}`, 1);
        expireOnce(pipe, dailyKey, TTL_45D);

        pipe.hincrby(hourlyKey, "total", 1);
        pipe.hincrby(hourlyKey, `cat:${category}`, 1);
        expireOnce(pipe, hourlyKey, TTL_72H);

        if (amount > 0) {
          pipe.hincrby(dailyKey, "revenue_inr", amount);
          pipe.hincrby(hourlyKey, "revenue_inr", amount);
        }

        if (type === "page_view" || type === "profile_view") {
          pipe.zincrby(`analytics:pages:${dateKey}`, 1, path);
          expireOnce(pipe, `analytics:pages:${dateKey}`, TTL_45D);
        }

        pipe.zincrby(`analytics:events:${dateKey}`, 1, type);
        expireOnce(pipe, `analytics:events:${dateKey}`, TTL_45D);

        if (device !== "unknown" && (type === "page_view" || type === "profile_view")) {
          pipe.zincrby(`analytics:devices:${dateKey}`, 1, device);
          expireOnce(pipe, `analytics:devices:${dateKey}`, TTL_45D);
        }

        if (country !== "Unknown" && (type === "page_view" || type === "profile_view")) {
          pipe.zincrby(`analytics:countries:${dateKey}`, 1, country);
          expireOnce(pipe, `analytics:countries:${dateKey}`, TTL_45D);
        }

        if (refHost && (type === "page_view" || type === "profile_view")) {
          pipe.zincrby(`analytics:referrers:${dateKey}`, 1, refHost);
          expireOnce(pipe, `analytics:referrers:${dateKey}`, TTL_45D);
        }

        if (targetUsername) {
          pipe.zincrby(`analytics:creators:${dateKey}`, 1, targetUsername);
          expireOnce(pipe, `analytics:creators:${dateKey}`, TTL_45D);
        }

        const uniqueViewer = input.visitorId || input.sessionId || actorEmail;
        if (uniqueViewer && (type === "page_view" || type === "profile_view")) {
          pipe.sadd(`analytics:uv:${dateKey}`, uniqueViewer);
          expireOnce(pipe, `analytics:uv:${dateKey}`, TTL_45D);
        }

        if (actorEmail) {
          pipe.sadd(`analytics:dau:${dateKey}`, actorEmail);
          expireOnce(pipe, `analytics:dau:${dateKey}`, TTL_45D);
          pipe.zadd("analytics:user:lastseen:zset", { score: now, member: actorEmail });
          pipe.set(
            `analytics:user:meta:${actorEmail}`,
            {
              lastPath: path,
              lastEvent: type,
              lastSeenAt: now,
              device,
              country,
              ...(actorUsername ? { username: actorUsername } : {}),
            },
            { ex: 60 * 60 * 24 * 90 }
          );
          // Only record high-signal events in per-user history to cut Redis writes.
          if (type !== "page_view" && type !== "profile_view" && type !== "client_error") {
            pipe.lpush(`analytics:user:feed:${actorEmail}`, JSON.stringify(eventRecord));
            if (Math.random() < 0.1) {
              pipe.ltrim(`analytics:user:feed:${actorEmail}`, 0, 49);
            }
            expireOnce(pipe, `analytics:user:feed:${actorEmail}`, TTL_45D);
          }
        }
      }

      await pipe.exec();
    } else if (!shouldWriteAnalyticsToKV) {
      const store = getDevAnalyticsStore();

      if (input.sessionId && sessionPayload) {
        if (type === "session_end") {
          store.liveSessions.delete(input.sessionId);
        } else {
          const existing = store.liveSessions.get(input.sessionId);
          if (existing) {
            sessionPayload.startedAt = existing.startedAt;
            sessionPayload.pageViews = existing.pageViews + (type === "page_view" ? 1 : 0);
            sessionPayload.eventsCount = existing.eventsCount + (isHeartbeat ? 0 : 1);
            sessionPayload.email = sessionPayload.email || existing.email;
            sessionPayload.username = sessionPayload.username || existing.username;
          }
          store.liveSessions.set(input.sessionId, sessionPayload);
        }
        for (const [sid, s] of store.liveSessions.entries()) {
          if (now - s.lastSeenAt > 5 * 60 * 1000) store.liveSessions.delete(sid);
        }
      }

      if (eventRecord) {
        store.recentEvents.unshift(eventRecord);
        if (store.recentEvents.length > 300) store.recentEvents.length = 300;

        bumpRecordCount(store.daily, dateKey, "total", 1);
        bumpRecordCount(store.daily, dateKey, `type:${type}`, 1);
        bumpRecordCount(store.daily, dateKey, `cat:${category}`, 1);
        bumpRecordCount(store.hourly, hourKey, "total", 1);
        bumpRecordCount(store.hourly, hourKey, `cat:${category}`, 1);

        if (amount > 0) {
          bumpRecordCount(store.daily, dateKey, "revenue_inr", amount);
          bumpRecordCount(store.hourly, hourKey, "revenue_inr", amount);
        }

        if (type === "page_view" || type === "profile_view") bumpMapCount(store.pages, dateKey, path, 1);
        if (type === "ui_click" && input.label) bumpMapCount(store.clicks, dateKey, `${path} :: ${input.label.slice(0, 60)}`, 1);
        bumpMapCount(store.events, dateKey, type, 1);
        if (device !== "unknown" && (type === "page_view" || type === "profile_view")) bumpMapCount(store.devices, dateKey, device, 1);
        if (country !== "Unknown" && (type === "page_view" || type === "profile_view")) bumpMapCount(store.countries, dateKey, country, 1);
        if (refHost && (type === "page_view" || type === "profile_view")) bumpMapCount(store.referrers, dateKey, refHost, 1);
        if (targetUsername) bumpMapCount(store.creators, dateKey, targetUsername, 1);

        const uniqueViewer = input.visitorId || input.sessionId || actorEmail;
        if (uniqueViewer) {
          if (!store.uv.has(dateKey)) store.uv.set(dateKey, new Set());
          store.uv.get(dateKey)!.add(uniqueViewer);
        }
        if (actorEmail) {
          if (!store.dau.has(dateKey)) store.dau.set(dateKey, new Set());
          store.dau.get(dateKey)!.add(actorEmail);
          store.userMeta.set(actorEmail, {
            lastPath: path,
            lastEvent: type,
            lastSeenAt: now,
            device,
            country,
            username: actorUsername,
          });
          const feed = store.userFeed.get(actorEmail) || [];
          feed.unshift(eventRecord);
          store.userFeed.set(actorEmail, feed.slice(0, 50));
        }
      }
    }

    const ably = getAblyRest();
    if (ably) {
      const channel = ably.channels.get("admin:analytics");
      if (eventRecord) {
        void channel.publish("telemetry", { event: eventRecord, session: sessionPayload }).catch(() => {});
      } else if (sessionPayload) {
        void channel.publish("heartbeat", { session: sessionPayload }).catch(() => {});
      }
    }
  } catch (error) {
    console.error("[Analytics] trackPlatformEvent error:", error);
  }
}

export async function trackEvent(username: string, event: AnalyticsEvent | string, metadata: Record<string, unknown> = {}) {
  const date = new Date().toISOString().split("T")[0];
  const normalizedUsername = username.toLowerCase().trim();
  const key = `stats:${normalizedUsername}:${date}`;

  try {
    if (shouldWriteAnalyticsToKV) {
      const pipe = kv.pipeline();
      pipe.hincrby(key, event, 1);
      pipe.hincrby(`stats:${normalizedUsername}:total`, event, 1);
      if (event === "earning" && metadata.amount) {
        const amt = Math.floor(Number(metadata.amount));
        if (amt > 0) {
          pipe.hincrby(key, "earnings_amount", amt);
          pipe.hincrby(`stats:${normalizedUsername}:total`, "earnings_amount", amt);
        }
      }
      await pipe.exec();
    }

    const mappedType = event === "view" ? "profile_view" : event;
    await trackPlatformEvent({
      type: mappedType,
      path: `/${normalizedUsername}`,
      targetUsername: normalizedUsername,
      amount: typeof metadata.amount === "number" ? metadata.amount : Number(metadata.amount) || undefined,
      metadata,
    });
  } catch (error) {
    console.error("Analytics Error:", error);
  }
}

export async function getStats(username: string) {
  try {
    if (!hasKV) return { total: {}, history: [] };
    const normalizedUsername = username.toLowerCase().trim();
    const total = (await kv.hgetall(`stats:${normalizedUsername}:total`)) || {};

    const days = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateString = date.toISOString().split("T")[0];
      const dayStats = (await kv.hgetall(`stats:${normalizedUsername}:${dateString}`)) || {};
      days.push({
        date: dateString,
        views: parseInt((dayStats.view as string) || "0"),
        earnings: parseInt((dayStats.earnings_amount as string) || "0"),
      });
    }

    return {
      total,
      history: days,
    };
  } catch (error) {
    console.error("Fetch Stats Error:", error);
    return { total: {}, history: [] };
  }
}
