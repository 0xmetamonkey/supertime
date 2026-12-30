'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import dynamic from 'next/dynamic';
import {
  Zap, Check, LogOut, Radio, Sparkles, Link2, ArrowRight
} from 'lucide-react';
import { AblyProvider, useAbly } from '@/app/lib/ably';
import SharedOmniPad from '@/app/components/SharedOmniPad';

const CallStage = dynamic(() => import('@/app/components/SuperCall/CallStage'), { ssr: false });

interface TalkTimeClientProps {
  roomId: string;
  isHost: boolean;
  hostUsername: string;
  sessionTitle: string;
  creatorUsername: string;
  initialText?: string;
}

// Inner component — needs Ably context
function TalkTimeRoom({
  roomId, isHost, sessionTitle, creatorUsername, participantName, initialText
}: TalkTimeClientProps & { participantName: string }) {
  const { publish, subscribe } = useAbly();
  const [elapsed, setElapsed] = useState(0);
  const [copied, setCopied] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [callType] = useState<'audio' | 'video'>('video');
  const [uid] = useState(() =>
    isHost ? `host-${creatorUsername}` : `guest-${participantName}-${Date.now()}`
  );

  const inviteUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/talktime/${roomId}`
    : '';

  // Session timer
  useEffect(() => {
    const t = setInterval(() => setElapsed(s => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      alert(inviteUrl);
    }
  };

  const handleLeave = () => {
    setIsEnded(true);
    setTimeout(() => { window.location.href = '/'; }, 1500);
  };

  if (isEnded) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center font-sans text-foreground">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center space-y-4"
        >
          <div className="w-16 h-16 bg-surface border border-border rounded-2xl flex items-center justify-center mx-auto">
            <Sparkles className="w-7 h-7 text-violet-400" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight">That was a great TalkTime.</h2>
          <p className="text-muted text-sm">Returning to Supertime...</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 h-[100dvh] w-full bg-black text-foreground font-sans flex flex-col overflow-hidden overscroll-none">
      {/* MAIN CONTENT — Full-screen Call */}
      <main className="relative z-10 flex-1 flex flex-col overflow-hidden">
        <div className="w-full flex-1 flex flex-col bg-black relative min-h-0">
          <CallStage
            channelName={roomId}
            uid={uid}
            type={callType}
            isCreator={isHost}
            onDisconnect={handleLeave}
          />
        </div>
      </main>
    </div>
  );
}

// Guest name gate — shown to non-hosts before entering
function GuestNameGate({
  sessionTitle,
  creatorUsername,
  onConfirm,
}: {
  sessionTitle: string;
  creatorUsername: string;
  onConfirm: (name: string) => void;
}) {
  const [name, setName] = useState('');

  return (
    <div className="min-h-screen bg-background text-foreground font-sans flex items-center justify-center p-6">
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-20%] right-[-10%] w-[60%] h-[60%] bg-violet-600/8 blur-[160px] rounded-full" />
        <div className="absolute bottom-[-20%] left-[-10%] w-[60%] h-[60%] bg-rose-500/6 blur-[160px] rounded-full" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-md"
      >
        {/* Card */}
        <div className="bg-surface/80 backdrop-blur-2xl border border-border/70 rounded-3xl p-8 shadow-2xl space-y-8">

          {/* Header */}
          <div className="flex flex-col items-center text-center space-y-4">
            <div className="relative">
              <div className="w-16 h-16 bg-gradient-to-br from-violet-500/20 to-rose-500/20 border border-violet-500/30 rounded-2xl flex items-center justify-center shadow-lg">
                <Radio className="w-8 h-8 text-violet-400" />
              </div>
              <div className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full flex items-center justify-center">
                <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-center gap-2 mb-1">
                <span className="text-xs font-bold uppercase tracking-widest text-violet-400 px-2 py-0.5 bg-violet-500/10 border border-violet-500/20 rounded-full">TalkTime</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight mt-2">{sessionTitle}</h1>
              <p className="text-sm text-muted mt-1">
                <span className="font-medium text-foreground">{creatorUsername}</span> is waiting for you
              </p>
            </div>
          </div>

          {/* Name input */}
          <div className="space-y-3">
            <label className="text-xs font-semibold text-muted uppercase tracking-wider block">
              What should we call you?
            </label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && name.trim() && onConfirm(name.trim())}
              placeholder="Your name..."
              autoFocus
              maxLength={32}
              className="w-full bg-background/60 border border-border rounded-xl px-4 py-3 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-violet-500/60 focus:ring-2 focus:ring-violet-500/10 transition-all text-sm font-medium"
            />
          </div>

          {/* Join button */}
          <button
            onClick={() => name.trim() && onConfirm(name.trim())}
            disabled={!name.trim()}
            className="w-full flex items-center justify-center gap-2.5 py-3.5 bg-gradient-to-r from-violet-600 to-rose-500 text-white font-bold rounded-2xl shadow-lg hover:shadow-violet-500/25 hover:opacity-95 active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed text-sm tracking-wide"
          >
            <Sparkles className="w-4 h-4" />
            Join the TalkTime
            <ArrowRight className="w-4 h-4" />
          </button>

          <p className="text-center text-xs text-muted">
            No account needed · Your microphone & camera will be requested
          </p>
        </div>
      </motion.div>
    </div>
  );
}

// Root export — handles both host (direct entry) and guest (name gate)
export default function TalkTimeClient({
  roomId,
  isHost,
  hostUsername,
  sessionTitle,
  creatorUsername,
  initialText,
}: TalkTimeClientProps) {
  const [participantName, setParticipantName] = useState<string | null>(
    isHost ? hostUsername : null
  );

  if (!participantName) {
    return (
      <GuestNameGate
        sessionTitle={sessionTitle}
        creatorUsername={creatorUsername}
        onConfirm={name => setParticipantName(name)}
      />
    );
  }

  const ablyClientId = `talktime-${isHost ? 'host' : 'guest'}-${participantName.toLowerCase().replace(/\s+/g, '-')}-${roomId.slice(-6)}`;

  return (
    <AblyProvider clientId={ablyClientId}>
      <TalkTimeRoom
        roomId={roomId}
        isHost={isHost}
        hostUsername={hostUsername}
        sessionTitle={sessionTitle}
        creatorUsername={creatorUsername}
        participantName={participantName}
        initialText={initialText}
      />
    </AblyProvider>
  );
}
