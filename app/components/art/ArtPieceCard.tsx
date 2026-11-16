'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Gavel, Users, Sparkles, CheckCircle2, Clock, ArrowRight, ShieldCheck } from 'lucide-react';
import { ArtPiece } from '@/app/lib/art';

interface ArtPieceCardProps {
  piece: ArtPiece;
  onSelect: (piece: ArtPiece) => void;
  isOwner?: boolean;
}

export default function ArtPieceCard({ piece, onSelect, isOwner }: ArtPieceCardProps) {
  const isFunded = piece.collectiveStatus === 'funded' || piece.status === 'funded';
  const isSold = piece.status === 'sold' || piece.bidStatus === 'accepted';
  const collectivePercent = Math.min(
    100,
    Math.round(((piece.collectiveTotalRaised || 0) / (piece.collectiveTargetPrice || 1)) * 100)
  );

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
      onClick={() => onSelect(piece)}
      className="group relative bg-surface border border-border hover:border-foreground/40 rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
    >
      {/* Artwork Image Banner */}
      <div className="relative aspect-4/3 w-full bg-muted/20 overflow-hidden">
        <img
          src={piece.thumbnail || piece.mediaUrl}
          alt={piece.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />

        {/* Gradient Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

        {/* Top Badges */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase bg-black/70 backdrop-blur-md text-white border border-white/10 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-400" />
            {piece.edition || '1 of 1 Piece'}
          </span>

          {isSold ? (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-amber-500/90 text-black shadow-xs">
              Sold
            </span>
          ) : isFunded ? (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-emerald-500 text-white shadow-xs flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> Co-Owned
            </span>
          ) : piece.isBiddable ? (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-rose-500/90 text-white shadow-xs flex items-center gap-1 animate-pulse">
              <Gavel className="w-3 h-3" /> Live Bidding
            </span>
          ) : null}
        </div>

        {/* Bottom Banner on Image: Medium */}
        <div className="absolute bottom-3 left-3 right-3 text-white">
          <p className="text-[11px] font-medium text-white/80 line-clamp-1">{piece.medium}</p>
          <h3 className="text-base font-bold text-white tracking-tight leading-snug line-clamp-1">{piece.title}</h3>
        </div>
      </div>

      {/* Card Content & Action Metrics */}
      <div className="p-4 space-y-3.5 flex-1 flex flex-col justify-between">
        <p className="text-xs text-muted line-clamp-2 leading-relaxed">
          {piece.description || 'Exclusive artistic artifact with live solo bidding and collective syndicate options.'}
        </p>

        {/* Metrics Grid */}
        <div className="space-y-2 pt-2 border-t border-border">
          {/* Solo Bid Metric */}
          {piece.isBiddable && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted flex items-center gap-1.5 font-medium">
                <Gavel className="w-3.5 h-3.5 text-foreground" />
                {isSold ? 'Winning Bid:' : 'Top Solo Bid:'}
              </span>
              <div className="text-right">
                <span className="font-bold text-foreground">
                  ₹{(piece.currentHighestBid || piece.reservePrice).toLocaleString()}
                </span>
                <span className="text-[10px] text-muted ml-1 font-normal">
                  ({piece.bidsCount || 0} {piece.bidsCount === 1 ? 'bid' : 'bids'})
                </span>
              </div>
            </div>
          )}

          {/* Collective Syndicate Metric */}
          {piece.allowCollectiveBuy && (
            <div className="space-y-1.5 bg-foreground/5 p-2.5 rounded-xl border border-border/60">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-amber-500" />
                  Collective Syndicate:
                </span>
                <span className="font-bold text-foreground">
                  {isFunded ? '100% Funded' : `${collectivePercent}% Funded`}
                </span>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-border rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    isFunded ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                  style={{ width: `${collectivePercent}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px] text-muted">
                <span>
                  ₹{(piece.collectiveTotalRaised || 0).toLocaleString()} of ₹
                  {(piece.collectiveTargetPrice || 0).toLocaleString()}
                </span>
                <span>{piece.collectiveBackersCount || 0} co-owners</span>
              </div>
            </div>
          )}
        </div>

        {/* Card Footer Action */}
        <div className="pt-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold text-muted flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Verified Piece
          </span>
          <button
            type="button"
            className="px-3 py-1.5 rounded-xl bg-foreground text-background text-xs font-bold flex items-center gap-1 group-hover:bg-foreground/90 transition-colors"
          >
            <span>{isSold ? 'View Details' : piece.allowCollectiveBuy ? 'Bid / Co-Buy' : 'Place Bid'}</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
