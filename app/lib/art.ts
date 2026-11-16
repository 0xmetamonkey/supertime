import { kv } from '@vercel/kv';

export interface Bid {
  id: string;
  amount: number;
  bidderName: string;
  bidderUsername?: string;
  bidderEmail: string;
  timestamp: number;
  note?: string;
}

export interface CollectiveBacker {
  id: string;
  name: string;
  username?: string;
  email: string;
  amount: number;
  sharePercentage: number;
  timestamp: number;
  message?: string;
}

export interface ArtPiece {
  id: string;
  artistUsername: string;
  artistEmail: string;
  artistDisplayName?: string;
  title: string;
  description: string;
  mediaUrl: string;
  thumbnail?: string;
  medium: string; // e.g. "Oil on Canvas + Digital Twin", "Generative Audio-Visual", "3D Motion Sculpture"
  edition: string; // e.g. "1 of 1 Masterpiece", "Genesis Series #01"
  provenance?: string;
  createdAt: number;
  status: 'available' | 'bidding' | 'funded' | 'sold';

  // Bidding Mechanics
  isBiddable: boolean;
  reservePrice: number; // minimum starting price
  minBidIncrement: number; // e.g. ₹250
  currentHighestBid: number;
  bidsCount: number;
  highestBidder?: {
    name: string;
    username?: string;
    email?: string;
  } | null;
  bids: Bid[];
  biddingEndsAt?: number | null; // Unix epoch ms
  bidStatus: 'active' | 'accepted' | 'ended';
  winningBid?: Bid | null;

  // Collective Purchase / Syndicate Mechanics
  allowCollectiveBuy: boolean;
  collectiveTargetPrice: number; // Goal amount to purchase piece collectively
  minContribution: number; // Minimum per-backer contribution
  collectiveTotalRaised: number;
  collectiveBackersCount: number;
  collectiveStatus: 'funding' | 'funded' | 'closed';
  collectivePerks?: string;
  collectiveBackers: CollectiveBacker[];

  // Direct Buyout
  buyoutPrice?: number | null;
  unlockedAssetUrl?: string;
}

// Global in-memory fallback for local dev without KV
declare global {
  var mockArtPiecesStore: Map<string, ArtPiece[]>;
}

if (!global.mockArtPiecesStore) {
  global.mockArtPiecesStore = new Map<string, ArtPiece[]>();
}

export function getDefaultDemoArtPieces(username: string, email: string = 'artist@supertime.test'): ArtPiece[] {
  const now = Date.now();
  return [
    {
      id: `art_${username}_01`,
      artistUsername: username,
      artistEmail: email,
      artistDisplayName: username,
      title: 'Neon Resonance: Movement IV',
      description: 'An audio-reactive generative visual masterpiece created during late-night studio sessions. Encapsulates spatial audio stems and an 8K digital archival canvas.',
      mediaUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1200&auto=format&fit=crop',
      thumbnail: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=400&auto=format&fit=crop',
      medium: 'Generative Audio-Visual & 8K Digital Twin',
      edition: '1 of 1 Unique Masterpiece',
      provenance: `Signed digitally by @${username}. Recorded live on Supertime Studio.`,
      createdAt: now - 86400000 * 3,
      status: 'bidding',
      isBiddable: true,
      reservePrice: 3500,
      minBidIncrement: 500,
      currentHighestBid: 5500,
      bidsCount: 4,
      highestBidder: {
        name: 'Kabir V.',
        username: 'kabir',
        email: 'kabir@supertime.test',
      },
      bids: [
        {
          id: 'bid_101',
          amount: 3500,
          bidderName: 'Aarav Mehta',
          bidderUsername: 'aarav',
          bidderEmail: 'aarav@supertime.test',
          timestamp: now - 86400000 * 2,
          note: 'Opening bid for the genesis visual.',
        },
        {
          id: 'bid_102',
          amount: 4000,
          bidderName: 'Elena Rostova',
          bidderUsername: 'elena',
          bidderEmail: 'elena@supertime.test',
          timestamp: now - 86400000,
          note: 'Need this for the studio gallery.',
        },
        {
          id: 'bid_103',
          amount: 4500,
          bidderName: 'Tara Sen',
          bidderUsername: 'tarasen',
          bidderEmail: 'tara@supertime.test',
          timestamp: now - 43200000,
        },
        {
          id: 'bid_104',
          amount: 5500,
          bidderName: 'Kabir V.',
          bidderUsername: 'kabir',
          bidderEmail: 'kabir@supertime.test',
          timestamp: now - 7200000,
          note: 'Proud believer placing the top bid.',
        },
      ],
      biddingEndsAt: now + 86400000 * 2, // 2 days left
      bidStatus: 'active',
      winningBid: null,
      allowCollectiveBuy: true,
      collectiveTargetPrice: 8000,
      minContribution: 250,
      collectiveTotalRaised: 5250,
      collectiveBackersCount: 6,
      collectiveStatus: 'funding',
      collectivePerks: 'Co-owners receive fractional syndicate certificate, high-res FLAC master audio stems, and lifetime VIP pass to private studio sessions.',
      collectiveBackers: [
        {
          id: 'col_01',
          name: 'Rohan Sharma',
          username: 'rohans',
          email: 'rohan@supertime.test',
          amount: 1500,
          sharePercentage: 18.75,
          timestamp: now - 86400000 * 2,
          message: 'Backing the collective pool! Let us win this together.',
        },
        {
          id: 'col_02',
          name: 'Ananya Roy',
          username: 'ananya',
          email: 'ananya@supertime.test',
          amount: 1000,
          sharePercentage: 12.5,
          timestamp: now - 86400000,
          message: 'Love this piece since the live broadcast.',
        },
        {
          id: 'col_03',
          name: 'Vikram Joshi',
          username: 'vikram',
          email: 'vikram@supertime.test',
          amount: 1000,
          sharePercentage: 12.5,
          timestamp: now - 50000000,
        },
        {
          id: 'col_04',
          name: 'Maya Devi',
          username: 'maya',
          email: 'maya@supertime.test',
          amount: 750,
          sharePercentage: 9.38,
          timestamp: now - 28000000,
        },
        {
          id: 'col_05',
          name: 'Devin K.',
          username: 'devin',
          email: 'devin@supertime.test',
          amount: 500,
          sharePercentage: 6.25,
          timestamp: now - 14000000,
        },
        {
          id: 'col_06',
          name: 'Samir P.',
          username: 'samir',
          email: 'samir@supertime.test',
          amount: 500,
          sharePercentage: 6.25,
          timestamp: now - 3600000,
          message: 'Pooling in to reach the target!',
        },
      ],
      buyoutPrice: 12000,
      unlockedAssetUrl: 'https://supertime.wtf/vault/stems/neon-resonance-master.zip',
    },
    {
      id: `art_${username}_02`,
      artistUsername: username,
      artistEmail: email,
      artistDisplayName: username,
      title: 'Solitude in Chroma',
      description: 'Physical acrylic painting with NFC chip cryptographic verification and generative ambient soundtrack loop.',
      mediaUrl: 'https://images.unsplash.com/photo-1541701494587-cb58502866ab?q=80&w=1200&auto=format&fit=crop',
      thumbnail: 'https://images.unsplash.com/photo-1541701494587-cb58502866ab?q=80&w=400&auto=format&fit=crop',
      medium: 'Acrylic on Canvas (36x48") + Embedded NFC Digital Twin',
      edition: '1 of 1 Original Physical Work',
      provenance: `Verified by Supertime Proof-of-Presence on ${new Date().toLocaleDateString()}.`,
      createdAt: now - 86400000 * 5,
      status: 'bidding',
      isBiddable: true,
      reservePrice: 6000,
      minBidIncrement: 500,
      currentHighestBid: 7500,
      bidsCount: 2,
      highestBidder: {
        name: 'Arjun Nambiar',
        username: 'arjun',
        email: 'arjun@supertime.test',
      },
      bids: [
        {
          id: 'bid_201',
          amount: 6000,
          bidderName: 'Zoya Khan',
          bidderUsername: 'zoya',
          bidderEmail: 'zoya@supertime.test',
          timestamp: now - 86400000 * 3,
        },
        {
          id: 'bid_202',
          amount: 7500,
          bidderName: 'Arjun Nambiar',
          bidderUsername: 'arjun',
          bidderEmail: 'arjun@supertime.test',
          timestamp: now - 86400000,
          note: 'Will hang this in our Bangalore collective.',
        },
      ],
      biddingEndsAt: now + 86400000 * 4,
      bidStatus: 'active',
      winningBid: null,
      allowCollectiveBuy: true,
      collectiveTargetPrice: 10000,
      minContribution: 500,
      collectiveTotalRaised: 7000,
      collectiveBackersCount: 4,
      collectiveStatus: 'funding',
      collectivePerks: 'Physical custody rotating or permanent community exhibition rights + digital NFT fractional shares for all syndicate backers.',
      collectiveBackers: [
        {
          id: 'col_201',
          name: 'Meera Patel',
          username: 'meera',
          email: 'meera@supertime.test',
          amount: 3000,
          sharePercentage: 30,
          timestamp: now - 86400000 * 2,
          message: 'Syndicate lead backer.',
        },
        {
          id: 'col_202',
          name: 'Karan Singh',
          username: 'karans',
          email: 'karan@supertime.test',
          amount: 2000,
          sharePercentage: 20,
          timestamp: now - 86400000,
        },
        {
          id: 'col_203',
          name: 'Ishaan Verma',
          username: 'ishaan',
          email: 'ishaan@supertime.test',
          amount: 1000,
          sharePercentage: 10,
          timestamp: now - 36000000,
        },
        {
          id: 'col_204',
          name: 'Priya D.',
          username: 'priya',
          email: 'priya@supertime.test',
          amount: 1000,
          sharePercentage: 10,
          timestamp: now - 18000000,
        },
      ],
      buyoutPrice: 15000,
      unlockedAssetUrl: 'https://supertime.wtf/vault/art/solitude-in-chroma-highres.png',
    },
    {
      id: `art_${username}_03`,
      artistUsername: username,
      artistEmail: email,
      artistDisplayName: username,
      title: 'Whispers from the Abyss',
      description: 'Collective experimental soundscape & motion sculpture. Fully acquired and co-owned by 8 community patrons.',
      mediaUrl: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=1200&auto=format&fit=crop',
      thumbnail: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?q=80&w=400&auto=format&fit=crop',
      medium: '3D Spatial Audio & Kinetic Visual Rig',
      edition: 'Community Syndicate Edition #01',
      provenance: 'Purchased collectively by Supertime Believers on Nov 10, 2026.',
      createdAt: now - 86400000 * 8,
      status: 'funded',
      isBiddable: false,
      reservePrice: 5000,
      minBidIncrement: 500,
      currentHighestBid: 5000,
      bidsCount: 1,
      highestBidder: null,
      bids: [],
      biddingEndsAt: null,
      bidStatus: 'ended',
      winningBid: null,
      allowCollectiveBuy: true,
      collectiveTargetPrice: 6000,
      minContribution: 200,
      collectiveTotalRaised: 6000,
      collectiveBackersCount: 8,
      collectiveStatus: 'funded',
      collectivePerks: 'Unlocked for all syndicate contributors. Includes lossless stem exports and collector badge.',
      collectiveBackers: [
        {
          id: 'col_301',
          name: 'Aarav Mehta',
          username: 'aarav',
          email: 'aarav@supertime.test',
          amount: 1500,
          sharePercentage: 25,
          timestamp: now - 86400000 * 6,
        },
        {
          id: 'col_302',
          name: 'Elena Rostova',
          username: 'elena',
          email: 'elena@supertime.test',
          amount: 1500,
          sharePercentage: 25,
          timestamp: now - 86400000 * 5,
        },
        {
          id: 'col_303',
          name: 'Tara Sen',
          username: 'tarasen',
          email: 'tara@supertime.test',
          amount: 1000,
          sharePercentage: 16.67,
          timestamp: now - 86400000 * 4,
        },
        {
          id: 'col_304',
          name: 'Vikram Joshi',
          username: 'vikram',
          email: 'vikram@supertime.test',
          amount: 800,
          sharePercentage: 13.33,
          timestamp: now - 86400000 * 3,
        },
        {
          id: 'col_305',
          name: 'Devin K.',
          username: 'devin',
          email: 'devin@supertime.test',
          amount: 400,
          sharePercentage: 6.67,
          timestamp: now - 86400000 * 2,
        },
        {
          id: 'col_306',
          name: 'Rohan Sharma',
          username: 'rohans',
          email: 'rohan@supertime.test',
          amount: 300,
          sharePercentage: 5.0,
          timestamp: now - 86400000 * 2,
        },
        {
          id: 'col_307',
          name: 'Maya Devi',
          username: 'maya',
          email: 'maya@supertime.test',
          amount: 250,
          sharePercentage: 4.17,
          timestamp: now - 86400000,
        },
        {
          id: 'col_308',
          name: 'Samir P.',
          username: 'samir',
          email: 'samir@supertime.test',
          amount: 250,
          sharePercentage: 4.17,
          timestamp: now - 86400000,
        },
      ],
      buyoutPrice: 6000,
      unlockedAssetUrl: 'https://supertime.wtf/vault/whispers-abyss-full-archive.zip',
    },
  ];
}

/**
 * Fetch all art pieces for a creator.
 * If none exist in KV, populates demo pieces so the experience is immediately playable.
 */
export async function getArtPiecesForArtist(usernameRaw: string): Promise<ArtPiece[]> {
  const username = usernameRaw.toLowerCase().trim();

  if (process.env.KV_URL) {
    try {
      const stored = await kv.get<ArtPiece[]>(`artist:${username}:art_pieces`);
      if (stored && Array.isArray(stored) && stored.length > 0) {
        return stored;
      }
      // Auto-seed initial art pieces into KV for seamless first-load demo
      const demo = getDefaultDemoArtPieces(username);
      await kv.set(`artist:${username}:art_pieces`, demo);
      return demo;
    } catch (err) {
      console.error('[Art Lib] KV read error, falling back to mock:', err);
    }
  }

  // Local dev / in-memory store
  let pieces = global.mockArtPiecesStore.get(username);
  if (!pieces || pieces.length === 0) {
    pieces = getDefaultDemoArtPieces(username);
    global.mockArtPiecesStore.set(username, pieces);
  }
  return pieces;
}

/**
 * Fetch a single art piece by ID across an artist's portfolio
 */
export async function getArtPieceById(pieceId: string, usernameHint?: string): Promise<ArtPiece | null> {
  if (usernameHint) {
    const pieces = await getArtPiecesForArtist(usernameHint);
    const found = pieces.find((p) => p.id === pieceId);
    if (found) return found;
  }

  if (process.env.KV_URL) {
    try {
      // Direct lookup key if available
      const piece = await kv.get<ArtPiece>(`art_piece:${pieceId}`);
      if (piece) return piece;
    } catch (err) {
      console.error('[Art Lib] Direct piece KV lookup failed:', err);
    }
  }

  // Scan memory stores
  for (const list of global.mockArtPiecesStore.values()) {
    const found = list.find((p) => p.id === pieceId);
    if (found) return found;
  }

  return null;
}

/**
 * Persist an art piece update
 */
export async function saveArtPiece(piece: ArtPiece): Promise<void> {
  const username = piece.artistUsername.toLowerCase().trim();

  if (process.env.KV_URL) {
    try {
      await kv.set(`art_piece:${piece.id}`, piece);
      const allPieces = await getArtPiecesForArtist(username);
      const index = allPieces.findIndex((p) => p.id === piece.id);
      if (index >= 0) {
        allPieces[index] = piece;
      } else {
        allPieces.unshift(piece);
      }
      await kv.set(`artist:${username}:art_pieces`, allPieces);
      return;
    } catch (err) {
      console.error('[Art Lib] Failed to persist art piece in KV:', err);
    }
  }

  // In-memory update
  const list = global.mockArtPiecesStore.get(username) || [];
  const idx = list.findIndex((p) => p.id === piece.id);
  if (idx >= 0) {
    list[idx] = piece;
  } else {
    list.unshift(piece);
  }
  global.mockArtPiecesStore.set(username, list);
}

/**
 * Place a bid on an art piece
 */
export async function placeArtBid(
  pieceId: string,
  username: string,
  bidData: {
    amount: number;
    bidderName: string;
    bidderEmail: string;
    bidderUsername?: string;
    note?: string;
  }
): Promise<{ success: boolean; piece: ArtPiece; error?: string }> {
  const pieces = await getArtPiecesForArtist(username);
  const piece = pieces.find((p) => p.id === pieceId);

  if (!piece) {
    return { success: false, piece: null as any, error: 'Art piece not found' };
  }

  if (!piece.isBiddable || piece.bidStatus !== 'active') {
    return { success: false, piece, error: 'Bidding is not open on this piece' };
  }

  if (piece.biddingEndsAt && Date.now() > piece.biddingEndsAt) {
    piece.bidStatus = 'ended';
    await saveArtPiece(piece);
    return { success: false, piece, error: 'Auction has already concluded' };
  }

  const minRequiredBid = Math.max(
    piece.reservePrice,
    (piece.currentHighestBid || 0) + (piece.minBidIncrement || 100)
  );

  if (bidData.amount < minRequiredBid) {
    return {
      success: false,
      piece,
      error: `Minimum bid required is ₹${minRequiredBid.toLocaleString()} (current highest: ₹${(
        piece.currentHighestBid || 0
      ).toLocaleString()} + increment: ₹${(piece.minBidIncrement || 100).toLocaleString()})`,
    };
  }

  const newBid: Bid = {
    id: `bid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    amount: bidData.amount,
    bidderName: bidData.bidderName || 'Anonymous Collector',
    bidderEmail: bidData.bidderEmail,
    bidderUsername: bidData.bidderUsername,
    timestamp: Date.now(),
    note: bidData.note,
  };

  piece.bids = [newBid, ...(piece.bids || [])];
  piece.currentHighestBid = bidData.amount;
  piece.bidsCount = piece.bids.length;
  piece.highestBidder = {
    name: newBid.bidderName,
    username: newBid.bidderUsername,
    email: newBid.bidderEmail,
  };

  await saveArtPiece(piece);

  return { success: true, piece };
}

/**
 * Contribute to a Collective Syndicate Purchase
 */
export async function contributeToCollectiveSyndicate(
  pieceId: string,
  username: string,
  contributionData: {
    amount: number;
    backerName: string;
    backerEmail: string;
    backerUsername?: string;
    message?: string;
  }
): Promise<{ success: boolean; piece: ArtPiece; isFundedNow: boolean; error?: string }> {
  const pieces = await getArtPiecesForArtist(username);
  const piece = pieces.find((p) => p.id === pieceId);

  if (!piece) {
    return { success: false, piece: null as any, isFundedNow: false, error: 'Art piece not found' };
  }

  if (!piece.allowCollectiveBuy) {
    return { success: false, piece, isFundedNow: false, error: 'Artist has not enabled collective purchase for this piece' };
  }

  if (piece.collectiveStatus === 'funded' || piece.status === 'funded') {
    return { success: false, piece, isFundedNow: false, error: 'Collective pool has already reached 100% capacity!' };
  }

  const minContribution = piece.minContribution || 100;
  if (contributionData.amount < minContribution) {
    return {
      success: false,
      piece,
      isFundedNow: false,
      error: `Minimum contribution is ₹${minContribution.toLocaleString()}`,
    };
  }

  const remaining = Math.max(0, piece.collectiveTargetPrice - piece.collectiveTotalRaised);
  const contributionAmount = Math.min(contributionData.amount, remaining > 0 ? remaining : contributionData.amount);

  const initialShare = Number(((contributionAmount / piece.collectiveTargetPrice) * 100).toFixed(2));

  const newBacker: CollectiveBacker = {
    id: `backer_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: contributionData.backerName || 'Believer Patron',
    username: contributionData.backerUsername,
    email: contributionData.backerEmail,
    amount: contributionAmount,
    sharePercentage: initialShare,
    timestamp: Date.now(),
    message: contributionData.message,
  };

  piece.collectiveBackers = [...(piece.collectiveBackers || []), newBacker];
  piece.collectiveTotalRaised = (piece.collectiveTotalRaised || 0) + contributionAmount;
  piece.collectiveBackersCount = piece.collectiveBackers.length;

  // Re-normalize all backers' share percentages accurately
  piece.collectiveBackers = piece.collectiveBackers.map((b) => ({
    ...b,
    sharePercentage: Number(((b.amount / piece.collectiveTargetPrice) * 100).toFixed(2)),
  }));

  let isFundedNow = false;
  if (piece.collectiveTotalRaised >= piece.collectiveTargetPrice) {
    piece.collectiveStatus = 'funded';
    piece.status = 'funded';
    isFundedNow = true;
  }

  await saveArtPiece(piece);

  return { success: true, piece, isFundedNow };
}

/**
 * Artist accepts the current highest bid to close the auction
 */
export async function acceptArtBid(
  pieceId: string,
  username: string,
  artistEmail: string
): Promise<{ success: boolean; piece: ArtPiece; error?: string }> {
  const pieces = await getArtPiecesForArtist(username);
  const piece = pieces.find((p) => p.id === pieceId);

  if (!piece) {
    return { success: false, piece: null as any, error: 'Art piece not found' };
  }

  if (piece.artistEmail.toLowerCase() !== artistEmail.toLowerCase()) {
    return { success: false, piece, error: 'Unauthorized: only the creating artist can accept bids' };
  }

  if (!piece.highestBidder || !piece.currentHighestBid) {
    return { success: false, piece, error: 'No active bids to accept' };
  }

  const topBid = piece.bids[0];
  piece.bidStatus = 'accepted';
  piece.status = 'sold';
  piece.winningBid = topBid;

  await saveArtPiece(piece);
  return { success: true, piece };
}
