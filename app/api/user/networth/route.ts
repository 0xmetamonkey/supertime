import { NextRequest, NextResponse } from 'next/server';
import { kv } from '@vercel/kv';
import { calculateNetWorth } from '@/app/lib/networth';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const username = searchParams.get('username')?.toLowerCase();
    const faithSimulationParam = searchParams.get('faithSimulation');
    const simulatedFaith = faithSimulationParam ? parseInt(faithSimulationParam, 10) : undefined;

    if (!username) {
      return NextResponse.json({ error: 'Missing username parameter' }, { status: 400 });
    }

    let ownerEmail: string | null = null;
    let believersCount = 0;
    let products: any[] = [];
    let artifacts: any[] = [];
    let videoRate = 100;
    let audioRate = 50;
    let balance = 0;
    let withdrawable = 0;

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
          kv.get<number>(`balance:${ownerEmail}`),
          kv.get<number>(`withdrawable:${ownerEmail}`),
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
      simulatedFaithBelievers: Number.isFinite(simulatedFaith) ? simulatedFaith : undefined,
    });

    const response = NextResponse.json({
      success: true,
      netWorth,
    });

    // Cache briefly (15s), revalidate in background
    response.headers.set('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=30');

    return response;
  } catch (error: any) {
    console.error('[API /api/user/networth] Error:', error);
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}
