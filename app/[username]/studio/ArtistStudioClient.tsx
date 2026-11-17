'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  Sparkles,
  Heart,
  Crown,
  Volume2,
  VolumeX,
  Radio,
  Lock,
  Users,
  Share2,
  Check,
  Copy,
  Zap,
  Play,
  PhoneCall,
  Loader2,
  MessageCircle,
  ExternalLink,
  ShieldCheck,
  Compass
} from 'lucide-react';
import { useClerk } from '@clerk/nextjs';
import type { IAgoraRTCClient, IRemoteVideoTrack, IRemoteAudioTrack } from 'agora-rtc-sdk-ng';
import StudioGroupChat from '@/app/components/studio/StudioGroupChat';
import ArtGallerySection from '@/app/components/art/ArtGallerySection';
import { AblyProvider } from '@/app/lib/ably';
import { useAlertDialog } from '@/app/components/AlertDialog';

interface ArtistStudioClientProps {
  creatorUsername: string;
  creatorDisplayName: string;
  creatorProfileImage: string;
  creatorBio: string;
  isVerified: boolean;
  studioAccessMode: 'solitude' | 'believers' | 'circle' | 'open';
  studioNowCreating: string;
  studioVibe: string;
  allowStudioChat: boolean;
  subscriptionPrice: number;
  artifacts: Array<{ id: string; url: string; timestamp: number; type: string }>;
  videoRate: number;
  audioRate: number;
  isLive: boolean;
  isOwner: boolean;
  isBelieverInitial: boolean;
  isSubscribedInitial: boolean;
  believersCountInitial: number;
  visitor: {
    userId: string | null;
    email: string | null;
    username: string | null;
    isLoggedIn: boolean;
  };
}

export default function ArtistStudioClient({
  creatorUsername,
  creatorDisplayName,
  creatorProfileImage,
  creatorBio,
  isVerified,
  studioAccessMode: initialAccessMode,
  studioNowCreating: initialNowCreating,
  studioVibe = 'calm',
  allowStudioChat = true,
  subscriptionPrice = 199,
  artifacts = [],
  videoRate,
  audioRate,
  isLive,
  isOwner,
  isBelieverInitial,
  isSubscribedInitial,
  believersCountInitial,
  visitor,
}: ArtistStudioClientProps) {
  const router = useRouter();
  const { openSignIn } = useClerk();
  const { alert: customAlert, AlertDialog } = useAlertDialog();

  const [isBeliever, setIsBeliever] = useState(isBelieverInitial);
  const [isSubscribed, setIsSubscribed] = useState(isSubscribedInitial);
  const [believersCount, setBelieversCount] = useState(believersCountInitial);
  const [isJoiningBeliever, setIsJoiningBeliever] = useState(false);
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Agora Live Streaming Viewer State
  const [agoraClient, setAgoraClient] = useState<IAgoraRTCClient | null>(null);

  useEffect(() => {
    let mounted = true;
    import('agora-rtc-sdk-ng').then((mod) => {
      if (mounted) {
        const AgoraRTC = mod.default;
        try {
          setAgoraClient(AgoraRTC.createClient({ mode: 'live', codec: 'vp8', role: 'audience' }));
        } catch (e) {
          console.error('[Artist Studio] Failed to init Agora client:', e);
        }
      }
    });
    return () => {
      mounted = false;
    };
  }, []);
  const [remoteVideo, setRemoteVideo] = useState<IRemoteVideoTrack | null>(null);
  const [remoteAudioTracks, setRemoteAudioTracks] = useState<IRemoteAudioTrack[]>([]);
  const [isStreamConnected, setIsStreamConnected] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const videoStageRef = useRef<HTMLDivElement>(null);

  const viewerUsername = visitor.username || (visitor.email ? visitor.email.split('@')[0] : 'Believer');

  // Compute access
  const hasAccess =
    isOwner ||
    initialAccessMode === 'open' ||
    (initialAccessMode === 'believers' && (isBeliever || isSubscribed)) ||
    (initialAccessMode === 'circle' && isSubscribed);

  // Agora Stream Listener
  useEffect(() => {
    if (!hasAccess || !isLive || !agoraClient) return;

    let active = true;
    const channelName = `room-${creatorUsername.toLowerCase()}`;

    const joinLiveStream = async () => {
      try {
        const uid = `guest-${Math.random().toString(36).slice(2, 8)}`;
        const res = await fetch(`/api/agora/token?channelName=${encodeURIComponent(channelName)}&uid=${uid}`);
        if (!res.ok) return;
        const data = await res.json();
        if (!data.token || !active) return;

        agoraClient.on('user-published', async (user, mediaType) => {
          if (!active) return;
          try {
            await agoraClient.subscribe(user, mediaType);
            if (mediaType === 'video' && user.videoTrack) {
              setRemoteVideo(user.videoTrack);
              if (videoStageRef.current) {
                user.videoTrack.play(videoStageRef.current);
              }
            }
            if (mediaType === 'audio' && user.audioTrack) {
              setRemoteAudioTracks((prev) => [...prev, user.audioTrack!]);
              user.audioTrack.play();
            }
          } catch (subErr) {
            console.warn('[StudioStream] Subscription err:', subErr);
          }
        });

        agoraClient.on('user-unpublished', (user, mediaType) => {
          if (mediaType === 'video') setRemoteVideo(null);
        });

        await agoraClient.join(data.appId, channelName, data.token, data.uid);
        if (active) setIsStreamConnected(true);
      } catch (err) {
        console.warn('[StudioStream] Agora join err:', err);
      }
    };

    joinLiveStream();

    return () => {
      active = false;
      if (agoraClient) {
        agoraClient.leave().catch(() => {});
        agoraClient.removeAllListeners();
      }
    };
  }, [hasAccess, isLive, creatorUsername, agoraClient]);

  // Video track element attach
  useEffect(() => {
    if (remoteVideo && videoStageRef.current) {
      remoteVideo.play(videoStageRef.current);
    }
  }, [remoteVideo]);

  const toggleAudio = () => {
    remoteAudioTracks.forEach((track) => {
      if (isAudioMuted) {
        track.play();
      } else {
        track.stop();
      }
    });
    setIsAudioMuted(!isAudioMuted);
  };

  const handleJoinBeliever = async () => {
    if (!visitor.isLoggedIn) {
      openSignIn({ forceRedirectUrl: window.location.pathname });
      return;
    }

    setIsJoiningBeliever(true);
    try {
      const res = await fetch('/api/user/admire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: creatorUsername, action: 'believe' }),
      });
      const data = await res.json();
      if (data.success) {
        setIsBeliever(true);
        setBelieversCount(data.believersCount || believersCount + 1);
        customAlert({
          title: 'Welcome, Believer!',
          message: `You now have full access to @${creatorUsername}'s Studio sanctuary.`,
          variant: 'success',
        });
      }
    } catch (err) {
      console.error('Join believer err:', err);
    } finally {
      setIsJoiningBeliever(false);
    }
  };

  const handleSubscribeCircle = async () => {
    if (!visitor.isLoggedIn) {
      openSignIn({ forceRedirectUrl: window.location.pathname });
      return;
    }

    setIsSubscribing(true);
    try {
      const res = await fetch('/api/payment/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ creatorUsername }),
      });
      const order = await res.json();
      if (!order.orderId) {
        setIsSubscribing(false);
        customAlert({
          title: 'Checkout Failed',
          message: order.error || 'Failed to initialize subscription.',
          variant: 'error',
        });
        return;
      }

      const options = {
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: `Inner Circle: @${creatorUsername}`,
        description: `Studio Key & 30-Day Circle Pass`,
        prefill: {
          email: visitor.email || '',
          name: visitor.username || '',
        },
        handler: async (response: any) => {
          const verifyRes = await fetch('/api/payment/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'verify',
              creatorUsername,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });
          const result = await verifyRes.json();
          if (result.success) {
            setIsSubscribed(true);
            setIsBeliever(true);
            customAlert({
              title: 'Studio Key Unlocked!',
              message: `Welcome to the Inner Circle! You now hold full access to @${creatorUsername}'s Studio.`,
              variant: 'success',
            });
          }
          setIsSubscribing(false);
        },
        modal: { ondismiss: () => setIsSubscribing(false) },
        theme: { color: '#000000' },
      };

      const loadRazorpay = () =>
        new Promise((resolve) => {
          if ((window as any).Razorpay) return resolve(true);
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.onload = () => resolve(true);
          script.onerror = () => resolve(false);
          document.body.appendChild(script);
        });

      await loadRazorpay();
      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch (e) {
      console.error('Subscription error:', e);
      setIsSubscribing(false);
    }
  };

  const copyStudioLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // Vibe background gradients
  const vibeGradients: Record<string, string> = {
    calm: 'from-emerald-500/10 via-background to-teal-500/10',
    lofi: 'from-indigo-500/10 via-background to-purple-500/10',
    focus: 'from-zinc-500/10 via-background to-slate-500/10',
    amber: 'from-amber-500/10 via-background to-orange-500/10',
  };

  const activeVibe = vibeGradients[studioVibe] || vibeGradients.calm;
  const ablyClientId = (
    visitor.userId ||
    visitor.email ||
    `studio-visitor-${Math.random().toString(36).slice(2, 8)}`
  ).toLowerCase();

  return (
    <AblyProvider clientId={ablyClientId}>
      <div className={`min-h-screen bg-background text-foreground font-sans selection:bg-rose-500 selection:text-white relative overflow-hidden bg-gradient-to-b ${activeVibe}`}>
      {/* Ambient background blur circles */}
      <div className="absolute top-10 left-1/2 -translate-x-1/2 w-[600px] h-[350px] bg-foreground/5 rounded-full blur-[140px] pointer-events-none" />

      {/* TOP HEADER */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-md border-b border-border py-3.5 transition-colors">
        <div className="max-w-6xl mx-auto px-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href={`/${creatorUsername}`}
              className="p-2 -ml-2 rounded-xl hover:bg-surface border border-transparent hover:border-border text-muted hover:text-foreground transition-all flex items-center gap-1.5 text-xs font-semibold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Profile</span>
            </Link>

            <div className="h-4 w-[1px] bg-border" />

            <div className="flex items-center gap-2">
              <div className="relative w-8 h-8 rounded-xl overflow-hidden bg-surface border border-border">
                {creatorProfileImage ? (
                  <img src={creatorProfileImage} alt={creatorUsername} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-bold text-xs uppercase">
                    {creatorUsername[0]}
                  </div>
                )}
                {isLive && (
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-background rounded-full animate-pulse" />
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm text-foreground tracking-tight">@{creatorUsername}</span>
                {isVerified && (
                  <span title="Verified Artist" className="text-foreground inline-flex items-center">
                    <Check className="w-3.5 h-3.5 bg-foreground text-background rounded-full p-0.5" />
                  </span>
                )}
                <span className="text-xs text-muted font-normal">• Studio</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Believers Count */}
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface border border-border text-xs font-semibold text-muted">
              <Users className="w-3.5 h-3.5" />
              <span>{believersCount} Believers</span>
            </div>

            {/* Share Link */}
            <button
              onClick={copyStudioLink}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface border border-border text-xs font-semibold text-foreground hover:bg-background transition-colors"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copied' : 'Share'}</span>
            </button>

            {isOwner && (
              <Link
                href="/studio"
                className="px-3 py-1.5 rounded-xl bg-foreground text-background text-xs font-bold hover:opacity-90 transition-opacity flex items-center gap-1"
              >
                <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                <span>Host HUD</span>
              </Link>
            )}
          </div>
        </div>
      </nav>

      {/* MAIN CONTAINER */}
      <main className="max-w-6xl mx-auto px-5 pt-24 pb-28 relative z-10">
        {/* HOST PREVIEW BANNER */}
        {isOwner && (
          <div className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span className="text-xs font-semibold text-amber-600 dark:text-amber-300">
                You are viewing your Artist Studio as Host. Believers see this space when visiting your studio link.
              </span>
            </div>
            <Link
              href="/studio"
              className="px-3 py-1 rounded-xl bg-foreground text-background text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              Control Center &rarr;
            </Link>
          </div>
        )}

        {/* ── ACCESS GATES ── */}
        {!hasAccess ? (
          <div className="max-w-lg mx-auto mt-8">
            {initialAccessMode === 'solitude' && (
              <div className="p-8 rounded-3xl bg-surface border border-border text-center space-y-6 shadow-xl">
                <div className="w-16 h-16 rounded-3xl bg-background border border-border flex items-center justify-center mx-auto shadow-sm">
                  <Lock className="w-8 h-8 text-muted" />
                </div>
                <div className="space-y-2">
                  <span className="px-3 py-1 rounded-full bg-surface border border-border text-[11px] font-bold uppercase tracking-wider text-muted">
                    Solitude Mode
                  </span>
                  <h2 className="text-2xl font-bold tracking-tight text-foreground">Studio is Private</h2>
                  <p className="text-sm text-muted leading-relaxed">
                    @{creatorUsername} is currently in deep creative focus. The studio is closed to visitors right now. Check back soon or message them on their profile.
                  </p>
                </div>
                <Link
                  href={`/${creatorUsername}`}
                  className="w-full py-3 rounded-2xl bg-foreground text-background font-semibold text-sm inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
                >
                  <ArrowLeft className="w-4 h-4" /> Return to Profile
                </Link>
              </div>
            )}

            {initialAccessMode === 'circle' && (
              <div className="p-8 rounded-3xl bg-surface border border-border text-center space-y-6 shadow-xl relative overflow-hidden">
                <div className="absolute top-0 right-0 w-32 h-32 bg-purple-500/10 rounded-full blur-2xl" />
                <div className="w-16 h-16 rounded-3xl bg-purple-500/10 border border-purple-500/20 text-purple-500 flex items-center justify-center mx-auto shadow-sm">
                  <Crown className="w-8 h-8 fill-current" />
                </div>
                <div className="space-y-2">
                  <span className="px-3 py-1 rounded-full bg-purple-500/15 border border-purple-500/30 text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-300">
                    Artist Circle Exclusive
                  </span>
                  <h2 className="text-2xl font-bold tracking-tight text-foreground">Unlock @{creatorUsername}&apos;s Studio Key</h2>
                  <p className="text-sm text-muted leading-relaxed">
                    Access to this live studio space is reserved for members of @{creatorUsername}&apos;s Inner Circle. Join to hang out in the studio, join group chats, and listen to work-in-progress drafts.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-background border border-border text-left space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-foreground font-medium">
                    <Check className="w-4 h-4 text-green-500 shrink-0" />
                    <span>24/7 Studio sanctuary access & live sessions</span>
                  </div>
                  <div className="flex items-center gap-2 text-foreground font-medium">
                    <Check className="w-4 h-4 text-green-500 shrink-0" />
                    <span>Live Studio Group Chat with @{creatorUsername}</span>
                  </div>
                  <div className="flex items-center gap-2 text-foreground font-medium">
                    <Check className="w-4 h-4 text-green-500 shrink-0" />
                    <span>Work-in-progress stems & early highlight drops</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSubscribeCircle}
                  disabled={isSubscribing}
                  className="w-full py-3.5 rounded-2xl bg-foreground text-background font-bold text-sm flex items-center justify-center gap-2 shadow-lg hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isSubscribing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-amber-400 fill-amber-400" />
                      Unlock Studio Key • ₹{subscriptionPrice}/mo
                    </>
                  )}
                </button>
              </div>
            )}

            {initialAccessMode === 'believers' && (
              <div className="p-8 rounded-3xl bg-surface border border-border text-center space-y-6 shadow-xl relative overflow-hidden">
                <div className="w-16 h-16 rounded-3xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center mx-auto shadow-sm">
                  <Heart className="w-8 h-8 fill-current" />
                </div>
                <div className="space-y-2">
                  <span className="px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/30 text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-300">
                    Believers Only
                  </span>
                  <h2 className="text-2xl font-bold tracking-tight text-foreground">Welcome to @{creatorUsername}&apos;s Studio</h2>
                  <p className="text-sm text-muted leading-relaxed">
                    @{creatorUsername} opens their studio doors to all their Believers. Back the artist with 1 click to unlock instant studio access and join the live group chat.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleJoinBeliever}
                  disabled={isJoiningBeliever}
                  className="w-full py-3.5 rounded-2xl bg-foreground text-background font-bold text-sm flex items-center justify-center gap-2 shadow-lg hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isJoiningBeliever ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
                      Become a Believer & Enter Studio
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        ) : (
          /* ── STUDIO CONTENT (ACCESS GRANTED) ── */
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* LEFT / CENTER COLUMN: Studio Stage & Canvas (7 cols) */}
            <div className="lg:col-span-7 space-y-6">
              {/* NOW CREATING BAR */}
              <div className="p-4 rounded-2xl bg-surface/90 border border-border shadow-sm flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-widest text-muted block">
                      Now Creating
                    </span>
                    <p className="text-sm font-semibold text-foreground tracking-tight">
                      {initialNowCreating || 'In the flow state — creating new work.'}
                    </p>
                  </div>
                </div>

                {/* Believer status tag */}
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-background border border-border text-[11px] font-bold text-foreground">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Studio Key Active</span>
                </div>
              </div>

              {/* LIVE STREAM OR AMBIENT STUDIO STAGE */}
              <div className="relative aspect-video rounded-3xl bg-black border border-border overflow-hidden shadow-2xl flex flex-col items-center justify-center">
                {isLive && remoteVideo ? (
                  <>
                    <div ref={videoStageRef} className="w-full h-full object-cover" />
                    {/* Stream Controls Overlay */}
                    <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-20 pointer-events-none">
                      <div className="px-3 py-1 rounded-full bg-red-600/90 text-white text-[11px] font-bold tracking-wider uppercase flex items-center gap-1.5 shadow-md">
                        <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                        <span>Live Broadcast</span>
                      </div>
                      <button
                        onClick={toggleAudio}
                        className="pointer-events-auto p-2 rounded-xl bg-black/60 backdrop-blur-md text-white border border-white/10 hover:bg-black/80 transition-all"
                      >
                        {isAudioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                    </div>
                  </>
                ) : (
                  /* Ambient Studio Visual */
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center relative overflow-hidden bg-gradient-to-br from-neutral-900 via-neutral-950 to-black text-white">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--neo-blue)_0%,_transparent_70%)] opacity-20 blur-3xl pointer-events-none" />

                    <div className="w-20 h-20 rounded-3xl bg-white/10 border border-white/20 flex items-center justify-center mb-4 shadow-xl backdrop-blur-xl relative">
                      <Radio className="w-10 h-10 text-white" />
                      <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-400 border-2 border-black animate-pulse" />
                    </div>

                    <h3 className="text-xl font-bold tracking-tight text-white mb-1">
                      @{creatorDisplayName}&apos;s Studio Space
                    </h3>
                    <p className="text-xs text-neutral-400 max-w-sm mb-6">
                      {isLive
                        ? 'Connecting to live studio audio & video feed...'
                        : 'Studio doors are open. The artist is working in their space. Connect in the group chat!'}
                    </p>

                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => {
                          const callUrl = `/${creatorUsername}`;
                          router.push(callUrl);
                        }}
                        className="px-4 py-2 rounded-xl bg-white text-black font-bold text-xs hover:bg-neutral-200 transition-all flex items-center gap-1.5 shadow-md"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        Book 1:1 Session
                      </button>

                      <Link
                        href={`/${creatorUsername}`}
                        className="px-4 py-2 rounded-xl bg-white/10 text-white border border-white/20 font-semibold text-xs hover:bg-white/20 transition-all flex items-center gap-1.5"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        Explore Art
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* STUDIO ART GALLERY & LIVE BIDDING */}
              <div className="pt-4 border-t border-border">
                <ArtGallerySection
                  username={creatorUsername}
                  isOwner={isOwner}
                  currentViewer={{
                    email: visitor.email,
                    username: visitor.username,
                    isLoggedIn: visitor.isLoggedIn,
                  }}
                />
              </div>

              {/* HIGHLIGHTS & RECORDINGS VAULT (IF ANY) */}
              {artifacts.length > 0 && (
                <div className="space-y-3 pt-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      Studio Highlights Vault
                    </h3>
                    <span className="text-xs text-muted">{artifacts.length} clips</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {artifacts.slice(0, 6).map((art) => (
                      <div
                        key={art.id}
                        className="group relative rounded-2xl bg-surface border border-border overflow-hidden shadow-xs hover:border-neutral-400 transition-all"
                      >
                        <div className="aspect-video bg-neutral-900 relative">
                          <video src={art.url} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
                          <button
                            onClick={() => window.open(art.url, '_blank')}
                            className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <Play className="w-6 h-6 text-white fill-white" />
                          </button>
                        </div>
                        <div className="p-2.5 text-[11px] text-muted font-medium flex justify-between items-center">
                          <span>{new Date(art.timestamp).toLocaleDateString()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT COLUMN: Live Studio Group Chat (5 cols) */}
            <div className="lg:col-span-5 sticky top-24">
              {allowStudioChat ? (
                <StudioGroupChat
                  channelName={`room-${creatorUsername.toLowerCase()}`}
                  currentUsername={viewerUsername}
                  creatorUsername={creatorUsername}
                  isOwner={isOwner}
                  isBeliever={isBeliever}
                  isCircleMember={isSubscribed}
                  allowTips={true}
                  onOpenSignIn={() => openSignIn({ forceRedirectUrl: window.location.pathname })}
                  title="Studio Group Chat"
                  className="h-[580px]"
                />
              ) : (
                <div className="p-8 rounded-3xl bg-surface border border-border text-center text-muted text-xs">
                  Group chat is currently disabled by the artist.
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {AlertDialog}
      </div>
    </AblyProvider>
  );
}
