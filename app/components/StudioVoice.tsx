'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Mic, MicOff, Volume2, VolumeX, Loader2 } from 'lucide-react';

// ── Scripted lines ────────────────────────────────────────────────────────────
const GREETINGS = [
  "Hey, good to see you in the studio.",
  "You're in. Let's make something.",
  "Welcome back. The studio's yours.",
];

const STUDIO_CONTEXT_LINES: Record<string, string> = {
  live:     "You're live right now. The audience is watching — stay focused.",
  endLive:  "Stream's off. Good session.",
  chilling: "Chilling mode. You're visible but not taking calls. Breathe.",
  offline:  "You're offline. No one can reach you right now.",
  online:   "Your calls are open. Someone could knock any moment.",
};

const VOICE_OPT_IN_KEY = 'supertime:voice:opted-in';

// ── Decode Gemini PCM base64 → AudioBuffer and play ─────────────────────────
// Gemini TTS returns raw 16-bit signed PCM @ 24kHz, mono
async function playPCMBase64(
  base64: string,
  audioCtxRef: React.MutableRefObject<AudioContext | null>,
  onStart: () => void,
  onEnd: () => void,
  isMuted: boolean
) {
  if (isMuted) return;

  try {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioContext({ sampleRate: 24000 });
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') await ctx.resume();

    // Decode base64 → Uint8Array
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    // Convert 16-bit LE PCM → float32 samples
    const samples = bytes.length / 2;
    const buffer = ctx.createBuffer(1, samples, 24000);
    const channelData = buffer.getChannelData(0);
    const view = new DataView(bytes.buffer);
    for (let i = 0; i < samples; i++) {
      channelData[i] = view.getInt16(i * 2, true) / 32768;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = onEnd;
    onStart();
    source.start();
  } catch (e) {
    console.warn('[TheVoice] Audio playback error:', e);
    onEnd();
  }
}

// ── Waveform bars ─────────────────────────────────────────────────────────────
function VoiceWaveform({ active }: { active: boolean }) {
  const bars = [0.4, 0.7, 1, 0.8, 0.5, 0.9, 0.6, 1, 0.4, 0.7];
  return (
    <div className="flex items-center gap-[3px] h-4">
      {bars.map((h, i) => (
        <motion.div
          key={i}
          className="w-[2px] rounded-full bg-foreground"
          animate={active ? {
            scaleY: [h * 0.3, h, h * 0.5, h * 0.9, h * 0.2, h],
            opacity: [0.3, 0.8, 0.5, 0.8, 0.4, 0.8],
          } : { scaleY: 0.15, opacity: 0.15 }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.1, ease: 'easeInOut' }}
          style={{ height: '100%', originY: 1 }}
        />
      ))}
    </div>
  );
}

// ── Orb ──────────────────────────────────────────────────────────────────────
function VoiceOrb({ isSpeaking, isLoading, onClick, isOpen }: {
  isSpeaking: boolean;
  isLoading: boolean;
  isOpen: boolean;
  onClick: () => void;
}) {
  return (
    <motion.button
      onClick={onClick}
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.94 }}
      title="The Voice"
      className="relative w-10 h-10 rounded-full flex items-center justify-center focus:outline-none"
      aria-label="Open The Voice guide"
    >
      <AnimatePresence>
        {isSpeaking && (
          <motion.div
            key="glow"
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
        {isLoading ? (
          <Loader2 className={`w-3.5 h-3.5 animate-spin ${isOpen ? 'text-background' : 'text-muted'}`} />
        ) : (
          <motion.div
            animate={isSpeaking ? { scale: [1, 1.25, 1] } : { scale: 1 }}
            transition={{ duration: 0.7, repeat: Infinity, ease: 'easeInOut' }}
            className={`w-2.5 h-2.5 rounded-full ${isOpen ? 'bg-background' : 'bg-foreground'}`}
          />
        )}
      </div>
    </motion.button>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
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
  const [transcript, setTranscript]   = useState('');
  const [messages, setMessages]       = useState<{ role: 'voice' | 'user'; text: string }[]>([]);

  const audioCtxRef          = useRef<AudioContext | null>(null);
  const recognitionRef       = useRef<any>(null);
  const prevLiveRef          = useRef(isLive);
  const prevStatusRef        = useRef(studioStatus);
  const hasGreetedRef        = useRef(false);
  const messagesEndRef       = useRef<HTMLDivElement>(null);
  const isMutedRef           = useRef(isMuted);
  const handleUserMessageRef = useRef<(text: string) => void>(() => {});

  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);

  // ── Init STT ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const saved = localStorage.getItem(VOICE_OPT_IN_KEY);
    if (saved === 'true') setOptedIn(true);
    else if (saved === 'false') setOptedIn(false);
    else setOptedIn(null);

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = 'en-US';
      rec.onresult = (e: any) => {
        const said = e.results[0][0].transcript;
        setTranscript(said);
        setIsListening(false);
        handleUserMessageRef.current(said);
      };
      rec.onerror = () => setIsListening(false);
      rec.onend   = () => setIsListening(false);
      recognitionRef.current = rec;
    }

    return () => {
      audioCtxRef.current?.close();
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ── Speak via Gemini TTS ───────────────────────────────────────────────────
  const speak = useCallback(async (text: string) => {
    if (isMutedRef.current) {
      // Still show message even if muted
      setMessages(prev => [...prev, { role: 'voice', text }]);
      return;
    }

    setIsLoading(true);
    setMessages(prev => [...prev, { role: 'voice', text }]);

    try {
      const res = await fetch('/api/voice/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();

      if (data.audioBase64) {
        await playPCMBase64(
          data.audioBase64,
          audioCtxRef,
          () => { setIsLoading(false); setIsSpeaking(true); },
          () => setIsSpeaking(false),
          isMutedRef.current
        );
      } else {
        setIsLoading(false);
      }
    } catch (e) {
      console.warn('[TheVoice] speak error:', e);
      setIsLoading(false);
    }
  }, []);

  // ── Open → greet ──────────────────────────────────────────────────────────
  const handleOpen = useCallback(() => {
    if (optedIn === null) { setShowConsent(true); return; }
    if (optedIn === false) return;
    setIsOpen(true);
    if (!hasGreetedRef.current) {
      hasGreetedRef.current = true;
      const greeting = GREETINGS[Math.floor(Math.random() * GREETINGS.length)];
      speak(greeting);
    }
  }, [optedIn, speak]);

  // ── React to studio state changes ─────────────────────────────────────────
  useEffect(() => {
    if (!optedIn || !isOpen) return;
    if (isLive && !prevLiveRef.current) speak(STUDIO_CONTEXT_LINES.live);
    if (!isLive && prevLiveRef.current) speak(STUDIO_CONTEXT_LINES.endLive);
    prevLiveRef.current = isLive;
  }, [isLive, optedIn, isOpen, speak]);

  useEffect(() => {
    if (!optedIn || !isOpen) return;
    if (studioStatus && studioStatus !== prevStatusRef.current) {
      const line = STUDIO_CONTEXT_LINES[studioStatus];
      if (line) speak(line);
    }
    prevStatusRef.current = studioStatus;
  }, [studioStatus, optedIn, isOpen, speak]);

  // ── AI response ───────────────────────────────────────────────────────────
  const handleUserMessage = useCallback(async (userText: string) => {
    setMessages(prev => [...prev, { role: 'user', text: userText }]);
    setIsLoading(true);

    try {
      const res = await fetch('/api/voice/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          context: { isLive, studioStatus, username },
        }),
      });

      const data = await res.json();
      const reply: string = data.reply || "Stay in your zone.";

      setMessages(prev => [...prev, { role: 'voice', text: reply }]);

      if (data.audioBase64 && !isMutedRef.current) {
        await playPCMBase64(
          data.audioBase64,
          audioCtxRef,
          () => { setIsLoading(false); setIsSpeaking(true); },
          () => setIsSpeaking(false),
          isMutedRef.current
        );
      } else {
        setIsLoading(false);
      }
    } catch {
      setIsLoading(false);
      setMessages(prev => [...prev, { role: 'voice', text: "Stay in your zone." }]);
    }
  }, [isLive, studioStatus, username]);

  useEffect(() => { handleUserMessageRef.current = handleUserMessage; }, [handleUserMessage]);

  // ── Consent ───────────────────────────────────────────────────────────────
  const acceptVoice = () => {
    localStorage.setItem(VOICE_OPT_IN_KEY, 'true');
    setOptedIn(true);
    setShowConsent(false);
    setIsOpen(true);
    hasGreetedRef.current = true;
    speak("Hey. I'm The Voice. I'll guide you through the studio whenever you need me.");
  };

  const declineVoice = () => {
    localStorage.setItem(VOICE_OPT_IN_KEY, 'false');
    setOptedIn(false);
    setShowConsent(false);
  };

  const toggleMute = () => setIsMuted(m => !m);

  const startListening = () => {
    if (!recognitionRef.current || isListening) return;
    setTranscript('');
    setIsListening(true);
    try { recognitionRef.current.start(); } catch {}
  };

  if (optedIn === false) return null;

  return (
    <>
      {/* ── Orb ── */}
      <div className="relative">
        <VoiceOrb
          isSpeaking={isSpeaking}
          isLoading={isLoading}
          isOpen={isOpen}
          onClick={handleOpen}
        />
        {optedIn === null && !showConsent && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.5 }}
            className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-medium text-muted bg-surface border border-border px-2 py-0.5 rounded-full pointer-events-none"
          >
            The Voice
          </motion.div>
        )}
      </div>

      {/* ── Consent Modal ── */}
      <AnimatePresence>
        {showConsent && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[5000] flex items-end sm:items-center justify-center p-4 bg-background/60 backdrop-blur-md"
            onClick={e => { if (e.target === e.currentTarget) setShowConsent(false); }}
          >
            <motion.div
              initial={{ y: 40, scale: 0.95, opacity: 0 }}
              animate={{ y: 0, scale: 1, opacity: 1 }}
              exit={{ y: 40, scale: 0.95, opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              className="w-full max-w-sm bg-surface border border-border rounded-3xl p-8 shadow-2xl"
            >
              <div className="flex flex-col items-center text-center gap-6">
                <div className="relative">
                  <motion.div
                    animate={{ scale: [1, 1.25, 1], opacity: [0.1, 0.25, 0.1] }}
                    transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute inset-0 rounded-full bg-foreground pointer-events-none"
                  />
                  <div className="relative w-14 h-14 rounded-full bg-foreground border border-border flex items-center justify-center">
                    <div className="w-4 h-4 rounded-full bg-background" />
                  </div>
                </div>

                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted mb-2">New in Studio</p>
                  <h3 className="text-xl font-bold text-foreground tracking-tight mb-2">Meet The Voice</h3>
                  <p className="text-sm text-muted leading-relaxed">
                    An AI guide that lives in your studio. Reacts to your sessions, answers your questions,
                    and keeps you in the zone. Powered by Gemini.
                  </p>
                </div>

                <div className="flex gap-3 w-full">
                  <button
                    onClick={declineVoice}
                    className="flex-1 py-3 rounded-2xl border border-border text-muted text-sm font-medium hover:text-foreground hover:border-foreground transition-all"
                  >
                    Not now
                  </button>
                  <button
                    onClick={acceptVoice}
                    className="flex-[2] py-3 rounded-2xl bg-foreground text-background text-sm font-bold hover:opacity-90 active:scale-[0.98] transition-all"
                  >
                    Let's talk
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Voice Panel ── */}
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
                    <p className="text-foreground text-sm font-semibold tracking-tight">The Voice</p>
                    <div className="flex items-center gap-2">
                      <VoiceWaveform active={isSpeaking} />
                      {isLoading && (
                        <span className="text-[10px] text-muted">thinking...</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={toggleMute}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                      isMuted ? 'text-foreground' : 'text-muted hover:text-foreground'
                    }`}
                    title={isMuted ? 'Unmute' : 'Mute'}
                  >
                    {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={() => setIsOpen(false)}
                    className="w-7 h-7 rounded-full flex items-center justify-center text-muted hover:text-foreground transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div className="h-52 overflow-y-auto px-4 py-4 space-y-3 custom-scrollbar">
                {messages.length === 0 && (
                  <div className="flex items-center justify-center h-full">
                    <p className="text-muted text-xs text-center">Tap the mic to speak, or just listen.</p>
                  </div>
                )}
                {messages.map((msg, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm leading-snug border ${
                      msg.role === 'voice'
                        ? 'bg-background border-border text-foreground rounded-tl-sm'
                        : 'bg-surface border-border text-muted rounded-tr-sm'
                    }`}>
                      {msg.text}
                    </div>
                  </motion.div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div className="px-4 pb-4 pt-2 border-t border-border">
                <div className="flex items-center gap-2 bg-background border border-border rounded-2xl px-4 py-2.5 focus-within:border-foreground transition-all">
                  <input
                    type="text"
                    value={transcript}
                    onChange={e => setTranscript(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && transcript.trim()) {
                        handleUserMessage(transcript.trim());
                        setTranscript('');
                      }
                    }}
                    placeholder="Say something or type..."
                    className="flex-1 bg-transparent text-foreground text-xs outline-none placeholder:text-muted"
                  />
                  <button
                    onClick={startListening}
                    disabled={isLoading}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-all flex-shrink-0 disabled:opacity-30 ${
                      isListening ? 'bg-foreground text-background' : 'text-muted hover:text-foreground'
                    }`}
                    title="Speak"
                  >
                    {isListening ? (
                      <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 0.6, repeat: Infinity }}>
                        <MicOff className="w-3.5 h-3.5" />
                      </motion.div>
                    ) : (
                      <Mic className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
