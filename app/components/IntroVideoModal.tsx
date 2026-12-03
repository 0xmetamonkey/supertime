'use client';

import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  X,
  Zap,
  Check,
  Video,
  User,
} from 'lucide-react';

interface IntroVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  videoUrl: string;
  username: string;
  profileImage?: string;
  displayName?: string;
  bio?: string;
  isVerified?: boolean;
}

export default function IntroVideoModal({
  isOpen,
  onClose,
  videoUrl,
  username,
  profileImage = '',
  displayName = '',
  bio = '',
  isVerified = false,
}: IntroVideoModalProps) {
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIsPlaying(true);
      setProgress(0);
      setCurrentTime(0);

      // Attempt autoplay with sound, fallback to muted if blocked by browser policy
      const timer = setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.currentTime = 0;
          videoRef.current
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => {
              // Browser blocked autoplay with audio; mute and retry
              if (videoRef.current) {
                videoRef.current.muted = true;
                setIsMuted(true);
                videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
              }
            });
        }
      }, 50);

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
        if (e.key === ' ' || e.code === 'Space') {
          e.preventDefault();
          togglePlay();
        }
      };
      window.addEventListener('keydown', handleKeyDown);

      return () => {
        clearTimeout(timer);
        window.removeEventListener('keydown', handleKeyDown);
      };
    } else {
      if (videoRef.current) {
        videoRef.current.pause();
      }
    }
  }, [isOpen]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!videoRef.current) return;
    const nextMuted = !videoRef.current.muted;
    videoRef.current.muted = nextMuted;
    setIsMuted(nextMuted);
  };

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const current = videoRef.current.currentTime;
    const total = videoRef.current.duration || 1;
    setCurrentTime(current);
    setProgress((current / total) * 100);
  };

  const handleLoadedMetadata = () => {
    if (!videoRef.current) return;
    setDuration(videoRef.current.duration || 0);
  };

  if (!isOpen || !videoUrl) return null;

  const formattedName = displayName || username;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/90 backdrop-blur-xl">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 15 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="relative w-full max-w-[390px] h-[82vh] max-h-[720px] bg-black rounded-[2.5rem] overflow-hidden shadow-2xl border border-white/15 flex flex-col select-none"
        >
          {/* Top Story Timeline Progress Bar */}
          <div className="absolute top-3 left-4 right-4 z-30 flex items-center gap-1.5 pointer-events-none">
            <div className="flex-1 h-1 bg-white/25 rounded-full overflow-hidden backdrop-blur-xs">
              <div
                className="h-full bg-white transition-all duration-100 ease-linear rounded-full"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* Top Header Controls Overlay */}
          <div className="absolute top-6 left-4 right-4 z-30 flex items-center justify-between pointer-events-auto">
            {/* Creator Profile Chip */}
            <div className="flex items-center gap-2.5 bg-black/40 backdrop-blur-md px-2.5 py-1.5 rounded-full border border-white/10 shadow-xs">
              <div className="w-7 h-7 rounded-full overflow-hidden bg-zinc-800 border border-white/20 shrink-0">
                {profileImage ? (
                  <img src={profileImage} alt={username} className="w-full h-full object-cover" />
                ) : (
                  <User className="w-full h-full p-1 text-zinc-400" />
                )}
              </div>
              <div className="flex items-center gap-1 pr-1">
                <span className="text-xs font-semibold text-white tracking-tight">{username}</span>
                {isVerified && (
                  <Check className="w-3.5 h-3.5 bg-white text-black rounded-full p-0.5" />
                )}
                <span className="text-[10px] text-purple-300 font-medium ml-1 px-1.5 py-0.5 rounded-full bg-purple-500/20 border border-purple-500/30">
                  Intro
                </span>
              </div>
            </div>

            {/* Right Buttons: Sound Toggle & Close */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMute}
                className="w-8 h-8 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md border border-white/10 text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-sm"
                title={isMuted ? 'Unmute' : 'Mute'}
                aria-label={isMuted ? 'Unmute video' : 'Mute video'}
              >
                {isMuted ? <VolumeX className="w-4 h-4 text-red-300" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md border border-white/10 text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-sm"
                title="Close"
                aria-label="Close intro video"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Video Player Canvas */}
          <div
            onClick={togglePlay}
            className="relative flex-1 w-full h-full bg-black cursor-pointer overflow-hidden flex items-center justify-center group"
          >
            <video
              ref={videoRef}
              src={videoUrl}
              className="w-full h-full object-cover"
              playsInline
              loop
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={handleLoadedMetadata}
              onEnded={() => setIsPlaying(false)}
            />

            {/* Tap to Pause / Play Overlay Graphic */}
            <AnimatePresence>
              {!isPlaying && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="absolute inset-0 flex items-center justify-center bg-black/35 backdrop-blur-[2px] pointer-events-none"
                >
                  <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-md border border-white/30 text-white flex items-center justify-center shadow-xl">
                    <Play className="w-7 h-7 ml-1 fill-white" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Bottom Gradient Fade */}
            <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/90 via-black/40 to-transparent pointer-events-none" />

            {/* Bottom Info & Close Pill */}
            <div className="absolute inset-x-0 bottom-0 p-5 z-20 pointer-events-none space-y-3">
              <div>
                <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-1.5">
                  <span>{formattedName}</span>
                </h3>
                {bio && (
                  <p className="text-xs text-white/80 line-clamp-2 mt-0.5 leading-relaxed font-normal">
                    {bio}
                  </p>
                )}
              </div>

              <div className="pt-1 flex items-center gap-2 pointer-events-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2.5 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-white text-xs font-semibold tracking-wide transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <span>Explore @{username}&apos;s Profile</span>
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
