'use client';

import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { REFERRAL_CONSTANTS } from '@/app/lib/referralConstants';

function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').trim();
}

function ReferralCaptureInner() {
  const searchParams = useSearchParams();

  // Capture ?ref=CODE whenever a visitor opens any page with a referral link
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

  return null;
}

export default function ReferralCapture() {
  return (
    <Suspense fallback={null}>
      <ReferralCaptureInner />
    </Suspense>
  );
}
