'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Gavel, Users, Plus, RefreshCw, Loader2, Image as ImageIcon } from 'lucide-react';
import { ArtPiece } from '@/app/lib/art';
import ArtPieceCard from './ArtPieceCard';
import ArtPieceBiddingModal from './ArtPieceBiddingModal';
import { useAbly } from '@/app/lib/ably';

interface ArtGallerySectionProps {
  username: string;
  isOwner?: boolean;
  currentViewer?: {
    email?: string | null;
    username?: string | null;
    isLoggedIn?: boolean;
  };
}

export default function ArtGallerySection({
  username,
  isOwner,
  currentViewer,
}: ArtGallerySectionProps) {
  const [pieces, setPieces] = useState<ArtPiece[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'bidding' | 'collective' | 'funded'>('all');
  const [selectedPiece, setSelectedPiece] = useState<ArtPiece | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);

  const { subscribe } = useAbly();

  const fetchPieces = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/art/pieces?username=${encodeURIComponent(username)}`);
      const data = await res.json();
      if (data.pieces) {
        setPieces(data.pieces);
      }
    } catch (err) {
      console.error('[ArtGallery] Failed to fetch pieces:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (username) {
      fetchPieces();
    }
  }, [username]);

  // Subscribe to real-time artist room updates
  useEffect(() => {
    if (!username) return;

    const channelName = `room:${username.toLowerCase()}:art`;
    const unsubscribe = subscribe(channelName, (message) => {
      const { data } = message;
      if (data?.piece) {
        setPieces((prev) => {
          const idx = prev.findIndex((p) => p.id === data.piece.id);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = data.piece;
            return next;
          }
          return [data.piece, ...prev];
        });

        // Also update modal if currently viewing this piece
        setSelectedPiece((cur) => (cur?.id === data.piece.id ? data.piece : cur));
      }
    });

    return () => {
      unsubscribe();
    };
  }, [username, subscribe]);

  const handleSeedPieces = async () => {
    try {
      setIsSeeding(true);
      const res = await fetch('/api/art/pieces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'seed', username }),
      });
      const data = await res.json();
      if (data.pieces) {
        setPieces(data.pieces);
      }
    } catch (err) {
      console.error('Failed to seed art pieces:', err);
    } finally {
      setIsSeeding(false);
    }
  };

  const filteredPieces = pieces.filter((p) => {
    if (filter === 'bidding') return p.isBiddable && p.status !== 'sold';
    if (filter === 'collective') return p.allowCollectiveBuy && p.collectiveStatus !== 'funded';
    if (filter === 'funded') return p.status === 'sold' || p.collectiveStatus === 'funded';
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-foreground">Art Pieces & Bidding</h2>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-[10px] font-bold uppercase tracking-wider">
              Experimental
            </span>
          </div>
          <p className="text-xs text-muted mt-0.5">
            Place solo bids on 1-of-1 art pieces or buy collectively with fellow patrons.
          </p>
        </div>

        {/* Action Buttons for Seeding / Reloading */}
        <div className="flex items-center gap-2">
          <button
            onClick={fetchPieces}
            disabled={loading}
            className="p-2 rounded-xl border border-border bg-surface text-muted hover:text-foreground transition-colors text-xs flex items-center gap-1.5"
            title="Refresh Art Gallery"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {isOwner && (
            <button
              onClick={handleSeedPieces}
              disabled={isSeeding}
              className="px-3 py-1.5 rounded-xl border border-border bg-foreground text-background text-xs font-semibold hover:opacity-90 transition-opacity flex items-center gap-1.5 shadow-xs"
            >
              {isSeeding ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Seeding...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Reset Demo Pieces
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
        <button
          onClick={() => setFilter('all')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
            filter === 'all'
              ? 'bg-foreground text-background shadow-xs'
              : 'border border-border text-foreground hover:bg-background'
          }`}
        >
          All Art ({pieces.length})
        </button>
        <button
          onClick={() => setFilter('bidding')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 ${
            filter === 'bidding'
              ? 'bg-foreground text-background shadow-xs'
              : 'border border-border text-foreground hover:bg-background'
          }`}
        >
          <Gavel className="w-3 h-3 text-rose-500" />
          <span>Live Bidding ({pieces.filter((p) => p.isBiddable && p.status !== 'sold').length})</span>
        </button>
        <button
          onClick={() => setFilter('collective')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 ${
            filter === 'collective'
              ? 'bg-foreground text-background shadow-xs'
              : 'border border-border text-foreground hover:bg-background'
          }`}
        >
          <Users className="w-3 h-3 text-amber-500" />
          <span>
            Collective Syndicate ({pieces.filter((p) => p.allowCollectiveBuy && p.collectiveStatus !== 'funded').length})
          </span>
        </button>
        <button
          onClick={() => setFilter('funded')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap flex items-center gap-1.5 ${
            filter === 'funded'
              ? 'bg-foreground text-background shadow-xs'
              : 'border border-border text-foreground hover:bg-background'
          }`}
        >
          <span>🏆 Co-Owned / Sold</span>
        </button>
      </div>

      {/* Pieces Grid */}
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center text-muted">
          <Loader2 className="w-6 h-6 animate-spin mb-2" />
          <p className="text-xs">Loading art pieces and active bids...</p>
        </div>
      ) : filteredPieces.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredPieces.map((piece) => (
            <ArtPieceCard
              key={piece.id}
              piece={piece}
              onSelect={(p) => setSelectedPiece(p)}
              isOwner={isOwner}
            />
          ))}
        </div>
      ) : (
        <div className="py-14 text-center border border-border border-dashed rounded-3xl p-6 space-y-3">
          <ImageIcon className="w-8 h-8 mx-auto text-muted opacity-40" />
          <div>
            <h3 className="font-semibold text-foreground text-sm">No Art Pieces Found</h3>
            <p className="text-xs text-muted mt-0.5">
              {filter === 'all'
                ? 'No art pieces listed yet.'
                : 'No art pieces currently matching this filter.'}
            </p>
          </div>
          <button
            onClick={handleSeedPieces}
            disabled={isSeeding}
            className="px-4 py-2 rounded-xl bg-foreground text-background text-xs font-bold hover:opacity-90 transition-opacity inline-flex items-center gap-1.5 shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Load Demo Art Pieces with Active Bids</span>
          </button>
        </div>
      )}

      {/* Modal Dialog */}
      <AnimatePresence>
        {selectedPiece && (
          <ArtPieceBiddingModal
            piece={selectedPiece}
            onClose={() => setSelectedPiece(null)}
            onPieceUpdate={(updated) => {
              setSelectedPiece(updated);
              setPieces((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
            }}
            currentViewer={currentViewer}
            isArtistOwner={isOwner}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
