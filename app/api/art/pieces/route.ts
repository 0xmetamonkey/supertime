import { NextRequest, NextResponse } from 'next/server';
import { currentUser, auth } from '@clerk/nextjs/server';
import { resolveUsername } from '@/app/actions';
import {
  getArtPiecesForArtist,
  getArtPieceById,
  saveArtPiece,
  getDefaultDemoArtPieces,
  ArtPiece,
} from '@/app/lib/art';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const username = searchParams.get('username');
  const pieceId = searchParams.get('pieceId');

  try {
    if (pieceId) {
      const piece = await getArtPieceById(pieceId, username || undefined);
      if (!piece) {
        return NextResponse.json({ error: 'Art piece not found' }, { status: 404 });
      }
      return NextResponse.json({ piece });
    }

    if (username) {
      const pieces = await getArtPiecesForArtist(username);
      return NextResponse.json({ pieces });
    }

    // If neither is provided, check current logged-in creator
    const { sessionClaims } = await auth();
    let email = (sessionClaims as any)?.email;
    if (!email) {
      const user = await currentUser();
      email = user?.emailAddresses?.[0]?.emailAddress;
    }

    if (email) {
      const resolved = await resolveUsername(email.toLowerCase());
      if (resolved) {
        const pieces = await getArtPiecesForArtist(resolved);
        return NextResponse.json({ pieces, username: resolved });
      }
    }

    return NextResponse.json({ error: 'Username or pieceId required' }, { status: 400 });
  } catch (err: any) {
    console.error('[API Art Pieces GET Error]:', err);
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { sessionClaims } = await auth();
  let email = (sessionClaims as any)?.email;
  if (!email) {
    const user = await currentUser();
    email = user?.emailAddresses?.[0]?.emailAddress;
  }

  if (!email) {
    // In dev / test mode allow fallback
    email = 'artist@supertime.test';
  }

  const normalizedEmail = email.toLowerCase();
  const resolved = await resolveUsername(normalizedEmail);
  const body = await req.json();

  const { action, piece, username: targetUsername } = body;
  const username = (resolved || targetUsername || 'artist').toLowerCase();

  try {
    // Action: Seed / Reset default art pieces
    if (action === 'seed') {
      const defaultPieces = getDefaultDemoArtPieces(username, normalizedEmail);
      for (const p of defaultPieces) {
        await saveArtPiece(p);
      }
      return NextResponse.json({ success: true, pieces: defaultPieces });
    }

    // Action: Create or Update an art piece
    if (!piece || !piece.title) {
      return NextResponse.json({ error: 'Art piece details required' }, { status: 400 });
    }

    const newPiece: ArtPiece = {
      id: piece.id || `art_${username}_${Date.now()}`,
      artistUsername: username,
      artistEmail: normalizedEmail,
      artistDisplayName: piece.artistDisplayName || username,
      title: piece.title,
      description: piece.description || '',
      mediaUrl: piece.mediaUrl || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1200&auto=format&fit=crop',
      thumbnail: piece.thumbnail || piece.mediaUrl,
      medium: piece.medium || 'Digital Mixed Media',
      edition: piece.edition || '1 of 1 Masterpiece',
      provenance: piece.provenance || `Created and signed digitally by @${username}`,
      createdAt: piece.createdAt || Date.now(),
      status: piece.status || 'available',

      isBiddable: piece.isBiddable !== undefined ? !!piece.isBiddable : true,
      reservePrice: Number(piece.reservePrice) || 1000,
      minBidIncrement: Number(piece.minBidIncrement) || 200,
      currentHighestBid: Number(piece.currentHighestBid) || Number(piece.reservePrice) || 1000,
      bidsCount: piece.bids ? piece.bids.length : 0,
      highestBidder: piece.highestBidder || null,
      bids: piece.bids || [],
      biddingEndsAt: piece.biddingEndsAt || null,
      bidStatus: piece.bidStatus || 'active',
      winningBid: piece.winningBid || null,

      allowCollectiveBuy: piece.allowCollectiveBuy !== undefined ? !!piece.allowCollectiveBuy : true,
      collectiveTargetPrice: Number(piece.collectiveTargetPrice) || 5000,
      minContribution: Number(piece.minContribution) || 250,
      collectiveTotalRaised: Number(piece.collectiveTotalRaised) || 0,
      collectiveBackersCount: piece.collectiveBackers ? piece.collectiveBackers.length : 0,
      collectiveStatus: piece.collectiveStatus || 'funding',
      collectivePerks: piece.collectivePerks || 'Fractional syndicate co-ownership and exclusive archive access.',
      collectiveBackers: piece.collectiveBackers || [],

      buyoutPrice: piece.buyoutPrice ? Number(piece.buyoutPrice) : null,
      unlockedAssetUrl: piece.unlockedAssetUrl || '',
    };

    await saveArtPiece(newPiece);
    return NextResponse.json({ success: true, piece: newPiece });
  } catch (err: any) {
    console.error('[API Art Pieces POST Error]:', err);
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 });
  }
}
