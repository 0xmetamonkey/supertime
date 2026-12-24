'use client';

import React, { useState } from 'react';
import { Play, Pause, Check, CheckCheck, Image as ImageIcon, Download, ExternalLink, Zap, Clock, Video, Mic, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { TEAM_MEMBERS } from '../../../config';
import type { ChatMessage } from './useChatConnection';

interface MessageBubbleProps {
  message: ChatMessage;
  isMe: boolean;
  formatTime: (ts: number) => string;
  onStartCall?: (type: 'audio' | 'video') => void;
  onQuickReply?: (text: string) => void;
}

/** Simulated SVG waveform for audio messages */
function AudioWaveform({ duration }: { duration?: number }) {
  const [playing, setPlaying] = useState(false);
  // Generate deterministic bar heights
  const bars = Array.from({ length: 32 }, (_, i) => {
    const h = 8 + Math.abs(Math.sin(i * 0.8) * 20) + Math.abs(Math.cos(i * 1.3) * 10);
    return Math.round(h);
  });

  return (
    <div className="flex items-center gap-3 py-2">
      <button
        onClick={() => setPlaying(!playing)}
        className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors shrink-0"
        aria-label={playing ? 'Pause' : 'Play'}
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>
      <div className="flex items-end gap-[2px] h-8 flex-1">
        {bars.map((h, i) => (
          <div
            key={i}
            className={`waveform-bar ${playing ? 'playing' : ''}`}
            style={{
              height: `${h}px`,
              animationDelay: `${i * 0.04}s`,
            }}
          />
        ))}
      </div>
      <span className="text-xs opacity-60 shrink-0 tabular-nums">
        {duration ? `${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, '0')}` : '0:42'}
      </span>
    </div>
  );
}

/** Structured data card grid */
function DataCardGrid({ cards }: { cards?: Array<{ label: string; value: string; icon?: string }> }) {
  const defaultCards = [
    { label: 'Daily Visitors', value: '2,429', icon: '👥' },
    { label: 'Building Age', value: '3Y', icon: '🏢' },
    { label: 'Temperature', value: '28°F', icon: '🌡' },
  ];
  const items = cards || defaultCards;

  return (
    <div className="grid grid-cols-3 gap-2 mt-2">
      {items.map((card, i) => (
        <div
          key={i}
          className="bg-white/10 rounded-xl p-3 text-center"
        >
          <span className="text-lg block mb-1">{card.icon || '📊'}</span>
          <p className="text-lg font-bold leading-tight">{card.value}</p>
          <p className="text-[10px] opacity-60 mt-0.5 leading-tight">{card.label}</p>
        </div>
      ))}
    </div>
  );
}

/** Photo gallery grid */
function PhotoGallery({ images }: { images?: string[] }) {
  const placeholders = images || [
    'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect fill="%234A5568" width="200" height="200"/><text x="100" y="108" text-anchor="middle" fill="%23A0AEC0" font-size="40">📷</text></svg>',
    'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect fill="%232D3748" width="200" height="200"/><text x="100" y="108" text-anchor="middle" fill="%23A0AEC0" font-size="40">🌄</text></svg>',
    'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect fill="%231A202C" width="200" height="200"/><text x="100" y="108" text-anchor="middle" fill="%23A0AEC0" font-size="40">🏠</text></svg>',
  ];
  const totalExtra = Math.max(0, placeholders.length - 3);
  const visible = placeholders.slice(0, 3);

  return (
    <div className="grid grid-cols-3 gap-1.5 mt-2 rounded-xl overflow-hidden">
      {visible.map((src, i) => (
        <div key={i} className="relative aspect-square rounded-lg overflow-hidden bg-white/5">
          <img src={src} alt="" className="w-full h-full object-cover" />
          {i === 2 && totalExtra > 0 && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
              <span className="text-white font-bold text-lg">{totalExtra}+</span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

interface DeliveryTicksProps {
  status?: 'sent' | 'delivered' | 'opened';
}

/** Delivery status ticks */
function DeliveryTicks({ status = 'sent' }: DeliveryTicksProps) {
  if (status === 'opened') {
    return (
      <span className="delivery-tick ml-1.5 inline-flex">
        <CheckCheck className="w-3.5 h-3.5 text-foreground" />
      </span>
    );
  }
  if (status === 'delivered') {
    return (
      <span className="delivery-tick ml-1.5 inline-flex">
        <CheckCheck className="w-3.5 h-3.5 text-muted/60" />
      </span>
    );
  }
  // Default to sent (single grey tick)
  return (
    <span className="delivery-tick ml-1.5 inline-flex">
      <Check className="w-3.5 h-3.5 text-muted/60" />
    </span>
  );
}

/** Maximum characters before a message is truncated with "Read more" */
const TEXT_TRUNCATE_LIMIT = 500;

export default function MessageBubble({ message, isMe, formatTime, onStartCall, onQuickReply }: MessageBubbleProps) {
  const msgType = message.type || 'text';
  const [expanded, setExpanded] = useState(false);
  const [repliedPing, setRepliedPing] = useState(false);

  // Parse mentions in text
  const renderText = (text: string) => {
    const mentionNames = TEAM_MEMBERS.map(m => m.username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const regex = new RegExp(`(@(?:${mentionNames.join('|')}))`, 'g');
    return text.split(regex).map((part, i) =>
      part.startsWith('@') ? (
        <span key={i} className="font-semibold underline decoration-1 underline-offset-2 opacity-80">
          {part}
        </span>
      ) : part
    );
  };

  /** Render text with optional truncation + Read more/less toggle */
  const renderTruncatedText = (text: string, className: string) => {
    const needsTruncation = text.length > TEXT_TRUNCATE_LIMIT;
    const displayText = needsTruncation && !expanded
      ? text.slice(0, TEXT_TRUNCATE_LIMIT)
      : text;

    return (
      <>
        <p className={className}>
          {renderText(displayText)}
          {needsTruncation && !expanded && '…'}
        </p>
        {needsTruncation && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="block text-xs font-semibold mt-1.5 underline underline-offset-2 hover:brightness-125 transition-all"
            style={{ color: '#60a5fa' }}
          >
            {expanded ? '▲ Read less' : '▼ Read more'}
          </button>
        )}
      </>
    );
  };

  return (
    <div className={`flex ${isMe ? 'justify-end' : 'justify-start'} mb-2 animate-fade-in min-w-0`}>
      <div
        className={`max-w-[82%] sm:max-w-[65%] min-w-0 overflow-hidden px-4 py-3 shadow-sm ${
          isMe ? 'bubble-outgoing' : 'bubble-incoming'
        }`}
      >
        {/* Sender name for incoming */}
        {!isMe && (
          <Link
            href={`/${message.from}`}
            className="font-semibold text-xs mb-1.5 block opacity-70 hover:opacity-100 hover:underline transition-opacity"
          >
            {message.from}
          </Link>
        )}

        {/* Text content */}
        {(msgType === 'text' || !msgType) && (
          renderTruncatedText(message.text, "text-sm leading-relaxed break-words [overflow-wrap:anywhere] whitespace-pre-wrap")
        )}

        {/* Yahoo-style Buzz / Ping Card */}
        {msgType === 'ping' && (() => {
          const isPaid = message.meta?.pingType === 'paid';
          const mode: 'audio' | 'video' = message.meta?.callMode === 'audio' ? 'audio' : 'video';
          const duration = Number(message.meta?.duration) || 15;
          const rate = Number(message.meta?.rate) || 0;
          const note =
            (typeof message.meta?.note === 'string' && message.meta.note.trim()) ||
            (typeof message.text === 'string' && !message.text.startsWith('⚡ BUZZ')
              ? message.text
              : '');

          return (
            <div className="space-y-2.5 py-0.5 max-w-full min-w-0">
              {/* Top badge row */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FACC15] text-zinc-950">
                  <Zap className="w-3 h-3 fill-zinc-950" />
                  BUZZ
                </span>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                    isPaid
                      ? 'bg-amber-500/15 text-amber-500 border-amber-500/25'
                      : 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25'
                  }`}
                >
                  {isPaid ? `Paid Sesh${rate ? ` · ₹${rate}/m` : ''}` : 'Free Sesh'}
                </span>
              </div>

              {/* Structured session details */}
              <div className="flex items-center gap-2.5 text-xs opacity-85 flex-wrap">
                <span className="inline-flex items-center gap-1 font-medium">
                  {mode === 'video' ? <Video className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  {mode === 'video' ? 'Video' : 'Audio'}
                </span>
                <span className="opacity-40">·</span>
                <span className="inline-flex items-center gap-1 font-medium">
                  <Clock className="w-3.5 h-3.5" />
                  {duration} mins
                </span>
                {isPaid && rate > 0 && (
                  <>
                    <span className="opacity-40">·</span>
                    <span className="font-medium">Est. ₹{(rate * duration).toLocaleString()}</span>
                  </>
                )}
              </div>

              {/* Note / Pitch */}
              <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
                {note || (isPaid ? 'Requested a paid sesh right now.' : 'Buzzed to grab your attention!')}
              </p>

              {/* Quick Response Actions */}
              {!isMe && (onStartCall || onQuickReply) && (
                <div className="pt-1 flex items-center gap-2 flex-wrap">
                  {onQuickReply && (
                    <button
                      type="button"
                      disabled={repliedPing}
                      onClick={() => {
                        setRepliedPing(true);
                        onQuickReply(
                          isPaid
                            ? `⚡ Got your paid ${duration}m ${mode} sesh buzz — I'm ready! Go ahead and ring me.`
                            : `⚡ Got your free ${duration}m ${mode} sesh buzz — I'm here!`
                        );
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#FACC15] hover:bg-[#FDE047] text-zinc-950 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{repliedPing ? 'Replied ✓' : "I'm Ready"}</span>
                    </button>
                  )}
                  {onStartCall && (
                    <button
                      type="button"
                      onClick={() => onStartCall(mode)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-all active:scale-95 cursor-pointer"
                    >
                      {mode === 'video' ? <Video className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                      <span>Start {mode === 'video' ? 'Video' : 'Audio'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        {/* Audio waveform */}
        {msgType === 'audio' && (
          <>
            <AudioWaveform duration={message.meta?.duration} />
            {message.text && (
              <p className="text-xs opacity-60 mt-1">{message.text}</p>
            )}
          </>
        )}

        {/* Structured data cards */}
        {msgType === 'card' && (
          <>
            {message.text && (
              renderTruncatedText(message.text, "text-sm leading-relaxed break-words whitespace-pre-wrap mb-2")
            )}
            <DataCardGrid cards={message.meta?.cards} />
          </>
        )}

        {/* Photo gallery */}
        {msgType === 'gallery' && (
          <>
            {message.text && (
              renderTruncatedText(message.text, "text-sm leading-relaxed break-words whitespace-pre-wrap mb-2")
            )}
            <PhotoGallery images={message.meta?.images} />
          </>
        )}

        {/* Image / Video / Document attachment */}
        {msgType === 'image' && message.meta?.url && (
          <>
            {message.meta.fileType?.startsWith('image/') ? (
              <a
                href={message.meta.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block mt-1 rounded-xl overflow-hidden max-w-[280px] hover:opacity-90 transition-opacity"
              >
                <img
                  src={message.meta.url}
                  alt={message.meta.fileName || 'Image'}
                  className="w-full h-auto rounded-xl object-cover"
                  style={{ maxHeight: '300px' }}
                  loading="lazy"
                />
              </a>
            ) : message.meta.fileType?.startsWith('video/') ? (
              <div className="mt-1 rounded-xl overflow-hidden max-w-[280px]">
                <video
                  src={message.meta.url}
                  controls
                  className="w-full h-auto rounded-xl"
                  style={{ maxHeight: '300px' }}
                  preload="metadata"
                />
              </div>
            ) : (
              <a
                href={message.meta.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 mt-1 p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors border border-white/10 max-w-[280px]"
              >
                <div className="w-10 h-10 rounded-lg bg-blue-500/15 flex items-center justify-center shrink-0">
                  <Download className="w-4.5 h-4.5 text-blue-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{message.meta.fileName || 'File'}</p>
                  {message.meta.fileSize && (
                    <p className="text-[10px] opacity-50 mt-0.5">
                      {message.meta.fileSize < 1024 * 1024
                        ? `${(message.meta.fileSize / 1024).toFixed(1)} KB`
                        : `${(message.meta.fileSize / (1024 * 1024)).toFixed(1)} MB`}
                    </p>
                  )}
                </div>
                <ExternalLink className="w-3.5 h-3.5 opacity-40 shrink-0" />
              </a>
            )}
            {message.text && (
              renderTruncatedText(message.text, "text-sm leading-relaxed break-words whitespace-pre-wrap mt-1.5")
            )}
          </>
        )}

        {/* Timestamp + delivery ticks */}
        <div className={`flex items-center gap-1 mt-1.5 ${isMe ? 'justify-end' : ''}`}>
          <span className={`text-[10px] ${isMe ? 'opacity-50' : 'opacity-40'}`}>
            {formatTime(message.timestamp)}
          </span>
          {isMe && <DeliveryTicks status={message.status} />}
        </div>
      </div>
    </div>
  );
}
