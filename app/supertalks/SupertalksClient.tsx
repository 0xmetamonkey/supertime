'use client';

import React, { useState, useEffect, Suspense } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import MediaCapabilityNotice from '@/app/components/MediaCapabilityNotice';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSignIn, GoogleOneTap, useUser, useClerk } from '@clerk/nextjs';
import { ArrowLeft, Check, ShieldCheck, Zap } from 'lucide-react';

const RouletteStage = dynamic(() => import('@/app/components/Roulette/RouletteStage'), {
  ssr: false,
});

const PRE_ACK_KEY = 'supertime_supertalks_pre_ack';

function SupertalksContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const modeParam = searchParams.get('mode') === 'audio' ? 'audio' : 'video';
  // The landing page lets the user pick a camera / mic before entering. Carry
  // that choice into the talk, otherwise the browser opens its default device
  // and the camera the user selected never comes on.
  const camParam = searchParams.get('cam') || '';
  const micParam = searchParams.get('mic') || '';
  const roomParam = searchParams.get('room')?.trim() || '';
  const { user, isLoaded, isSignedIn } = useUser();
  const { openSignIn } = useClerk();
  const { signIn: _prewarmSignIn } = useSignIn();
  const [userMeta, setUserMeta] = useState<any>(null);

  const [hasAcceptedGate, setHasAcceptedGate] = useState<boolean>(false);
  const [isOver18, setIsOver18] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(PRE_ACK_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [acceptedRules, setAcceptedRules] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(PRE_ACK_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [isSavingAck, setIsSavingAck] = useState<boolean>(false);

  const canSignInNow = isOver18 && acceptedRules;

  // Persist checkbox acknowledgment pre-auth so returning from OAuth skips the 2nd screen completely
  useEffect(() => {
    try {
      if (canSignInNow) {
        localStorage.setItem(PRE_ACK_KEY, 'true');
      } else {
        localStorage.removeItem(PRE_ACK_KEY);
      }
    } catch {}
  }, [canSignInNow]);

  // Fast-path: check Clerk metadata OR per-user / pre-auth acknowledgment cleanly in < 1ms
  useEffect(() => {
    if (!user) {
      setHasAcceptedGate(false);
      return;
    }
    const metaConfirmed = Boolean((user.unsafeMetadata as Record<string, unknown> | undefined)?.supertalksAdultConfirmed);
    let localConfirmed = false;
    let preAckConfirmed = false;
    try {
      localConfirmed = localStorage.getItem(`supertime_supertalks_ack_${user.id}`) === 'true';
      preAckConfirmed = localStorage.getItem(PRE_ACK_KEY) === 'true';
    } catch {}

    if (metaConfirmed || localConfirmed) {
      setHasAcceptedGate(true);
    } else if (preAckConfirmed) {
      // User already checked both boxes on the combined sign-in screen -> enter stage immediately, sync metadata async
      setHasAcceptedGate(true);
      try {
        localStorage.setItem(`supertime_supertalks_ack_${user.id}`, 'true');
        localStorage.removeItem(PRE_ACK_KEY);
      } catch {}
      user
        .update({
          unsafeMetadata: {
            ...(user.unsafeMetadata || {}),
            supertalksAdultConfirmed: true,
            supertalksAckAt: new Date().toISOString(),
          },
        })
        .catch(() => {});
    }
  }, [user]);

  // Seed basic userMeta immediately so <RouletteStage> never blocks on /api/wallet
  useEffect(() => {
    if (!isSignedIn || !user) return;
    const planMeta =
      (user.publicMetadata as Record<string, unknown> | undefined)?.plan ||
      (user.unsafeMetadata as Record<string, unknown> | undefined)?.plan;
    const userIsPro = planMeta === 'pro' || planMeta === 'pro_plus';

    const baseMeta = {
      isCreator: false,
      isPro: userIsPro,
      plan: (planMeta as string) || 'free',
      username: user.username || user.firstName || 'user',
      creatorEmail: user.primaryEmailAddress?.emailAddress || '',
      videoRate: 100,
      displayName: user.fullName || user.firstName || 'User',
      profileImage: user.imageUrl || '',
    };
    setUserMeta((prev: any) => prev || baseMeta);

    fetch('/api/wallet')
      .then((res) => res.json())
      .then((data) => {
        setUserMeta({
          isCreator: data.isCreator ?? false,
          isPro: Boolean(data.isPro || userIsPro),
          plan: data.plan || (planMeta as string) || 'free',
          username: user.username || user.firstName || 'user',
          creatorEmail: user.primaryEmailAddress?.emailAddress || '',
          videoRate: data.videoRate || 100,
          displayName: user.fullName || user.firstName || 'User',
          profileImage: data.profileImage || user.imageUrl || '',
        });
      })
      .catch(() => {});
  }, [isSignedIn, user]);

  // A plan bought from the Upgrade modal must light up the Pro gates without a
  // page reload — reloading here would drop the live WebRTC session.
  useEffect(() => {
    if (!isSignedIn) return;
    const onPlanUpgraded = () => {
      fetch('/api/wallet')
        .then((res) => res.json())
        .then((data) => {
          const planMeta =
            (user?.publicMetadata as Record<string, unknown> | undefined)?.plan ||
            (user?.unsafeMetadata as Record<string, unknown> | undefined)?.plan;
          const legacyMetaPro = planMeta === 'pro' || planMeta === 'pro_plus';
          setUserMeta((prev: Record<string, unknown> | null) =>
            prev
              ? {
                  ...prev,
                  isPro: Boolean(data.isPro) || legacyMetaPro,
                  plan: data.plan || (planMeta as string) || 'free',
                }
              : prev
          );
        })
        .catch(() => {});
    };
    window.addEventListener('supertime:plan-upgraded', onPlanUpgraded);
    return () => window.removeEventListener('supertime:plan-upgraded', onPlanUpgraded);
  }, [isSignedIn, user]);

  const handleConfirmGate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isOver18 || !acceptedRules || isSavingAck) return;
    setIsSavingAck(true);
    try {
      localStorage.setItem(`supertime_supertalks_ack_${user.id}`, 'true');
    } catch {}
    setHasAcceptedGate(true);
    user
      .update({
        unsafeMetadata: {
          ...(user.unsafeMetadata || {}),
          supertalksAdultConfirmed: true,
          supertalksAckAt: new Date().toISOString(),
        },
      })
      .catch(() => {})
      .finally(() => setIsSavingAck(false));
  };

  if (!isLoaded) {
    return (
      <div className="min-h-screen bg-neutral-950 flex items-center justify-center text-neutral-400 text-sm">
        Loading Supertalks...
      </div>
    );
  }

  // Single clean monochrome card: Sign in button on top + two checkboxes right underneath
  if (!isSignedIn || !user) {
    const returnUrl = `/supertalks?mode=${modeParam}`;
    return (
      <div className="min-h-[100dvh] bg-neutral-950 text-white flex flex-col items-center justify-center p-6">
        {canSignInNow && (
          <GoogleOneTap
            signInForceRedirectUrl={returnUrl}
            signUpForceRedirectUrl={returnUrl}
          />
        )}

        <div className="w-full max-w-sm rounded-3xl bg-neutral-900/75 border border-white/10 p-7 shadow-2xl backdrop-blur-xl">
          <div className="text-center">
            <div className="w-11 h-11 rounded-2xl bg-white text-black flex items-center justify-center mx-auto mb-5">
              <Zap className="w-5 h-5 fill-current" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">Sign in for Supertalks</h1>
            <p className="text-xs text-neutral-400 mt-2 leading-relaxed">
              Verified accounts keep conversations safe, live rates real, and sessions accountable.
            </p>
          </div>

          <button
            type="button"
            disabled={!canSignInNow}
            onClick={() => {
              if (!canSignInNow) return;
              openSignIn({ forceRedirectUrl: returnUrl });
            }}
            className="mt-6 w-full py-3 rounded-full bg-white text-black font-semibold text-sm hover:bg-neutral-200 active:scale-[0.98] transition-all disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            Sign in to continue
          </button>

          {/* Told them here, not after the sign-in round trip: a Clerk popup and
              a camera prompt both fail inside a social app's browser, and the
              user currently just lands back on this card with no explanation. */}
          <div className="mt-4">
            <MediaCapabilityNotice variant="compact" />
          </div>

          {/* Two 18+ & Safety Checkboxes tucked cleanly underneath */}
          <div className="mt-4 pt-4 border-t border-white/10 space-y-2.5 text-left">
            <label className="flex items-start gap-2.5 cursor-pointer select-none group">
              <input
                type="checkbox"
                checked={isOver18}
                onChange={(e) => setIsOver18(e.target.checked)}
                className="sr-only"
              />
              <span
                className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-colors ${
                  isOver18 ? 'bg-white border-white text-black' : 'border-white/30 bg-transparent group-hover:border-white/60'
                }`}
              >
                {isOver18 && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <span className="text-[11px] text-neutral-300 leading-snug">
                I confirm I am <span className="text-white font-medium">18 years or older</span>.
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer select-none group">
              <input
                type="checkbox"
                checked={acceptedRules}
                onChange={(e) => setAcceptedRules(e.target.checked)}
                className="sr-only"
              />
              <span
                className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-colors ${
                  acceptedRules ? 'bg-white border-white text-black' : 'border-white/30 bg-transparent group-hover:border-white/60'
                }`}
              >
                {acceptedRules && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <span className="text-[11px] text-neutral-300 leading-snug">
                I agree to keep talks respectful — no harassment, nudity, or recording without consent.
              </span>
            </label>
          </div>

          <div className="mt-5 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back home</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Fallback one-time 18+ confirmation if user signed in earlier outside /supertalks
  if (!hasAcceptedGate) {
    return (
      <div className="min-h-[100dvh] bg-neutral-950 text-white flex flex-col items-center justify-center p-6">
        <form
          onSubmit={handleConfirmGate}
          className="w-full max-w-sm rounded-3xl bg-neutral-900/70 border border-white/10 p-7 shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight">Before you go live</h1>
              <p className="text-[11px] text-neutral-400">One-time check for {user.firstName || user.username || 'your account'}</p>
            </div>
          </div>

          <div className="space-y-3 mt-5">
            <label className="flex items-start gap-3 p-3 rounded-2xl bg-black/40 border border-white/10 hover:border-white/25 cursor-pointer transition-colors select-none">
              <input
                type="checkbox"
                checked={isOver18}
                onChange={(e) => setIsOver18(e.target.checked)}
                className="sr-only"
              />
              <span
                className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-colors ${
                  isOver18 ? 'bg-white border-white text-black' : 'border-white/30 bg-transparent'
                }`}
              >
                {isOver18 && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <span className="text-xs text-neutral-200 leading-relaxed">
                I confirm that I am <span className="text-white font-semibold">18 years of age or older</span>.
              </span>
            </label>

            <label className="flex items-start gap-3 p-3 rounded-2xl bg-black/40 border border-white/10 hover:border-white/25 cursor-pointer transition-colors select-none">
              <input
                type="checkbox"
                checked={acceptedRules}
                onChange={(e) => setAcceptedRules(e.target.checked)}
                className="sr-only"
              />
              <span
                className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-colors ${
                  acceptedRules ? 'bg-white border-white text-black' : 'border-white/30 bg-transparent'
                }`}
              >
                {acceptedRules && <Check className="w-3 h-3 stroke-[3]" />}
              </span>
              <span className="text-xs text-neutral-200 leading-relaxed">
                I agree to keep Supertalks respectful — zero harassment, explicit content, or unconsented recording.
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={!canSignInNow || isSavingAck}
            className="mt-6 w-full py-3 rounded-full bg-white text-black font-semibold text-sm hover:bg-neutral-200 active:scale-[0.98] transition-all disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSavingAck ? 'Entering...' : 'Enter Supertalks'}
          </button>

          <div className="mt-4 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back home</span>
            </Link>
          </div>
        </form>
      </div>
    );
  }

  return (
    <RouletteStage
      initialMode={modeParam}
      initialUserMeta={userMeta}
      preferredCameraId={camParam}
      preferredMicId={micParam}
      directRoomId={roomParam || undefined}
      onClose={() => router.push('/')}
    />
  );
}

export default function SupertalksClient() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-neutral-950 flex items-center justify-center text-white text-sm">Loading Supertalks...</div>}>
      <SupertalksContent />
    </Suspense>
  );
}
