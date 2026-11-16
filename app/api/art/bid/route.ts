import { NextRequest, NextResponse } from 'next/server';
import { currentUser, auth } from '@clerk/nextjs/server';
import Ably from 'ably';
import { placeArtBid, getArtPieceById } from '@/app/lib/art';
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
    const { pieceId, username, amount, bidderName, bidderEmail, note } = body;

    if (!pieceId || !username || !amount) {
      return NextResponse.json({ error: 'Missing pieceId, username, or bid amount' }, { status: 400 });
    }

    const effectiveEmail = (email || bidderEmail || 'fan@supertime.test').toLowerCase();
    const effectiveUsername = email ? await resolveUsername(effectiveEmail) : undefined;
    const effectiveName = bidderName || effectiveUsername || 'Believer Collector';

    const result = await placeArtBid(pieceId, username, {
      amount: Number(amount),
      bidderName: effectiveName,
      bidderEmail: effectiveEmail,
      bidderUsername: effectiveUsername || undefined,
      note,
    });

    if (!result.success) {
      return NextResponse.json({ error: result.error, piece: result.piece }, { status: 400 });
    }

    // Broadcast over Ably Realtime
    const apiKey = process.env.ABLY_API_KEY;
    if (apiKey) {
      try {
        const ably = new Ably.Rest(apiKey);
        const eventData = {
          pieceId,
          piece: result.piece,
          highestBid: result.piece.currentHighestBid,
          bidsCount: result.piece.bidsCount,
          highestBidder: result.piece.highestBidder,
          latestBid: result.piece.bids[0],
          timestamp: Date.now(),
        };

        // Publish to both piece channel and artist channel
        const pieceChannel = ably.channels.get(`art:${pieceId}`);
        await pieceChannel.publish('bid:placed', eventData);

        const artistChannel = ably.channels.get(`room:${username.toLowerCase()}:art`);
        await artistChannel.publish('bid:placed', eventData);
      } catch (ablyErr) {
        console.warn('[Ably] Could not broadcast art bid event:', ablyErr);
      }
    }

    return NextResponse.json({
      success: true,
      piece: result.piece,
      message: `Bid of ₹${Number(amount).toLocaleString()} placed successfully!`,
    });
  } catch (err: any) {
    console.error('[API Art Bid POST Error]:', err);
    return NextResponse.json({ error: err.message || 'Failed to place bid' }, { status: 500 });
  }
}
