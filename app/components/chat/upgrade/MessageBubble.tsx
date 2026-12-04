'use client';

import React, { useState } from 'react';
import { Play, Pause, Check, CheckCheck, Image as ImageIcon, Download, ExternalLink, Zap, Clock, Phone, Video, PhoneMissed } from 'lucide-react';
import Link from 'next/link';
import { TEAM_MEMBERS } from '../../../config';
import type { ChatMessage } from './useChatConnection';

interface MessageBubbleProps {
  message: ChatMessage;
  isMe: boolean;
  formatTime: (ts: number) => string;
  onCallBack?: (callType: 'audio' | 'video') => void;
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

export default function MessageBubble({ message, isMe, formatTime, onCallBack }: MessageBubbleProps) {
  const msgType = message.type || 'text';
  const [expanded, setExpanded] = useState(false);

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
    <div className={`flex ${isMe ? 'justify-end' : 'justify-start'} mb-2 animate-fade-in`}>
      <div
        className={`max-w-[80%] sm:max-w-[65%] px-4 py-3 shadow-sm ${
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
          renderTruncatedText(message.text, "text-sm leading-relaxed break-words whitespace-pre-wrap")
        )}

        {/* Ping Sesh Request Card */}
        {msgType === 'ping' && (
          <div className="space-y-2 py-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/25">
                <Zap className="w-3 h-3 fill-current" />
                {message.meta?.pingType === 'paid' ? 'Paid Sesh Ping' : 'Free Sesh Ping'}
              </span>
              {message.meta?.duration && (
                <span className="inline-flex items-center gap-1 text-[11px] opacity-75">
                  <Clock className="w-3 h-3" />
                  {message.meta.duration}m
                </span>
              )}
            </div>
            <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
              {message.meta?.note || (message.meta?.pingType === 'paid' ? 'Requested a paid session with you.' : 'Requested a free session with you.')}
            </p>
          </div>
        )}

        {/* Call / Missed Call Event Card */}
        {msgType === 'call' && (() => {
          const callType: 'audio' | 'video' = message.meta?.callType === 'video' ? 'video' : 'audio';
          const callStatus: string = message.meta?.callStatus || 'missed';
          const isMissed = callStatus === 'missed' || callStatus === 'declined';
          const durationSec = Number(message.meta?.durationSeconds || 0);
          const mins = Math.floor(durationSec / 60);
          const secs = durationSec % 60;
          const durationStr = `${mins}:${secs.toString().padStart(2, '0')}`;

          return (
            <div className="flex items-center gap-3 py-1">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                  isMissed
                    ? 'bg-rose-500/15 text-rose-500 border border-rose-500/25'
                    : 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/25'
                }`}
              >
                {isMissed ? (
                  <PhoneMissed className="w-4 h-4" />
                ) : callType === 'video' ? (
                  <Video className="w-4 h-4" />
                ) : (
                  <Phone className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-semibold leading-tight ${isMissed ? 'text-rose-400' : ''}`}>
                  {isMissed
                    ? isMe
                      ? callStatus === 'declined'
                        ? `${callType === 'video' ? 'Video' : 'Audio'} call declined`
                        : `No answer (${callType})`
                      : `Missed ${callType} call`
                    : `${callType === 'video' ? 'Video' : 'Audio'} call`}
                </p>
                <p className="text-[11px] opacity-65 mt-0.5 tabular-nums">
                  {isMissed ? 'Tap to call back' : `Duration ${durationStr}`}
                </p>
              </div>
              {onCallBack && (
                <button
                  type="button"
                  onClick={() => onCallBack(callType)}
                  className="px-2.5 py-1.5 rounded-lg bg-foreground/10 hover:bg-foreground/20 text-xs font-semibold transition-colors cursor-pointer shrink-0 flex items-center gap-1"
                >
                  {callType === 'video' ? <Video className="w-3 h-3" /> : <Phone className="w-3 h-3" />}
                  <span>Call</span>
                </button>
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
