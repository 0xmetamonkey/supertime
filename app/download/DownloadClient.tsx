'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Copy,
  Check,
  Download,
  ExternalLink,
  Globe,
  Laptop,
  MoreVertical,
  Share,
  Smartphone,
  Video,
  AlertTriangle,
} from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';

type DeviceKind = 'ios' | 'android' | 'desktop';
type TabFilter = 'all' | 'ios' | 'android' | 'desktop' | 'web';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface DeviceInfo {
  kind: DeviceKind;
  label: string;
  browser: string;
  isInAppBrowser: boolean;
  isSafari: boolean;
  isStandalone: boolean;
}

const DEFAULT_DEVICE: DeviceInfo = {
  kind: 'desktop',
  label: 'Desktop Browser',
  browser: 'Browser',
  isInAppBrowser: false,
  isSafari: false,
  isStandalone: false,
};

function detectDevice(): DeviceInfo {
  if (typeof window === 'undefined') {
    return DEFAULT_DEVICE;
  }

  const ua = window.navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isInAppBrowser =
    /Instagram|FBAN|FBAV|WhatsApp|Twitter|Line\/|MicroMessenger|wv\)/i.test(ua);
  const isSafari =
    /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|Chrome|Android/i.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  let browser = 'Browser';
  if (isInAppBrowser) browser = 'In-App Browser';
  else if (isSafari) browser = 'Safari';
  else if (/Edg/i.test(ua)) browser = 'Edge';
  else if (/Chrome|CriOS/i.test(ua)) browser = 'Chrome';
  else if (/Firefox|FxiOS/i.test(ua)) browser = 'Firefox';

  if (isIOS) {
    return { kind: 'ios', label: 'iPhone / iPad (iOS)', browser, isInAppBrowser, isSafari, isStandalone };
  }
  if (isAndroid) {
    return { kind: 'android', label: 'Android', browser, isInAppBrowser, isSafari: false, isStandalone };
  }
  return { kind: 'desktop', label: 'Desktop / Laptop', browser, isInAppBrowser, isSafari, isStandalone };
}

export default function DownloadClient({
  configuredApkUrl,
  playStoreUrl,
}: {
  configuredApkUrl: string;
  playStoreUrl: string;
}) {
  const [device, setDevice] = useState<DeviceInfo>(DEFAULT_DEVICE);
  const [activeTab, setActiveTab] = useState<TabFilter>('all');
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installOutcome, setInstallOutcome] = useState<string>('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [apkReady, setApkReady] = useState<boolean>(Boolean(configuredApkUrl));
  const [apkCheckDone, setApkCheckDone] = useState<boolean>(Boolean(configuredApkUrl));

  const apkHref = configuredApkUrl || '/Supertime.apk';

  useEffect(() => {
    const info = detectDevice();
    setDevice(info);
    setActiveTab(info.kind);

    const onInstallable = (ev: Event) => {
      const detail = (ev as CustomEvent<BeforeInstallPromptEvent>).detail;
      if (detail) setInstallPrompt(detail);
    };
    const onNativeBeforeInstall = (ev: Event) => {
      ev.preventDefault();
      setInstallPrompt(ev as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallOutcome('Installed! Open Supertime from your home screen or apps drawer.');
      setInstallPrompt(null);
    };

    window.addEventListener('supertime:installable', onInstallable);
    window.addEventListener('beforeinstallprompt', onNativeBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('supertime:installable', onInstallable);
      window.removeEventListener('beforeinstallprompt', onNativeBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // Verify whether /Supertime.apk actually resolves to a binary instead of an HTML soft-404
  useEffect(() => {
    if (configuredApkUrl) {
      setApkReady(true);
      setApkCheckDone(true);
      return;
    }
    let cancelled = false;
    fetch('/Supertime.apk', { method: 'HEAD' })
      .then((res) => {
        if (cancelled) return;
        const ctype = (res.headers.get('content-type') || '').toLowerCase();
        const isBinary =
          res.ok &&
          (ctype.includes('android.package-archive') ||
            ctype.includes('octet-stream') ||
            ctype.includes('application/zip'));
        setApkReady(isBinary);
        setApkCheckDone(true);
      })
      .catch(() => {
        if (!cancelled) {
          setApkReady(false);
          setApkCheckDone(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [configuredApkUrl]);

  const handlePwaInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') {
      setInstallOutcome('Installing Supertime app...');
      setInstallPrompt(null);
    } else {
      setInstallOutcome('Install dismissed — you can install anytime from your browser menu.');
    }
  };

  const handleCopyLink = () => {
    if (typeof window === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText('https://supertime.wtf/download').then(() => {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    });
  };

  const showSection = useMemo(
    () => (key: Exclude<TabFilter, 'all'>) => activeTab === 'all' || activeTab === key,
    [activeTab]
  );

  return (
    <div className="min-h-screen bg-background text-foreground font-sans antialiased flex flex-col">
      <Header />

      <main className="flex-1 w-full max-w-4xl mx-auto px-5 sm:px-8 pt-10 pb-20 space-y-8">
        {/* Hero / Device Banner */}
        <section className="space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface border border-border text-xs font-medium text-muted">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Detected: {device.label} · {device.browser}</span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-foreground">
                Get Supertime on any device
              </h1>
              <p className="text-sm sm:text-base text-muted max-w-xl">
                Runs instantly in your browser with zero setup, or install the app in under 15 seconds on iPhone, Android, or Desktop.
              </p>
            </div>

            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-surface border border-border text-xs font-semibold text-foreground hover:border-foreground/40 transition-colors cursor-pointer shrink-0"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 text-muted" />}
              <span>{copiedUrl ? 'Copied /download link' : 'Copy Download Link'}</span>
            </button>
          </div>

          {/* Standalone or In-App Warning Banners */}
          {device.isStandalone && (
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-3 text-sm text-foreground">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              <span>You are already running Supertime in installed app mode.</span>
            </div>
          )}

          {device.isInAppBrowser && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3 text-xs sm:text-sm text-foreground">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Opened inside an in-app browser (Instagram / WhatsApp / X)</p>
                <p className="text-muted">
                  Camera/mic calls and Home Screen installation work best in your real browser. Tap{' '}
                  <strong className="text-foreground">···</strong> or the{' '}
                  <strong className="text-foreground">Share / Compass</strong> icon and choose{' '}
                  <strong className="text-foreground">
                    {device.kind === 'ios' ? 'Open in Safari' : 'Open in Chrome / Browser'}
                  </strong>.
                </p>
              </div>
            </div>
          )}

          {/* Device Tabs */}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            {(
              [
                { id: 'all', label: 'All Options' },
                { id: 'ios', label: 'iPhone / iPad (iOS)' },
                { id: 'android', label: 'Android' },
                { id: 'desktop', label: 'Mac / Windows' },
                { id: 'web', label: 'Instant Web' },
              ] as const
            ).map((tab) => {
              const isSelected = activeTab === tab.id;
              const isDetected = device.kind === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-foreground text-background border-foreground'
                      : 'bg-surface text-muted border-border hover:text-foreground'
                  }`}
                >
                  {tab.label}
                  {isDetected ? ' · This device' : ''}
                </button>
              );
            })}
          </div>
        </section>

        {/* Option Cards */}
        <section className="grid gap-5">
          {/* iOS Card */}
          {showSection('ios') && (
            <div className="rounded-3xl bg-surface border border-border p-6 space-y-4">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-background border border-border flex items-center justify-center">
                    <Smartphone className="w-5 h-5 text-foreground" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-foreground">iPhone &amp; iPad (iOS Web App)</h2>
                    <p className="text-xs text-muted">
                      Optimised for Safari · Fullscreen calls, Home Screen icon &amp; push alerts
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-semibold">
                  Recommended for iOS
                </span>
              </div>

              {device.kind === 'ios' && !device.isSafari && (
                <div className="p-3.5 rounded-xl bg-background border border-border text-xs text-muted">
                  You appear to be on iOS in <strong className="text-foreground">{device.browser}</strong>.{' '}
                  For native-like fullscreen mode &amp; notifications, copy{' '}
                  <span className="font-mono text-foreground">supertime.wtf/download</span> and open it in{' '}
                  <strong className="text-foreground">Safari</strong> first.
                </div>
              )}

              <ol className="grid sm:grid-cols-3 gap-3 text-xs">
                <li className="p-4 rounded-2xl bg-background border border-border space-y-1.5">
                  <span className="text-[11px] font-mono text-muted">STEP 01</span>
                  <p className="font-semibold text-foreground">Open supertime.wtf in Safari</p>
                  <p className="text-muted">Stay in Apple Safari so iOS gives full call audio &amp; Home Screen support.</p>
                </li>
                <li className="p-4 rounded-2xl bg-background border border-border space-y-1.5">
                  <span className="text-[11px] font-mono text-muted">STEP 02</span>
                  <p className="font-semibold text-foreground flex items-center gap-1.5">
                    Tap Share <Share className="w-3.5 h-3.5" />
                  </p>
                  <p className="text-muted">Tap the Share square-with-arrow icon at the bottom (or top-right on iPad) of Safari.</p>
                </li>
                <li className="p-4 rounded-2xl bg-background border border-border space-y-1.5">
                  <span className="text-[11px] font-mono text-muted">STEP 03</span>
                  <p className="font-semibold text-foreground">Add to Home Screen</p>
                  <p className="text-muted">Scroll slightly, tap <strong>Add to Home Screen</strong>, then launch Supertime from your Home Screen.</p>
                </li>
              </ol>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/supertalks"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-foreground text-background text-xs font-bold hover:opacity-90 transition-opacity"
                >
                  <Video className="w-3.5 h-3.5" />
                  Open Web App Now
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-background border border-border text-xs font-semibold text-foreground hover:border-foreground/40 transition-colors"
                >
                  Go to Creator Dashboard
                </Link>
              </div>
            </div>
          )}

          {/* Android Card */}
          {showSection('android') && (
            <div className="rounded-3xl bg-surface border border-border p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-background border border-border flex items-center justify-center">
                    <Download className="w-5 h-5 text-foreground" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-foreground">Android App (PWA + Direct APK + Play Store)</h2>
                    <p className="text-xs text-muted">
                      Choose 1-tap instant Web App install, direct APK sideload, or Google Play
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-semibold">
                  Android 8+ &amp; Chrome
                </span>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                {/* Method 1: Android PWA */}
                <div className="p-4 rounded-2xl bg-background border border-border flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-500 font-semibold">
                      Option A · Fastest
                    </span>
                    <h3 className="text-sm font-bold text-foreground">Install Android Web App</h3>
                    <p className="text-xs text-muted leading-relaxed">
                      Zero sideloading warnings. Installs cleanly from Chrome and stays auto-updated with every release.
                    </p>
                  </div>
                  {installPrompt ? (
                    <button
                      type="button"
                      onClick={handlePwaInstall}
                      className="w-full py-2.5 px-3 rounded-xl bg-foreground text-background text-xs font-bold flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Install Supertime Now
                    </button>
                  ) : (
                    <div className="text-[11px] text-muted bg-surface border border-border rounded-xl p-2.5 flex items-start gap-2">
                      <MoreVertical className="w-3.5 h-3.5 shrink-0 mt-0.5 text-foreground" />
                      <span>
                        In Chrome tap <strong className="text-foreground">⋮</strong> →{' '}
                        <strong className="text-foreground">Add to home screen / Install app</strong>.
                      </span>
                    </div>
                  )}
                </div>

                {/* Method 2: Direct APK */}
                <div className="p-4 rounded-2xl bg-background border border-border flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted font-semibold">
                      Option B · Direct APK
                    </span>
                    <h3 className="text-sm font-bold text-foreground">Download Supertime.apk</h3>
                    <p className="text-xs text-muted leading-relaxed">
                      Signed Android v1.0.1 (~101 MB) with Bluetooth call routing, background audio &amp; deep links (<span className="font-mono">supertime://</span>).
                    </p>
                  </div>

                  {apkReady ? (
                    <div className="space-y-2">
                      <a
                        href={apkHref}
                        download="Supertime.apk"
                        className="w-full py-2.5 px-3 rounded-xl bg-foreground text-background text-xs font-bold flex items-center justify-center gap-2 hover:opacity-90"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download APK
                      </a>
                      <p className="text-[10px] text-muted leading-snug">
                        Open downloaded file → tap <strong>Settings → Allow from this source</strong> → Install.
                      </p>
                    </div>
                  ) : (
                    <div className="text-[11px] text-muted bg-surface border border-border rounded-xl p-2.5">
                      {apkCheckDone
                        ? 'Signed release APK binary is being published to CDN. Use Option A (Android Web App) right now with all features active.'
                        : 'Checking latest signed APK build...'}
                    </div>
                  )}
                </div>

                {/* Method 3: Play Store */}
                <div className="p-4 rounded-2xl bg-background border border-border flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted font-semibold">
                      Option C · Google Play
                    </span>
                    <h3 className="text-sm font-bold text-foreground">Google Play Store</h3>
                    <p className="text-xs text-muted leading-relaxed">
                      14-day closed testing rollout. Want early Play Store tester access or beta notifications?
                    </p>
                  </div>
                  {playStoreUrl ? (
                    <a
                      href={playStoreUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 rounded-xl bg-surface border border-border text-xs font-semibold text-foreground flex items-center justify-center gap-2 hover:border-foreground/40"
                    >
                      <span>Open Google Play</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <a
                      href="mailto:support@supertime.wtf?subject=Android%20Closed%20Test%20Access"
                      className="w-full py-2.5 px-3 rounded-xl bg-surface border border-border text-xs font-semibold text-foreground flex items-center justify-center gap-2 hover:border-foreground/40"
                    >
                      Request Play Tester Invite
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Desktop Card */}
          {showSection('desktop') && (
            <div className="rounded-3xl bg-surface border border-border p-6 space-y-4">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-background border border-border flex items-center justify-center">
                    <Laptop className="w-5 h-5 text-foreground" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-foreground">Desktop (Mac, Windows &amp; Linux)</h2>
                    <p className="text-xs text-muted">
                      Best for creators hosting calls, camera looks, screen sharing &amp; studio payouts
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="p-4 rounded-2xl bg-background border border-border space-y-2">
                  <p className="font-semibold text-foreground">Chrome / Edge / Brave / Arc</p>
                  <p className="text-muted">
                    Look for the <strong className="text-foreground">Install icon</strong> inside the right side of the URL bar (or <strong className="text-foreground">Menu → Cast, save, and share → Install Supertime</strong>).
                  </p>
                  {installPrompt && (
                    <button
                      type="button"
                      onClick={handlePwaInstall}
                      className="mt-2 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-foreground text-background text-xs font-bold cursor-pointer hover:opacity-90"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Install Desktop App
                    </button>
                  )}
                </div>
                <div className="p-4 rounded-2xl bg-background border border-border space-y-2">
                  <p className="font-semibold text-foreground">macOS Safari</p>
                  <p className="text-muted">
                    Open <span className="font-mono text-foreground">supertime.wtf</span> in Safari, then click{' '}
                    <strong className="text-foreground">File → Add to Dock</strong> for a standalone desktop window.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Instant Web Card */}
          {showSection('web') && (
            <div className="rounded-3xl bg-surface border border-border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-background border border-border flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5 text-foreground" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base sm:text-lg font-bold text-foreground">
                    Use Straight in Any Browser (Zero Downloads)
                  </h2>
                  <p className="text-xs text-muted max-w-xl">
                    Callers and fans never need an app to book or join you on <span className="font-mono text-foreground">supertime.wtf/yourname</span> or jump into 30-second live Supertalks.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <Link
                  href="/supertalks"
                  className="px-4 py-2.5 rounded-xl bg-foreground text-background text-xs font-bold hover:opacity-90 whitespace-nowrap"
                >
                  Open Supertalks
                </Link>
                <Link
                  href="/"
                  className="px-4 py-2.5 rounded-xl bg-background border border-border text-xs font-semibold text-foreground hover:border-foreground/40 whitespace-nowrap"
                >
                  Claim Handle
                </Link>
              </div>
            </div>
          )}

          {installOutcome && (
            <div className="p-3.5 rounded-2xl bg-surface border border-border text-xs text-foreground">
              {installOutcome}
            </div>
          )}
        </section>
      </main>

      <Footer className="mt-auto py-8" />
    </div>
  );
}
