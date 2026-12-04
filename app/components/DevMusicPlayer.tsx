'use client';

import React, { useState, useEffect, useRef } from 'react';

export default function DevMusicPlayer() {
  // Only show in development
  if (process.env.NODE_ENV !== 'development') return null;

  const [isPlaying, setIsPlaying] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscillatorRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);

  // Gentle ambient synth drone + slow chord progression using Web Audio API
  useEffect(() => {
    if (!isPlaying) return;

    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new AudioContext();
    audioCtxRef.current = ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.08, ctx.currentTime); // soft volume
    masterGain.connect(ctx.destination);

    // Chord progression: Am → F → C → G (gentle, looping)
    const progression: { freq: number; type: OscillatorType }[][] = [
      [{ freq: 220, type: 'sine' as OscillatorType }, { freq: 329.63, type: 'sine' }, { freq: 440, type: 'sine' }], // Am
      [{ freq: 174.61, type: 'sine' }, { freq: 261.63, type: 'sine' }, { freq: 349.23, type: 'sine' }], // F
      [{ freq: 261.63, type: 'sine' }, { freq: 329.63, type: 'sine' }, { freq: 392.0, type: 'sine' }], // C
      [{ freq: 196.0, type: 'sine' }, { freq: 246.94, type: 'sine' }, { freq: 293.66, type: 'sine' }], // G
    ];

    let chordIndex = 0;

    const playChord = (chord: { freq: number; type: OscillatorType }[]) => {
      chord.forEach((note) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = note.type;
        osc.frequency.setValueAtTime(note.freq, ctx.currentTime);
        gain.gain.setValueAtTime(0.03, ctx.currentTime);
        osc.connect(gain);
        gain.connect(masterGain);
        osc.start();
        oscillatorRef.current = osc;
        gainRef.current = gain;
      });
    };

    playChord(progression[chordIndex]);

    // Slowly rotate chords every 6 seconds
    const interval = setInterval(() => {
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        clearInterval(interval);
        return;
      }
      chordIndex = (chordIndex + 1) % progression.length;
      // Fade out current, fade in next
      if (gainRef.current) {
        gainRef.current.gain.linearRampToValueAtTime(0, ctx.currentTime + 1);
      }
      setTimeout(() => playChord(progression[chordIndex]), 1000);
    }, 6000);

    return () => {
      clearInterval(interval);
      if (oscillatorRef.current) oscillatorRef.current.stop();
      ctx.close();
    };
  }, [isPlaying]);

  const toggle = () => {
    setIsPlaying((prev) => {
      if (!prev) {
        // Start audio context on user gesture
        return true;
      }
      return false;
    });
  };

  return (
    <div
      className="fixed bottom-4 right-4 z-[100] flex items-center gap-2 bg-black/80 backdrop-blur-md border border-white/10 rounded-full px-4 py-2 text-white shadow-2xl hover:bg-black/90 transition-colors group"
      title="Dev music — local only"
    >
      <button
        onClick={toggle}
        className="w-6 h-6 rounded-full bg-white/20 hover:bg-white/40 flex items-center justify-center text-white transition-all active:scale-95"
        aria-label={isPlaying ? 'Stop music' : 'Play music'}
      >
        {isPlaying ? (
          <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
            <rect x="6" y="4" width="4" height="16" />
            <rect x="14" y="4" width="4" height="16" />
          </svg>
        ) : (
          <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
            <polygon points="5,3 19,12 5,21" />
          </svg>
        )}
      </button>
      <span className="text-[10px] font-mono text-white/70 group-hover:text-white">
        {isPlaying ? '🎵 Dev music on' : '🎵 Dev music off'}
      </span>
    </div>
  );
}
