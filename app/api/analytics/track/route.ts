import { NextRequest, NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { kv } from '@/app/lib/kv';
import { trackEvent, trackPlatformEvent, PlatformEventCategory } from "@/app/lib/analytics";

const emailCache = new Map<string, { email: string; username?: string; expiresAt: number }>();

function parseUserAgent(ua: string) {
  const lower = ua.toLowerCase();
  const isBot = /bot|crawl|spider|slurp|bingpreview|headless|lighthouse|vercel/i.test(lower);
  const device = isBot
    ? "bot"
    : /ipad|tablet|playbook|silk/i.test(lower)
    ? "tablet"
    : /mobi|android|iphone|ipod/i.test(lower)
    ? "mobile"
    : "desktop";

  let browser = "Other";
  if (/edg\//i.test(ua)) browser = "Edge";
  else if (/chrome|crios/i.test(ua)) browser = "Chrome";
  else if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) browser = "Safari";
  else if (/firefox|fxios/i.test(ua)) browser = "Firefox";

  let os = "Other";
  if (/windows/i.test(ua)) os = "Windows";
  else if (/iphone|ipad|ipod/i.test(ua)) os = "iOS";
  else if (/mac os x|macintosh/i.test(ua)) os = "macOS";
  else if (/android/i.test(ua)) os = "Android";
  else if (/linux/i.test(ua)) os = "Linux";

  return { device, browser, os, isBot };
}

async function resolveActor(reqUserHint?: { username?: string }, skipKvLookup = false) {
  try {
    const { userId, sessionClaims } = await auth();
    if (!userId) return { email: undefined, username: undefined };

    let email = (sessionClaims as { email?: string } | null)?.email?.toLowerCase();
    let username = reqUserHint?.username?.toLowerCase();

    const cached = emailCache.get(userId);
    if (!email && cached && cached.expiresAt > Date.now()) {
      email = cached.email;
      username = username || cached.username;
    }

    if (!email && !skipKvLookup) {
      const user = await currentUser().catch(() => null);
      email = user?.emailAddresses?.[0]?.emailAddress?.toLowerCase();
      username = username || user?.username?.toLowerCase() || undefined;
      if (email) {
        if (!username && (process.env.KV_URL || process.env.KV_REST_API_URL)) {
          username = (await kv.get<string>(`user:${email}:username`).catch(() => null))?.toLowerCase() || undefined;
        }
        emailCache.set(userId, { email, username, expiresAt: Date.now() + 1000 * 60 * 30 });
      }
    }

    return { email, username };
  } catch {
    return { email: undefined, username: undefined };
  }
}

export async function POST(req: NextRequest) {
  try {
    const ua = req.headers.get("user-agent") || "";
    const parsedUA = parseUserAgent(ua);
    // Drop crawler/bot traffic before parsing JSON, auth, or touching Redis.
    if (parsedUA.isBot) {
      return NextResponse.json({ success: true, skipped: "bot" });
    }

    const raw = await req.json().catch(() => null);
    if (!raw || typeof raw !== "object") {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const country = req.headers.get("x-vercel-ip-country") || undefined;
    const city = req.headers.get("x-vercel-ip-city") || undefined;

    const batch: Array<Record<string, unknown>> = Array.isArray(raw.events)
      ? raw.events.slice(0, 25)
      : [raw as Record<string, unknown>];
    const isHeartbeatOnly =
      !raw.username &&
      batch.length > 0 &&
      batch.every((item) => Boolean(item.isHeartbeat || item.event === "heartbeat" || item.type === "heartbeat"));

    const actor = await resolveActor(
      { username: typeof raw.actorUsername === "string" ? raw.actorUsername : undefined },
      isHeartbeatOnly
    );

    if (raw.username && raw.event && !raw.sessionId && !Array.isArray(raw.events)) {
      await trackEvent(String(raw.username), String(raw.event), raw.metadata || {});
      return NextResponse.json({ success: true });
    }

    await Promise.all(
      batch.map((item) =>
        trackPlatformEvent({
          type: String(item.event || item.type || "page_view"),
          category: typeof item.category === "string" ? (item.category as PlatformEventCategory) : undefined,
          path: typeof item.path === "string" ? item.path : raw.path,
          title: typeof item.title === "string" ? item.title : raw.title,
          label: typeof item.label === "string" ? item.label : undefined,
          sessionId: typeof item.sessionId === "string" ? item.sessionId : raw.sessionId,
          visitorId: typeof item.visitorId === "string" ? item.visitorId : raw.visitorId,
          actorEmail: actor.email,
          actorUsername: actor.username || (typeof item.actorUsername === "string" ? item.actorUsername : undefined),
          targetUsername: typeof item.targetUsername === "string" ? item.targetUsername : undefined,
          amount: typeof item.amount === "number" ? item.amount : undefined,
          device: typeof item.device === "string" ? item.device : parsedUA.device,
          browser: typeof item.browser === "string" ? item.browser : parsedUA.browser,
          os: typeof item.os === "string" ? item.os : parsedUA.os,
          country,
          city,
          referrer: typeof item.referrer === "string" ? item.referrer : raw.referrer,
          utmSource: typeof item.utmSource === "string" ? item.utmSource : raw.utmSource,
          utmMedium: typeof item.utmMedium === "string" ? item.utmMedium : raw.utmMedium,
          utmCampaign: typeof item.utmCampaign === "string" ? item.utmCampaign : raw.utmCampaign,
          loadMs: typeof item.loadMs === "number" ? item.loadMs : undefined,
          isHeartbeat: Boolean(item.isHeartbeat || item.event === "heartbeat"),
          metadata:
            item.metadata && typeof item.metadata === "object"
              ? (item.metadata as Record<string, unknown>)
              : undefined,
        })
      )
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Track API Error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
