import { NextRequest, NextResponse } from 'next/server';
import { currentUser, auth } from '@clerk/nextjs/server';
import { kv } from '@vercel/kv';
import Ably from 'ably';
import { acceptArtBid, getArtPieceById } from '@/app/lib/art';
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
    const { pieceId, username } = body;

    if (!pieceId || !username) {
      return NextResponse.json({ error: 'Missing pieceId or username' }, { status: 400 });
    }

    const effectiveEmail = (email || 'artist@supertime.test').toLowerCase();

    const result = await acceptArtBid(pieceId, username, effectiveEmail);

    if (!result.success) {
      return NextResponse.json({ error: result.error, piece: result.piece }, { status: 400 });
    }

    // Credit artist's wallet
    if (result.piece.winningBid && result.piece.artistEmail) {
      const amount = result.piece.winningBid.amount;
      const artistEmail = result.piece.artistEmail.toLowerCase();
      if (process.env.KV_URL) {
        try {
          const currentWithdrawable = (await kv.get<number>(`withdrawable:${artistEmail}`)) || 0;
          await kv.set(`withdrawable:${artistEmail}`, currentWithdrawable + amount);
        } catch (kvErr) {
          console.error('[Accept Bid] KV wallet update failed:', kvErr);
        }
      } else if (global.mockWalletStore) {
        const cur = global.mockWalletStore.get(artistEmail) || 0;
        global.mockWalletStore.set(artistEmail, cur + amount);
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
          winningBid: result.piece.winningBid,
          status: 'sold',
          timestamp: Date.now(),
        };

        const pieceChannel = ably.channels.get(`art:${pieceId}`);
        await pieceChannel.publish('bid:accepted', eventData);

        const artistChannel = ably.channels.get(`room:${username.toLowerCase()}:art`);
        await artistChannel.publish('bid:accepted', eventData);
      } catch (ablyErr) {
        console.warn('[Ably] Could not broadcast bid accepted event:', ablyErr);
      }
    }

    return NextResponse.json({
      success: true,
      piece: result.piece,
      message: `Winning bid of ₹${result.piece.winningBid?.amount.toLocaleString()} accepted! Art piece marked as sold.`,
    });
  } catch (err: any) {
    console.error('[API Art Accept Bid POST Error]:', err);
    return NextResponse.json({ error: err.message || 'Failed to accept bid' }, { status: 500 });
  }
}
