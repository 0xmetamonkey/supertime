'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mic, MicOff, Volume2, VolumeX, Loader2, Send } from 'lucide-react';

const GREETINGS = [
  "Hey, good to see you in the studio.",
  "You're in. Let's make something.",
  "Welcome back. The studio's yours.",
];

const STUDIO_CONTEXT_LINES: Record<string, string> = {
  live:    "You're live. The audience is watching — stay focused.",
  endLive: "Stream's off. Good session.",
  chilling:"Chilling mode. You're visible but not taking calls.",
  offline: "You're offline. No one can reach you right now.",
  online:  "Calls are open. Someone could knock any moment.",
};

const VOICE_OPT_IN_KEY = 'supertime:voice:opted-in';

// ── Waveform ──────────────────────────────────────────────────────────────────
function VoiceWaveform({ active }: { active: boolean }) {
  const bars = [0.4, 0.7, 1, 0.8, 0.5, 0.9, 0.6, 1, 0.4, 0.7];
  return (
    <div className="flex items-center gap-[3px] h-4">
      {bars.map((h, i) => (
        <motion.div
          key={i}
          className="w-[2px] rounded-full bg-foreground"
          animate={active
            ? { scaleY: [h * 0.3, h, h * 0.5, h * 0.9, h * 0.2, h], opacity: [0.3, 0.8, 0.5, 0.8, 0.4, 0.8] }
            : { scaleY: 0.15, opacity: 0.15 }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.1, ease: 'easeInOut' }}
          style={{ height: '100%', originY: 1 }}
        />
      ))}
    </div>
  );
}

// ── Orb ───────────────────────────────────────────────────────────────────────
function VoiceOrb({ isSpeaking, isLoading, isOpen, onClick }: {
  isSpeaking: boolean; isLoading: boolean; isOpen: boolean; onClick: () => void;
}) {
  return (
    <motion.button
      onClick={onClick}
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.94 }}
      title="The Voice"
      aria-label="Open The Voice guide"
      className="relative w-10 h-10 rounded-full flex items-center justify-center focus:outline-none"
    >
      <AnimatePresence>
        {isSpeaking && (
          <motion.div
            key="ring"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: [0.2, 0.4, 0.2], scale: [1, 1.5, 1] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute inset-0 rounded-full bg-foreground/20 pointer-events-none"
          />
        )}
      </AnimatePresence>
      <div className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all duration-300 ${
        isOpen ? 'bg-foreground border-foreground' : 'bg-surface border-border hover:border-foreground'
      }`}>
        {isLoading
          ? <Loader2 className={`w-3.5 h-3.5 animate-spin ${isOpen ? 'text-background' : 'text-muted'}`} />
          : <motion.div
              animate={isSpeaking ? { scale: [1, 1.25, 1] } : { scale: 1 }}
              transition={{ duration: 0.7, repeat: Infinity }}
              className={`w-2.5 h-2.5 rounded-full ${isOpen ? 'bg-background' : 'bg-foreground'}`}
            />
        }
      </div>
    </motion.button>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
interface StudioVoiceProps {
  username: string;
  isLive?: boolean;
  studioStatus?: 'online' | 'chilling' | 'offline';
}

export default function StudioVoice({ username, isLive, studioStatus }: StudioVoiceProps) {
  const [optedIn, setOptedIn]         = useState<boolean | null>(null);
  const [showConsent, setShowConsent] = useState(false);
  const [isOpen, setIsOpen]           = useState(false);
  const [isSpeaking, setIsSpeaking]   = useState(false);
  const [isLoading, setIsLoading]     = useState(false);
  const [isMuted, setIsMuted]         = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [inputText, setInputText]     = useState('');
  const [messages, setMessages]       = useState<{ role: 'voice' | 'user'; text: string }[]>([]);

  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const recRef         = useRef<any>(null);
  const prevLiveRef    = useRef(isLive);
  const prevStatRef    = useRef(studioStatus);
  const greetedRef     = useRef(false);
  const bottomRef      = useRef<HTMLDivElement>(null);
  const isMutedRef     = useRef(false);
  const onMsgRef       = useRef<(text: string) => void>(() => {});

  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // ── Boot ──────────────────────────────────────────────────────────────────
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // localStorage
    const saved = localStorage.getItem(VOICE_OPT_IN_KEY);
    if (saved === 'true') setOptedIn(true);
    else if (saved === 'false') setOptedIn(false);
    else setOptedIn(null);

    // STT
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SR) {
      const r = new SR();
      r.continuous = false; r.interimResults = false; r.lang = 'en-US';
      r.onresult = (e: any) => {
        const said = e.results[0][0].transcript;
        setInputText(said);
        setIsListening(false);
        onMsgRef.current(said);
      };
      r.onerror = () => setIsListening(false);
      r.onend   = () => setIsListening(false);
      recRef.current = r;
    }

    return () => {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
      }
    };
  }, []);

  // ── Play MP3 Base64 ────────────────────────────────────────────────────────
  const playAudio = useCallback((base64: string) => {
    if (isMutedRef.current) return;

    try {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
      }

      const audio = new Audio(`data:audio/mpeg;base64,${base64}`);
      activeAudioRef.current = audio;

      audio.onplay = () => setIsSpeaking(true);
      audio.onended = () => setIsSpeaking(false);
      audio.onerror = () => {
        setIsSpeaking(false);
        console.error('[TheVoice] HTML5 Audio playback error');
      };

      audio.play().catch(err => {
        console.warn('[TheVoice] Auto-play was blocked or failed:', err);
        setIsSpeaking(false);
      });
    } catch (e) {
      console.error('[TheVoice] Failed to play audio:', e);
      setIsSpeaking(false);
    }
  }, []);

  // ── Fetch Speech & Speak ───────────────────────────────────────────────────
  const speak = useCallback(async (text: string) => {
    // Add to chat history
    setMessages(prev => [...prev, { role: 'voice', text }]);

    if (isMutedRef.current) return;

    try {
      const res = await fetch('/api/voice/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (data.audioBase64) {
        playAudio(data.audioBase64);
      }
    } catch (e) {
      console.warn('[TheVoice] Fetch TTS error:', e);
    }
  }, [playAudio]);

  // ── Open / greet ──────────────────────────────────────────────────────────
  const openPanel = useCallback(() => {
    if (optedIn === null) { setShowConsent(true); return; }
    if (!optedIn) return;
    setIsOpen(true);
    if (!greetedRef.current) {
      greetedRef.current = true;
      speak(GREETINGS[Math.floor(Math.random() * GREETINGS.length)]);
    }
  }, [optedIn, speak]);

  // ── Studio state reactions ─────────────────────────────────────────────────
  useEffect(() => {
    if (!optedIn || !isOpen) return;
    if (isLive && !prevLiveRef.current) speak(STUDIO_CONTEXT_LINES.live);
    if (!isLive && prevLiveRef.current !== undefined && prevLiveRef.current) speak(STUDIO_CONTEXT_LINES.endLive);
    prevLiveRef.current = isLive;
  }, [isLive, optedIn, isOpen, speak]);

  useEffect(() => {
    if (!optedIn || !isOpen || !studioStatus) return;
    if (studioStatus !== prevStatRef.current) {
      const line = STUDIO_CONTEXT_LINES[studioStatus];
      if (line) speak(line);
    }
    prevStatRef.current = studioStatus;
  }, [studioStatus, optedIn, isOpen, speak]);

  // ── Handle user message → Gemini text reply → speak ───────────────────────
  const handleUserMessage = useCallback(async (text: string) => {
    setMessages(prev => [...prev, { role: 'user', text }]);
    setIsLoading(true);
    try {
      const res = await fetch('/api/voice/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          context: { isLive, studioStatus, username },
        }),
      });
      const data = await res.json();
      setMessages(prev => [...prev, { role: 'voice', text: data.reply || "Stay in your zone." }]);
      if (data.audioBase64) {
        playAudio(data.audioBase64);
      }
    } catch {
      setMessages(prev => [...prev, { role: 'voice', text: "Stay in your zone." }]);
    } finally {
      setIsLoading(false);
    }
  }, [isLive, studioStatus, username, playAudio]);

  useEffect(() => { onMsgRef.current = handleUserMessage; }, [handleUserMessage]);

  // ── Consent ───────────────────────────────────────────────────────────────
  const accept = () => {
    localStorage.setItem(VOICE_OPT_IN_KEY, 'true');
    setOptedIn(true);
    setShowConsent(false);
    setIsOpen(true);
    greetedRef.current = true;
    speak("Hey. I'm The Voice. I'll guide you through the studio.");
  };

  const decline = () => {
    localStorage.setItem(VOICE_OPT_IN_KEY, 'false');
    setOptedIn(false);
    setShowConsent(false);
  };

  const send = () => {
    const t = inputText.trim();
    if (!t || isLoading) return;
    setInputText('');
    handleUserMessage(t);
  };

  const mic = () => {
    if (!recRef.current || isListening) return;
    setIsListening(true);
    try { recRef.current.start(); } catch {}
  };

  if (optedIn === false) return null;

  return (
    <>
      {/* Orb */}
      <div className="relative">
        <VoiceOrb isSpeaking={isSpeaking} isLoading={isLoading} isOpen={isOpen} onClick={openPanel} />
        {optedIn === null && !showConsent && (
          <motion.span
            initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.5 }}
            className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-medium text-muted bg-surface border border-border px-2 py-0.5 rounded-full pointer-events-none"
          >
            The Voice
          </motion.span>
        )}
      </div>

      {/* Consent Modal */}
      <AnimatePresence>
        {showConsent && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[5000] flex items-end sm:items-center justify-center p-4 bg-background/60 backdrop-blur-md"
            onClick={e => { if (e.target === e.currentTarget) setShowConsent(false); }}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              className="w-full max-w-sm bg-surface border border-border rounded-3xl p-8 shadow-2xl"
            >
              <div className="flex flex-col items-center text-center gap-6">
                <div className="relative">
                  <motion.div
                    animate={{ scale: [1, 1.3, 1], opacity: [0.1, 0.2, 0.1] }}
                    transition={{ duration: 2.5, repeat: Infinity }}
                    className="absolute inset-0 rounded-full bg-foreground pointer-events-none"
                  />
                  <div className="relative w-14 h-14 rounded-full bg-foreground flex items-center justify-center">
                    <div className="w-4 h-4 rounded-full bg-background" />
                  </div>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted mb-2">New in Studio</p>
                  <h3 className="text-xl font-bold text-foreground tracking-tight mb-2">Meet The Voice</h3>
                  <p className="text-sm text-muted leading-relaxed">
                    An AI guide that lives in your studio. Talks to you, reacts to your sessions,
                    keeps you in the zone.
                  </p>
                </div>
                <div className="flex gap-3 w-full">
                  <button onClick={decline} className="flex-1 py-3 rounded-2xl border border-border text-muted text-sm font-medium hover:text-foreground hover:border-foreground transition-all">
                    Not now
                  </button>
                  <button onClick={accept} className="flex-[2] py-3 rounded-2xl bg-foreground text-background text-sm font-bold hover:opacity-90 active:scale-[0.98] transition-all">
                    Let's talk
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Voice Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', damping: 26, stiffness: 220 }}
            className="fixed bottom-24 right-4 md:right-8 z-[4000] w-[calc(100vw-2rem)] max-w-sm"
          >
            <div className="bg-surface border border-border rounded-3xl shadow-2xl overflow-hidden">
              {/* Header */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <div className="w-7 h-7 rounded-full bg-foreground flex items-center justify-center">
                      <div className="w-2 h-2 rounded-full bg-background" />
                    </div>
                    {isSpeaking && (
                      <motion.div
                        animate={{ scale: [1, 1.6, 1], opacity: [0.3, 0, 0.3] }}
                        transition={{ duration: 1.2, repeat: Infinity }}
                        className="absolute inset-0 rounded-full bg-foreground/30"
                      />
                    )}
                  </div>
                  <div>
                    <p className="text-foreground text-sm font-semibold">The Voice</p>
                    <div className="flex items-center gap-2">
                      <VoiceWaveform active={isSpeaking} />
                      {isLoading && <span className="text-[10px] text-muted">thinking...</span>}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsMuted(m => !m)}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${isMuted ? 'text-foreground' : 'text-muted hover:text-foreground'}`}
                  >
                    {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                  <button onClick={() => setIsOpen(false)} className="w-7 h-7 rounded-full flex items-center justify-center text-muted hover:text-foreground transition-colors">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div className="h-52 overflow-y-auto px-4 py-4 space-y-3 custom-scrollbar">
                {messages.length === 0 && (
                  <div className="h-full flex items-center justify-center">
                    <p className="text-muted text-xs text-center">Tap the mic to speak, or just listen.</p>
                  </div>
                )}
                {messages.map((m, i) => (
                  <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                    className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm leading-snug border ${
                      m.role === 'voice'
                        ? 'bg-background border-border text-foreground rounded-tl-sm'
                        : 'bg-surface border-border text-muted rounded-tr-sm'
                    }`}>{m.text}</div>
                  </motion.div>
                ))}
                <div ref={bottomRef} />
              </div>

              {/* Input */}
              <div className="px-4 pb-4 pt-2 border-t border-border">
                <div className="flex items-center gap-2 bg-background border border-border rounded-2xl px-4 py-2.5 focus-within:border-foreground transition-all">
                  <input
                    type="text"
                    value={inputText}
                    onChange={e => setInputText(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && send()}
                    placeholder="Say something or type..."
                    className="flex-1 bg-transparent text-foreground text-xs outline-none placeholder:text-muted"
                  />
                  <div className="flex items-center gap-1.5">
                    {inputText.trim() && (
                      <button
                        onClick={send}
                        disabled={isLoading}
                        className="w-7 h-7 rounded-full flex items-center justify-center bg-foreground text-background transition-all hover:opacity-90 disabled:opacity-30"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={mic}
                      disabled={isLoading}
                      className={`w-7 h-7 rounded-full flex items-center justify-center transition-all flex-shrink-0 disabled:opacity-30 ${
                        isListening ? 'bg-foreground text-background' : 'text-muted hover:text-foreground'
                      }`}
                    >
                      {isListening
                        ? <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 0.6, repeat: Infinity }}><MicOff className="w-3.5 h-3.5" /></motion.div>
                        : <Mic className="w-3.5 h-3.5" />
                      }
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
