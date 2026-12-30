'use server';
import { kv } from '@/app/lib/kv';
import { auth, currentUser } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { unstable_cache, revalidateTag } from "next/cache";

const USERNAME_CACHE_TTL_MS = 5 * 60 * 1000;
const usernameCache = new Map<string, { value: string; expiresAt: number }>();

// Helper to handle key migration (New vs Old) with short TTL cache + graceful KV failure handling
export async function resolveUsername(emailRaw: string): Promise<string | null> {
  if (!process.env.KV_URL) return null;

  const email = emailRaw.toLowerCase().trim();
  const cached = usernameCache.get(email);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    // 1. Try NEW key
    let username = await kv.get<string>(`user:${email}:username`);

    // 2. If not found, try OLD key
    if (!username) {
      username = await kv.get<string>(`email:${email}:username`);

      // 3. If found in old key, MIGRATE to new key for future
      if (username) {
        console.log(`[MIGRATION] Migrating ${email} to new key format.`);
        await kv.set(`user:${email}:username`, username);
      }
    }

    if (username) {
      usernameCache.set(email, { value: username, expiresAt: Date.now() + USERNAME_CACHE_TTL_MS });
    }

    return username;
  } catch (err) {
    console.warn(`[resolveUsername] KV lookup failed for ${email}:`, err);
    return cached?.value ?? null;
  }
}

export async function checkAvailability(usernameRaw: string) {
  if (!process.env.KV_URL) return true; // Fail open if no KV
  try {
    const username = usernameRaw.toLowerCase();
    const owner = await kv.get(`owner:${username}`);
    return !owner;
  } catch {
    return true;
  }
}

export async function getProfileImage(usernameRaw: string): Promise<string | null> {
  if (!process.env.KV_URL) return null;
  try {
    const username = usernameRaw.toLowerCase().trim();
    const email = await kv.get<string>(`owner:${username}`);
    if (!email) return null;
    return await kv.get<string>(`user:${email}:profileImage`);
  } catch (err) {
    console.error("Failed to get profile image:", err);
    return null;
  }
}

export async function completeOnboarding(usernameRaw: string, role: 'creator' | 'fan') {
  const user = await currentUser();
  if (!user?.emailAddresses?.[0]?.emailAddress) throw new Error("Not logged in");

  const email = user.emailAddresses[0].emailAddress.toLowerCase().trim();
  const username = usernameRaw.toLowerCase().replace(/[^a-z0-9_]/g, ''); // Ensure safe URL characters

  if (!username) throw new Error("Invalid username");
  if (!process.env.KV_URL) throw new Error("Database not connected");

  // Prevent claiming reserved names
  const reservedUsernames = [
    'admin', 'supertime', 'api', 'help', 'support', 'billing', 'auth',
    'login', 'signup', 'dashboard', 'settings', 'null', 'undefined', 'studio', 'chat', 'feed', 'download'
  ];
  if (reservedUsernames.includes(username)) {
    throw new Error("This username is reserved and cannot be claimed.");
  }

  // 1. Check if name is taken by someone else
  const owner = await kv.get(`owner:${username}`);
  if (owner && owner !== email) {
    throw new Error("Username already taken. Please choose another.");
  }

  // 2. Check if user already has a DIFFERENT name
  const existingName = await kv.get(`user:${email}:username`);
  if (existingName && existingName !== username) {
    // Release old name if they are changing it
    await kv.del(`owner:${existingName}`);
  }

  // 3. Claim the identity and assign the role
  await kv.set(`owner:${username}`, email);
  await kv.set(`user:${email}:username`, username);
  await kv.set(`user:${email}:role`, role);
  usernameCache.set(email, { value: username, expiresAt: Date.now() + USERNAME_CACHE_TTL_MS });
  
  // 4. Provision or update ST ID Protocol identity
  try {
    const { createOrGetSTIdentity, claimSTName } = await import('@/app/lib/protocol');
    const stId = await createOrGetSTIdentity({
      email,
      desiredUsername: username,
      displayName: user.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : undefined,
    });
    if (stId && stId.currentUsername !== `${username}.st`) {
      await claimSTName(stId.uid, username);
    }
  } catch (stErr) {
    console.warn('[ST Protocol] Onboarding hook error:', stErr);
  }
  
  // Set default settings for creators
  if (role === 'creator') {
    const hasRate = await kv.get(`user:${email}:rate:video`);
    if (!hasRate) {
      await kv.set(`user:${email}:rate:video`, 100);
      await kv.set(`user:${email}:rate:audio`, 50);
      await kv.set(`user:${email}:isRoomFree`, true);
    }
  }

  // Purge cache to reflect new registration/claim
  revalidateTag(`creator-profile-${email}`, "max");
  revalidateTag('featured-creators', "max");
  revalidateTag('all-creators', "max");

  try {
    const { trackPlatformEvent } = await import('@/app/lib/analytics');
    void trackPlatformEvent({
      type: 'user_onboarded',
      path: '/setup',
      actorEmail: email,
      actorUsername: username,
      label: role,
      metadata: { role },
    });
  } catch {}

  return { success: true, username, role };
}

async function fetchFeaturedCreators() {
  if (!process.env.KV_URL) return [];
  try {
    const keys = await kv.keys("owner:*");
    // Shuffle the keys array randomly
    const shuffledKeys = keys.sort(() => 0.5 - Math.random());
    // Slice up to 4 creators
    const usernames = shuffledKeys.slice(0, 4).map(k => k.replace("owner:", ""));
    if (usernames.length === 0) return [];

    // Fetch emails in single batch
    const emails = await kv.mget<string[]>(...usernames.map(u => `owner:${u}`));

    const validPairs = usernames
      .map((username, i) => ({ username, email: emails[i] }))
      .filter(pair => !!pair.email) as { username: string, email: string }[];

    if (validPairs.length === 0) return [];

    const featured = await Promise.all(validPairs.map(async ({ username, email }) => {
      // Execute 6 property queries in a single MGET batch per creator
      const [profileImage, vRate, bio, role, displayName, isLive] = await kv.mget<[string | null, number | null, string | null, string | null, string | null, boolean | null]>(
        `user:${email}:profileImage`,
        `user:${email}:rate:video`,
        `user:${email}:bio`,
        `user:${email}:role`,
        `user:${email}:displayName`,
        `user:${email}:isLive`
      );

      return {
        name: displayName || (username.charAt(0).toUpperCase() + username.slice(1)),
        username: username,
        role: role || "Artist",
        desc: bio || "Intentional human-first sessions",
        time: "30 min",
        price: `₹${vRate || 100}`,
        image: profileImage || "",
        isLive: Boolean(isLive),
        isReal: true
      };
    }));

    return featured;
  } catch (err) {
    console.error("Failed to fetch featured creators:", err);
    return [];
  }
}

export async function getFeaturedCreators() {
  return unstable_cache(
    async () => fetchFeaturedCreators(),
    ['featured-creators'],
    { revalidate: 300, tags: ['featured-creators'] }
  )();
}

async function fetchAllCreators() {
  if (!process.env.KV_URL) return [];
  try {
    const keys = await kv.keys("owner:*");
    const usernames = keys.map(k => k.replace("owner:", ""));
    if (usernames.length === 0) return [];

    // Fetch emails in single batch
    const emails = await kv.mget<string[]>(...usernames.map(u => `owner:${u}`));

    const validPairs = usernames
      .map((username, i) => ({ username, email: emails[i] }))
      .filter(pair => !!pair.email) as { username: string, email: string }[];

    if (validPairs.length === 0) return [];

    const creators = await Promise.all(validPairs.map(async ({ username, email }) => {
      // Execute 6 property queries in a single MGET batch per creator
      const [profileImage, vRate, bio, role, displayName, isLive] = await kv.mget<[string | null, number | null, string | null, string | null, string | null, boolean | null]>(
        `user:${email}:profileImage`,
        `user:${email}:rate:video`,
        `user:${email}:bio`,
        `user:${email}:role`,
        `user:${email}:displayName`,
        `user:${email}:isLive`
      );

      return {
        name: displayName || (username.charAt(0).toUpperCase() + username.slice(1)),
        username: username,
        role: role || "Artist",
        desc: bio || "Intentional human-first sessions",
        time: "30 min",
        price: `₹${vRate || 100}`,
        image: profileImage || "",
        isLive: Boolean(isLive),
        isReal: true
      };
    }));

    return creators;
  } catch (err) {
    console.error("Failed to fetch all creators:", err);
    return [];
  }
}

export async function getAllCreators() {
  return unstable_cache(
    async () => fetchAllCreators(),
    ['all-creators'],
    { revalidate: 10, tags: ['all-creators'] }
  )();
}

export async function getCreatorProfileData(ownerEmail: string) {
  // Batch all 16 property reads into 1 single MGET command to drastically cut Upstash reads
  const [
    isVerified,
    socials,
    vRate,
    aRate,
    pImage,
    cImage,
    roomType,
    isRoomFree,
    studioMode,
    tpls,
    arts,
    fqs,
    fetchedBio,
    fetchedSubPrice,
    fetchedSubBenefits,
    displayName,
    introVideo,
    moveMe,
    moveMeSupporters,
    hRate,
    dRate,
    wRate,
    mRate,
    accentColor
  ] = await kv.mget<[
    boolean | null,
    Record<string, string> | null,
    number | null,
    number | null,
    string | null,
    string | null,
    string | null,
    boolean | null,
    string | null,
    any[] | null,
    any[] | null,
    any[] | null,
    string | null,
    number | null,
    string[] | null,
    string | null,
    string | null,
    any | null,
    any[] | null,
    number | null,
    number | null,
    number | null,
    number | null,
    string | null
  ]>(
    `user:${ownerEmail}:verified`,
    `user:${ownerEmail}:socials`,
    `user:${ownerEmail}:rate:video`,
    `user:${ownerEmail}:rate:audio`,
    `user:${ownerEmail}:profileImage`,
    `user:${ownerEmail}:coverImage`,
    `user:${ownerEmail}:roomType`,
    `user:${ownerEmail}:isRoomFree`,
    `user:${ownerEmail}:mode`,
    `user:${ownerEmail}:templates`,
    `user:${ownerEmail}:artifacts`,
    `user:${ownerEmail}:faqs`,
    `user:${ownerEmail}:bio`,
    `user:${ownerEmail}:subscriptionPrice`,
    `user:${ownerEmail}:subscriptionBenefits`,
    `user:${ownerEmail}:displayName`,
    `user:${ownerEmail}:introVideo`,
    `user:${ownerEmail}:moveMe`,
    `user:${ownerEmail}:moveMeSupporters`,
    `user:${ownerEmail}:rate:hourly`,
    `user:${ownerEmail}:rate:daily`,
    `user:${ownerEmail}:rate:weekly`,
    `user:${ownerEmail}:rate:monthly`,
    `user:${ownerEmail}:accentColor`
  );

  return {
    isVerified: !!isVerified,
    socials: socials || {},
    videoRate: vRate !== null && vRate !== undefined ? Number(vRate) : 100,
    audioRate: aRate !== null && aRate !== undefined ? Number(aRate) : 50,
    hourlyRate: hRate !== null && hRate !== undefined ? Number(hRate) : null,
    dailyRate: dRate !== null && dRate !== undefined ? Number(dRate) : null,
    weeklyRate: wRate !== null && wRate !== undefined ? Number(wRate) : null,
    monthlyRate: mRate !== null && mRate !== undefined ? Number(mRate) : null,
    profileImage: pImage ? String(pImage) : "",
    coverImage: cImage ? String(cImage) : "",
    roomType: roomType || 'audio',
    isRoomFree: isRoomFree === null || isRoomFree === undefined ? true : !!isRoomFree,
    studioMode: studioMode || 'solitude',
    templates: tpls || [],
    artifacts: arts || [],
    faqs: fqs || [],
    bio: fetchedBio || "",
    subscriptionPrice: fetchedSubPrice !== null && fetchedSubPrice !== undefined ? Number(fetchedSubPrice) : 199,
    subscriptionBenefits: fetchedSubBenefits || [],
    displayName: displayName || "",
    introVideo: introVideo ? String(introVideo) : "",
    moveMe: moveMe || null,
    moveMeSupporters: moveMeSupporters || [],
    accentColor: typeof accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(accentColor.trim()) ? accentColor.trim().toUpperCase() : null,
  };
}

export async function getCachedCreatorProfileData(ownerEmail: string) {
  return unstable_cache(
    async () => getCreatorProfileData(ownerEmail),
    [`creator-profile-${ownerEmail}`],
    { revalidate: 300, tags: [`creator-profile-${ownerEmail}`] }
  )();
}

