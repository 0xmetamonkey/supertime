'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import Script from 'next/script';
import {
  Zap,
  Globe,
  Heart,
  Clock,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Mic,
  Video,
  Instagram,
  Link as LinkIcon,
  Send,
  HelpCircle,
  ChevronDown,
  ShoppingBag,
  Package,
  Calendar,
  Download,
  ExternalLink,
  Check,
  Loader2,
  Youtube,
  Twitter,
  MessageSquare,
  X,
  Lock,
  FileText,
  QrCode,
  Coins,
  Play,
  Compass,
  Rocket,
} from 'lucide-react';
import WalletManager from '../components/WalletManager';
import dynamic from 'next/dynamic';
const SuperCall = dynamic(() => import('../components/SuperCall'), { ssr: false });
const BroadcastViewer = dynamic(() => import('../components/Broadcast/BroadcastViewer'), { ssr: false });
import { useUser, useClerk } from "@clerk/nextjs";
import { useAlertDialog } from '../components/AlertDialog';
import PingModal from '../components/PingModal';
import ProfileQRModal from '../components/ProfileQRModal';
import CreatorLinksSheet from '../components/CreatorLinksSheet';
import NetWorthModal from '../components/NetWorthModal';
import IntroVideoModal from '../components/IntroVideoModal';
import MoveMeModal from '../components/MoveMeModal';
import BookingSlider, { type BookingSliderSelection } from '../components/BookingSlider';
import BookingSlotModal, { downloadIcsFile } from '../components/BookingSlotModal';
import { MoveMeConfig, MoveMeSupporter } from '../lib/moveme';
import { startRingbackTone, unlockSoundEffects, type CallToneController } from '../utils/soundEffects';
import { getContrastForeground } from '../lib/theme';

interface CreatorClientProps {
  username: string,
  user: any,
  isOwner: boolean,
  ownerEmail: string,
  isVerified?: boolean,
  socials?: any,
  videoRate?: number;
  audioRate?: number;
  hourlyRate?: number | null;
  dailyRate?: number | null;
  weeklyRate?: number | null;
  monthlyRate?: number | null;
  profileImage?: string;
  coverImage?: string;
  introVideo?: string;
  fundraiser?: any;
  isLive?: boolean;
  isAcceptingCalls?: boolean;
  templates?: any[];
  availability?: any;
  artifacts?: any[];
  faqs?: any[];
  roomType?: 'audio' | 'video';
  isRoomFree?: boolean;
  studioMode?: 'solitude' | 'theatre' | 'private';
  _ablySignaling?: any; // Injected from CreatorWrapper for real-time signaling
  bio?: string;
  displayName?: string;
  subscriptionPrice?: number;
  subscriptionBenefits?: string[];
  moveMe?: MoveMeConfig | null;
  moveMeSupporters?: MoveMeSupporter[];
  accentColor?: string | null;
}

// FAQ Accordion component for public profile
function FAQSection({ faqs }: { faqs: { id: string; question: string; answer: string }[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 mb-4">
        <HelpCircle className="w-5 h-5 text-gray-400" />
        <h3 className="text-lg font-medium text-gray-900">FAQ</h3>
      </div>
      <div className="space-y-1">
        {faqs.map((faq) => (
          <div key={faq.id} className="border-b border-gray-100 last:border-0 overflow-hidden">
            <button
              onClick={() => setOpenId(openId === faq.id ? null : faq.id)}
              className="w-full flex items-center justify-between py-4 text-left group"
            >
              <span className="font-medium text-sm text-gray-900 group-hover:text-gray-600 transition-colors pr-4">{faq.question}</span>
              <ChevronDown className={`w-4 h-4 text-gray-400 shrink-0 transition-transform duration-300 ${openId === faq.id ? 'rotate-180' : ''}`} />
            </button>
            <AnimatePresence>
              {openId === faq.id && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden"
                >
                  <div className="pb-4">
                    <p className="text-sm text-gray-500 leading-relaxed">{faq.answer}</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CreatorClient({
  username,
  user: initialUser,
  isOwner,
  ownerEmail,
  isVerified,
  socials,
  videoRate = 100,
  audioRate = 50,
  hourlyRate = null,
  dailyRate = null,
  weeklyRate = null,
  monthlyRate = null,
  profileImage = "",
  coverImage = "",
  introVideo = "",
  fundraiser = null,
  isLive = true,
  isAcceptingCalls = true,
  templates = [],
  availability = {},
  artifacts = [],
  faqs = [],
  roomType = 'audio',
  isRoomFree = true,
  studioMode = 'solitude',
  _ablySignaling,
  bio = "",
  displayName = "",
  subscriptionPrice = 199,
  subscriptionBenefits = [],
  moveMe: initialMoveMe = null,
  moveMeSupporters: initialMoveMeSupporters = [],
  accentColor = null,
}: CreatorClientProps) {
  const { user: clerkUser, isLoaded } = useUser();
  const { openSignIn } = useClerk();
  const { alert: customAlert, AlertDialog } = useAlertDialog();

  const [guestId] = useState(() => Math.random().toString(36).slice(2, 7));
  // The server already knows the viewer. Use that for the first paint so a
  // signed-in visitor never sees guest booking fields while Clerk hydrates.
  const authUser = isLoaded ? clerkUser : initialUser;
  const uid = authUser?.id || `guest-${guestId}`;
  const isLoggedIn = isLoaded ? !!clerkUser : !!initialUser;
  const router = useRouter();
  const searchParams = useSearchParams();
  const isSimulated = searchParams.get('sim') === 'true';
  const isTestMode = searchParams.get('test') === 'true';

  // State
  // Wallet balance comes from /api/wallet. This used to start at a hardcoded
  // 5000 ("TEST MODE: Backdoor"), which let a visitor with no credits dial a
  // paid call until the server's 402 arrived, and leaked an imaginary ₹5,000
  // into the net-worth modal opened from any public profile.
  const [balance, setBalance] = useState<number>(0);
  const [balanceLoaded, setBalanceLoaded] = useState(false);
  const [isCalling, setIsCalling] = useState(false);
  const [isWatching, setIsWatching] = useState(false); // Watching broadcast (Theatre mode)
  const [callType, setCallType] = useState<'audio' | 'video' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [callDuration, setCallDuration] = useState(0);
  const [creditsSpent, setCreditsSpent] = useState(0);
  const [isCreatorOnline, setIsCreatorOnline] = useState(isLive);
  const [activeChannelName, setActiveChannelName] = useState<string | null>(null);
  const [showQRModal, setShowQRModal] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [bookingDate, setBookingDate] = useState('');
  const [bookingTime, setBookingTime] = useState('');
  const [bookingTemplate, setBookingTemplate] = useState<any>(null);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [isBooking, setIsBooking] = useState(false);
  const [isPeerConnected, setIsPeerConnected] = useState(false);

  const [admirerList, setAdmirerList] = useState<{ email: string; username: string | null }[]>([]);
  const [showAdmirersModal, setShowAdmirersModal] = useState(false);
  const [showPingModal, setShowPingModal] = useState(false);
  const [isLoadingAdmirers, setIsLoadingAdmirers] = useState(false);
  const [isLinksSheetOpen, setIsLinksSheetOpen] = useState(false);
  const [showNetWorthModal, setShowNetWorthModal] = useState(false);
  const [showIntroVideoModal, setShowIntroVideoModal] = useState(false);

  useEffect(() => {
    if (searchParams.get('tab') === 'networth') {
      setShowNetWorthModal(true);
    }
  }, [searchParams]);

  // Auto-start instant call when navigated from /explore?call=true
  const autoCallTriggeredRef = useRef(false);
  useEffect(() => {
    if (
      searchParams.get('call') === 'true' &&
      !autoCallTriggeredRef.current &&
      _ablySignaling?.isConnected
    ) {
      autoCallTriggeredRef.current = true;
      handleStartCall('video');
    }
  }, [searchParams, _ablySignaling?.isConnected]);

  // Real credits for the signed-in visitor. Guests get null and are treated as
  // "unknown" below, which matches how the server behaves: /api/wallet is
  // identity-bound and the 402 still comes from there, not from this number.
  const refreshBalance = React.useCallback(async (): Promise<number | null> => {
    if (!isLoggedIn) return null;
    try {
      const res = await fetch('/api/wallet');
      if (!res.ok) return null;
      const data = await res.json();
      const next = typeof data.balance === 'number' ? data.balance : null;
      if (next !== null) {
        setBalance(next);
        setBalanceLoaded(true);
      }
      return next;
    } catch {
      return null;
    }
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) return;
    refreshBalance();
    // Eagerly warm SuperCall / Agora SDK chunk so tapping Call connects immediately
    void import('../components/SuperCall').catch(() => {});
  }, [isLoggedIn, refreshBalance]);

  const [profileTab, setProfileTab] = useState<'sessions' | 'products' | 'feast' | 'about'>('sessions');
  const [shows, setShows] = useState<any[]>([]);
  const [posts, setPosts] = useState<any[]>([]);
  const [loadingShows, setLoadingShows] = useState(false);

  useEffect(() => {
    fetch(`/api/user/posts?username=${username}`)
      .then(res => res.json())
      .then(data => setPosts(data.posts || []));
  }, [username]);

  useEffect(() => {
    const fetchShows = async () => {
      setLoadingShows(true);
      try {
        const res = await fetch(`/api/shows?username=${username}`);
        const data = await res.json();
        setShows(data.shows || []);
      } catch (e) {
        console.error("Failed to fetch shows", e);
      } finally {
        setLoadingShows(false);
      }
    };
    if (username) fetchShows();
  }, [username]);
  const [products, setProducts] = useState<any[]>([]);
  const [purchasedProduct, setPurchasedProduct] = useState<any>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [isMoveMeModalOpen, setIsMoveMeModalOpen] = useState(false);
  const [moveMe, setMoveMe] = useState<MoveMeConfig | null>(initialMoveMe);
  const [moveMeSupporters, setMoveMeSupporters] = useState<MoveMeSupporter[]>(initialMoveMeSupporters);

  useEffect(() => {
    fetch(`/api/user/products?username=${username}`)
      .then(res => res.json())
      .then(data => setProducts(data.products || []));
  }, [username]);

  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isSubscribing, setIsSubscribing] = useState(false);

  useEffect(() => {
    if (isLoggedIn && username) {
      fetch(`/api/user/subscription?creatorUsername=${username}`)
        .then(res => res.json())
        .then(data => setIsSubscribed(data.isSubscribed || false))
        .catch(console.error);
    }
  }, [isLoggedIn, username]);

  const handleSubscribe = async () => {
    if (!isLoggedIn && !isSimulated) {
      openSignIn({ forceRedirectUrl: window.location.pathname });
      return;
    }
    
    setIsSubscribing(true);
    try {
      const res = await fetch('/api/payment/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ creatorUsername: username }),
      });
      const order = await res.json();
      if (!order.orderId) { setIsSubscribing(false); return; }

      const options = {
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: `Believer Circle: ${username}`,
        description: `30-Day Access Pass`,
        prefill: {
          email: clerkUser?.emailAddresses?.[0]?.emailAddress || '',
          name: clerkUser?.firstName || clerkUser?.username || '',
        },
        handler: async (response: any) => {
          const verifyRes = await fetch('/api/payment/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'verify',
              creatorUsername: username,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });
          const result = await verifyRes.json();
          if (result.success) {
            setIsSubscribed(true);
            customAlert({
              title: 'Welcome!',
              message: 'Welcome to the Believer Circle!',
              variant: 'success',
            });
          }
          setIsSubscribing(false);
        },
        modal: { ondismiss: () => setIsSubscribing(false) },
        theme: { color: '#000000' },
      };
      const loadRazorpay = () => new Promise((resolve) => {
        if ((window as any).Razorpay) return resolve(true);
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
      });

      const isLoaded = await loadRazorpay();
      if (!isLoaded) {
        throw new Error("Razorpay SDK failed to load. Please check your connection or disable adblockers.");
      }

      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch (err) {
      console.error('Subscribe error:', err);
      setIsSubscribing(false);
    }
  };

  const handleBuyProduct = async (product: any, bookingDetails?: { date: string, time: string, guestEmail: string, guestName: string }) => {
    if (product.type === 'booking' && !bookingDetails) {
      setBookingTemplate(product);
      setShowBookingModal(true);
      return;
    }

    setBuyingId(product.id);
    try {
      const res = await fetch('/api/payment/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: product.price,
          ...(product.sliderBooking
            ? { sliderBooking: product.sliderBooking, bookingDetails }
            : { productId: product.id, bookingDetails }),
          creatorUsername: username,
        }),
      });
      const order = await res.json();
      if (!res.ok || !order.orderId) {
        customAlert({
          title: 'Booking Unavailable',
          message: order?.error || 'Could not start checkout. Please try again.',
          variant: 'warning',
        });
        setBuyingId(null);
        return;
      }

      const options = {
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: `Buy: ${product.name}`,
        description: `From ${username}`,
        prefill: {
          email: bookingDetails?.guestEmail || clerkUser?.emailAddresses?.[0]?.emailAddress || '',
          name: bookingDetails?.guestName || clerkUser?.firstName || '',
        },
        handler: async (response: any) => {
          const verifyRes = await fetch('/api/payment/purchase', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'verify',
              amount: product.price,
              ...(product.sliderBooking
                ? { sliderBooking: product.sliderBooking }
                : { productId: product.id }),
              creatorUsername: username,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              bookingDetails,
              buyerEmail: bookingDetails?.guestEmail,
              buyerName: bookingDetails?.guestName,
            }),
          });
          const result = await verifyRes.json();
          if (result.success) {
            if (result.deliverable) {
              setPurchasedProduct(result.deliverable);
            } else {
              setPurchasedProduct({ type: product.type, content: product.content, name: product.name });
            }
            if (product.type === 'booking') {
              setShowBookingModal(false);
              customAlert({
                title: 'Booking Confirmed',
                message: 'Booking Confirmed & Calendar Invite Sent!',
                variant: 'success',
              });
            }
          }
          setBuyingId(null);
        },
        modal: { ondismiss: () => setBuyingId(null) },
        theme: { color: '#000000' },
      };
      const loadRazorpay = () => new Promise((resolve) => {
        if ((window as any).Razorpay) return resolve(true);
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
      });

      const isLoaded = await loadRazorpay();
      if (!isLoaded) {
        throw new Error("Razorpay SDK failed to load.");
      }

      const rzp = new (window as any).Razorpay(options);
      rzp.open();
    } catch (err) {
      console.error('Purchase error:', err);
      setBuyingId(null);
    }
  };

  const productTypeConfig: Record<string, { icon: any; label: string; color: string }> = {
    digital: { icon: Package, label: 'Digital Product', color: 'neo-green' },
    link: { icon: LinkIcon, label: 'Link / Course', color: 'neo-blue' },
    booking: { icon: Calendar, label: 'Booking / Call', color: 'neo-pink' },
    recording: { icon: Video, label: 'Video Recording', color: 'neo-yellow' },
  };

  const isFallbackCallRef = useRef(false);

  // Reactive sync with unified signaling
  useEffect(() => {
    if (_ablySignaling?.activeCall) {
      isFallbackCallRef.current = false;
      console.log('[CreatorClient] 📞 Active call detected via signaling:', _ablySignaling.activeCall);
      setIsCalling(true);
      setCallType(_ablySignaling.activeCall.type);
      setActiveChannelName(_ablySignaling.activeCall.channelName);
    } else if (
      isCalling &&
      !_ablySignaling?.activeCall &&
      !activeChannelName?.startsWith('room-') &&
      !isFallbackCallRef.current
    ) {
      console.log('[CreatorClient] 👋 Call ended via signaling. Resetting session.');
      setIsCalling(false);
      setActiveChannelName(null);
      setCallDuration(0);
      setCreditsSpent(0);
    }
  }, [_ablySignaling?.activeCall, isCalling, activeChannelName]);

  const handleFetchAdmirers = async () => {
    setShowAdmirersModal(true);
    if (admirerList.length > 0) return; // Optimization: only fetch once per page load
    setIsLoadingAdmirers(true);
    try {
      const res = await fetch(`/api/user/admire?username=${username}&list=true`);
      const data = await res.json();
      setAdmirerList(data.admirers || []);
    } catch (e) {
      console.error('Failed to fetch admirers:', e);
    } finally {
      setIsLoadingAdmirers(false);
    }
  };

  const lastDeductMinuteRef = useRef<number>(-1);
  // Handle joining Theatre mode broadcast (watch stream)
  const handleJoinRoom = async () => {
    if (!isLoggedIn && !isRoomFree && !isSimulated) {
      openSignIn({ forceRedirectUrl: window.location.pathname });
      return;
    }

    if (isOwner) {
      window.location.href = '/dashboard';
      return;
    }

    // Theatre mode = watch stream (BroadcastViewer)
    setActiveChannelName(`room-${username}`);
    setIsWatching(true);
    setCallDuration(0);
    setCreditsSpent(0);
    lastDeductMinuteRef.current = 0;

    // Track stream join
    fetch('/api/analytics/track', {
      method: 'POST',
      body: JSON.stringify({ event: 'stream_join', username })
    });
  };

  const handleStartCall = async (type: 'audio' | 'video') => {
    if (!isLoggedIn && !isSimulated) {
      openSignIn({ forceRedirectUrl: window.location.pathname });
      return;
    }

    if (isOwner) {
      showError("You can't call yourself! Go to Studio to receive calls.");
      return;
    }

    const currentRate = type === 'video' ? videoRate : audioRate;

    if (!isSimulated) {
      // Spendability is ultimately enforced by /api/wallet (402 mid-call); this
      // only stops us from dialling when we already know the credits aren't there.
      const known = balanceLoaded ? balance : await refreshBalance();
      if (known !== null && known < currentRate) {
        showError(isLoggedIn
          ? `Add ${currentRate} Credits to start a ${type} call.`
          : `Sign in and add ${currentRate} Credits to start a ${type} call.`);
        return;
      }
    }

    if (!isAcceptingCalls && !isSimulated && !isTestMode) {
      showError(`${username} is not accepting calls right now. Try again soon!`);
      return;
    }

    // Unlock Web Audio synchronously within the tap/click user gesture
    unlockSoundEffects();

    console.log('[Caller] Starting call...', {
      type,
      isSimulated,
      isTestMode,
      isAcceptingCalls,
      providerConnected: _ablySignaling?.isConnected
    });
    let callChannelName: string | null = null;
    try {
      const isUUID = (str: string) => /^[0-9a-f-]{36}$/i.test(str);
      const fromName = [
        clerkUser?.username,
        clerkUser?.firstName,
        clerkUser?.emailAddresses?.[0]?.emailAddress?.split('@')[0],
      ].find(n => n && typeof n === 'string' && n.trim() !== "" && !isUUID(n)) || (isSimulated ? 'Test User' : 'Guest');
      const fromAvatar = initialUser?.imageUrl || clerkUser?.imageUrl || '';

      // Use Ably for instant signaling if available
      if (_ablySignaling?.isConnected && _ablySignaling?.initiateCall) {
        console.log('[Caller] Using Ably to initiate call to:', username);
        callChannelName = await _ablySignaling.initiateCall(username, type, fromName, fromAvatar);
        setActiveChannelName(callChannelName);

        // Also send FCM Web Push so a backgrounded/locked PWA phone still rings
        fetch('/api/call/signal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'call',
            from: uid,
            fromName,
            fromAvatar,
            to: username,
            type,
            channelName: callChannelName,
          }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((sig) => {
            if (sig && sig.pushSent === 0) {
              showError(
                sig.emailSent
                  ? `${username} has push alerts off — emailed them a 1-tap Answer link.`
                  : `${username} hasn't enabled call notifications on their phone yet.`
              );
            }
          })
          .catch((err) => console.warn('[Caller] Background push signal failed:', err));
      } else {
        // Fallback to signal API if Ably not connected — pre-generate channelName so Agora joins immediately
        console.log('[Caller] Fallback: Using signal API with immediate join');
        isFallbackCallRef.current = true;
        callChannelName = `supertime-${username.toLowerCase()}-${Date.now()}`;
        setActiveChannelName(callChannelName);
        setCallType(type);
        setIsCalling(true);
        setCallDuration(0);
        setCreditsSpent(0);
        lastDeductMinuteRef.current = -1;

        fetch('/api/call/signal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'call',
            from: uid,
            fromName,
            fromAvatar,
            to: username,
            type,
            channelName: callChannelName,
          })
        })
          .then((res) => res.json())
          .then((data) => {
            if (!data.success) {
              setIsCalling(false);
              setActiveChannelName(null);
              showError("Failed to connect. Please try again.");
            }
          })
          .catch(() => {
            setIsCalling(false);
            setActiveChannelName(null);
            showError("Connection error. Please try again.");
          });
        return;
      }
    } catch (e) {
      console.error('[Caller] Error initiating call:', e);
      showError("Connection error. Please try again.");
      return;
    }

    setCallType(type);
    setIsCalling(true);
    setCallDuration(0);
    setCreditsSpent(0);
    // Initialize to -1 so the first minute (0) is charged when handleTimeUpdate starts
    lastDeductMinuteRef.current = -1;

    // Track Call Initiation (Not start yet)
    fetch('/api/analytics/track', {
      method: 'POST',
      body: JSON.stringify({ event: 'call_initiate', username })
    });
  };

  const handleTimeUpdate = React.useCallback(async (seconds: number) => {
    const currentMinute = Math.floor(seconds / 60);
    const currentRate = callType === 'video' ? videoRate : audioRate;
    const isRoom = activeChannelName?.startsWith('room-');

    console.log(`[Timer] Tick: ${seconds}s, CurrentMinute: ${currentMinute}, LastMinute: ${lastDeductMinuteRef.current}`);

    if (currentMinute > lastDeductMinuteRef.current) {
      console.log(`[Timer] 🔔 NEW MINUTE DETECTED: Charging ${currentRate} Credits`);
      lastDeductMinuteRef.current = currentMinute;
      if (!(isRoom && isRoomFree) && !isSimulated) {
        const success = await deductBalance(currentRate);
        if (success) {
          setCreditsSpent(prev => prev + currentRate);
          // Track Earning
          fetch('/api/analytics/track', {
            method: 'POST',
            body: JSON.stringify({ event: 'earning', username, metadata: { amount: currentRate } })
          });
        }
      }
    }
    setCallDuration(seconds);
  }, [callType, videoRate, audioRate, activeChannelName, isRoomFree, isSimulated, username]);

  const [incomingCall, setIncomingCall] = useState<any>(null);

  // Timer for active calls (billing)
  useEffect(() => {
    if (!isCalling || !isPeerConnected) return; // Only run timer if call is active and peer is connected
    const interval = setInterval(() => {
      setCallDuration(prev => {
        const next = prev + 1;
        handleTimeUpdate(next); // Deduct balance every minute
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isCalling, isPeerConnected, handleTimeUpdate]); // Add handleTimeUpdate to dependencies

  // Handle call rejection from creator
  useEffect(() => {
    if (_ablySignaling?.hasBeenRejected && isCalling) {
      console.log('[Caller] ❌ Call was rejected by creator');
      showError(`${username} declined the call.`);
      handleEndCall();
      _ablySignaling.setHasBeenRejected(false);
    }
  }, [_ablySignaling?.hasBeenRejected, isCalling, username, _ablySignaling]);

  // Caller Ringer Logic (instant Web Audio telephone ringback tone)
  const callerRingbackRef = useRef<CallToneController | null>(null);
  const ablySignalingRef = useRef(_ablySignaling);
  ablySignalingRef.current = _ablySignaling;

  const shouldRing = isCalling && !isPeerConnected && !_ablySignaling?.isAccepted;
  const ringingCancelRef = useRef<{
    shouldCancelOnExit: boolean;
    uid: string;
    username: string;
    channelName: string | null;
  }>({ shouldCancelOnExit: false, uid, username, channelName: null });
  ringingCancelRef.current = {
    shouldCancelOnExit: shouldRing,
    uid,
    username,
    channelName: activeChannelName,
  };

  useEffect(() => {
    if (shouldRing) {
      if (!callerRingbackRef.current) {
        callerRingbackRef.current = startRingbackTone();
      } else {
        callerRingbackRef.current.unlock();
      }
    } else if (callerRingbackRef.current) {
      callerRingbackRef.current.stop();
      callerRingbackRef.current = null;
    }

    return () => {
      if (callerRingbackRef.current) {
        callerRingbackRef.current.stop();
        callerRingbackRef.current = null;
      }
    };
  }, [shouldRing]);

  // Only cancel remote ring when caller genuinely closes/leaves the page while still ringing
  useEffect(() => {
    const cancelIfStillRinging = () => {
      const state = ringingCancelRef.current;
      if (!state.shouldCancelOnExit) return;
      state.shouldCancelOnExit = false;

      fetch('/api/call/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          action: 'end',
          from: state.uid,
          to: state.username,
          channelName: state.channelName || '',
        }),
      }).catch(() => {});

      ablySignalingRef.current?.cancelCall?.(state.username, state.channelName || undefined).catch?.(() => {});
    };

    window.addEventListener('pagehide', cancelIfStillRinging);
    return () => {
      window.removeEventListener('pagehide', cancelIfStillRinging);
      cancelIfStillRinging();
    };
  }, []);


  const handleAcceptCall = (type: 'audio' | 'video') => {
    setCallType(type);
    setIsCalling(true);
    setActiveChannelName(incomingCall.channelName);
    setIncomingCall(null);
  };

  const handleRejectCall = async () => {
    try {
      await fetch('/api/call/signal', {
        method: 'POST',
        body: JSON.stringify({ action: 'reject', from: uid, to: username })
      });
    } catch (e) { }
    setIncomingCall(null);
  };

  const handleEndCall = async () => {
    console.log('[Caller] 👋 Ending Call Session');
    const endedChannelName = activeChannelName;
    isFallbackCallRef.current = false;
    ringingCancelRef.current.shouldCancelOnExit = false;

    // 1. Immediately clear local UI state
    setIsCalling(false);
    setActiveChannelName(null);
    setIsPeerConnected(false);
    setCallDuration(0);
    setCreditsSpent(0);

    // 2. Immediately tell the signaling hook to clear its state
    // This prevents the useEffect from re-triggering setIsCalling(true)
    _ablySignaling?.endActiveCall();

    try {
      // 3. Notify backend and peer
      await fetch('/api/call/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          action: 'end',
          from: uid,
          to: username,
          channelName: endedChannelName || '',
        }),
      });

      if (_ablySignaling?.cancelCall) {
        await _ablySignaling.cancelCall(username, endedChannelName || undefined);
      }
    } catch (e) {
      console.error('[Caller] Error during end call cleanup:', e);
    }
  };

  const deductBalance = async (amount: number): Promise<boolean> => {
    try {
      const res = await fetch('/api/wallet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'deduct_split', amount, recipientEmail: ownerEmail })
      });

      if (res.status === 402) {
        showError("Out of credits! Call ending...");
        handleEndCall();
        return false;
      }
      const data = await res.json();
      setBalance(data.balance);
      return true;
    } catch (e) {
      return false;
    }
  };

  const handleBookCall = async () => {
    if (!bookingDate || !bookingTime || !bookingTemplate) {
      customAlert({
        title: 'Selection Required',
        message: 'Please select date, time and a session template.',
        variant: 'warning',
      });
      return;
    }
    setIsBooking(true);
    try {
      const res = await fetch('/api/call/book', {
        method: 'POST',
        body: JSON.stringify({
          creatorUsername: username,
          date: bookingDate,
          time: bookingTime,
          templateId: bookingTemplate.id,
          type: bookingTemplate.type,
          duration: bookingTemplate.duration,
          price: bookingTemplate.price
        })
      });
      const data = await res.json();
      if (data.success) {
        customAlert({
          title: 'Booking Sent',
          message: 'Booking Request Sent!',
          variant: 'success',
        });
        setShowBookingModal(false);
      } else {
        customAlert({
          title: 'Booking Failed',
          message: 'Booking failed: ' + data.error,
          variant: 'error',
        });
      }
    } catch (e) {
      customAlert({
        title: 'Booking Failed',
        message: 'Booking failed.',
        variant: 'error',
      });
    } finally {
      setIsBooking(false);
    }
  };

  const showError = (msg: string) => {
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg(''), 4000);
  };

  const [admirerCount, setAdmirerCount] = useState(0);
  const [isAdmiring, setIsAdmiring] = useState(false);

  useEffect(() => {
    fetch(`/api/user/admire?username=${username}`)
      .then(res => res.json())
      .then(data => {
        setAdmirerCount(data.count);
        setIsAdmiring(data.isAdmiring);
      });
  }, [username]);

  const toggleAdmire = async () => {
    if (!isLoggedIn) {
      openSignIn({ forceRedirectUrl: window.location.pathname });
      return;
    }
    const newStatus = !isAdmiring;
    setIsAdmiring(newStatus);
    setAdmirerCount(prev => newStatus ? prev + 1 : prev - 1);
    await fetch('/api/user/admire', {
      method: 'POST',
      body: JSON.stringify({ username, action: newStatus ? 'admire' : 'unadmire' })
    });
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div
      data-custom-accent={accentColor ? 'true' : undefined}
      style={
        accentColor
          ? ({
              '--accent': accentColor,
              '--accent-fg': getContrastForeground(accentColor),
            } as React.CSSProperties)
          : undefined
      }
      className="min-h-screen bg-background text-foreground font-sans selection:bg-neo-pink selection:text-white pb-20"
    >
      <Script src="https://checkout.razorpay.com/v1/checkout.js" />
      <AnimatePresence>
        {errorMsg && (
          <motion.div
            initial={{ y: -100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -100, opacity: 0 }}
            className="fixed top-24 left-1/2 -translate-x-1/2 z-[650] px-4 py-2 bg-gray-900 text-white rounded-lg text-sm shadow-sm font-medium"
          >
            {errorMsg}
          </motion.div>
        )}
      </AnimatePresence>


      <AnimatePresence>
        {/* The IncomingCallRing is now handled globally in CreatorWrapper/StudioWrapper */}
      </AnimatePresence>

      {/* Watching Stream (Theatre mode) → BroadcastViewer */}
      {isWatching && activeChannelName && (
        <BroadcastViewer
          channelName={activeChannelName}
          uid={uid}
          creatorUsername={username}
          userBalance={balance}
          onLeave={() => {
            setIsWatching(false);
            setActiveChannelName(null);
          }}
          onRequestCall={(type) => {
            // Fan wants 1:1 call from within stream
            setIsWatching(false);
            handleStartCall(type);
          }}
          userDisplayName={[
            clerkUser?.username,
            clerkUser?.firstName,
            clerkUser?.emailAddresses?.[0]?.emailAddress?.split('@')[0],
          ].find(n => n && typeof n === 'string' && n.trim() !== "") || (isSimulated ? 'Test User' : undefined)}
        />
      )}

      {/* 1:1 Call → SuperCall (Full-Screen Obsidian HUD) */}
      {isCalling && activeChannelName && (
        <div className="fixed inset-0 z-[500] h-[100dvh] bg-[#060606]">
          <div className="absolute top-0 left-0 right-0 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] z-[510] flex items-center justify-start pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              <div className="bg-black/45 backdrop-blur-xl border border-white/[0.10] px-3.5 py-1.5 rounded-full">
                <span className="text-zinc-200 font-mono text-xs tabular-nums">-{creditsSpent} Cr</span>
              </div>
              <div className="bg-black/45 backdrop-blur-xl border border-white/[0.10] px-3.5 py-1.5 rounded-full">
                <span className="text-white font-mono text-xs tabular-nums">{formatTime(callDuration)}</span>
              </div>
            </div>
          </div>
          <SuperCall
            key={activeChannelName}
            channelName={activeChannelName}
            uid={`caller-${uid}`}
            type={callType!}
            creatorEmail={ownerEmail}
            isCreator={isOwner}
            onDisconnect={handleEndCall}
            onPeerJoined={() => setIsPeerConnected(true)}
            onPeerLeft={() => setIsPeerConnected(false)}
          />
        </div>
      )}
      {/* Booking Modal (For Guests & Users) */}
      {showBookingModal && bookingTemplate && (
        <BookingSlotModal
          username={username}
          bookingTemplate={bookingTemplate}
          isLoggedIn={isLoggedIn}
          buying={buyingId === bookingTemplate.id}
          initialDate={bookingDate}
          initialTime={bookingTime}
          guestName={guestName}
          guestEmail={guestEmail}
          onGuestNameChange={setGuestName}
          onGuestEmailChange={setGuestEmail}
          onClose={() => setShowBookingModal(false)}
          onWarn={(title, message) =>
            customAlert({ title, message, variant: 'warning' })
          }
          onConfirm={({ date, time, guestName: name, guestEmail: email }) => {
            setBookingDate(date);
            setBookingTime(time);
            handleBuyProduct(bookingTemplate, {
              date,
              time,
              guestEmail: email,
              guestName: name,
            });
          }}
        />
      )}

      {/* ── Cover Photo ── */}
      <div className="w-full h-48 md:h-64 lg:h-80 relative bg-muted/20">
        {coverImage ? (
          <img src={coverImage} alt="Cover" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-gradient-to-r from-neo-blue/20 to-neo-pink/20" />
        )}
      </div>

      <main className="max-w-2xl mx-auto px-5 -mt-16 pb-24 relative z-10">
        {/* Apple Translucent Floating Top Pill Bar */}
        <div className="flex items-center justify-between mb-4">
          {isOwner ? (
            <a
              href="/dashboard"
              className="flex items-center gap-1.5 text-xs font-medium text-foreground hover:text-foreground/80 bg-surface/80 dark:bg-surface/80 backdrop-blur-xl border border-border/80 dark:border-white/10 px-3.5 py-1.5 rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.03)] active:scale-95 transition-all"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Studio
            </a>
          ) : (
            <a
              href="/explore"
              className="flex items-center gap-1.5 text-xs font-medium text-foreground hover:text-foreground/80 bg-surface/80 dark:bg-surface/80 backdrop-blur-xl border border-border/80 dark:border-white/10 px-3.5 py-1.5 rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.03)] active:scale-95 transition-all"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Explore
            </a>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowQRModal(true)}
              className="flex items-center gap-1.5 text-xs font-medium text-foreground hover:text-foreground/80 bg-surface/80 dark:bg-surface/80 backdrop-blur-xl border border-border/80 dark:border-white/10 px-3 py-1.5 rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.03)] active:scale-95 transition-all cursor-pointer"
              title="Scan QR Code / Share Profile"
            >
              <QrCode className="w-3.5 h-3.5 text-foreground" />
              <span>Share</span>
            </button>
          </div>
        </div>

        {/* ── Profile Header (Apple Translucent Vibrancy + Flat Clean Surfaces) ── */}
        <div className="flex flex-col items-center text-center mb-8">
          {/* Avatar Container with Subtle Translucent Ring or Story Ring */}
          <div className="relative mb-4 group">
            {introVideo ? (
              <button
                type="button"
                onClick={() => setShowIntroVideoModal(true)}
                className="relative block rounded-full p-[3px] bg-gradient-to-tr from-purple-500 via-pink-500 to-amber-400 shadow-[0_4px_20px_rgba(168,85,247,0.25)] hover:scale-105 active:scale-95 transition-all duration-300 cursor-pointer"
                title="Watch 30s Intro Video"
                aria-label={`Watch 30s intro video for ${username}`}
              >
                <div className="w-28 h-28 rounded-full p-1 bg-background">
                  <div className="w-full h-full rounded-full overflow-hidden bg-surface relative">
                    {profileImage ? (
                      <img src={profileImage} alt={username} className="w-full h-full object-cover" />
                    ) : (
                      <img
                        src={`https://api.dicebear.com/7.x/initials/svg?seed=${username}`}
                        alt={username}
                        className="w-full h-full object-cover bg-surface"
                      />
                    )}
                  </div>
                </div>
                {/* Story Play Badge Pill */}
                <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 text-white font-bold text-[10px] tracking-wider uppercase flex items-center gap-1 shadow-md border border-white/20 whitespace-nowrap">
                  <Play className="w-2.5 h-2.5 fill-white" />
                  <span>30s Intro</span>
                </div>
              </button>
            ) : (
              <div className="w-28 h-28 rounded-full p-1 bg-surface/80 dark:bg-surface/80 backdrop-blur-xl border border-border/80 dark:border-white/10 shadow-[0_4px_20px_rgba(0,0,0,0.04)]">
                <div className="w-full h-full rounded-full overflow-hidden bg-surface relative">
                  {profileImage ? (
                    <img src={profileImage} alt={username} className="w-full h-full object-cover" />
                  ) : (
                    <img
                      src={`https://api.dicebear.com/7.x/initials/svg?seed=${username}`}
                      alt={username}
                      className="w-full h-full object-cover bg-surface"
                    />
                  )}
                </div>
              </div>
            )}
            {isCreatorOnline && (
              <span
                className="absolute bottom-1 right-2 w-4 h-4 bg-emerald-500 border-2 border-background rounded-full animate-pulse shadow-xs z-10"
                title="Live Now"
              />
            )}
          </div>

          {/* Artist Name Header with Tiny Hyperlink Icon (Alphabet-sized) */}
          <h1 className="text-3xl font-semibold mb-2 flex items-center justify-center gap-2 text-foreground tracking-tight">
            <span>{username}</span>
            {isVerified && (
              <span title="Verified Artist" className="text-foreground inline-flex items-center">
                <Check className="w-4.5 h-4.5 bg-foreground text-background rounded-full p-0.5" />
              </span>
            )}
            <button
              onClick={() => setIsLinksSheetOpen(true)}
              className="group relative inline-flex items-center justify-center text-muted hover:text-foreground transition-all duration-150 p-1 rounded-md hover:bg-foreground/5 dark:hover:bg-foreground/10 active:scale-95 cursor-pointer"
              title="All links of artist"
              aria-label={`Open all links for ${username}`}
            >
              <LinkIcon className="w-4 h-4 text-muted group-hover:text-foreground transition-colors" />
              <span className="sr-only">All links of artist</span>
            </button>
          </h1>

          {bio && (
            <p className="text-sm text-muted max-w-sm mb-4 leading-relaxed whitespace-pre-wrap font-normal">
              {bio}
            </p>
          )}

          {/* Quiet Meta Row: Believe + Believer Count */}
          <div className="flex items-center justify-center gap-3 mb-4 text-xs">
            {!isOwner && (
              <motion.button
                whileTap={{ scale: 0.94 }}
                onClick={toggleAdmire}
                className={`group flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer ${
                  isAdmiring
                    ? 'bg-foreground text-background'
                    : 'bg-surface text-foreground border border-border/80 hover:border-foreground/40'
                }`}
                title={isAdmiring ? 'Believing' : 'Believe in artist'}
              >
                <Heart
                  className={`w-3 h-3 transition-all ${
                    isAdmiring ? 'fill-current' : 'text-muted group-hover:text-foreground'
                  }`}
                />
                <span>{isAdmiring ? 'Believing' : 'Believe'}</span>
              </motion.button>
            )}

            <button
              onClick={handleFetchAdmirers}
              className="flex items-center gap-1 text-xs text-muted hover:text-foreground transition-colors cursor-pointer"
              title="View all believers"
            >
              <span className="font-semibold text-foreground tabular-nums">{admirerCount}</span>
              <span>{admirerCount === 1 ? 'believer' : 'believers'}</span>
            </button>
          </div>

          {/* Single Unified Monochrome Pill Row: Intro · Move Me · Net Worth */}
          <div className="flex items-center justify-center flex-wrap gap-1.5 mb-2">
            {introVideo && (
              <button
                onClick={() => setShowIntroVideoModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-surface border border-border/70 hover:border-foreground/30 hover:bg-foreground/5 text-foreground transition-all active:scale-95 cursor-pointer"
                title="Watch 30-second artist introduction"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>Intro</span>
              </button>
            )}

            <button
              onClick={() => setIsMoveMeModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-surface border border-border/70 hover:border-foreground/30 hover:bg-foreground/5 text-foreground transition-all active:scale-95 cursor-pointer"
              title={
                moveMe?.destination
                  ? `${moveMe.direction === 'inward' ? 'Moving inwards' : 'Moving outwards'}: ${moveMe.destination}`
                  : `Move ${username}`
              }
            >
              {moveMe?.direction === 'inward' ? (
                <Compass className="w-3.5 h-3.5 text-muted" />
              ) : (
                <Rocket className="w-3.5 h-3.5 text-muted" />
              )}
              <span>Move Me</span>
              {moveMe?.destination && (
                <span className="text-muted max-w-[120px] truncate">· {moveMe.destination}</span>
              )}
            </button>
          </div>
        </div>

        {/* ── Quick Actions (Compact, Minimal Hierarchy) ── */}
        <div className="space-y-2.5 mb-8">
          {/* Believer Circle */}
          <div className="bg-surface border border-border/80 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Sparkles className="w-4 h-4 text-amber-500 fill-amber-500/20 shrink-0" />
              <div className="text-left min-w-0">
                <h3 className="font-semibold text-foreground text-sm leading-tight truncate">Believer Circle</h3>
                <p className="text-[11px] text-muted truncate">Exclusive posts &amp; priority</p>
              </div>
            </div>
            {isSubscribed ? (
              <button disabled className="bg-background text-foreground border border-border text-xs font-semibold px-3.5 py-2 rounded-xl shrink-0 flex items-center gap-1.5 opacity-80">
                <Check className="w-3.5 h-3.5 text-green-500" /> Believer
              </button>
            ) : (
              <button
                onClick={handleSubscribe}
                disabled={isSubscribing}
                className="bg-foreground text-background text-xs font-semibold px-3.5 py-2 rounded-xl shrink-0 hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {isSubscribing ? <><Loader2 className="w-3 h-3 animate-spin inline mr-1" /> Loading...</> : '₹199 / mo'}
              </button>
            )}
          </div>

          {/* 3-Column Session Tiles: Video · Audio · Live */}
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => handleStartCall('video')}
              className="bg-surface border border-border/80 hover:border-foreground/30 hover:bg-background rounded-2xl py-3 px-2 flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.98] cursor-pointer"
            >
              <Video className="w-4 h-4 text-foreground" />
              <span className="text-xs font-semibold text-foreground">Video</span>
              {videoRate ? (
                <span className="text-[10px] text-muted font-mono">₹{videoRate}/m</span>
              ) : (
                <span className="text-[10px] text-muted">1:1 Call</span>
              )}
            </button>

            <button
              onClick={() => handleStartCall('audio')}
              className="bg-surface border border-border/80 hover:border-foreground/30 hover:bg-background rounded-2xl py-3 px-2 flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.98] cursor-pointer"
            >
              <Mic className="w-4 h-4 text-foreground" />
              <span className="text-xs font-semibold text-foreground">Audio</span>
              {audioRate ? (
                <span className="text-[10px] text-muted font-mono">₹{audioRate}/m</span>
              ) : (
                <span className="text-[10px] text-muted">1:1 Call</span>
              )}
            </button>

            <button
              onClick={handleJoinRoom}
              className="bg-surface border border-border/80 hover:border-foreground/30 hover:bg-background rounded-2xl py-3 px-2 flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.98] cursor-pointer"
            >
              <span className={`w-2.5 h-2.5 rounded-full my-0.5 ${isCreatorOnline ? 'bg-green-500 animate-pulse' : 'bg-muted/60'}`} />
              <span className="text-xs font-semibold text-foreground">Live</span>
              <span className="text-[10px] text-muted">{isCreatorOnline ? 'Join now' : 'Offline'}</span>
            </button>
          </div>

          {/* 2-Column Direct Actions: Buzz · Message */}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                if (!isLoggedIn && !isSimulated) {
                  openSignIn({ forceRedirectUrl: window.location.pathname });
                  return;
                }
                setShowPingModal(true);
              }}
              className="bg-[#FACC15] hover:bg-[#FDE047] text-zinc-950 rounded-xl py-2.5 px-4 flex items-center justify-center gap-1.5 transition-all font-semibold text-xs active:scale-[0.98] cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 fill-zinc-950" />
              <span>Buzz</span>
            </button>

            <button
              onClick={() => {
                if (isOwner) {
                  showError("This is a preview! Believers will use this to DM you.");
                  return;
                }
                router.push(`/dashboard?tab=inbox&to=${encodeURIComponent(username)}&source=profile`);
              }}
              className="bg-surface border border-border/80 hover:border-foreground/30 hover:bg-background rounded-xl py-2.5 px-4 flex items-center justify-center gap-1.5 transition-all font-semibold text-xs text-foreground active:scale-[0.98] cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Message</span>
            </button>
          </div>

          <PingModal
            isOpen={showPingModal}
            onClose={() => setShowPingModal(false)}
            targetUsername={username}
            isPreview={isOwner}
            videoRate={videoRate}
            audioRate={audioRate}
            onOpenChat={() => router.push(`/dashboard?tab=inbox&to=${encodeURIComponent(username)}&source=profile`)}
          />

          {/* Fundraiser Card */}
          {fundraiser && fundraiser.isActive && (
            <div className="bg-surface border border-border rounded-2xl p-5 shadow-sm relative overflow-hidden mt-3">
              <div className="absolute top-0 left-0 w-1 h-full bg-neo-pink" />
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="font-bold text-foreground text-lg tracking-tight mb-1">{fundraiser.title}</h3>
                  <p className="text-xs text-muted max-w-[250px] line-clamp-2">{fundraiser.story}</p>
                </div>
                <div className="text-right shrink-0 ml-4">
                  <span className="text-xs font-semibold uppercase tracking-widest text-muted block mb-1">Goal</span>
                  <span className="text-sm font-black text-foreground">₹{fundraiser.goalAmount.toLocaleString()}</span>
                </div>
              </div>
              <div className="h-2 bg-background border border-border rounded-full overflow-hidden mb-3">
                <div className="h-full bg-neo-green transition-all" style={{ width: `${Math.min(100, (fundraiser.raisedAmount / fundraiser.goalAmount) * 100)}%` }} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-neo-green">₹{fundraiser.raisedAmount.toLocaleString()} raised</span>
                <button 
                  onClick={() => router.push(`/fundraise/${username}`)}
                  className="bg-foreground text-background text-xs font-bold px-4 py-2 rounded-lg hover:opacity-90 transition-opacity flex items-center gap-1.5"
                >
                  <Heart className="w-3.5 h-3.5" /> Support
                </button>
              </div>
            </div>
          )}
        </div>

        <hr className="border-border w-full my-8" />

        {/* ── Tab Navigation (Minimal, Balanced 1-Word Order) ── */}
        <div className="border-b border-border/70 mb-6 sticky top-0 bg-background/85 backdrop-blur-md z-40">
          <div className="flex items-center gap-1">
            {([
              { id: 'sessions', label: 'Sessions' },
              { id: 'feast', label: 'Posts', count: posts.length },
              { id: 'products', label: 'Store' },
              { id: 'about', label: 'About' },
            ] as const).map((tab) => {
              const isActive = profileTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setProfileTab(tab.id)}
                  className={`flex-1 py-3 px-1 text-xs sm:text-sm font-medium tracking-tight transition-colors border-b-2 cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${
                    isActive
                      ? 'border-foreground text-foreground font-semibold'
                      : 'border-transparent text-muted hover:text-foreground'
                  }`}
                >
                  <span>{tab.label}</span>
                  {'count' in tab && tab.count > 0 && (
                    <span className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-full leading-none ${
                      isActive ? 'bg-foreground text-background' : 'bg-surface text-muted'
                    }`}>
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Tab Content ── */}
        {/* ── Tab Content ── */}
        <div className="min-h-[300px]">

          {/* SESSIONS TAB */}
          {profileTab === 'sessions' && (
            <div className="space-y-6">
              <div className="mb-2">
                <h2 className="text-xl font-semibold text-foreground">Seshes</h2>
                <p className="text-sm text-muted">Book a one-on-one session with me.</p>
              </div>

              <BookingSlider
                username={username}
                artistName={displayName || username}
                rates={{
                  videoRate,
                  audioRate,
                  hourlyRate,
                  dailyRate,
                  weeklyRate,
                  monthlyRate,
                }}
                onBook={(selection: BookingSliderSelection) => {
                  setBookingTemplate({
                    id: `slider-${selection.unit}-${selection.duration}-${selection.callType}`,
                    type: 'booking',
                    name: selection.sessionTitle,
                    price: selection.totalPrice,
                    duration: selection.durationLabel,
                    sliderBooking: {
                      unit: selection.unit,
                      duration: selection.duration,
                      callType: selection.callType,
                    },
                  });
                  setShowBookingModal(true);
                }}
              />

              {/* Filtering Pills (Visual Only for now) */}
              <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                <button className="px-4 py-1.5 rounded-full bg-foreground text-background text-sm font-medium whitespace-nowrap">All</button>
                <button className="px-4 py-1.5 rounded-full border border-border text-foreground hover:bg-background text-sm font-medium whitespace-nowrap">Audio</button>
                <button className="px-4 py-1.5 rounded-full border border-border text-foreground hover:bg-background text-sm font-medium whitespace-nowrap">Video</button>
                <button className="px-4 py-1.5 rounded-full border border-border text-foreground hover:bg-background text-sm font-medium whitespace-nowrap">Mentorship</button>
              </div>

              <div className="space-y-3">
                {(() => {
                  const sessionItems = [
                    ...(templates || []),
                    ...(products || []).filter((p: any) => p.type === 'booking')
                  ];
                  
                  return sessionItems.length > 0 ? sessionItems.map((item: any) => (
                    <div key={item.id} className="bg-surface border border-border p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-foreground/5 rounded-full flex items-center justify-center shrink-0">
                          {item.type === 'video' ? <Video className="w-5 h-5 text-foreground" /> : item.type === 'audio' ? <Mic className="w-5 h-5 text-foreground" /> : <Sparkles className="w-5 h-5 text-foreground" />}
                        </div>
                        <div>
                          <h4 className="font-semibold text-foreground">{item.name || `${item.duration} Minute ${item.type === 'video' ? 'Video' : 'Audio'} Call`}</h4>
                          <p className="text-xs text-muted mb-1.5">{item.description || 'Instant 1:1 access.'}</p>
                          <div className="flex items-center gap-1 text-[11px] text-muted font-medium">
                            <Clock className="w-3 h-3" /> {item.duration || 30} mins
                          </div>
                        </div>
                      </div>
                      <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto border-t sm:border-0 border-border pt-3 sm:pt-0 mt-1 sm:mt-0">
                        <div className="font-semibold text-lg text-foreground sm:mb-1">₹{item.price}</div>
                        <button 
                          onClick={() => item.type === 'booking' ? handleBuyProduct(item) : handleStartCall(item.type)}
                          disabled={buyingId === item.id}
                          className="bg-foreground text-background text-xs font-semibold px-4 py-2 rounded-lg hover:opacity-90 transition-opacity disabled:opacity-50 shrink-0"
                        >
                          {buyingId === item.id ? <Loader2 className="w-3 h-3 animate-spin inline" /> : 'Book Now'}
                        </button>
                      </div>
                    </div>
                  )) : (
                    <div className="py-12 text-center text-muted border border-border border-dashed rounded-2xl">
                      <Clock className="w-8 h-8 mx-auto mb-3 opacity-50 text-muted" />
                      <p className="text-sm">No sessions available.</p>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* PRODUCTS TAB */}
          {profileTab === 'products' && (
            <div className="space-y-6">
              <div className="mb-2">
                <h2 className="text-xl font-semibold text-foreground">Art & Products</h2>
                <p className="text-sm text-muted">Digital products, art & more.</p>
              </div>

              <div className="space-y-3">
                {(() => {
                  const artProducts = (products || []).filter((p: any) => p.type !== 'booking');
                  return artProducts.length > 0 ? artProducts.map((prod: any) => {
                  const isUnlocked = prod.price === 0 || purchasedProduct?.id === prod.id || (purchasedProduct && purchasedProduct.name === prod.name);
                  
                  return (
                    <div key={prod.id} className="bg-surface border border-border p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 group cursor-pointer hover:bg-background transition-colors">
                      <div className="flex items-center gap-4">
                        <div className="w-14 h-14 bg-foreground/5 rounded-xl flex items-center justify-center shrink-0">
                          {prod.type === 'recording' ? <Video className="w-6 h-6 text-foreground" /> : <Package className="w-6 h-6 text-foreground" />}
                        </div>
                        <div>
                          <h4 className="font-semibold text-foreground text-sm">{prod.name}</h4>
                          <p className="text-xs text-muted mb-1.5 line-clamp-2 pr-4">{prod.description || 'Exclusive digital content.'}</p>
                          <div className="font-semibold text-foreground">
                            {prod.price === 0 ? <span className="text-green-600 dark:text-green-400 text-xs">FREE</span> : `₹${prod.price}`}
                          </div>
                        </div>
                      </div>
                      
                      <button 
                        onClick={() => isUnlocked && prod.type === 'recording' ? undefined : handleBuyProduct(prod)}
                        disabled={buyingId === prod.id || (isUnlocked && prod.type === 'recording')}
                        className="w-full sm:w-auto bg-background border border-border text-foreground text-xs font-semibold px-4 py-2 rounded-lg group-hover:bg-foreground group-hover:text-background transition-colors disabled:opacity-50 shrink-0"
                      >
                        {buyingId === prod.id ? (
                           <><Loader2 className="w-3 h-3 animate-spin inline mr-1" /> Processing</>
                        ) : (isUnlocked && prod.type === 'recording' ? (
                          <><Check className="w-3 h-3 inline mr-1" /> Unlocked</>
                        ) : 'View / Buy')}
                      </button>
                    </div>
                  );
                }) : (
                  <div className="py-12 text-center text-muted border border-border border-dashed rounded-2xl">
                    <Package className="w-8 h-8 mx-auto mb-3 opacity-50 text-muted" />
                    <p className="text-sm">No products available.</p>
                  </div>
                );
                })()}
              </div>

            </div>
          )}

          {/* POSTS TAB */}
          {profileTab === 'feast' && (
            <div className="space-y-6">
              <div className="mb-2 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-foreground">Posts</h2>
                  <p className="text-xs text-muted mt-0.5">Videos, notes, and updates for your circle.</p>
                </div>
                {isOwner && (
                  <Link
                    href="/dashboard?tab=feast"
                    className="shrink-0 px-3.5 py-2 rounded-full bg-foreground text-background text-xs font-semibold hover:opacity-90 transition-opacity"
                  >
                    + New Post
                  </Link>
                )}
              </div>
              
              <div className="space-y-6">
                {posts.length > 0 ? posts.map(post => {
                  const isLockedAndNotSubscribed = post.isLocked && !isSubscribed && !isOwner;
                  
                  return (
                    <div key={post.id} className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm">
                      {post.imageUrl && (
                        <div className="w-full h-48 md:h-64 relative">
                          <img src={post.imageUrl} alt="" className={`w-full h-full object-cover ${isLockedAndNotSubscribed ? 'blur-md opacity-80' : ''}`} />
                          {isLockedAndNotSubscribed && (
                            <div className="absolute inset-0 bg-background/40 flex items-center justify-center">
                              <Lock className="w-8 h-8 text-white drop-shadow-md" />
                            </div>
                          )}
                        </div>
                      )}
                      
                      <div className="p-6">
                        <div className="flex flex-wrap items-center gap-2 mb-3">
                          <span className="text-[11px] font-semibold tracking-wide text-muted bg-background border border-border px-2.5 py-1 rounded-md">
                            {new Date(post.createdAt || parseInt(post.id) || Date.now()).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
                          </span>
                          {post.expiresAt && !post.isPermanent && !post.imageExpired && (
                            <span
                              className="flex items-center gap-1 text-[10px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-500/10 px-2 py-1 rounded-md tabular-nums"
                              suppressHydrationWarning
                            >
                              <Clock className="w-3 h-3" /> {Math.max(1, Math.ceil((post.expiresAt - Date.now()) / 3_600_000)) <= 1 && post.expiresAt - Date.now() < 3_600_000 ? `${Math.max(1, Math.ceil((post.expiresAt - Date.now()) / 60_000))}m left` : `${Math.max(1, Math.ceil((post.expiresAt - Date.now()) / 3_600_000))}h left`}
                            </span>
                          )}
                          {post.imageExpired && (
                            <span className="flex items-center gap-1 text-[10px] font-semibold text-muted bg-background border border-border px-2 py-1 rounded-md">
                              <Clock className="w-3 h-3" /> Photo expired
                            </span>
                          )}
                          {post.isLocked && (
                            <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-500 bg-amber-500/10 px-2 py-1 rounded-md">
                              <Sparkles className="w-3 h-3" /> Exclusive
                            </span>
                          )}
                        </div>
                        
                        <h3 className="text-xl font-bold text-foreground mb-4">{post.title}</h3>

                        {post.videoUrl && (
                          <div className="mb-6 relative rounded-xl overflow-hidden bg-black border border-border">
                            {isLockedAndNotSubscribed ? (
                              <div className="relative h-56 flex flex-col items-center justify-center bg-zinc-950 text-center p-6">
                                <Lock className="w-7 h-7 text-white/80 mb-2" />
                                <p className="text-xs font-medium text-white">Exclusive video for Believers</p>
                                <p className="text-[11px] text-zinc-400 mt-0.5">Join the Believer Circle to watch.</p>
                              </div>
                            ) : (
                              <video
                                controls
                                controlsList="nodownload"
                                playsInline
                                src={post.videoUrl}
                                className="w-full max-h-[420px] object-contain bg-black outline-none"
                              />
                            )}
                          </div>
                        )}

                        {post.audioUrl && (
                          <div className="mb-6">
                            <audio 
                              controls 
                              controlsList="nodownload"
                              src={post.audioUrl} 
                              className="w-full h-10 rounded-lg outline-none"
                              onTimeUpdate={(e) => {
                                if (isLockedAndNotSubscribed && e.currentTarget.currentTime >= 60) {
                                  e.currentTarget.pause();
                                  e.currentTarget.currentTime = 60;
                                }
                              }}
                            />
                            {isLockedAndNotSubscribed && (
                              <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1.5 font-medium">Free preview limited to 60 seconds.</p>
                            )}
                          </div>
                        )}

                        <div className="relative">
                          {isLockedAndNotSubscribed && (
                            <div className="absolute inset-0 z-10 bg-background/60 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center rounded-xl border border-border">
                              <div className="w-12 h-12 bg-amber-500/10 rounded-full flex items-center justify-center mb-3">
                                <Lock className="w-6 h-6 text-amber-500" />
                              </div>
                              <h4 className="font-semibold text-foreground mb-1">Believer Exclusive</h4>
                              <p className="text-xs text-muted mb-4 max-w-[200px]">Join the Believer Circle to unlock the rest of this post.</p>
                              <button onClick={handleSubscribe} disabled={isSubscribing} className="bg-foreground text-background text-xs font-semibold px-5 py-2.5 rounded-lg hover:opacity-90 transition-opacity shadow-sm disabled:opacity-50">
                                {isSubscribing ? <><Loader2 className="w-3 h-3 animate-spin inline mr-1" /> Processing...</> : 'Join Believer Circle'}
                              </button>
                            </div>
                          )}
                          
                          <div className={`prose prose-sm dark:prose-invert max-w-none text-muted whitespace-pre-wrap ${isLockedAndNotSubscribed ? 'opacity-30 blur-[2px] select-none pointer-events-none min-h-[150px] overflow-hidden' : ''}`}>
                            {(() => {
                              const htmlContent = post.content
                                .replace(/\n/g, '<br/>')
                                .replace(/!\[(.*?)\]\((.*?)\)/g, '<img src="$2" alt="$1" class="w-full h-auto rounded-xl border border-border my-4" />')
                                .replace(/<video([^>]*)>/g, (m: string, p1: string) => p1.includes('controlsList') ? m : `<video${p1} controlsList="nodownload">`);
                              
                              return post.audioUrl ? (
                                <div className="bg-surface border border-border/50 rounded-xl p-5 shadow-sm relative">
                                  <div className="absolute top-0 left-6 -mt-3 bg-background border border-border px-3 py-1 rounded-full text-[10px] font-bold tracking-widest uppercase text-muted shadow-sm">
                                    Transcript
                                  </div>
                                  <p className="leading-relaxed text-foreground/90 mt-1" dangerouslySetInnerHTML={{ __html: htmlContent }} />
                                </div>
                              ) : (
                                <div dangerouslySetInnerHTML={{ __html: htmlContent }} />
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }) : (
                  <div className="py-12 text-center text-muted border border-border border-dashed rounded-2xl">
                    <FileText className="w-8 h-8 mx-auto mb-3 opacity-50 text-muted" />
                    <p className="text-sm">No feasts published yet.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ABOUT TAB */}
          {profileTab === 'about' && (
            <div className="space-y-8">
              <div>
                <h2 className="text-xl font-semibold text-foreground mb-4">About Me</h2>
                <p className="text-sm text-muted leading-relaxed mb-6 whitespace-pre-wrap">
                  {bio || "Scaling human connection through time-based digital assets and elegant, meaningful conversation."}
                </p>
                
                <div className="space-y-3">
                  <div className="flex items-center gap-3 text-sm text-muted">
                    <Globe className="w-4 h-4" /> Global Citizen
                  </div>
                  <div className="flex items-center gap-3 text-sm text-muted">
                    <MessageSquare className="w-4 h-4" /> Always open to chat
                  </div>
                  <div className="flex items-center gap-3 text-sm text-muted">
                    <Clock className="w-4 h-4" /> Usually responds quickly
                  </div>
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-foreground mb-3">What we can talk about</h3>
                <div className="flex flex-wrap gap-2">
                  {['Acting', 'Creativity', 'Music', 'Life', 'Stories', 'Building', 'Mindset', 'Career'].map(tag => (
                    <span key={tag} className="px-3 py-1.5 bg-background border border-border rounded-lg text-xs font-medium text-foreground">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-foreground mb-4">Reviews</h3>
                <div className="space-y-4">
                  {/* Static Placeholder Reviews */}
                  <div className="flex gap-3">
                    <div className="w-8 h-8 rounded-full bg-surface border border-border shrink-0" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm text-foreground">Rohan S.</span>
                        <div className="flex gap-0.5 text-foreground text-xs">★★★★★</div>
                      </div>
                      <p className="text-sm text-muted mt-1 leading-snug">Amazing conversation. Super insightful and practical.</p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <div className="w-8 h-8 rounded-full bg-surface border border-border shrink-0" />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm text-foreground">Neha M.</span>
                        <div className="flex gap-0.5 text-foreground text-xs">★★★★★</div>
                      </div>
                      <p className="text-sm text-muted mt-1 leading-snug">Very kind, patient and a great listener. Highly recommend!</p>
                    </div>
                  </div>
                </div>
                <button className="text-sm font-medium text-foreground mt-4 hover:underline">View all reviews →</button>
              </div>

            </div>
          )}

        </div>

        {/* ── Footer Elements ── */}
        <div className="mt-12 space-y-4">
          
          {/* Membership Card */}
          <div className="bg-surface border border-border rounded-2xl p-6 shadow-sm">
            <h3 className="text-xl font-semibold text-foreground mb-1">Membership</h3>
            <p className="text-sm text-muted mb-6">Join to unlock exclusive benefits.</p>
            
            <div className="bg-foreground text-background rounded-2xl p-6 mb-2">
              <div className="text-3xl font-bold mb-1">₹{subscriptionPrice}<span className="text-base font-normal opacity-80">/month</span></div>
              <ul className="space-y-3 mt-6 mb-6 text-sm">
                {(subscriptionBenefits && subscriptionBenefits.length > 0 ? subscriptionBenefits : [
                  'Member-only posts',
                  'Behind the scenes',
                  'Early access to new drops',
                  'Discounts on sessions',
                  'Members-only group calls'
                ]).map((benefit, index) => (
                  <li key={index} className="flex items-center gap-3"><Check className="w-4 h-4 opacity-80 shrink-0" /> <span className="leading-tight">{benefit}</span></li>
                ))}
              </ul>
              <div className="flex items-center gap-2 mb-6">
                <div className="flex -space-x-2">
                  <div className="w-6 h-6 rounded-full bg-background opacity-50 border border-foreground"></div>
                  <div className="w-6 h-6 rounded-full bg-background opacity-60 border border-foreground"></div>
                  <div className="w-6 h-6 rounded-full bg-background opacity-70 border border-foreground"></div>
                </div>
                <span className="text-xs font-medium opacity-80">+24</span>
              </div>
              <button
                onClick={handleSubscribe}
                disabled={isSubscribing}
                className="w-full bg-background text-foreground font-semibold py-3.5 rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
              >
                {isSubscribing ? 'Opening Checkout...' : isSubscribed ? 'Subscribed ✓' : 'Subscribe Now'}
              </button>
            </div>
          </div>

        </div>
      </main>

      {/* ── Modals ── */}

      {/* Believers Modal */}
      <AnimatePresence>
        {showAdmirersModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[400] bg-black/40 backdrop-blur-sm flex items-center justify-center p-6">
            <motion.div initial={{ scale: 0.95, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 10 }} className="bg-surface rounded-2xl border border-border shadow-2xl p-6 max-w-md w-full max-h-[80vh] flex flex-col">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-amber-500 fill-amber-500/20" />
                    Believers
                  </h2>
                  <p className="text-xs text-muted">People backing {username}&apos;s craft</p>
                </div>
                <button onClick={() => setShowAdmirersModal(false)} className="w-8 h-8 rounded-full hover:bg-background flex items-center justify-center text-muted hover:text-foreground transition-colors">✕</button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-2 mt-2">
                {isLoadingAdmirers ? (
                  <div className="flex flex-col items-center justify-center py-12">
                    <Loader2 className="w-6 h-6 animate-spin text-muted mb-3" />
                    <p className="text-sm text-muted">Loading believers...</p>
                  </div>
                ) : admirerList.length > 0 ? (
                  admirerList.map((admirer, idx) => (
                    <div key={idx} className="flex items-center gap-3 p-3 rounded-xl hover:bg-background border border-transparent hover:border-border transition-all">
                      <div className="w-10 h-10 rounded-full overflow-hidden border border-border">
                        <img src={`https://api.dicebear.com/7.x/initials/svg?seed=${admirer.username || admirer.email}`} alt="avatar" className="w-full h-full object-cover" />
                      </div>
                      <span className="flex-1 text-sm font-semibold text-foreground truncate">{admirer.username || 'Anonymous Believer'}</span>
                      {admirer.username && (
                        <button onClick={() => window.location.href = `/${admirer.username}`} className="text-muted hover:text-foreground transition-colors p-1 rounded-lg">
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="text-center py-12">
                    <p className="text-sm text-muted">No believers yet.</p>
                    <p className="text-xs text-muted/70 mt-1">Be the first to back {username}!</p>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>



      {/* Purchased Product Modal */}
      <AnimatePresence>
        {purchasedProduct && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[400] bg-black/30 backdrop-blur-sm flex items-center justify-center p-6">
            <motion.div initial={{ scale: 0.95, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 10 }} className="bg-surface rounded-xl border border-border shadow-lg p-6 max-w-md w-full">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-semibold text-foreground">Purchase Complete ✓</h2>
                <button onClick={() => setPurchasedProduct(null)} className="w-8 h-8 rounded-full hover:bg-background flex items-center justify-center text-muted transition-colors">✕</button>
              </div>
              <p className="text-sm text-gray-500 mb-4">{purchasedProduct.name}</p>
              {purchasedProduct.type === 'booking' ? (
                <>
                  <p className="text-xs text-gray-500 mb-4 text-center">Your 1:1 session is confirmed. Use the link below to join at the scheduled time:</p>
                  <div className="space-y-2.5">
                    <a
                      href={purchasedProduct.meetingUrl || purchasedProduct.content || `/${username}`}
                      target={purchasedProduct.meetingUrl || purchasedProduct.content?.startsWith('http') ? '_blank' : undefined}
                      rel="noopener noreferrer"
                      className="btn btn-primary w-full py-3 text-sm"
                    >
                      <Video className="w-4 h-4" /> Join Video Stage
                    </a>
                    {(purchasedProduct.googleCalendarUrl || purchasedProduct.icsContent) && (
                      <div className="grid grid-cols-2 gap-2">
                        {purchasedProduct.googleCalendarUrl && (
                          <a
                            href={purchasedProduct.googleCalendarUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-border bg-background hover:bg-foreground/5 text-foreground text-xs font-semibold transition-colors"
                          >
                            <Calendar className="w-3.5 h-3.5" /> Google Calendar
                          </a>
                        )}
                        {purchasedProduct.icsContent && (
                          <button
                            type="button"
                            onClick={() =>
                              downloadIcsFile(
                                `supertime-${username}.ics`,
                                purchasedProduct.icsContent
                              )
                            }
                            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-border bg-background hover:bg-foreground/5 text-foreground text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" /> Download .ics
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <p className="text-[11px] text-gray-400 text-center mt-3">A confirmation email with this link and a .ics calendar invite has been sent to your inbox.</p>
                </>
              ) : purchasedProduct.type === 'recording' ? (
                <div className="space-y-4">
                  <div className="relative rounded-xl overflow-hidden bg-black aspect-video flex items-center justify-center">
                    <video
                      src={purchasedProduct.content}
                      controls
                      autoPlay
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <a
                    href={purchasedProduct.content}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-primary w-full py-3 text-sm flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" /> Download Recording
                  </a>
                </div>
              ) : purchasedProduct.content && purchasedProduct.content.startsWith('http') ? (
                <a
                  href={purchasedProduct.content}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary w-full py-3 text-sm"
                >
                  {purchasedProduct.type === 'digital' && <><Download className="w-4 h-4" /> Download File</>}
                  {purchasedProduct.type === 'link' && <><ExternalLink className="w-4 h-4" /> Open Link</>}
                  {!['digital', 'link', 'booking', 'recording'].includes(purchasedProduct.type) && <><Download className="w-4 h-4" /> Access Content</>}
                </a>
              ) : (
                <p className="text-xs text-gray-400 text-center">The artist will share the deliverable with you soon.</p>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Move Me Bottom Sheet / Modal */}
      <MoveMeModal
        isOpen={isMoveMeModalOpen}
        onClose={() => setIsMoveMeModalOpen(false)}
        username={username}
        profileImage={profileImage}
        moveMe={moveMe}
        supporters={moveMeSupporters}
        isOwner={isOwner}
        onMoveUpdated={(next) => setMoveMe(next)}
        onDonationSuccess={(supporter, nextRaised, nextCount) => {
          setMoveMeSupporters((prev) => [supporter, ...prev]);
          setMoveMe((prev) =>
            prev
              ? { ...prev, raisedAmount: nextRaised, supportersCount: nextCount }
              : {
                  direction: supporter.direction,
                  destination: supporter.destination,
                  raisedAmount: nextRaised,
                  supportersCount: nextCount,
                }
          );
        }}
      />

      {/* Footer */}
      <footer className="py-8 border-t border-gray-100">
        <div className="text-center">
          <p className="text-xs text-gray-300">Supertime</p>
        </div>
      </footer>
      {AlertDialog}

      {/* In-House Profile QR Modal */}
      <ProfileQRModal
        isOpen={showQRModal}
        onClose={() => setShowQRModal(false)}
        username={username}
        displayName={displayName}
        profileImage={profileImage}
        bio={bio}
        accentColor={accentColor}
      />

      {/* Net Worth & Creative Wealth Modal */}
      <NetWorthModal
        isOpen={showNetWorthModal}
        onClose={() => setShowNetWorthModal(false)}
        username={username}
        believersCount={admirerCount}
        products={products}
        artifacts={artifacts}
        hourlyVideoRate={videoRate}
        hourlyAudioRate={audioRate}
        liquidBalance={isOwner ? balance : 0}
      />

      {/* Artist Links Drawer (Sliding from down) */}
      <CreatorLinksSheet
        isOpen={isLinksSheetOpen}
        onClose={() => setIsLinksSheetOpen(false)}
        username={username}
        profileImage={profileImage}
        isVerified={isVerified}
        socials={socials}
        bio={bio}
        onStartCall={handleStartCall}
      />

      {/* 30s Intro Video Story Modal */}
      <IntroVideoModal
        isOpen={showIntroVideoModal}
        onClose={() => setShowIntroVideoModal(false)}
        videoUrl={introVideo}
        username={username}
        profileImage={profileImage}
        bio={bio}
        isVerified={isVerified}
      />
    </div>
  );
}
