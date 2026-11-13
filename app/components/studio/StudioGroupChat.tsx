'use client';

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send,
  Sparkles,
  Heart,
  Crown,
  DollarSign,
  X,
  Volume2,
  VolumeX,
  Smile,
  Check,
  Loader2,
  Zap
} from 'lucide-react';
import { useBroadcastChat } from '@/app/lib/ably';

interface StudioGroupChatProps {
  channelName: string;
  currentUsername: string;
  creatorUsername: string;
  isOwner?: boolean;
  isBeliever?: boolean;
  isCircleMember?: boolean;
  allowTips?: boolean;
  userBalance?: number;
  onSendTip?: (amount: number, note?: string) => Promise<boolean | void>;
  onOpenSignIn?: () => void;
  className?: string;
  title?: string;
}

// Audio ding sound for tips
const playDingSound = () => {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;

    const audioCtx = new AudioContextClass();
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(1200, audioCtx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(1800, audioCtx.currentTime + 0.12);

    gainNode.gain.setValueAtTime(0.25, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.start();
    oscillator.stop(audioCtx.currentTime + 0.35);
  } catch (e) {
    console.error('AudioContext sound failed:', e);
  }
};

export default function StudioGroupChat({
  channelName,
  currentUsername,
  creatorUsername,
  isOwner = false,
  isBeliever = false,
  isCircleMember = false,
  allowTips = true,
  userBalance = 0,
  onSendTip,
  onOpenSignIn,
  className = '',
  title = 'Studio Chat',
}: StudioGroupChatProps) {
  const [chatInput, setChatInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [showTipModal, setShowTipModal] = useState(false);
  const [selectedTipAmount, setSelectedTipAmount] = useState(50);
  const [tipNote, setTipNote] = useState('');
  const [isTipping, setIsTipping] = useState(false);
  const [tipSuccessMessage, setTipSuccessMessage] = useState<string | null>(null);

  const { messages, sendMessage: sendAblyMessage } = useBroadcastChat(channelName, currentUsername);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const prevMessagesLengthRef = useRef(messages.length);

  // Auto-scroll chat on new message and play sound on tips
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }

    if (messages.length > prevMessagesLengthRef.current) {
      const latest = messages[messages.length - 1];
      if (latest?.isTip) {
        playDingSound();
      }
    }
    prevMessagesLengthRef.current = messages.length;
  }, [messages]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = chatInput.trim();
    if (!text || isSending) return;

    if (!currentUsername || currentUsername === 'Guest' || currentUsername === 'Anonymous') {
      if (onOpenSignIn) {
        onOpenSignIn();
        return;
      }
    }

    setIsSending(true);
    setChatInput('');

    try {
      // 1. Send via Ably hook (handles optimistic update & fallback)
      await sendAblyMessage(text);

      // 2. Persist to API route for history & fallback
      fetch('/api/broadcast/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelName,
          message: text,
          from: currentUsername,
          isTip: false,
        }),
      }).catch((err) => console.warn('[StudioChat] Persist err:', err));
    } catch (err) {
      console.error('[StudioChat] Send failed:', err);
    } finally {
      setIsSending(false);
    }
  };

  const handleConfirmTip = async () => {
    if (isTipping) return;
    setIsTipping(true);

    try {
      if (onSendTip) {
        await onSendTip(selectedTipAmount, tipNote);
      }

      // Send special Tip message to chat
      const tipText = tipNote.trim() ? `Tipped ${selectedTipAmount} Credits: "${tipNote.trim()}"` : `Tipped ${selectedTipAmount} Credits! ✨`;
      await sendAblyMessage(tipText, true, selectedTipAmount);

      fetch('/api/broadcast/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelName,
          message: tipText,
          from: currentUsername,
          isTip: true,
          tipAmount: selectedTipAmount,
        }),
      }).catch(console.warn);

      playDingSound();
      setTipSuccessMessage(`Sent ${selectedTipAmount} Credits!`);
      setTimeout(() => {
        setTipSuccessMessage(null);
        setShowTipModal(false);
        setTipNote('');
      }, 1500);
    } catch (e) {
      console.error('[StudioChat] Tip error:', e);
    } finally {
      setIsTipping(false);
    }
  };

  const quickReactions = ['🔥', '✨', '👏', '🙌', '❤️', '🚀'];

  return (
    <div className={`flex flex-col bg-surface/90 backdrop-blur-xl border border-border rounded-3xl overflow-hidden shadow-xl ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-border/80 bg-background/50">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
          <h3 className="text-sm font-semibold text-foreground tracking-tight flex items-center gap-1.5">
            {title}
            <span className="text-[10px] font-mono font-normal text-muted bg-surface px-1.5 py-0.5 rounded-md border border-border">
              Live
            </span>
          </h3>
        </div>

        {allowTips && !isOwner && (
          <button
            onClick={() => setShowTipModal(true)}
            className="flex items-center gap-1 px-3 py-1 rounded-full bg-amber-400/10 hover:bg-amber-400/20 text-amber-500 border border-amber-400/30 text-xs font-semibold transition-all active:scale-95 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 fill-amber-400" />
            <span>Tip Credits</span>
          </button>
        )}
      </div>

      {/* Messages Scroll Area */}
      <div
        ref={chatContainerRef}
        className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar min-h-[220px] max-h-[360px]"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted">
            <Sparkles className="w-8 h-8 mb-2 text-muted/60" />
            <p className="text-xs font-medium">Welcome to the Studio Lounge.</p>
            <p className="text-[11px] text-muted/70 mt-0.5">Say hello to @{creatorUsername} and fellow believers!</p>
          </div>
        ) : (
          messages.map((msg, i) => {
            const isFromArtist = msg.from?.toLowerCase() === creatorUsername.toLowerCase();
            const isFromMe = msg.from?.toLowerCase() === currentUsername.toLowerCase();

            if (msg.isTip) {
              return (
                <motion.div
                  key={msg.id || i}
                  initial={{ opacity: 0, scale: 0.95, y: 5 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  className="p-3 rounded-2xl bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-amber-500/15 border border-amber-500/30 shadow-xs"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-amber-500 dark:text-amber-400 mb-1">
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 fill-current" />
                      {msg.from}
                    </span>
                    <span className="font-mono bg-amber-400/20 text-amber-600 dark:text-amber-300 px-2 py-0.5 rounded-full text-[10px]">
                      +{msg.tipAmount || 50} Credits
                    </span>
                  </div>
                  <p className="text-xs text-foreground font-medium pl-5">
                    {msg.text}
                  </p>
                </motion.div>
              );
            }

            return (
              <motion.div
                key={msg.id || i}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex flex-col text-xs ${isFromMe ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-1.5 mb-1 px-1">
                  <span className={`font-semibold text-[11px] ${isFromArtist ? 'text-amber-500 dark:text-amber-400' : 'text-muted'}`}>
                    {msg.from}
                  </span>

                  {isFromArtist && (
                    <span className="bg-amber-400/20 text-amber-600 dark:text-amber-300 border border-amber-400/30 text-[9px] font-bold px-1.5 py-0.2 rounded-md flex items-center gap-0.5">
                      <Crown className="w-2.5 h-2.5 fill-current" /> Artist
                    </span>
                  )}

                  {!isFromArtist && isCircleMember && isFromMe && (
                    <span className="bg-purple-500/15 text-purple-600 dark:text-purple-300 border border-purple-500/30 text-[9px] font-bold px-1.5 py-0.2 rounded-md">
                      Circle
                    </span>
                  )}
                </div>

                <div
                  className={`px-3.5 py-2 rounded-2xl max-w-[85%] break-words leading-relaxed ${
                    isFromMe
                      ? 'bg-foreground text-background font-medium rounded-tr-xs'
                      : isFromArtist
                      ? 'bg-amber-500/10 border border-amber-500/20 text-foreground font-medium rounded-tl-xs'
                      : 'bg-background border border-border text-foreground rounded-tl-xs'
                  }`}
                >
                  {msg.text}
                </div>
              </motion.div>
            );
          })
        )}
      </div>

      {/* Quick Reactions Bar */}
      <div className="px-3 py-1.5 bg-background/40 border-t border-border/50 flex items-center justify-between overflow-x-auto gap-1">
        <div className="flex items-center gap-1">
          {quickReactions.map((emoji) => (
            <button
              key={emoji}
              onClick={() => {
                setChatInput((prev) => `${prev} ${emoji}`.trim());
              }}
              className="text-xs p-1 hover:bg-surface rounded-lg transition-transform active:scale-125"
              type="button"
            >
              {emoji}
            </button>
          ))}
        </div>

        {isOwner && (
          <span className="text-[10px] text-amber-500 font-semibold px-2">
            Host Mode
          </span>
        )}
      </div>

      {/* Chat Input Bar */}
      <form onSubmit={handleSendMessage} className="p-3 bg-background/80 border-t border-border/80 flex items-center gap-2">
        <input
          type="text"
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          placeholder={isOwner ? 'Reply as artist...' : 'Message the studio...'}
          className="flex-1 bg-surface border border-border rounded-xl px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted/60 outline-none focus:border-foreground/40 transition-colors"
          maxLength={280}
        />

        <button
          type="submit"
          disabled={!chatInput.trim() || isSending}
          className="w-9 h-9 rounded-xl bg-foreground text-background flex items-center justify-center hover:opacity-90 active:scale-95 transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer shrink-0"
        >
          {isSending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </form>

      {/* Tip Modal */}
      <AnimatePresence>
        {showTipModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowTipModal(false);
            }}
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              className="w-full max-w-sm bg-surface border border-border rounded-3xl p-6 shadow-2xl space-y-5"
            >
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-500 flex items-center justify-center">
                    <Sparkles className="w-4 h-4 fill-current" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-foreground">Tip @{creatorUsername}</h4>
                    <p className="text-[11px] text-muted">Direct believer support</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowTipModal(false)}
                  className="p-1.5 rounded-full hover:bg-background text-muted hover:text-foreground"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {tipSuccessMessage ? (
                <div className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-center space-y-2">
                  <Check className="w-8 h-8 text-emerald-500 mx-auto" />
                  <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{tipSuccessMessage}</p>
                </div>
              ) : (
                <>
                  <div>
                    <label className="text-[11px] font-semibold text-muted uppercase tracking-wider block mb-2">
                      Select Credits
                    </label>
                    <div className="grid grid-cols-4 gap-2">
                      {[50, 100, 250, 500].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setSelectedTipAmount(amt)}
                          className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                            selectedTipAmount === amt
                              ? 'bg-amber-400 text-black border-amber-400 shadow-sm'
                              : 'bg-background hover:bg-surface border-border text-foreground'
                          }`}
                        >
                          {amt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-muted uppercase tracking-wider block mb-1.5">
                      Attached Note (Optional)
                    </label>
                    <input
                      type="text"
                      value={tipNote}
                      onChange={(e) => setTipNote(e.target.value)}
                      placeholder="Love the vibe today! Keep going"
                      maxLength={100}
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-xs text-foreground placeholder:text-muted/60 outline-none focus:border-amber-400"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmTip}
                    disabled={isTipping}
                    className="w-full py-3 rounded-2xl bg-amber-400 text-black font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-amber-300 transition-colors shadow-md active:scale-95 disabled:opacity-50"
                  >
                    {isTipping ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 fill-black" />
                        Send {selectedTipAmount} Credits
                      </>
                    )}
                  </button>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
