import { NextRequest, NextResponse } from 'next/server';
import { currentUser, auth } from '@clerk/nextjs/server';
import { kv } from '@vercel/kv';
import Ably from 'ably';
import { contributeToCollectiveSyndicate, getArtPieceById } from '@/app/lib/art';
import { resolveUsername } from '@/app/actions';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const { sessionClaims } = await auth();
    let email = (sessionClaims as any)?.email;
    if (!email) {
      const user = await currentUser();
      email = user?.emailAddresses?.[0]?.emailAddress;
    }

    const body = await req.json();
    const { pieceId, username, amount, backerName, backerEmail, message } = body;

    if (!pieceId || !username || !amount) {
      return NextResponse.json({ error: 'Missing pieceId, username, or contribution amount' }, { status: 400 });
    }

    const effectiveEmail = (email || backerEmail || 'believer@supertime.test').toLowerCase();
    const effectiveUsername = email ? await resolveUsername(effectiveEmail) : undefined;
    const effectiveName = backerName || effectiveUsername || 'Syndicate Believer';

    const result = await contributeToCollectiveSyndicate(pieceId, username, {
      amount: Number(amount),
      backerName: effectiveName,
      backerEmail: effectiveEmail,
      backerUsername: effectiveUsername || undefined,
      message,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error, piece: result.piece }, { status: 400 });
    }

    // If fully funded, credit the artist's withdrawable balance in KV / mock
    if (result.isFundedNow && result.piece.artistEmail) {
      const artistEmail = result.piece.artistEmail.toLowerCase();
      const totalAmount = result.piece.collectiveTotalRaised;
      if (process.env.KV_URL) {
        try {
          const currentWithdrawable = (await kv.get<number>(`withdrawable:${artistEmail}`)) || 0;
          await kv.set(`withdrawable:${artistEmail}`, currentWithdrawable + totalAmount);
        } catch (kvErr) {
          console.error('[Collective Buy] KV wallet update failed:', kvErr);
        }
      } else if (global.mockWalletStore) {
        const cur = global.mockWalletStore.get(artistEmail) || 0;
        global.mockWalletStore.set(artistEmail, cur + totalAmount);
      }
    }

    // Broadcast over Ably Realtime
    const apiKey = process.env.ABLY_API_KEY;
    if (apiKey) {
      try {
        const ably = new Ably.Rest(apiKey);
        const eventData = {
          pieceId,
          piece: result.piece,
          totalRaised: result.piece.collectiveTotalRaised,
          targetPrice: result.piece.collectiveTargetPrice,
          progressPercentage: Number(
            ((result.piece.collectiveTotalRaised / result.piece.collectiveTargetPrice) * 100).toFixed(1)
          ),
          backersCount: result.piece.collectiveBackersCount,
          latestBacker: result.piece.collectiveBackers[result.piece.collectiveBackers.length - 1],
          isFunded: result.isFundedNow,
          timestamp: Date.now(),
        };

        const pieceChannel = ably.channels.get(`art:${pieceId}`);
        await pieceChannel.publish('collective:contributed', eventData);

        const artistChannel = ably.channels.get(`room:${username.toLowerCase()}:art`);
        await artistChannel.publish('collective:contributed', eventData);

        if (result.isFundedNow) {
          await pieceChannel.publish('collective:funded', eventData);
          await artistChannel.publish('collective:funded', eventData);
        }
      } catch (ablyErr) {
        console.warn('[Ably] Could not broadcast collective buy event:', ablyErr);
      }
    }

    return NextResponse.json({
      success: true,
      piece: result.piece,
      isFundedNow: result.isFundedNow,
      message: result.isFundedNow
        ? `🎉 Syndicate Goal Reached! The art piece is now 100% collectively owned!`
        : `Added ₹${Number(amount).toLocaleString()} to the collective syndicate pool!`,
    });
  } catch (err: any) {
    console.error('[API Art Collective Buy POST Error]:', err);
    return NextResponse.json({ error: err.message || 'Failed to contribute to collective pool' }, { status: 500 });
  }
}
