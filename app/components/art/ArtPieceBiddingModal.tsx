'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Gavel,
  Users,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Clock,
  ArrowRight,
  TrendingUp,
  Heart,
  Download,
  AlertCircle,
  Loader2,
  Check,
  Share2,
} from 'lucide-react';
import { ArtPiece, Bid, CollectiveBacker } from '@/app/lib/art';
import { useAbly } from '@/app/lib/ably';

interface ArtPieceBiddingModalProps {
  piece: ArtPiece | null;
  onClose: () => void;
  onPieceUpdate?: (updated: ArtPiece) => void;
  currentViewer?: {
    email?: string | null;
    username?: string | null;
    isLoggedIn?: boolean;
  };
  isArtistOwner?: boolean;
}

export default function ArtPieceBiddingModal({
  piece: initialPiece,
  onClose,
  onPieceUpdate,
  currentViewer,
  isArtistOwner,
}: ArtPieceBiddingModalProps) {
  const [piece, setPiece] = useState<ArtPiece | null>(initialPiece);
  const [activeTab, setActiveTab] = useState<'bid' | 'collective'>('bid');

  // Solo Bidding State
  const [bidAmount, setBidAmount] = useState<number>(0);
  const [bidderName, setBidderName] = useState<string>('');
  const [bidNote, setBidNote] = useState<string>('');
  const [isSubmittingBid, setIsSubmittingBid] = useState(false);
  const [bidSuccessMsg, setBidSuccessMsg] = useState<string | null>(null);
  const [bidErrorMsg, setBidErrorMsg] = useState<string | null>(null);

  // Collective Syndicate State
  const [collectiveAmount, setCollectiveAmount] = useState<number>(0);
  const [backerName, setBackerName] = useState<string>('');
  const [backerMessage, setBackerMessage] = useState<string>('');
  const [isSubmittingCollective, setIsSubmittingCollective] = useState(false);
  const [collectiveSuccessMsg, setCollectiveSuccessMsg] = useState<string | null>(null);
  const [collectiveErrorMsg, setCollectiveErrorMsg] = useState<string | null>(null);

  // Artist Action State
  const [isAcceptingBid, setIsAcceptingBid] = useState(false);

  // Ably Realtime integration
  const { subscribe } = useAbly();

  useEffect(() => {
    setPiece(initialPiece);
    if (initialPiece) {
      const minBid = Math.max(
        initialPiece.reservePrice,
        (initialPiece.currentHighestBid || 0) + (initialPiece.minBidIncrement || 100)
      );
      setBidAmount(minBid);
      setCollectiveAmount(initialPiece.minContribution || 250);
      if (initialPiece.allowCollectiveBuy && !initialPiece.isBiddable) {
        setActiveTab('collective');
      } else {
        setActiveTab('bid');
      }
    }
  }, [initialPiece]);

  // Realtime subscription to piece updates
  useEffect(() => {
    if (!piece?.id) return;

    const channelName = `art:${piece.id}`;
    const unsubscribe = subscribe(channelName, (message) => {
      const { name, data } = message;
      if (data?.piece) {
        setPiece(data.piece);
        if (onPieceUpdate) onPieceUpdate(data.piece);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [piece?.id, subscribe, onPieceUpdate]);

  if (!piece) return null;

  const isSold = piece.status === 'sold' || piece.bidStatus === 'accepted';
  const isFunded = piece.collectiveStatus === 'funded' || piece.status === 'funded';
  const minRequiredBid = Math.max(
    piece.reservePrice,
    (piece.currentHighestBid || 0) + (piece.minBidIncrement || 100)
  );

  const collectivePercent = Math.min(
    100,
    Math.round(((piece.collectiveTotalRaised || 0) / (piece.collectiveTargetPrice || 1)) * 100)
  );

  // Estimated share of collective ownership based on typed contribution
  const estimatedShare = piece.collectiveTargetPrice
    ? ((collectiveAmount / piece.collectiveTargetPrice) * 100).toFixed(2)
    : '0';

  const handlePlaceBid = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingBid(true);
    setBidErrorMsg(null);
    setBidSuccessMsg(null);

    try {
      const res = await fetch('/api/art/bid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pieceId: piece.id,
          username: piece.artistUsername,
          amount: Number(bidAmount),
          bidderName: bidderName.trim() || currentViewer?.username || 'Collector',
          bidderEmail: currentViewer?.email,
          note: bidNote.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to place bid');
      }

      setPiece(data.piece);
      if (onPieceUpdate) onPieceUpdate(data.piece);
      setBidSuccessMsg(data.message || 'Bid submitted successfully!');
      setBidNote('');
      // Update next min bid
      const nextMin = (data.piece.currentHighestBid || 0) + (data.piece.minBidIncrement || 100);
      setBidAmount(nextMin);
    } catch (err: any) {
      setBidErrorMsg(err.message || 'Failed to place bid');
    } finally {
      setIsSubmittingBid(false);
    }
  };

  const handleContributeCollective = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingCollective(true);
    setCollectiveErrorMsg(null);
    setCollectiveSuccessMsg(null);

    try {
      const res = await fetch('/api/art/collective-buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pieceId: piece.id,
          username: piece.artistUsername,
          amount: Number(collectiveAmount),
          backerName: backerName.trim() || currentViewer?.username || 'Syndicate Backer',
          backerEmail: currentViewer?.email,
          message: backerMessage.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to contribute to collective pool');
      }

      setPiece(data.piece);
      if (onPieceUpdate) onPieceUpdate(data.piece);
      setCollectiveSuccessMsg(data.message || 'Contribution registered!');
      setBackerMessage('');
    } catch (err: any) {
      setCollectiveErrorMsg(err.message || 'Failed to contribute');
    } finally {
      setIsSubmittingCollective(false);
    }
  };

  const handleAcceptBid = async () => {
    if (!confirm('Accept this bid and conclude the auction for this art piece?')) return;
    setIsAcceptingBid(true);

    try {
      const res = await fetch('/api/art/accept-bid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pieceId: piece.id,
          username: piece.artistUsername,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to accept bid');
      }

      setPiece(data.piece);
      if (onPieceUpdate) onPieceUpdate(data.piece);
      alert('Winning bid accepted! The piece has been marked as sold.');
    } catch (err: any) {
      alert(err.message || 'Failed to accept bid');
    } finally {
      setIsAcceptingBid(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="relative w-full max-w-4xl bg-surface border border-border rounded-3xl overflow-hidden shadow-2xl my-auto flex flex-col md:flex-row max-h-[92vh]"
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-30 p-2 rounded-full bg-background/80 hover:bg-background border border-border text-foreground transition-all shadow-sm"
        >
          <X className="w-5 h-5" />
        </button>

        {/* LEFT PANEL: High-Res Artwork & Provenance */}
        <div className="w-full md:w-1/2 bg-black/40 flex flex-col border-b md:border-b-0 md:border-r border-border overflow-y-auto scrollbar-thin">
          <div className="relative aspect-square w-full bg-black/60 flex items-center justify-center overflow-hidden">
            <img
              src={piece.mediaUrl}
              alt={piece.title}
              className="w-full h-full object-cover select-none"
            />
            {/* Watermark / Provenance tag */}
            <div className="absolute bottom-3 left-3 bg-black/70 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10 flex items-center gap-1.5 text-white text-[11px] font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>{piece.edition || '1 of 1 Edition'}</span>
            </div>
          </div>

          {/* Details & Provenance description */}
          <div className="p-5 space-y-4">
            <div>
              <span className="text-[11px] font-semibold tracking-wider uppercase text-muted">
                {piece.medium}
              </span>
              <h2 className="text-xl font-bold text-foreground mt-0.5">{piece.title}</h2>
              <p className="text-xs text-muted mt-2 leading-relaxed">{piece.description}</p>
            </div>

            <div className="bg-foreground/5 p-3.5 rounded-2xl border border-border text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-muted">Artist:</span>
                <span className="font-bold text-foreground">@{piece.artistUsername}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Created:</span>
                <span className="font-medium text-foreground">
                  {new Date(piece.createdAt).toLocaleDateString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Provenance:</span>
                <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 truncate max-w-[200px]">
                  Verified on Supertime
                </span>
              </div>
            </div>

            {/* Unlocked Deliverables if Funded / Won */}
            {(isFunded || isSold) && piece.unlockedAssetUrl && (
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Unlocked Co-Owner Vault
                  </h4>
                  <p className="text-[11px] text-muted mt-0.5">High-resolution stems and authenticity certificate.</p>
                </div>
                <a
                  href={piece.unlockedAssetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold text-[11px] flex items-center gap-1 shadow-xs hover:bg-emerald-700 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> Access Vault
                </a>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL: Bidding & Collective Syndicate Tab Experience */}
        <div className="w-full md:w-1/2 flex flex-col justify-between overflow-y-auto scrollbar-thin p-5 sm:p-6 bg-surface">
          <div>
            {/* Mode Switcher Tabs */}
            <div className="flex bg-foreground/5 p-1 rounded-2xl border border-border mb-5">
              {piece.isBiddable && (
                <button
                  type="button"
                  onClick={() => setActiveTab('bid')}
                  className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    activeTab === 'bid'
                      ? 'bg-foreground text-background shadow-xs'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  <Gavel className="w-3.5 h-3.5" />
                  <span>Solo Auction</span>
                </button>
              )}

              {piece.allowCollectiveBuy && (
                <button
                  type="button"
                  onClick={() => setActiveTab('collective')}
                  className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                    activeTab === 'collective'
                      ? 'bg-foreground text-background shadow-xs'
                      : 'text-muted hover:text-foreground'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 text-amber-400" />
                  <span>Collective Syndicate</span>
                </button>
              )}
            </div>

            {/* TAB 1: SOLO BIDDING */}
            {activeTab === 'bid' && piece.isBiddable && (
              <div className="space-y-4">
                {/* Highest Bid Stat Box */}
                <div className="bg-foreground/5 p-4 rounded-2xl border border-border">
                  <div className="flex items-center justify-between text-xs text-muted mb-1">
                    <span>{isSold ? 'Winning Bid' : 'Current Highest Bid'}</span>
                    <span>Starting Reserve: ₹{piece.reservePrice.toLocaleString()}</span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-2xl font-black text-foreground">
                      ₹{(piece.currentHighestBid || piece.reservePrice).toLocaleString()}
                    </span>
                    <span className="text-xs text-muted">
                      {piece.bidsCount || 0} {piece.bidsCount === 1 ? 'bid' : 'bids'} placed
                    </span>
                  </div>
                  {piece.highestBidder && (
                    <div className="mt-2 pt-2 border-t border-border flex items-center justify-between text-xs">
                      <span className="text-muted">Top Bidder:</span>
                      <span className="font-semibold text-foreground">
                        {piece.highestBidder.name}{' '}
                        {piece.highestBidder.username ? `(@${piece.highestBidder.username})` : ''}
                      </span>
                    </div>
                  )}
                </div>

                {/* Artist Accept Bid Button (if creator is viewing) */}
                {isArtistOwner && !isSold && piece.bidsCount > 0 && (
                  <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-xs text-foreground">Conclude & Accept Bid</h4>
                      <p className="text-[11px] text-muted">Accept the highest bid and award this piece.</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAcceptBid}
                      disabled={isAcceptingBid}
                      className="px-3.5 py-2 rounded-xl bg-amber-500 text-black font-bold text-xs hover:bg-amber-400 transition-colors disabled:opacity-50"
                    >
                      {isAcceptingBid ? 'Accepting...' : 'Accept Top Bid'}
                    </button>
                  </div>
                )}

                {/* Place Bid Form */}
                {!isSold ? (
                  <form onSubmit={handlePlaceBid} className="space-y-3 pt-1">
                    {/* Quick Increment Buttons */}
                    <div>
                      <label className="block text-[11px] font-semibold text-muted mb-1.5 uppercase tracking-wide">
                        Quick Increments
                      </label>
                      <div className="grid grid-cols-4 gap-2">
                        {[piece.minBidIncrement || 250, 500, 1000, 2500].map((incr) => {
                          const target = (piece.currentHighestBid || piece.reservePrice) + incr;
                          return (
                            <button
                              type="button"
                              key={incr}
                              onClick={() => setBidAmount(target)}
                              className={`py-1.5 px-2 rounded-xl text-xs font-bold border transition-colors ${
                                bidAmount === target
                                  ? 'bg-foreground text-background border-foreground'
                                  : 'bg-background hover:bg-foreground/5 border-border text-foreground'
                              }`}
                            >
                              +₹{incr}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Custom Bid Input */}
                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1">
                        Your Bid Amount (₹)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted font-bold text-sm">
                          ₹
                        </span>
                        <input
                          type="number"
                          value={bidAmount || ''}
                          min={minRequiredBid}
                          step={piece.minBidIncrement || 50}
                          onChange={(e) => setBidAmount(Number(e.target.value))}
                          placeholder={`Min ₹${minRequiredBid}`}
                          className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-background border border-border text-foreground font-bold text-sm focus:outline-none focus:ring-1 focus:ring-foreground"
                          required
                        />
                      </div>
                      <p className="text-[10px] text-muted mt-1">
                        Minimum bid required: ₹{minRequiredBid.toLocaleString()}
                      </p>
                    </div>

                    {/* Bidder Name (for guest or display) */}
                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1">
                        Collector Name
                      </label>
                      <input
                        type="text"
                        value={bidderName}
                        onChange={(e) => setBidderName(e.target.value)}
                        placeholder={currentViewer?.username ? `@${currentViewer.username}` : 'Your name or handle'}
                        className="w-full px-3.5 py-2 rounded-xl bg-background border border-border text-foreground text-xs focus:outline-none focus:ring-1 focus:ring-foreground"
                      />
                    </div>

                    {/* Note / Message */}
                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1">
                        Message to Artist (Optional)
                      </label>
                      <input
                        type="text"
                        value={bidNote}
                        onChange={(e) => setBidNote(e.target.value)}
                        placeholder="e.g. Love this piece from your livestream!"
                        className="w-full px-3.5 py-2 rounded-xl bg-background border border-border text-foreground text-xs focus:outline-none focus:ring-1 focus:ring-foreground"
                      />
                    </div>

                    {bidErrorMsg && (
                      <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500 flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{bidErrorMsg}</span>
                      </div>
                    )}

                    {bidSuccessMsg && (
                      <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{bidSuccessMsg}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmittingBid || bidAmount < minRequiredBid}
                      className="w-full py-3 rounded-xl bg-foreground text-background font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-40 flex items-center justify-center gap-2 shadow-sm"
                    >
                      {isSubmittingBid ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" /> Submitting Bid...
                        </>
                      ) : (
                        <>
                          <Gavel className="w-4 h-4" /> Place Bid of ₹{bidAmount.toLocaleString()}
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-center space-y-1">
                    <p className="font-bold text-foreground text-sm">Auction Concluded</p>
                    <p className="text-xs text-muted">
                      This piece was acquired by{' '}
                      <span className="font-bold text-foreground">
                        {piece.winningBid?.bidderName || piece.highestBidder?.name || 'Collector'}
                      </span>{' '}
                      for ₹{(piece.winningBid?.amount || piece.currentHighestBid).toLocaleString()}.
                    </p>
                  </div>
                )}

                {/* Bid History Stream */}
                <div className="pt-3 border-t border-border space-y-2">
                  <h4 className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center justify-between">
                    <span>Live Bid History</span>
                    <span className="text-[10px] text-muted font-normal">Real-time sync</span>
                  </h4>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto scrollbar-thin pr-1">
                    {piece.bids && piece.bids.length > 0 ? (
                      piece.bids.map((b) => (
                        <div
                          key={b.id}
                          className="p-2.5 rounded-xl bg-background border border-border flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-semibold text-foreground">{b.bidderName}</span>
                            {b.note && <p className="text-[10px] text-muted line-clamp-1">"{b.note}"</p>}
                          </div>
                          <div className="text-right">
                            <span className="font-bold text-foreground">₹{b.amount.toLocaleString()}</span>
                            <span className="block text-[9px] text-muted">
                              {new Date(b.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-muted text-center py-4">No bids placed yet. Be the first!</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: COLLECTIVE SYNDICATE BUY */}
            {activeTab === 'collective' && piece.allowCollectiveBuy && (
              <div className="space-y-4">
                {/* Syndicate Overview Banner */}
                <div className="bg-foreground/5 p-4 rounded-2xl border border-border space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-foreground flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-amber-500" />
                      Collective Syndicate Pool
                    </span>
                    <span className="font-bold px-2 py-0.5 rounded-full text-[10px] bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                      {isFunded ? 'Goal Achieved' : `${collectivePercent}% Funded`}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1">
                    <div className="w-full bg-border rounded-full h-2.5 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-500 ${
                          isFunded ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                        style={{ width: `${collectivePercent}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-black text-foreground">
                        ₹{(piece.collectiveTotalRaised || 0).toLocaleString()}
                        <span className="text-[10px] text-muted font-normal ml-1">
                          raised of ₹{(piece.collectiveTargetPrice || 0).toLocaleString()}
                        </span>
                      </span>
                      <span className="text-muted text-[11px]">
                        {piece.collectiveBackersCount || 0} co-owners
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-muted leading-relaxed">
                    {piece.collectivePerks ||
                      'Backers co-own this master piece together. Each contributor receives fractional ownership certificates, master audio/visual archive access, and VIP artist studio priority.'}
                  </p>
                </div>

                {/* Co-Ownership Calculator & Contribution Form */}
                {!isFunded ? (
                  <form onSubmit={handleContributeCollective} className="space-y-3 pt-1">
                    {/* Quick Contribution Buttons */}
                    <div>
                      <label className="block text-[11px] font-semibold text-muted mb-1.5 uppercase tracking-wide">
                        Quick Contribution
                      </label>
                      <div className="grid grid-cols-4 gap-2">
                        {[piece.minContribution || 250, 500, 1000, 2500].map((amt) => (
                          <button
                            type="button"
                            key={amt}
                            onClick={() => setCollectiveAmount(amt)}
                            className={`py-1.5 px-2 rounded-xl text-xs font-bold border transition-colors ${
                              collectiveAmount === amt
                                ? 'bg-foreground text-background border-foreground'
                                : 'bg-background hover:bg-foreground/5 border-border text-foreground'
                            }`}
                          >
                            ₹{amt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Contribution Input with Share Calculation */}
                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1">
                        Your Contribution Amount (₹)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted font-bold text-sm">
                          ₹
                        </span>
                        <input
                          type="number"
                          value={collectiveAmount || ''}
                          min={piece.minContribution || 100}
                          step={50}
                          onChange={(e) => setCollectiveAmount(Number(e.target.value))}
                          placeholder={`Min ₹${piece.minContribution || 100}`}
                          className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-background border border-border text-foreground font-bold text-sm focus:outline-none focus:ring-1 focus:ring-foreground"
                          required
                        />
                      </div>

                      {/* Dynamic Co-ownership share pill */}
                      <div className="mt-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-600 dark:text-emerald-400 flex items-center justify-between">
                        <span>Secures fractional co-ownership:</span>
                        <span className="font-extrabold text-sm">{estimatedShare}% Share</span>
                      </div>
                    </div>

                    {/* Backer Name */}
                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1">
                        Co-Owner Display Name
                      </label>
                      <input
                        type="text"
                        value={backerName}
                        onChange={(e) => setBackerName(e.target.value)}
                        placeholder={currentViewer?.username ? `@${currentViewer.username}` : 'Your name or handle'}
                        className="w-full px-3.5 py-2 rounded-xl bg-background border border-border text-foreground text-xs focus:outline-none focus:ring-1 focus:ring-foreground"
                      />
                    </div>

                    {/* Message to Syndicate */}
                    <div>
                      <label className="block text-xs font-semibold text-foreground mb-1">
                        Syndicate Message (Optional)
                      </label>
                      <input
                        type="text"
                        value={backerMessage}
                        onChange={(e) => setBackerMessage(e.target.value)}
                        placeholder="e.g. Backing with the collective to own this piece!"
                        className="w-full px-3.5 py-2 rounded-xl bg-background border border-border text-foreground text-xs focus:outline-none focus:ring-1 focus:ring-foreground"
                      />
                    </div>

                    {collectiveErrorMsg && (
                      <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500 flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{collectiveErrorMsg}</span>
                      </div>
                    )}

                    {collectiveSuccessMsg && (
                      <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{collectiveSuccessMsg}</span>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmittingCollective || collectiveAmount < (piece.minContribution || 100)}
                      className="w-full py-3 rounded-xl bg-foreground text-background font-bold text-sm hover:opacity-90 transition-opacity disabled:opacity-40 flex items-center justify-center gap-2 shadow-sm"
                    >
                      {isSubmittingCollective ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" /> Processing Syndicate Share...
                        </>
                      ) : (
                        <>
                          <Users className="w-4 h-4" /> Join Syndicate · ₹{collectiveAmount.toLocaleString()} ({estimatedShare}%)
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-center space-y-1">
                    <p className="font-bold text-emerald-600 dark:text-emerald-400 text-sm flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Syndicate Goal 100% Reached!
                    </p>
                    <p className="text-xs text-muted">
                      This art piece has been collectively purchased by {piece.collectiveBackersCount} backers.
                    </p>
                  </div>
                )}

                {/* Backers / Co-Owners Roster */}
                <div className="pt-3 border-t border-border space-y-2">
                  <h4 className="text-xs font-bold text-foreground uppercase tracking-wide flex items-center justify-between">
                    <span>Co-Owners Syndicate Roster</span>
                    <span className="text-[10px] text-muted font-normal">
                      {piece.collectiveBackers?.length || 0} members
                    </span>
                  </h4>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto scrollbar-thin pr-1">
                    {piece.collectiveBackers && piece.collectiveBackers.length > 0 ? (
                      piece.collectiveBackers.map((backer) => (
                        <div
                          key={backer.id}
                          className="p-2.5 rounded-xl bg-background border border-border flex items-center justify-between text-xs"
                        >
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-foreground">{backer.name}</span>
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-foreground/10 text-foreground">
                                {backer.sharePercentage}%
                              </span>
                            </div>
                            {backer.message && (
                              <p className="text-[10px] text-muted line-clamp-1">"{backer.message}"</p>
                            )}
                          </div>
                          <div className="text-right">
                            <span className="font-bold text-foreground">₹{backer.amount.toLocaleString()}</span>
                            <span className="block text-[9px] text-muted">
                              {new Date(backer.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-muted text-center py-4">No co-owners yet. Start the pool!</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
