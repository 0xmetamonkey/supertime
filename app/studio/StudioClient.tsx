/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
'use client';

import React, { useState, useEffect } from 'react';
import { AblyProvider, useCallSignaling } from '@/app/lib/ably';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Zap,
  Heart,
  Crown,
  MessageCircle,
  Edit2,
  Share2,
  Settings,
  Video,
  Mic,
  Globe,
  LayoutDashboard,
  LogOut,
  Plus,
  Trash2,
  Calendar,
  Clock,
  Sparkles,
  ArrowRight,
  Users,
  Lock,
  Shield,
  Infinity as InfinityIcon,
  ExternalLink,
  ChevronRight,
  Eye,
  Camera,
  Play,
  Menu,
  X,
  Activity,
  Radio,
  Copy,
  Check,
  Loader2,
  MoreHorizontal,
  User,
} from 'lucide-react';
import dynamic from 'next/dynamic';
const SuperCall = dynamic(() => import('../components/SuperCall'), { ssr: false });
const BroadcastHost = dynamic(() => import('../components/Broadcast/BroadcastHost'), { ssr: false });
const RouletteStage = dynamic(() => import('../components/Roulette/RouletteStage'), { ssr: false });
import { checkAvailability, completeOnboarding, getAllCreators } from '../actions';
import { useClerk } from "@clerk/nextjs";
import WalletManager from '../components/WalletManager';
import { useConfirmDialog } from '../components/ConfirmDialog';
import { useAlertDialog } from '../components/AlertDialog';
import GlobalStudioRecorder from '../dashboard/GlobalStudioRecorder';

import RoomModeCards, { RoomMode } from '../components/studio/RoomModeCards';
import RoomPreflightModal, { RoomConfig } from '../components/studio/RoomPreflightModal';
import ActiveRoomView from '../components/studio/ActiveRoomView';
import InRoomMenuDrawer from '../components/studio/InRoomMenuDrawer';
import WaitlistDrawer, { WaitlistUser } from '../components/studio/WaitlistDrawer';
import IncomingCallModal from '../components/studio/IncomingCallModal';
import RoomEndedSummary from '../components/studio/RoomEndedSummary';
import ScheduleDrawer from '../components/studio/ScheduleDrawer';
import StudioGroupChat from '../components/studio/StudioGroupChat';

export default function StudioClient({ username, session, initialSettings }: { username: string | null, session: any, initialSettings?: any }) {
  const router = useRouter();
  const { signOut } = useClerk();
  const searchParams = useSearchParams();
  const isSimulated = typeof window !== 'undefined' && window.location.search.includes('sim=true');

  const effectiveUsername = isSimulated ? (username || 'test-creator') : username;
  const ablySignaling = initialSettings?._ablySignaling;

  // New Studio State
  const [selectedRoomMode, setSelectedRoomMode] = useState<RoomMode>('1v1');
  const [showPreflight, setShowPreflight] = useState(false);
  const [activeRoomConfig, setActiveRoomConfig] = useState<RoomConfig | null>(null);
  const [showInRoomMenu, setShowInRoomMenu] = useState(false);
  const [showWaitlist, setShowWaitlist] = useState(false);
  const [showScheduleDrawer, setShowScheduleDrawer] = useState(false);
  const [incomingCallData, setIncomingCallData] = useState<{ name: string; roomType: string; duration: string } | null>(null);
  const [roomEndedSummary, setRoomEndedSummary] = useState<{ title: string; duration: string; guest: string } | null>(null);

  const [isLive, setIsLive] = useState(initialSettings?.isLive ?? false);
  const [isCalling, setIsCalling] = useState(false);
  const [callType, setCallType] = useState<'audio' | 'video' | null>(null);
  const [requests, setRequests] = useState<any[]>([]);
  const [callDuration, setCallDuration] = useState(0);
  const [creditsEarned, setCreditsEarned] = useState(0);
  const [isPeerConnected, setIsPeerConnected] = useState(false);
  const [activeChannelName, setActiveChannelName] = useState<string | null>(null);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [bookings, setBookings] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  const [pendingVideoRate, setPendingVideoRate] = useState(initialSettings?.videoRate ?? 100);
  const [pendingAudioRate, setPendingAudioRate] = useState(initialSettings?.audioRate ?? 50);
  const [pendingSocials, setPendingSocials] = useState(initialSettings?.socials ?? { instagram: '', x: '', youtube: '', website: '' });
  const [pendingProfileImage, setPendingProfileImage] = useState(initialSettings?.profileImage || '');
  const [pendingTemplates, setPendingTemplates] = useState<any[]>(initialSettings?.templates || []);
  const [artifacts, setArtifacts] = useState<any[]>(initialSettings?.artifacts || []);
  const [isUploading, setIsUploading] = useState(false);
  const [roomType, setRoomType] = useState<'audio' | 'video'>(initialSettings?.roomType || 'audio');
  const [isRoomFree, setIsRoomFree] = useState<boolean>(initialSettings?.isRoomFree ?? true);

  const [claimName, setClaimName] = useState('');
  const [claimLoading, setClaimLoading] = useState(false);
  const [claimError, setClaimError] = useState('');

  const [balance, setBalance] = useState<number | null>(null);
  const [withdrawable, setWithdrawable] = useState<number>(0);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [upiId, setUpiId] = useState(initialSettings?.upiId || '');
  const [withdrawAmount, setWithdrawAmount] = useState<number>(0);
  const [isWithdrawing, setIsWithdrawing] = useState(false);

  const [isAcceptingCalls, setIsAcceptingCalls] = useState(initialSettings?.isAcceptingCalls ?? true);
  const [showDashboard, setShowDashboard] = useState(false);

  const { confirm, ConfirmDialog: ConfirmDialogEl } = useConfirmDialog();
  const { alert: customAlert, AlertDialog } = useAlertDialog();

  // Artist Studio Believer Access & Presence
  const [studioAccessMode, setStudioAccessMode] = useState<'solitude' | 'believers' | 'circle' | 'open'>(
    initialSettings?.studioAccessMode || 'believers'
  );
  const [studioNowCreating, setStudioNowCreating] = useState<string>(
    initialSettings?.studioNowCreating || ''
  );
  const [isEditingNowCreating, setIsEditingNowCreating] = useState(false);
  const [tempNowCreating, setTempNowCreating] = useState<string>(
    initialSettings?.studioNowCreating || ''
  );
  const [showStudioChat, setShowStudioChat] = useState(false);
  const [copiedStudioLink, setCopiedStudioLink] = useState(false);
  const [isUpdatingStudioAccess, setIsUpdatingStudioAccess] = useState(false);
  const [believersCount, setBelieversCount] = useState<number>(initialSettings?.believersCount || 0);

  const handleUpdateStudioAccess = async (newMode: 'solitude' | 'believers' | 'circle' | 'open') => {
    setStudioAccessMode(newMode);
    setIsUpdatingStudioAccess(true);
    try {
      await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studioAccessMode: newMode }),
      });
    } catch (e) {
      console.error('Failed to update studio access mode', e);
    } finally {
      setIsUpdatingStudioAccess(false);
    }
  };

  const handleSaveNowCreating = async () => {
    setStudioNowCreating(tempNowCreating);
    setIsEditingNowCreating(false);
    try {
      await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studioNowCreating: tempNowCreating }),
      });
    } catch (e) {
      console.error('Failed to update now creating status', e);
    }
  };

  const copyStudioKey = () => {
    if (!effectiveUsername) return;
    const url = `${window.location.origin}/${effectiveUsername}/studio`;
    navigator.clipboard.writeText(url);
    setCopiedStudioLink(true);
    setTimeout(() => setCopiedStudioLink(false), 2000);
  };

  // TalkTime state
  const [isTalkTimeCreating, setIsTalkTimeCreating] = useState(false);
  const [talkTimeRoom, setTalkTimeRoom] = useState<{ roomId: string; inviteUrl: string; hostUrl: string } | null>(null);
  const [talkTimeCopied, setTalkTimeCopied] = useState(false);
  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteStatus, setInviteStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [inviteError, setInviteError] = useState('');
  const [allCreators, setAllCreators] = useState<any[]>([]);

  useEffect(() => {
    getAllCreators().then(list => {
      setAllCreators(list || []);
    }).catch(e => console.error("Failed to load creators for autocomplete:", e));
  }, []);

  const filteredCreators = inviteUsername.trim()
    ? allCreators.filter(c =>
        (c.username.toLowerCase().includes(inviteUsername.toLowerCase()) ||
        c.name.toLowerCase().includes(inviteUsername.toLowerCase())) &&
        c.username.toLowerCase() !== inviteUsername.toLowerCase()
      )
    : [];

  useEffect(() => {
    if (ablySignaling?.activeCall) {
      setIsCalling(true);
      setCallType(ablySignaling.activeCall.type);
      setActiveChannelName(ablySignaling.activeCall.channelName);
    } else if (isCalling && !ablySignaling?.activeCall) {
      setIsCalling(false);
      setActiveChannelName(null);
      setCallDuration(0);
      setCreditsEarned(0);
    }
  }, [ablySignaling?.activeCall, isCalling]);

  const handleToggleCalls = async () => {
    const next = !isAcceptingCalls;
    setIsAcceptingCalls(next);
    try {
      await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isAcceptingCalls: next })
      });
    } catch (e) {
      console.error("Failed to update calls status", e);
    }
  };

  const fetchDetailedWallet = async () => {
    try {
      const res = await fetch('/api/wallet');
      const data = await res.json();
      setBalance(data.balance);
      setWithdrawable(data.withdrawable || 0);
    } catch (e) { }
  };

  useEffect(() => {
    fetchDetailedWallet();
  }, []);

  const handleWithdraw = async () => {
    if (!upiId || withdrawAmount <= 0) {
      customAlert({
        title: 'Invalid Input',
        message: 'Please enter a valid amount and UPI ID.',
        variant: 'warning',
      });
      return;
    }
    if (withdrawAmount > withdrawable) {
      customAlert({
        title: 'Insufficient Balance',
        message: 'Insufficient withdrawable balance.',
        variant: 'warning',
      });
      return;
    }

    setIsWithdrawing(true);
    try {
      fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ upiId })
      });

      const res = await fetch('/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'withdraw', amount: withdrawAmount, upiId })
      });
      const data = await res.json();
      if (data.success) {
        customAlert({
          title: 'Withdrawal Sent',
          message: 'Withdrawal request sent! Funds deducted from balance.',
          variant: 'success',
        });
        setShowWithdraw(false);
        fetchDetailedWallet();
      } else {
        customAlert({
          title: 'Withdrawal Failed',
          message: 'Withdrawal failed: ' + data.error,
          variant: 'error',
        });
      }
    } catch (e) {
      customAlert({
        title: 'Request Failed',
        message: 'Request failed.',
        variant: 'error',
      });
    } finally {
      setIsWithdrawing(false);
    }
  };

  const handleUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0) return;
    setIsUploading(true);
    const file = event.target.files[0];
    try {
      const response = await fetch(`/api/upload?filename=${encodeURIComponent(file.name)}`, { method: 'POST', body: file });
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'Upload failed');
      }
      const newBlob = await response.json();
      if (!newBlob.url) throw new Error('Upload response is missing url');
      setPendingProfileImage(newBlob.url);
    } catch (e: any) {
      customAlert({
        title: 'Upload Failed',
        message: e?.message || 'Upload failed.',
        variant: 'error',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimName) return;
    setClaimError('');
    setClaimLoading(true);
    try {
      const isAvailable = await checkAvailability(claimName);
      if (!isAvailable) {
        setClaimError('Username taken. Try another?');
        setClaimLoading(false);
        return;
      }
      await completeOnboarding(claimName, 'creator');
      window.location.reload();
    } catch (e: any) {
      setClaimError(e.message || "Something went wrong.");
      setClaimLoading(false);
    }
  };

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch('/api/studio/stats');
        const data = await res.json();
        setStats(data);
      } catch (e) { } finally {
        setLoadingStats(false);
      }
    };
    const fetchBookings = async () => {
      try {
        const res = await fetch('/api/call/book?mode=received');
        const data = await res.json();
        if (data.bookings) setBookings(data.bookings);
      } catch (e) {
        console.error("Failed to fetch bookings:", e);
      }
    };
    if (effectiveUsername) {
      fetchStats();
      fetchBookings();
    }
  }, [effectiveUsername]);

  useEffect(() => {
    if (isCalling) return;

    if (!effectiveUsername || !isLive) {
      if (activeChannelName?.startsWith('room-')) {
        setActiveChannelName(null);
      }
      return;
    }

    const broadcastChannel = `room-${effectiveUsername}`;
    if (activeChannelName !== broadcastChannel) {
      setActiveChannelName(broadcastChannel);
    }
  }, [isLive, isCalling, effectiveUsername, activeChannelName]);

  useEffect(() => {
    if (!isCalling || !isPeerConnected) return;
    const interval = setInterval(() => {
      setCallDuration(prev => {
        const next = prev + 1;
        const rate = callType === 'video' ? pendingVideoRate : pendingAudioRate;
        if (next % 60 === 0) setCreditsEarned(e => e + rate);
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isCalling, isPeerConnected, callType, pendingVideoRate, pendingAudioRate]);

  const handleEndCall = () => {
    setIsCalling(false);
    setActiveChannelName(null);
    setIsPeerConnected(false);
    setCallDuration(0);
    setCreditsEarned(0);
    ablySignaling?.endActiveCall();
  };

  const handleSaveArtifact = async (url: string) => {
    try {
      await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ artifact: url })
      });
      const newArtifact = { id: Math.random().toString(36).slice(2, 9), url, timestamp: Date.now(), type: 'video' };
      setArtifacts(prev => [newArtifact, ...prev]);
    } catch (e) { }
  };

  const handleDeleteArtifact = async (artifactId: string) => {
    try {
      const updatedArtifacts = artifacts.filter(a => a.id !== artifactId);
      setArtifacts(updatedArtifacts);

      await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ artifacts: updatedArtifacts })
      });
    } catch (e) {
      console.error("Failed to delete artifact", e);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleCreateTalkTime = async () => {
    if (isTalkTimeCreating) return;
    setIsTalkTimeCreating(true);
    try {
      const res = await fetch('/api/talktime/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'TalkTime' }),
      });
      const data = await res.json();
      if (data.success) {
        setTalkTimeRoom({ roomId: data.roomId, inviteUrl: data.inviteUrl, hostUrl: data.hostUrl });
      } else {
        alert('Could not start TalkTime. Try again.');
      }
    } catch {
      alert('Network error. Try again.');
    } finally {
      setIsTalkTimeCreating(false);
    }
  };

  const copyTalkTimeLink = async () => {
    if (!talkTimeRoom) return;
    try {
      await navigator.clipboard.writeText(talkTimeRoom.inviteUrl);
      setTalkTimeCopied(true);
      setTimeout(() => setTalkTimeCopied(false), 2500);
    } catch {
      alert(talkTimeRoom.inviteUrl);
    }
  };

  const handleSendInvite = async () => {
    if (!talkTimeRoom || !inviteUsername.trim()) return;
    const clean = inviteUsername.replace(/^@/, '').trim();
    if (!clean) return;

    setInviteStatus('sending');
    setInviteError('');
    try {
      const res = await fetch('/api/talktime/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: clean,
          roomId: talkTimeRoom.roomId,
          roomTitle: 'TalkTime',
        }),
      });
      const data = await res.json();
      if (data.success) {
        setInviteStatus('sent');
        setInviteUsername('');
        setTimeout(() => setInviteStatus('idle'), 4000);
      } else {
        setInviteStatus('error');
        setInviteError(data.error || 'Could not find that user.');
      }
    } catch {
      setInviteStatus('error');
      setInviteError('Network error. Try again.');
    }
  };

  if (!effectiveUsername) {
    return (
      <main className="min-h-screen bg-background text-foreground font-sans selection:bg-rose-500 selection:text-white p-6 md:p-12">
        <nav className="max-w-7xl mx-auto flex justify-between items-center mb-16 border-b border-border pb-8">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-foreground text-background flex items-center justify-center rounded-xl shadow-sm">
              <Zap className="w-4 h-4 text-yellow-500 fill-current" />
            </div>
            <h1 className="text-xl font-medium tracking-tight">Studio</h1>
          </div>
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className="px-4 py-2 bg-surface text-foreground border border-border rounded-xl flex items-center justify-center hover:bg-background transition-all font-medium text-sm gap-2"
            >
              <LayoutDashboard className="w-4 h-4" />
              Dashboard
            </Link>
          </div>
        </nav>

        <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-8">
          <div className="bg-surface border border-border p-8 rounded-2xl shadow-sm space-y-6">
            <div>
              <h2 className="text-2xl font-semibold text-foreground tracking-tight">Step 1 of your 10-year Empire</h2>
              <p className="text-sm text-muted mt-2 leading-relaxed">
                Supertime isn&apos;t just about calls. It&apos;s the infrastructure for your independence. Claim your unique link, exchange your energy for credits, and start building towards a billion-dollar outcome.
              </p>
            </div>
            <form onSubmit={handleClaim} className="space-y-6 pt-4">
              <div className="w-full">
                <label className="text-xs font-medium text-muted block mb-2 uppercase tracking-wider">Your Unique Link</label>
                <div className="flex flex-col sm:flex-row items-stretch bg-background border border-border rounded-xl focus-within:border-foreground transition-all overflow-hidden">
                  <div className="flex-1 flex items-center px-4 py-3 min-w-0">
                    <span className="text-muted text-sm pr-0.5 shrink-0">supertime.wtf/</span>
                    <input
                      type="text"
                      value={claimName}
                      onChange={(e) => setClaimName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                      placeholder="username"
                      className="flex-1 bg-transparent border-none outline-none text-foreground font-medium text-sm placeholder:text-muted min-w-0"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!claimName || claimLoading}
                    className="bg-foreground text-background font-medium px-6 py-3 sm:py-0 hover:opacity-90 transition-opacity disabled:opacity-50 text-sm flex items-center justify-center shrink-0"
                  >
                    {claimLoading ? '...' : 'Claim & Start'}
                  </button>
                </div>
              </div>
              {claimError && <p className="text-red-500 text-xs font-medium text-center">{claimError}</p>}
            </form>
          </div>

          <div className="flex flex-col gap-6">
            <div className="bg-surface border border-border p-8 rounded-2xl shadow-sm">
              <h3 className="text-sm font-medium text-muted mb-2">Energy Wallet</h3>
              <p className="font-semibold text-4xl mb-4 text-foreground tracking-tight">{balance ?? '0'} <span className="text-sm font-medium text-muted">Credits</span></p>
              <div className="flex items-center gap-2 text-xs font-medium text-muted">
                <Sparkles className="w-4 h-4 text-yellow-500" />
                Ready to use when you claim
              </div>
            </div>
          </div>
        </div>
        {effectiveUsername && <GlobalStudioRecorder username={effectiveUsername} />}
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-rose-500 selection:text-white">
      {/* ACTIVE SESSION OVERLAY */}
      {isLive && activeChannelName && !isCalling && (
        <BroadcastHost
          channelName={activeChannelName}
          uid={session?.user?.id || 'studio-host'}
          username={effectiveUsername!}
          onEnd={() => {
            setIsLive(false);
            setActiveChannelName(null);
          }}
        />
      )}

      {/* Active 1:1 Call → SuperCall (Premium HUD) */}
      {isCalling && activeChannelName && (
        <div className="fixed inset-0 z-[500] bg-black">
          <div className="absolute top-6 left-6 right-6 z-[510] flex items-center justify-start">
            <div className="flex items-center gap-2">
              <div className="bg-green-500/10 border border-green-500/20 px-4 py-2 rounded-xl">
                <span className="text-green-500 text-sm font-semibold tabular-nums">+{creditsEarned.toFixed(0)} Credits</span>
              </div>
              <div className="bg-black/40 backdrop-blur-xl border border-white/10 px-4 py-2 rounded-xl">
                <span className="text-white text-sm font-semibold tabular-nums">{formatTime(callDuration)}</span>
              </div>
            </div>
          </div>
          <SuperCall
            key={activeChannelName}
            channelName={activeChannelName}
            uid={`studio-${session?.user?.id || 'host'}`}
            type={callType || roomType}
            onDisconnect={() => {
              handleEndCall();
              setActiveChannelName(null);
            }}
            onSaveArtifact={handleSaveArtifact}
            onPeerJoined={() => setIsPeerConnected(true)}
            onPeerLeft={() => setIsPeerConnected(false)}
          />
        </div>
      )}

      {/* HEADER */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-md border-b border-border py-4 transition-colors">
        <div className="max-w-7xl mx-auto px-6 flex justify-between items-center">
          <div className="flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2 group">
              <div className="w-8 h-8 bg-surface flex items-center justify-center border border-border rounded-lg shadow-sm transition-transform group-hover:rotate-12">
                <Zap className="text-yellow-500 w-5 h-5 fill-current" />
              </div>
              <span className="text-xl font-bold tracking-tight text-foreground">Studio</span>
              {isLive && (
                <div className="flex items-center gap-1.5 px-2 py-0.5 bg-red-500/10 rounded-full border border-red-500/20">
                  <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.5)]" />
                  <span className="text-[8px] font-bold text-red-500 uppercase tracking-widest">Live</span>
                </div>
              )}
            </Link>

            <div className="hidden md:flex items-center gap-6">
              <Link href={`/${username}`} className="text-xs text-muted hover:text-foreground transition-colors">Public Profile</Link>
              <Link href={`/${username}/studio`} target="_blank" className="text-xs text-muted hover:text-foreground transition-colors flex items-center gap-1">
                <span>Believer Studio</span>
                <ExternalLink className="w-3 h-3 opacity-60" />
              </Link>
              <button
                onClick={() => setShowDashboard(true)}
                className="text-xs text-muted hover:text-foreground transition-colors"
              >
                Command Center
              </button>
              <Link href="/studio/settings" className="text-xs text-muted hover:text-foreground transition-colors">Settings</Link>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className="hidden md:flex px-4 py-2 bg-surface text-foreground border border-border rounded-xl items-center justify-center hover:bg-background transition-all font-medium text-sm gap-2"
            >
              <LayoutDashboard className="w-4 h-4" />
              Dashboard
            </Link>

            <button
              onClick={() => setShowMobileMenu(true)}
              className="md:hidden w-10 h-10 bg-foreground text-background rounded-xl flex items-center justify-center hover:scale-105 transition-all shadow-md"
            >
              <Menu className="w-6 h-6" />
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Slide-over Menu */}
      <AnimatePresence>
        {showMobileMenu && (
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed inset-0 z-[10000] bg-background flex flex-col p-8 md:hidden"
          >
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <div className="absolute top-[-10%] right-[-10%] w-[50%] h-[50%] bg-rose-500/10 blur-[120px] rounded-full" />
              <div className="absolute bottom-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-500/10 blur-[120px] rounded-full" />
            </div>

            <div className="relative z-10 flex justify-between items-center mb-16">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 bg-surface flex items-center justify-center border border-border rounded-xl">
                  <Zap className="text-yellow-500 w-6 h-6 fill-current" />
                </div>
                <span className="text-2xl font-bold tracking-tight text-foreground">Menu</span>
              </div>
              <button
                onClick={() => setShowMobileMenu(false)}
                className="w-12 h-12 bg-foreground text-background rounded-2xl flex items-center justify-center shadow-md transition-all"
              >
                <X className="w-8 h-8" />
              </button>
            </div>

            <div className="relative z-10 flex flex-col gap-6 flex-1">
              <Link
                href={`/${username}`}
                onClick={() => setShowMobileMenu(false)}
                className="text-3xl font-bold tracking-tight text-foreground hover:text-rose-500 border-b border-border pb-6 transition-colors"
              >
                Profile
              </Link>
              <button
                onClick={() => {
                  setShowMobileMenu(false);
                  router.push('/dashboard?tab=tools');
                }}
                className="text-3xl font-bold tracking-tight text-foreground hover:text-blue-500 text-left border-b border-border pb-6 transition-colors"
              >
                Tools
              </button>
              <button
                onClick={() => {
                  setShowMobileMenu(false);
                  router.push('/wallet');
                }}
                className="text-3xl font-bold tracking-tight text-green-500 hover:text-yellow-500 text-left border-b border-border pb-6 transition-colors"
              >
                Vault
              </button>
              <Link
                href="/studio/settings"
                onClick={() => setShowMobileMenu(false)}
                className="text-3xl font-bold tracking-tight text-foreground hover:text-rose-500 text-left border-b border-border pb-6 transition-colors block"
              >
                Settings
              </Link>
            </div>

            <div className="relative z-10 pt-8">
              <button
                onClick={() => signOut(() => { window.location.href = "/"; })}
                className="w-full bg-red-600 text-white py-4 rounded-2xl font-bold tracking-tight flex items-center justify-center gap-4 shadow-md transition-all hover:bg-red-700"
              >
                <LogOut className="w-6 h-6" />
                Logout
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODERN STUDIO HERO & ROOM SELECTOR */}
      <main className="max-w-xl mx-auto px-5 pt-28 pb-32">
        {/* Title & Prompt */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Good evening</h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
            Welcome to your creative sanctuary. What kind of session are you hosting?
          </p>
        </div>

        {/* ARTIST STUDIO & BELIEVER ACCESS CONTROL CARD */}
        <div className="mb-8 p-5 sm:p-6 rounded-3xl bg-surface border border-border shadow-md space-y-5 relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/70 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-foreground text-background flex items-center justify-center shadow-sm">
                <Radio className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold tracking-tight text-foreground">Artist Studio Access</h2>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[10px] font-bold uppercase tracking-wider">
                    {studioAccessMode === 'solitude' ? 'Solitude' : 'Doors Open'}
                  </span>
                </div>
                <p className="text-xs text-muted">
                  Control who enters your studio and joins group chats.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={copyStudioKey}
                className="px-3 py-1.5 rounded-xl bg-background border border-border hover:border-foreground/30 text-xs font-semibold text-foreground flex items-center gap-1.5 transition-all cursor-pointer"
                title="Copy link to your believer studio"
              >
                {copiedStudioLink ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedStudioLink ? 'Copied Key' : 'Studio Key'}</span>
              </button>

              <Link
                href={`/${effectiveUsername}/studio`}
                target="_blank"
                className="p-1.5 rounded-xl bg-background border border-border hover:border-foreground/30 text-muted hover:text-foreground transition-all"
                title="View studio as believer"
              >
                <ExternalLink className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Access Mode Selector */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold text-foreground uppercase tracking-wider">
                Believer Access Rule
              </span>
              <span className="text-[11px] text-muted">
                {believersCount} {believersCount === 1 ? 'Believer' : 'Believers'} backing you
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => handleUpdateStudioAccess('believers')}
                className={`p-2.5 rounded-2xl border text-center transition-all cursor-pointer ${
                  studioAccessMode === 'believers'
                    ? 'border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400 font-bold shadow-xs'
                    : 'border-border text-muted hover:text-foreground hover:bg-background'
                }`}
              >
                <Heart className="w-4 h-4 mx-auto mb-1 fill-current" />
                <span className="text-xs block">All Believers</span>
                <span className="text-[9px] font-normal opacity-70">Free Backers</span>
              </button>

              <button
                type="button"
                onClick={() => handleUpdateStudioAccess('circle')}
                className={`p-2.5 rounded-2xl border text-center transition-all cursor-pointer ${
                  studioAccessMode === 'circle'
                    ? 'border-purple-500 bg-purple-500/10 text-purple-600 dark:text-purple-400 font-bold shadow-xs'
                    : 'border-border text-muted hover:text-foreground hover:bg-background'
                }`}
              >
                <Crown className="w-4 h-4 mx-auto mb-1 fill-current" />
                <span className="text-xs block">Artist Circle</span>
                <span className="text-[9px] font-normal opacity-70">Paid Pass Only</span>
              </button>

              <button
                type="button"
                onClick={() => handleUpdateStudioAccess('open')}
                className={`p-2.5 rounded-2xl border text-center transition-all cursor-pointer ${
                  studioAccessMode === 'open'
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold shadow-xs'
                    : 'border-border text-muted hover:text-foreground hover:bg-background'
                }`}
              >
                <Globe className="w-4 h-4 mx-auto mb-1" />
                <span className="text-xs block">Public</span>
                <span className="text-[9px] font-normal opacity-70">Open to All</span>
              </button>

              <button
                type="button"
                onClick={() => handleUpdateStudioAccess('solitude')}
                className={`p-2.5 rounded-2xl border text-center transition-all cursor-pointer ${
                  studioAccessMode === 'solitude'
                    ? 'border-zinc-500 bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 font-bold shadow-xs'
                    : 'border-border text-muted hover:text-foreground hover:bg-background'
                }`}
              >
                <Lock className="w-4 h-4 mx-auto mb-1" />
                <span className="text-xs block">Solitude</span>
                <span className="text-[9px] font-normal opacity-70">Private to You</span>
              </button>
            </div>
          </div>

          {/* Now Creating Status Editor */}
          <div className="p-3 rounded-2xl bg-background border border-border">
            {isEditingNowCreating ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={tempNowCreating}
                  onChange={(e) => setTempNowCreating(e.target.value)}
                  placeholder="What are you creating right now?"
                  maxLength={120}
                  className="flex-1 bg-transparent text-xs text-foreground outline-none font-medium placeholder:text-muted/60"
                  autoFocus
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveNowCreating()}
                />
                <button
                  type="button"
                  onClick={handleSaveNowCreating}
                  className="px-3 py-1 rounded-xl bg-foreground text-background text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingNowCreating(false)}
                  className="px-2 py-1 text-xs text-muted hover:text-foreground cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-xs text-muted font-medium">Now Creating:</span>
                  <span className="text-xs text-foreground font-semibold">
                    {studioNowCreating || 'In flow state — working on art'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTempNowCreating(studioNowCreating);
                    setIsEditingNowCreating(true);
                  }}
                  className="text-xs text-muted hover:text-foreground font-semibold flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <Edit2 className="w-3 h-3" /> Edit
                </button>
              </div>
            )}
          </div>

          {/* Studio Chat Quick Toggle Bar */}
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setShowStudioChat(!showStudioChat)}
              className="flex items-center gap-2 text-xs font-semibold text-foreground hover:text-indigo-500 transition-colors cursor-pointer"
            >
              <div className="w-7 h-7 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
                <MessageCircle className="w-4 h-4" />
              </div>
              <span>{showStudioChat ? 'Hide Studio Group Chat' : 'Open Studio Group Chat'}</span>
            </button>

            <Link
              href={`/${effectiveUsername}/studio`}
              target="_blank"
              className="text-xs text-muted hover:text-foreground flex items-center gap-1 font-medium"
            >
              <span>Believer View</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {/* Embedded Studio Group Chat Dock */}
          <AnimatePresence>
            {showStudioChat && effectiveUsername && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden pt-2"
              >
                <StudioGroupChat
                  channelName={`room-${effectiveUsername}`}
                  currentUsername={effectiveUsername}
                  creatorUsername={effectiveUsername}
                  isOwner={true}
                  allowTips={false}
                  title="Studio Believer Group Chat"
                  className="h-[380px]"
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* 3 Core Room Selector Cards */}
        <div className="mb-8">
          <RoomModeCards
            selectedMode={selectedRoomMode}
            onSelectMode={(mode) => {
              setSelectedRoomMode(mode);
              setShowPreflight(true);
            }}
          />
        </div>

        {/* Upcoming Sessions Section */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold tracking-tight text-foreground">Upcoming</h2>
            <button
              onClick={() => setShowScheduleDrawer(true)}
              className="text-xs text-neutral-500 hover:text-foreground font-medium transition-colors"
            >
              View all &gt;
            </button>
          </div>

          <div className="space-y-3">
            {/* Scheduled 1:1 Item */}
            <div className="flex items-center justify-between p-4 rounded-3xl bg-surface border border-border shadow-xs hover:border-neutral-400 transition-all">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center">
                  <User className="w-5 h-5 text-neutral-700 dark:text-neutral-300 stroke-[1.75]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">10:00 AM</span>
                    <span className="text-sm font-semibold text-foreground">Priya S.</span>
                  </div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">1 : 1 session</p>
                </div>
              </div>

              <button
                onClick={() => {
                  setSelectedRoomMode('1v1');
                  setShowPreflight(true);
                }}
                className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400 hover:text-foreground"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>
            </div>

            {/* Scheduled Circle Room Item */}
            <div className="flex items-center justify-between p-4 rounded-3xl bg-surface border border-border shadow-xs hover:border-neutral-400 transition-all">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-full bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center">
                  <Users className="w-5 h-5 text-neutral-700 dark:text-neutral-300 stroke-[1.75]" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">2:00 PM</span>
                    <span className="text-sm font-semibold text-foreground">Open Circle</span>
                  </div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">Many : Many</p>
                </div>
              </div>

              <button
                onClick={() => {
                  setSelectedRoomMode('circle');
                  setShowPreflight(true);
                }}
                className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400 hover:text-foreground"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* MODERN BOTTOM NAVIGATION BAR */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-surface/90 backdrop-blur-md border-t border-border py-3 px-6 max-w-xl mx-auto">
        <div className="grid grid-cols-4 gap-2">
          {/* Go Live / Open Room */}
          <button
            onClick={() => setShowPreflight(true)}
            className="flex flex-col items-center justify-center py-2.5 px-3 rounded-2xl bg-neutral-900 text-white dark:bg-white dark:text-neutral-950 font-semibold text-xs shadow-md transition-all active:scale-95 cursor-pointer"
          >
            <Video className="w-5 h-5 mb-1 stroke-[2]" />
            <span>Go Live</span>
          </button>

          {/* Studio Chat Toggle */}
          <button
            onClick={() => setShowStudioChat(!showStudioChat)}
            className={`flex flex-col items-center justify-center py-2.5 px-3 rounded-2xl font-semibold text-xs transition-all active:scale-95 cursor-pointer ${
              showStudioChat
                ? 'bg-indigo-600 text-white shadow-md'
                : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800'
            }`}
          >
            <MessageCircle className="w-5 h-5 mb-1 stroke-[2]" />
            <span>Chat</span>
          </button>

          {/* Schedule */}
          <button
            onClick={() => setShowScheduleDrawer(true)}
            className="flex flex-col items-center justify-center py-2.5 px-3 rounded-2xl bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800 font-semibold text-xs transition-all active:scale-95"
          >
            <Calendar className="w-5 h-5 mb-1 stroke-[2]" />
            <span>Schedule</span>
          </button>

          {/* Waitlist */}
          <button
            onClick={() => setShowWaitlist(true)}
            className="relative flex flex-col items-center justify-center py-2.5 px-3 rounded-2xl bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800 font-semibold text-xs transition-all active:scale-95"
          >
            <Users className="w-5 h-5 mb-1 stroke-[2]" />
            <span>Waitlist</span>
            <span className="absolute top-1.5 right-4 w-4 h-4 rounded-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 text-[9px] flex items-center justify-center font-bold">
              5
            </span>
          </button>
        </div>
      </div>

      {/* TALKTIME INVITE MODAL */}
      <AnimatePresence>
        {talkTimeRoom && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97, filter: 'blur(8px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.97, filter: 'blur(8px)' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed inset-0 z-[2000] flex items-center justify-center p-6 bg-background/60 backdrop-blur-xl"
            onClick={(e) => { if (e.target === e.currentTarget) { setTalkTimeRoom(null); setInviteUsername(''); setInviteStatus('idle'); } }}
          >
            <motion.div
              initial={{ y: 30, scale: 0.96 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ y: 30, scale: 0.96 }}
              className="relative w-full max-w-md bg-background/95 backdrop-blur-3xl border border-border rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="relative z-10 flex flex-col items-center p-8 text-center space-y-6">
                <div className="relative">
                  <div className="w-20 h-20 bg-surface border border-border rounded-3xl flex items-center justify-center shadow-xl">
                    <Radio className="w-10 h-10 text-foreground" />
                  </div>
                  <div className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-foreground border border-background rounded-full flex items-center justify-center shadow-md">
                    <div className="w-2.5 h-2.5 bg-background rounded-full animate-pulse" />
                  </div>
                </div>

                <div className="space-y-2">
                  <span className="px-3 py-1 bg-surface border border-border rounded-full text-xs font-bold uppercase tracking-widest text-foreground">TalkTime is live</span>
                  <h3 className="text-2xl font-bold tracking-tight">Your room is ready.</h3>
                  <p className="text-sm text-muted">Share this link — no account needed. They&apos;ll join in seconds.</p>
                </div>

                {/* Invite URL */}
                <div className="w-full bg-surface/60 border border-border rounded-2xl flex items-center gap-3 px-4 py-3">
                  <span className="flex-1 text-xs text-muted font-mono truncate text-left">{talkTimeRoom.inviteUrl}</span>
                  <button
                    onClick={copyTalkTimeLink}
                    className="flex-shrink-0 w-8 h-8 rounded-xl bg-background border border-border flex items-center justify-center hover:bg-surface transition-all text-muted hover:text-foreground"
                  >
                    {talkTimeCopied ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>

                {/* ── Invite a Supertime User ── */}
                <div className="w-full space-y-2 relative">
                  <p className="text-xs font-semibold text-muted uppercase tracking-wider text-left">Or invite by username</p>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <div className="flex items-center bg-background border border-border rounded-xl px-3 py-2.5 focus-within:border-border/60 focus-within:ring-2 focus-within:ring-border/10 transition-all">
                        <span className="text-muted font-bold text-sm mr-1">@</span>
                        <input
                          type="text"
                          value={inviteUsername}
                          onChange={e => { setInviteUsername(e.target.value.replace(/^@/, '').toLowerCase()); setInviteStatus('idle'); setInviteError(''); }}
                          onKeyDown={e => e.key === 'Enter' && handleSendInvite()}
                          placeholder="username"
                          className="flex-1 bg-transparent border-none outline-none text-foreground text-sm font-medium placeholder:text-muted/50"
                          maxLength={32}
                        />
                      </div>
                      
                      {/* Autocomplete suggestions */}
                      {filteredCreators.length > 0 && (
                        <div className="absolute left-0 right-0 top-full mt-1 bg-surface border border-border rounded-xl shadow-xl z-[2100] max-h-40 overflow-y-auto divide-y divide-border/50 text-left">
                          {filteredCreators.map(creator => (
                            <button
                              key={creator.username}
                              type="button"
                              onClick={() => {
                                setInviteUsername(creator.username);
                                setInviteStatus('idle');
                                setInviteError('');
                              }}
                              className="w-full px-4 py-2 hover:bg-background text-sm text-foreground flex items-center justify-between transition-colors"
                            >
                              <span className="font-semibold">@{creator.username}</span>
                              <span className="text-xs text-muted">{creator.name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={handleSendInvite}
                      disabled={!inviteUsername.trim() || inviteStatus === 'sending'}
                      className="px-4 py-2.5 bg-foreground text-background font-bold text-sm rounded-xl hover:bg-foreground/90 active:scale-[0.97] transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
                    >
                      {inviteStatus === 'sending' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : inviteStatus === 'sent' ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <ArrowRight className="w-4 h-4" />
                      )}
                      {inviteStatus === 'sent' ? 'Sent!' : 'Send'}
                    </button>
                  </div>
                  {inviteStatus === 'sent' && (
                    <p className="text-xs text-green-500 font-medium text-left">✓ Invite sent — they&apos;ll get an email, push notification, and in-app ping.</p>
                  )}
                  {inviteStatus === 'error' && (
                    <p className="text-xs text-red-400 font-medium text-left">✗ {inviteError}</p>
                  )}
                </div>

                <div className="flex flex-col gap-3 w-full">
                  <button
                    onClick={() => window.location.href = talkTimeRoom.hostUrl}
                    className="flex items-center justify-center gap-2 py-3.5 bg-foreground text-background hover:bg-foreground/90 font-bold rounded-2xl text-sm shadow-lg active:scale-[0.98] transition-all"
                  >
                    <Sparkles className="w-4 h-4" /> Join as Host <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => { setTalkTimeRoom(null); setInviteUsername(''); setInviteStatus('idle'); }}
                    className="flex items-center justify-center gap-2 py-2.5 bg-surface border border-border text-muted rounded-2xl text-sm font-medium hover:bg-background hover:text-foreground transition-all"
                  >
                    <X className="w-4 h-4" /> Close
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* IMMERSIVE COMMAND CENTER MODAL */}
      <AnimatePresence>
        {showDashboard && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98, filter: 'blur(10px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.98, filter: 'blur(10px)' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed inset-4 md:inset-8 z-[1000] bg-background/95 backdrop-blur-3xl border border-border flex flex-col shadow-2xl rounded-3xl overflow-hidden"
          >
            <div className="flex justify-between items-center p-6 border-b border-border bg-surface/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-background border border-border rounded-xl flex items-center justify-center shadow-sm">
                  <Activity className="w-5 h-5 text-indigo-500" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-foreground tracking-tight">Command Center</h3>
                  <p className="text-xs text-muted">Your analytics, economy, and highlights vault.</p>
                </div>
              </div>
              <button
                onClick={() => setShowDashboard(false)}
                className="w-10 h-10 rounded-xl bg-background border border-border text-muted hover:text-foreground hover:border-foreground flex items-center justify-center transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 md:p-10 space-y-12 custom-scrollbar">
              <div className="grid md:grid-cols-3 gap-6">
                <div className="bg-surface border border-border p-6 rounded-2xl shadow-sm text-foreground relative overflow-hidden group">
                  <div className="absolute -right-4 -top-4 w-24 h-24 bg-yellow-500/10 rounded-full blur-xl group-hover:bg-yellow-500/20 transition-all" />
                  <h3 className="text-sm font-medium text-muted mb-1 relative z-10">Energy Wallet</h3>
                  <p className="font-bold text-4xl mb-4 tracking-tight tabular-nums relative z-10">{balance ?? '0'} <span className="text-lg font-medium text-muted">Credits</span></p>
                  <div className="relative z-10">
                    <WalletManager 
                      onBalanceChange={setBalance} 
                      onWalletUpdate={(data) => {
                        setBalance(data.balance);
                        setWithdrawable(data.withdrawable || 0);
                      }}
                    />
                  </div>
                </div>

                <div className="bg-surface border border-border p-6 rounded-2xl shadow-sm text-foreground relative overflow-hidden group">
                  <div className="absolute -right-4 -top-4 w-24 h-24 bg-green-500/10 rounded-full blur-xl group-hover:bg-green-500/20 transition-all" />
                  <h3 className="text-sm font-medium text-muted mb-1 relative z-10">Earnings Ready</h3>
                  <p className="font-bold text-4xl mb-4 tracking-tight tabular-nums relative z-10">₹{withdrawable}</p>
                  <button
                    onClick={() => router.push('/dashboard?tab=wallet')}
                    className="w-full bg-foreground text-background py-2.5 font-medium text-sm rounded-xl shadow-sm hover:opacity-90 transition-opacity relative z-10"
                  >
                    Withdraw to Bank
                  </button>
                </div>

                <div className="bg-surface border border-border p-6 rounded-2xl shadow-sm text-foreground relative overflow-hidden group">
                   <div className="absolute -right-4 -top-4 w-24 h-24 bg-blue-500/10 rounded-full blur-xl group-hover:bg-blue-500/20 transition-all" />
                  <h3 className="text-sm font-medium text-muted mb-4 flex items-center gap-2 relative z-10">
                    <Clock className="w-4 h-4 text-blue-500" /> Sesh Log
                  </h3>
                  <div className="space-y-3 relative z-10">
                    <div className="flex justify-between items-center text-sm border-b border-border pb-2">
                      <span className="font-medium text-muted">Earned Today</span>
                      <span className="font-bold text-foreground">1.2k Credits</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="font-medium text-muted">Active Minutes</span>
                      <span className="font-bold text-foreground">142 Min</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ANALYTICS SECTION */}
              <div className="space-y-6">
                <h3 className="text-xl font-semibold text-foreground border-b border-border pb-3 tracking-tight">Insights & Growth</h3>
                {!loadingStats && stats && (
                  <div className="grid md:grid-cols-2 gap-8">
                    <div className="bg-surface border border-border p-6 rounded-2xl shadow-sm text-foreground">
                      <h4 className="text-sm font-medium text-muted mb-8">Performance History</h4>
                      <div className="flex items-end justify-between h-40 gap-2">
                        {stats.history.map((day: any, i: number) => (
                          <div key={i} className="flex-1 flex flex-col items-center gap-2 group relative">
                            <div className="w-full bg-background border border-border h-full flex flex-col justify-end rounded-lg overflow-hidden">
                              <div
                                style={{ height: `${Math.min(100, (day.earnings / (Math.max(...stats.history.map((d: any) => d.earnings)) || 1)) * 100)}%` }}
                                className="bg-foreground w-full opacity-50 group-hover:opacity-100 transition-opacity"
                              />
                            </div>
                            <span className="text-[10px] font-medium text-muted">{day.date.split('-').slice(1).join('/')}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-rows-2 gap-4">
                      <div className="bg-surface border border-border p-6 rounded-2xl flex justify-between items-center shadow-sm text-foreground">
                        <span className="text-sm font-medium text-muted">Profile Views</span>
                        <span className="text-3xl font-bold tracking-tight">{stats.total.view || 0}</span>
                      </div>
                      <div className="bg-surface border border-border p-6 rounded-2xl flex justify-between items-center shadow-sm text-foreground">
                        <span className="text-sm font-medium text-muted">Total Conversations</span>
                        <span className="text-3xl font-bold tracking-tight">{stats.total.call_start || 0}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* HIGHLIGHTS SECTION */}
              <div id="highlights-vault" className="space-y-6">
                <div className="border-b border-border pb-3 flex justify-between items-end">
                  <h3 className="text-xl font-semibold text-foreground tracking-tight">Highlights Vault</h3>
                  <span className="text-xs text-muted font-medium bg-surface px-2 py-1 rounded-md border border-border">Secure Cloud</span>
                </div>

                {artifacts.length === 0 ? (
                  <div className="border border-border border-dashed p-16 text-center rounded-3xl bg-surface">
                    <div className="w-16 h-16 bg-background rounded-full flex items-center justify-center border border-border mx-auto mb-4">
                      <Camera className="w-6 h-6 text-muted" />
                    </div>
                    <h4 className="text-lg font-medium text-foreground mb-1">No recordings yet</h4>
                    <p className="text-sm text-muted font-medium max-w-sm mx-auto">Hit record during your next sesh to save your best moments directly to your vault.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    {artifacts.map((art: any) => (
                      <div key={art.id} className="bg-surface border border-border rounded-2xl overflow-hidden group shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300">
                        <div className="relative aspect-video bg-background border-b border-border overflow-hidden">
                          <video src={art.url} className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-500 scale-105 group-hover:scale-100" />
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-background/50 backdrop-blur-sm">
                            <button onClick={() => window.open(art.url, '_blank')} className="px-4 py-2 rounded-xl bg-foreground text-background text-xs font-bold shadow-sm hover:scale-105 transition-transform flex items-center gap-1.5">
                              <Play className="w-3 h-3 fill-current" /> WATCH
                            </button>
                          </div>
                        </div>
                        <div className="p-4 flex justify-between items-center text-xs text-muted font-medium bg-surface">
                          {new Date(art.timestamp).toLocaleDateString()}
                          <button
                            onClick={async () => {
                                const ok = await confirm({
                                  title: 'Delete this highlight?',
                                  message: 'This recording will be permanently removed from your vault.',
                                  confirmLabel: 'Delete',
                                  cancelLabel: 'Keep it',
                                  variant: 'danger',
                                });
                                if (ok) {
                                  handleDeleteArtifact(art.id);
                                }
                            }}
                            className="w-8 h-8 rounded-lg bg-background border border-border flex items-center justify-center hover:text-red-500 hover:border-red-500/30 hover:bg-red-500/10 transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* NEW STUDIO OVERLAYS & VIEWS */}
      {showPreflight && (
        <RoomPreflightModal
          mode={selectedRoomMode}
          onClose={() => setShowPreflight(false)}
          onOpenRoom={(config) => {
            setShowPreflight(false);
            setActiveRoomConfig(config);
            setIsLive(true);
          }}
        />
      )}

      {activeRoomConfig && (
        activeRoomConfig.mode === 'roulette' ? (
          <RouletteStage
            onClose={() => {
              setActiveRoomConfig(null);
              setIsLive(false);
            }}
          />
        ) : (
          <ActiveRoomView
            config={activeRoomConfig}
            creatorName={effectiveUsername || 'Host'}
            onEndRoom={() => {
              setRoomEndedSummary({
                title: activeRoomConfig.mode === '1v1' ? '1 : 1' : activeRoomConfig.mode === 'circle' ? 'Circle Room' : 'Stage Room',
                duration: `${activeRoomConfig.duration} min`,
                guest: 'Priya S.',
              });
              setActiveRoomConfig(null);
              setIsLive(false);
            }}
            onOpenMenu={() => setShowInRoomMenu(true)}
            onOpenWaitlist={() => setShowWaitlist(true)}
          />
        )
      )}

      <InRoomMenuDrawer
        isOpen={showInRoomMenu}
        onClose={() => setShowInRoomMenu(false)}
        onEndRoom={() => {
          setShowInRoomMenu(false);
          if (activeRoomConfig) {
            setRoomEndedSummary({
              title: activeRoomConfig.mode === '1v1' ? '1 : 1' : activeRoomConfig.mode === 'circle' ? 'Circle Room' : 'Stage Room',
              duration: `${activeRoomConfig.duration} min`,
              guest: 'Priya S.',
            });
          }
          setActiveRoomConfig(null);
          setIsLive(false);
        }}
        roomType={activeRoomConfig?.mode || selectedRoomMode}
      />

      <WaitlistDrawer
        isOpen={showWaitlist}
        onClose={() => setShowWaitlist(false)}
        onAcceptUser={(user) => {
          setShowWaitlist(false);
          setActiveRoomConfig({
            mode: user.roomType,
            duration: 30,
            capacity: user.roomType === 'stage' ? 50 : 8,
            acceptFromWaitlist: true,
            autoStartNext: false,
            allowEveryoneToSpeak: true,
            enableRaiseHand: true,
            joinFromWaitlist: true,
            allowAudienceToSpeak: false,
            inviteToStage: true,
            enableLiveChat: true,
          });
          setIsLive(true);
        }}
      />

      <ScheduleDrawer
        isOpen={showScheduleDrawer}
        onClose={() => setShowScheduleDrawer(false)}
      />

      {incomingCallData && (
        <IncomingCallModal
          callerName={incomingCallData.name}
          roomTypeLabel={incomingCallData.roomType}
          durationLabel={incomingCallData.duration}
          onAccept={() => {
            setIncomingCallData(null);
            setActiveRoomConfig({
              mode: '1v1',
              duration: 30,
              capacity: 1,
              acceptFromWaitlist: true,
              autoStartNext: false,
              allowEveryoneToSpeak: true,
              enableRaiseHand: true,
              joinFromWaitlist: true,
              allowAudienceToSpeak: false,
              inviteToStage: true,
              enableLiveChat: true,
            });
            setIsLive(true);
          }}
          onDecline={() => setIncomingCallData(null)}
        />
      )}

      {roomEndedSummary && (
        <RoomEndedSummary
          roomTitle={roomEndedSummary.title}
          durationText={roomEndedSummary.duration}
          guestName={roomEndedSummary.guest}
          onBackToStudio={() => setRoomEndedSummary(null)}
          onViewSummary={() => {
            setRoomEndedSummary(null);
            setShowDashboard(true);
          }}
        />
      )}

      {ConfirmDialogEl}
      {AlertDialog}

      {/* Floating Studio Recorder */}
      {effectiveUsername && <GlobalStudioRecorder username={effectiveUsername} />}
    </div>
  );
}