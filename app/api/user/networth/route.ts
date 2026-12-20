import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@/app/lib/kv';
import { calculateNetWorth } from '@/app/lib/networth';
import { getIdentity, matchesIdentity } from '@/app/lib/identity';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const username = searchParams.get('username')?.toLowerCase();
    const faithSimulationParam = searchParams.get('faithSimulation');
    const simulatedFaith = faithSimulationParam ? parseInt(faithSimulationParam, 10) : undefined;

    if (!username) {
      return NextResponse.json({ error: 'Missing username parameter' }, { status: 400 });
    }
    // Username goes straight into KV keys; keep it to the characters the profile
    // routes can actually own so this can't be used to probe other key spaces.
    if (!/^[a-z0-9_.-]{1,64}$/.test(username)) {
      return NextResponse.json({ error: 'Invalid username' }, { status: 400 });
    }

    let ownerEmail: string | null = null;
    let believersCount = 0;
    let products: any[] = [];
    let artifacts: any[] = [];
    let videoRate = 100;
    let audioRate = 50;
    let balance = 0;
    let withdrawable = 0;

    // PRIVACY: liquid balance and withdrawable earnings are the account's actual
    // cash position. The NetWorth modal is reachable from any public profile, so
    // these are only read for the account that owns them. Everyone else gets the
    // prestige side of the score (believers, works, rates) without the bankroll.
    const identity = await getIdentity();
    const isOwner = Boolean(identity && matchesIdentity(username, identity));

    if (process.env.KV_URL) {
      // 1. Resolve owner email
      ownerEmail = await kv.get<string>(`owner:${username}`);
      
      // 2. Fetch believers count
      believersCount = (await kv.scard(`admirers:${username}`)) || 0;

      // 3. Fetch products / artworks
      const storedProducts = await kv.get<any[]>(`user_products:${username}`);
      if (Array.isArray(storedProducts)) {
        products = storedProducts;
      }

      // 4. If owner email exists, fetch creator rates, artifacts, and wallet balances
      if (ownerEmail) {
        const [storedArtifacts, vRate, aRate, bal, withdr] = await Promise.all([
          kv.get<any[]>(`user:${ownerEmail}:artifacts`),
          kv.get<number>(`user:${ownerEmail}:rate:video`),
          kv.get<number>(`user:${ownerEmail}:rate:audio`),
          isOwner ? kv.get<number>(`balance:${ownerEmail}`) : null,
          isOwner ? kv.get<number>(`withdrawable:${ownerEmail}`) : null,
        ]);

        if (Array.isArray(storedArtifacts)) artifacts = storedArtifacts;
        if (vRate != null) videoRate = Number(vRate);
        if (aRate != null) audioRate = Number(aRate);
        if (bal != null) balance = Number(bal);
        if (withdr != null) withdrawable = Number(withdr);
      }
    } else {
      // Dev fallback
      believersCount = 12;
      products = [
        { id: 'dev_1', name: 'Master Recording: Epoch 1', price: 1500, type: 'recording' },
        { id: 'dev_2', name: 'Digital Architecture Print', price: 800, type: 'digital' },
      ];
    }

    const netWorth = calculateNetWorth({
      username,
      believersCount,
      rawProducts: products,
      rawArtifacts: artifacts,
      hourlyVideoRate: videoRate,
      hourlyAudioRate: audioRate,
      liquidBalanceInr: balance,
      withdrawableInr: withdrawable,
      // A visitor must not be able to hand the page an invented believer count to
      // inflate (or deflate) someone else's displayed net worth.
      simulatedFaithBelievers:
        isOwner && Number.isFinite(simulatedFaith) ? simulatedFaith : undefined,
    });

    const response = NextResponse.json({
      success: true,
      netWorth,
      isOwner,
    });

    // Cached briefly (15s), revalidate in background. Private fields are per
    // viewer now, so a shared cache would leak the owner's figures.
    response.headers.set(
      'Cache-Control',
      isOwner ? 'private, no-store' : 'public, s-maxage=15, stale-while-revalidate=30'
    );

    return response;
  } catch (error) {
    console.error('[API /api/user/networth] Error:', error);
    return NextResponse.json({ error: 'Failed to calculate net worth' }, { status: 500 });
  }
}
