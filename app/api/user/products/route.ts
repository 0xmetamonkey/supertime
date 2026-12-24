import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { currentUser } from "@clerk/nextjs/server";
import { resolveUsername } from '@/app/actions';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const username = searchParams.get('username');

  // If username is provided, it's a public request for storefront
  if (username) {
    const products = await kv.get(`user_products:${username.toLowerCase()}`);
    return NextResponse.json({ products: products || [] });
  }

  // Otherwise, it's a dashboard request for the current user
  const user = await currentUser();
  if (!user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Resolve username via KV to find products
  const email = user.emailAddresses?.[0]?.emailAddress?.toLowerCase();
  if (email) {
    const resolvedUsername = await resolveUsername(email);
    if (resolvedUsername) {
      const products = await kv.get(`user_products:${resolvedUsername}`);
      return NextResponse.json({ products: products || [] });
    }
  }

  return NextResponse.json({ products: [] });
}

interface IncomingProduct {
  id?: unknown;
  name?: unknown;
  description?: unknown;
  price?: unknown;
  type?: unknown;
  content?: unknown;
  duration?: unknown;
  thumbnail?: unknown;
  createdAt?: unknown;
}

const MAX_PRODUCTS_PER_CALL = 50;
// Matches the four kinds the Studio form can produce ('recording', not 'note').
const ALLOWED_PRODUCT_TYPES = ['digital', 'link', 'booking', 'recording'];

/**
 * Validates and trims what a creator is allowed to store. Until now the request
 * body was written to KV verbatim, so any signed-in account could persist an
 * arbitrarily large, arbitrarily shaped blob under their own username key — a
 * storage-cost hole, and the same list that storefront readers and the payment
 * routes later trust as a price.
 *
 * Every field the Studio form actually produces is preserved; unknown extras are
 * dropped rather than stored.
 *
 * `existing` is the currently stored list. It exists so that grandfathered data —
 * a product saved with an empty or zero price by an older Studio — cannot freeze
 * the storefront: leaving such a price untouched is allowed, changing it is not.
 */
function sanitizeProducts(
  input: unknown,
  existing: IncomingProduct[] = []
): { products?: Array<Record<string, unknown>>; error?: string } {
  if (!Array.isArray(input)) return { error: 'Products must be an array' };
  if (input.length > MAX_PRODUCTS_PER_CALL) return { error: 'Too many products in one save' };

  const existingById = new Map<string, IncomingProduct>();
  for (const item of existing) {
    if (item && typeof item === 'object' && typeof item.id === 'string' && item.id) {
      existingById.set(item.id.slice(0, 64), item);
    }
  }

  const products: Array<Record<string, unknown>> = [];
  for (const raw of input as IncomingProduct[]) {
    if (!raw || typeof raw !== 'object') return { error: 'Invalid product' };

    const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 120) : '';
    if (!name) return { error: 'Every product needs a name' };

    const id = typeof raw.id === 'string' && raw.id
      ? raw.id.slice(0, 64)
      : `prod_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

    let price = Number(raw.price);
    if (!Number.isSafeInteger(price) || price < 1 || price > 1000000) {
      // Carry an already-stored price through untouched; never accept a new one
      // that fails the rule.
      const stored = existingById.get(id);
      if (!stored || Number(stored.price) !== price) {
        return { error: `Invalid price for "${name}"` };
      }
      price = Number(stored.price);
    }

    const type = ALLOWED_PRODUCT_TYPES.includes(String(raw.type)) ? String(raw.type) : 'digital';
    const asText = (value: unknown, max: number) =>
      typeof value === 'string' ? value.slice(0, max) : '';
    // Uploaded files are stored as URLs, so this must not rewrite them — only bound.
    const thumbnail = asText(raw.thumbnail, 2000);
    const duration = Number.isFinite(Number(raw.duration)) && raw.duration !== '' && raw.duration !== null
      ? Math.max(0, Math.min(600, Math.floor(Number(raw.duration))))
      : undefined;
    const createdAt = Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now();

    products.push({
      id,
      name,
      description: asText(raw.description, 2000),
      price,
      type,
      content: asText(raw.content, 20000),
      ...(duration !== undefined ? { duration } : {}),
      ...(thumbnail ? { thumbnail } : {}),
      createdAt,
    });
  }

  return { products };
}

export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => null as Record<string, unknown> | null);
  const email = user.emailAddresses?.[0]?.emailAddress?.toLowerCase();

  if (!email) {
    return NextResponse.json({ error: 'No email found' }, { status: 400 });
  }

  // Resolve username via KV (same as rest of the app)
  const username = await resolveUsername(email);
  const existing = username
    ? (await kv.get<IncomingProduct[]>(`user_products:${username}`)) || []
    : [];

  const { products, error } = sanitizeProducts(body?.products, existing);
  if (error) {
    return NextResponse.json({ error }, { status: 400 });
  }

  if (username) {
    // The first product is free, Pro raises the cap, Pro Plus removes it. This is
    // the one advertised plan limit that could be enforced honestly today: the
    // storefront count is read from the same key we are about to write.
    const { getPlanStatus, TIER_LIMITS } = await import('@/app/lib/quotas');
    const { plan } = await getPlanStatus(email);
    const limit = TIER_LIMITS[plan].maxProducts;
    // Only *growth* past the cap is blocked. Anyone already holding more products
    // than their current tier allows — grandfathered, or a plan that quietly
    // lapsed — must still be able to edit and delete what they have, or the cap
    // would freeze their storefront instead of nudging them to upgrade.
    if (products!.length > limit && products!.length > existing.length) {
      const planLabel = plan === 'free' ? 'Free' : plan === 'pro' ? 'Pro' : 'Pro Plus';
      return NextResponse.json({
        error: Number.isFinite(limit)
          ? `The ${planLabel} plan allows up to ${limit} store product${limit === 1 ? '' : 's'}. Upgrade to add more, or edit what you already have.`
          : `Upgrade to add more products.`,
        limit,
        plan,
      }, { status: 403 });
    }

    await kv.set(`user_products:${username}`, products);
  }

  return NextResponse.json({ success: true, count: products!.length });
}
