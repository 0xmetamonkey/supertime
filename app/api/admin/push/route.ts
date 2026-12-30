import { NextRequest, NextResponse } from 'next/server';
import { currentUser } from '@clerk/nextjs/server';
import { kv, hasKV } from '@/app/lib/kv';
import { ADMIN_EMAILS } from '@/app/config';
import { notifyUser } from '@/app/lib/push';

function sanitizeTargetUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '/dashboard';
  const trimmed = raw.trim();
  if (!trimmed) return '/dashboard';
  if (trimmed.startsWith('/')) return trimmed;
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  return '/dashboard';
}

function formatFirstName(raw: string): string {
  const clean = raw.trim().replace(/^@/, '');
  if (!clean) return 'there';
  const firstToken = clean.split(/[\s._-]+/)[0] || clean;
  return firstToken.charAt(0).toUpperCase() + firstToken.slice(1);
}

async function resolveRecipientIdentity(
  targetId: string
): Promise<{ name: string; username: string; handle: string }> {
  const clean = targetId.trim().toLowerCase().replace(/^@/, '');
  let email = clean.includes('@') ? clean : '';
  let username = clean.includes('@') ? '' : clean;
  let displayName = '';

  try {
    if (username && !email) {
      const ownerEmail = await kv.get<string>(`owner:${username}`);
      if (ownerEmail) email = ownerEmail.toLowerCase();
    }
    if (email && !username) {
      const [u1, u2] = await Promise.all([
        kv.get<string>(`user:${email}:username`),
        kv.get<string>(`email:${email}:username`),
      ]);
      username = (u1 || u2 || '').toLowerCase();
    }
    if (email) {
      const [n1, n2] = await Promise.all([
        kv.get<string>(`user:${email}:displayName`),
        kv.get<string>(`user:${email}:name`),
      ]);
      if (typeof n1 === 'string' && n1.trim()) displayName = n1.trim();
      else if (typeof n2 === 'string' && n2.trim()) displayName = n2.trim();
    }
  } catch {
    // Fall back gracefully to username/email prefix
  }

  const nameSource = displayName || username || (email ? email.split('@')[0] : '');
  const name = formatFirstName(nameSource);
  return {
    name,
    username: username || name.toLowerCase(),
    handle: username ? `@${username}` : name,
  };
}

function personalizeTemplate(
  template: string,
  recipient: { name: string; username: string; handle: string }
): string {
  return template
    .replace(/\{\{\s*name\s*\}\}/gi, recipient.name)
    .replace(/\{\{\s*username\s*\}\}/gi, recipient.username)
    .replace(/\{\{\s*handle\s*\}\}/gi, recipient.handle);
}

function hasTemplateToken(text: string): boolean {
  return /\{\{\s*(name|username|handle)\s*\}\}/i.test(text);
}

export async function POST(req: NextRequest) {
  try {
    const user = await currentUser();
    const emails = (user?.emailAddresses || [])
      .map((e) => e.emailAddress?.toLowerCase().trim())
      .filter(Boolean);

    if (!emails.some((e) => ADMIN_EMAILS.includes(e))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const bodyJson = await req.json();
    const title = typeof bodyJson?.title === 'string' ? bodyJson.title.trim() : '';
    const body = typeof bodyJson?.body === 'string' ? bodyJson.body.trim() : '';
    const audience = typeof bodyJson?.audience === 'string' ? bodyJson.audience.trim() : 'all';
    const targetUser =
      typeof bodyJson?.targetUser === 'string' ? bodyJson.targetUser.trim().replace(/^@/, '') : '';
    const url = sanitizeTargetUrl(bodyJson?.url);
    const actionLabel =
      typeof bodyJson?.actionLabel === 'string' && bodyJson.actionLabel.trim()
        ? bodyJson.actionLabel.trim()
        : 'Open';

    if (!title || !body) {
      return NextResponse.json({ error: 'Title and message are required.' }, { status: 400 });
    }

    if (!hasKV) {
      return NextResponse.json({ error: 'KV database not configured.' }, { status: 500 });
    }

    const messageId = `admin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const needsPersonalization = hasTemplateToken(title) || hasTemplateToken(body);

    // Single targeted user (by email or @username)
    if (audience === 'single') {
      if (!targetUser) {
        return NextResponse.json(
          { error: 'Please enter a username or email for the target user.' },
          { status: 400 }
        );
      }

      const recipient = needsPersonalization
        ? await resolveRecipientIdentity(targetUser)
        : { name: 'there', username: targetUser, handle: `@${targetUser}` };
      const finalTitle = needsPersonalization ? personalizeTemplate(title, recipient) : title;
      const finalBody = needsPersonalization ? personalizeTemplate(body, recipient) : body;

      const result = await notifyUser({
        to: targetUser,
        type: 'announcement',
        title: finalTitle,
        body: finalBody,
        url,
        from: 'Supertime',
        messageId,
        actionLabel,
        ttlSeconds: 86400,
      });

      return NextResponse.json({
        success: true,
        targetedUsers: 1,
        pushSent: result.sent,
        pushTokens: result.totalTokens,
        inAppSent: result.inAppSent,
        errors: result.errors,
      });
    }

    // Broadcast to an audience segment
    const [ownerKeys, verifiedKeys, fcmTokenListKeys, fcmTokenSingleKeys] = await Promise.all([
      kv.keys('owner:*'),
      kv.keys('user:*:verified'),
      kv.keys('user:*:fcm_tokens'),
      kv.keys('user:*:fcm_token'),
    ]);

    const usersMap = new Map<string, { id: string; role: 'Creator' | 'Fan'; isVerified: boolean }>();
    const usernameToEmail = new Map<string, string>();
    const ensureUser = (id: string) => {
      const normalized = id.toLowerCase().trim();
      if (!normalized) return null;
      if (!usersMap.has(normalized)) {
        usersMap.set(normalized, { id: normalized, role: 'Fan', isVerified: false });
      }
      return usersMap.get(normalized)!;
    };

    const ownerEmails =
      ownerKeys.length > 0 ? await kv.mget<(string | null)[]>(...ownerKeys) : [];
    ownerKeys.forEach((key, idx) => {
      const email = ownerEmails[idx];
      const username = key.replace(/^owner:/, '').toLowerCase().trim();
      if (email) {
        const normalizedEmail = email.toLowerCase().trim();
        usernameToEmail.set(username, normalizedEmail);
        const entry = ensureUser(normalizedEmail);
        if (entry) entry.role = 'Creator';
      }
    });

    const verifiedVals =
      verifiedKeys.length > 0 ? await kv.mget<unknown[]>(...verifiedKeys) : [];
    verifiedKeys.forEach((key, idx) => {
      if (verifiedVals[idx]) {
        const email = key.replace(/^user:/, '').replace(/:verified$/, '');
        const entry = ensureUser(email);
        if (entry) entry.isVerified = true;
      }
    });

    // Include users who have push tokens even if they aren't owners or verified,
    // collapsing username keys onto their owner email so nobody is counted/sent twice.
    if (audience === 'all' || audience === 'fans') {
      for (const key of fcmTokenListKeys) {
        const rawId = key.replace(/^user:/, '').replace(/:fcm_tokens$/, '').toLowerCase().trim();
        ensureUser(usernameToEmail.get(rawId) || rawId);
      }
      for (const key of fcmTokenSingleKeys) {
        const rawId = key.replace(/^user:/, '').replace(/:fcm_token$/, '').toLowerCase().trim();
        ensureUser(usernameToEmail.get(rawId) || rawId);
      }
    }

    const allUsers = Array.from(usersMap.values());
    let targets: string[] = [];

    if (audience === 'all') {
      targets = allUsers.map((u) => u.id);
    } else if (audience === 'creators') {
      targets = allUsers.filter((u) => u.role === 'Creator').map((u) => u.id);
    } else if (audience === 'fans') {
      targets = allUsers.filter((u) => u.role === 'Fan').map((u) => u.id);
    } else if (audience === 'unverified') {
      targets = allUsers.filter((u) => u.role === 'Creator' && !u.isVerified).map((u) => u.id);
    } else {
      return NextResponse.json({ error: 'Invalid audience segment.' }, { status: 400 });
    }

    if (targets.length === 0) {
      return NextResponse.json({ error: 'No users found for this audience segment.' }, { status: 400 });
    }

    let pushSent = 0;
    let pushTokens = 0;
    let inAppSent = 0;

    // Fan out in small batches to avoid hammering KV/FCM/Ably
    const chunkSize = 20;
    for (let i = 0; i < targets.length; i += chunkSize) {
      const chunk = targets.slice(i, i + chunkSize);
      const results = await Promise.allSettled(
        chunk.map(async (target) => {
          const recipient = needsPersonalization
            ? await resolveRecipientIdentity(target)
            : null;
          const finalTitle = recipient ? personalizeTemplate(title, recipient) : title;
          const finalBody = recipient ? personalizeTemplate(body, recipient) : body;

          return notifyUser({
            to: target,
            type: 'announcement',
            title: finalTitle,
            body: finalBody,
            url,
            from: 'Supertime',
            messageId,
            actionLabel,
            ttlSeconds: 86400,
          });
        })
      );
      for (const res of results) {
        if (res.status === 'fulfilled') {
          pushSent += res.value.sent;
          pushTokens += res.value.totalTokens;
          inAppSent += res.value.inAppSent;
        }
      }
    }

    return NextResponse.json({
      success: true,
      targetedUsers: targets.length,
      pushSent,
      pushTokens,
      inAppSent,
    });
  } catch (error) {
    console.error('[Admin Push API] Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
