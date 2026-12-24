'use client';

import React, { useEffect } from 'react';
import { useUser } from '@clerk/nextjs';
import posthog from 'posthog-js';

declare global {
  interface Window {
    posthog?: typeof posthog;
  }
}

const POSTHOG_KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const POSTHOG_HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com';

let posthogInitialized = false;

export function isPostHogEnabled(): boolean {
  if (typeof window === 'undefined' || !POSTHOG_KEY) return false;
  if (
    process.env.NEXT_PUBLIC_ENABLE_DEV_ANALYTICS !== '1' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return false;
  }
  return true;
}

export function initPostHogOnce(): typeof posthog | null {
  if (!isPostHogEnabled() || !POSTHOG_KEY) return null;
  if (!posthogInitialized) {
    posthog.init(POSTHOG_KEY, {
      api_host: POSTHOG_HOST,
      person_profiles: 'identified_only',
      // App Router pageviews are captured manually in AnalyticsTracker on pathname changes.
      capture_pageview: false,
      capture_pageleave: true,
      autocapture: true,
      disable_session_recording: true,
    });
    window.posthog = posthog;
    posthogInitialized = true;
  }
  return posthog;
}

export default function PostHogProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoaded } = useUser();

  useEffect(() => {
    initPostHogOnce();
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    const ph = initPostHogOnce();
    if (!ph) return;

    if (user?.id) {
      const email = user.primaryEmailAddress?.emailAddress?.toLowerCase();
      ph.identify(user.id, {
        ...(email ? { email } : {}),
        ...(user.username ? { username: user.username } : {}),
        ...(user.fullName ? { name: user.fullName } : {}),
      });
    } else {
      ph.reset();
    }
  }, [isLoaded, user]);

  return <>{children}</>;
}
