'use client';

import { Suspense, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { useUser } from '@clerk/nextjs';
import { REFERRAL_CONSTANTS } from '@/app/lib/referralConstants';

function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
}

function getCookieValue(name: string): string {
  if (typeof document === 'undefined') return '';
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return '';
}

function clearStoredReferralCode() {
  try {
    localStorage.removeItem(REFERRAL_CONSTANTS.STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  document.cookie = `${REFERRAL_CONSTANTS.COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
}

function ReferralCaptureInner() {
  const searchParams = useSearchParams();
  const { isLoaded, isSignedIn } = useUser();
  const hasClaimedRef = useRef(false);

  // 1. Capture ?ref=CODE whenever a visitor opens any page with a referral link
  useEffect(() => {
    const rawCode = searchParams?.get(REFERRAL_CONSTANTS.QUERY_PARAM);
    if (!rawCode) return;

    const code = normalizeCode(rawCode);
    if (!code) return;

    try {
      localStorage.setItem(REFERRAL_CONSTANTS.STORAGE_KEY, code);
    } catch {
      // Ignore storage errors (e.g. private browsing restrictions)
    }

    document.cookie = `${REFERRAL_CONSTANTS.COOKIE_NAME}=${encodeURIComponent(
      code
    )}; path=/; max-age=${REFERRAL_CONSTANTS.COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
  }, [searchParams]);

  // 2. Once the visitor signs up / logs in, send the saved code to the server
  useEffect(() => {
    if (!isLoaded || !isSignedIn || hasClaimedRef.current) return;

    let savedCode = '';
    try {
      savedCode = localStorage.getItem(REFERRAL_CONSTANTS.STORAGE_KEY) || '';
    } catch {
      savedCode = '';
    }
    if (!savedCode) {
      savedCode = getCookieValue(REFERRAL_CONSTANTS.COOKIE_NAME);
    }

    const code = normalizeCode(savedCode);
    if (!code) return;

    hasClaimedRef.current = true;

    fetch('/api/referral/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    })
      .then(() => {
        clearStoredReferralCode();
      })
      .catch((err) => {
        console.error('[ReferralCapture] Failed to claim referral:', err);
        hasClaimedRef.current = false;
      });
  }, [isLoaded, isSignedIn]);

  return null;
}

export default function ReferralCapture() {
  return (
    <Suspense fallback={null}>
      <ReferralCaptureInner />
    </Suspense>
  );
}
