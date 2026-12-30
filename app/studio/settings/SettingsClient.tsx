'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Save,
  Check,
  Sun,
  PhoneCall,
  Sparkles,
  CreditCard,
  Palette,
  Lock,
  RotateCcw,
  ChevronRight,
  User,
  Video,
  AtSign,
  ShieldCheck,
  Copy,
  Zap,
  MessageSquare,
} from 'lucide-react';
import { useTheme } from '../../components/ThemeProvider';
import {
  ACCENT_PRESETS,
  ACCENT_STORAGE_KEY,
  getContrastForeground,
  isFreeAccentPreset,
  normalizeAccentHex,
  type Theme,
} from '../../lib/theme';
import { useAlertDialog } from '../../components/AlertDialog';
import UpgradeModal from '../../components/UpgradeModal';
import { resolveBookingRates } from '../../lib/bookingSlider';
import type { PlanTier } from '../../lib/quotas';

interface SettingsClientProps {
  username?: string;
  plan?: PlanTier;
  isPro?: boolean;
  hasIntroVideo?: boolean;
  onEditProfile?: () => void;
  initialSettings: {
    videoRate: number;
    audioRate: number;
    hourlyRate?: number | null;
    dailyRate?: number | null;
    weeklyRate?: number | null;
    monthlyRate?: number | null;
    isAcceptingCalls?: boolean;
    subscriptionPrice?: number;
    upiId?: string;
    videoProvider?: string;
    isGoogleConnected?: boolean;
    isZoomConnected?: boolean;
    roomType?: 'audio' | 'video';
    isRoomFree?: boolean;
    accentColor?: string | null;
    dmPolicy?: 'paid' | 'free';
    dmRate?: number;
  };
}

const PLAN_LABELS: Record<PlanTier, string> = {
  free: 'Free',
  pro: 'Pro',
  pro_plus: 'Pro Plus',
  enterprise: 'Enterprise',
};

const THEME_OPTIONS: { id: Theme; label: string }[] = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'parchment', label: 'Parchment' },
  { id: 'dark', label: 'Dark' },
];

type ExpandableSection = 'accent' | 'pricing' | 'dm' | 'pass' | 'payout' | null;

export default function SettingsClient({
  username,
  initialSettings,
  plan = 'free',
  isPro = false,
  hasIntroVideo = false,
  onEditProfile,
}: SettingsClientProps) {
  const router = useRouter();
  const { theme, setTheme, accentColor, setAccentColor } = useTheme();
  const { alert: customAlert, AlertDialog } = useAlertDialog();

  const [openRow, setOpenRow] = useState<ExpandableSection>('accent');
  const [hexDraft, setHexDraft] = useState(accentColor ?? initialSettings.accentColor ?? '#E91E8C');
  const [savedAccent, setSavedAccent] = useState<string | null>(initialSettings.accentColor ?? null);
  const [isSavingAccent, setIsSavingAccent] = useState(false);
  const [accentSaveSuccess, setAccentSaveSuccess] = useState(false);
  const [isUpgradeOpen, setIsUpgradeOpen] = useState(false);
  const [copiedHandle, setCopiedHandle] = useState(false);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      !window.localStorage.getItem(ACCENT_STORAGE_KEY) &&
      initialSettings.accentColor
    ) {
      setAccentColor(initialSettings.accentColor);
    }
  }, [initialSettings.accentColor, setAccentColor]);

  useEffect(() => {
    const handleOpen = () => setIsUpgradeOpen(true);
    const handleUpgraded = () => router.refresh();
    window.addEventListener('supertime:open-upgrade', handleOpen);
    window.addEventListener('supertime:plan-upgraded', handleUpgraded);
    return () => {
      window.removeEventListener('supertime:open-upgrade', handleOpen);
      window.removeEventListener('supertime:plan-upgraded', handleUpgraded);
    };
  }, [router]);

  // Pricing & Payouts
  const [pendingVideoRate, setPendingVideoRate] = useState(initialSettings.videoRate ?? 100);
  const [pendingAudioRate, setPendingAudioRate] = useState(initialSettings.audioRate ?? 50);
  const [pendingHourlyRate, setPendingHourlyRate] = useState<string>(
    initialSettings.hourlyRate ? String(initialSettings.hourlyRate) : ''
  );
  const [pendingDailyRate, setPendingDailyRate] = useState<string>(
    initialSettings.dailyRate ? String(initialSettings.dailyRate) : ''
  );
  const [pendingWeeklyRate, setPendingWeeklyRate] = useState<string>(
    initialSettings.weeklyRate ? String(initialSettings.weeklyRate) : ''
  );
  const [pendingMonthlyRate, setPendingMonthlyRate] = useState<string>(
    initialSettings.monthlyRate ? String(initialSettings.monthlyRate) : ''
  );
  const [pendingSubPrice, setPendingSubPrice] = useState(initialSettings.subscriptionPrice ?? 199);
  const [pendingUpiId, setPendingUpiId] = useState(initialSettings.upiId ?? '');
  const [pendingDmPolicy, setPendingDmPolicy] = useState<'paid' | 'free'>(
    initialSettings.dmPolicy === 'free' ? 'free' : 'paid'
  );
  const [pendingDmRate, setPendingDmRate] = useState<number>(
    Number(initialSettings.dmRate) >= 1 ? Math.round(Number(initialSettings.dmRate)) : 10
  );

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const toggleSection = (key: Exclude<ExpandableSection, null>) => {
    setOpenRow((prev) => (prev === key ? null : key));
  };

  const needsProForAccent = !isPro && accentColor !== null && !isFreeAccentPreset(accentColor);

  const saveSettings = async () => {
    if (needsProForAccent && accentColor !== savedAccent) {
      setIsUpgradeOpen(true);
      return;
    }

    const videoTokens = Math.round(Number(pendingVideoRate));
    const audioTokens = Math.round(Number(pendingAudioRate));
    const dmRateTokens = Math.round(Number(pendingDmRate));
    if (
      !Number.isFinite(videoTokens) ||
      videoTokens < 10 ||
      videoTokens > 1000000 ||
      !Number.isFinite(audioTokens) ||
      audioTokens < 10 ||
      audioTokens > 1000000
    ) {
      customAlert({
        title: 'Invalid Per-Minute Rate',
        message: 'Video and Audio rates must be between 10 and 1,000,000 Credits per minute.',
        variant: 'warning',
      });
      return;
    }
    if (!Number.isFinite(dmRateTokens) || dmRateTokens < 1 || dmRateTokens > 100000) {
      customAlert({
        title: 'Invalid DM Rate',
        message: 'Pay-per-message rate must be between 1 and 100,000 Credits.',
        variant: 'warning',
      });
      return;
    }

    setIsSaving(true);
    setSaveSuccess(false);
    try {
      const res = await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoRate: videoTokens,
          audioRate: audioTokens,
          hourlyRate: pendingHourlyRate.trim() ? Number(pendingHourlyRate) : null,
          dailyRate: pendingDailyRate.trim() ? Number(pendingDailyRate) : null,
          weeklyRate: pendingWeeklyRate.trim() ? Number(pendingWeeklyRate) : null,
          monthlyRate: pendingMonthlyRate.trim() ? Number(pendingMonthlyRate) : null,
          subscriptionPrice: pendingSubPrice,
          upiId: pendingUpiId.trim(),
          accentColor,
          dmPolicy: pendingDmPolicy,
          dmRate: dmRateTokens,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to save settings.');
      }
      setSavedAccent(accentColor);
      setPendingVideoRate(videoTokens);
      setPendingAudioRate(audioTokens);
      setPendingDmRate(dmRateTokens);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (e) {
      customAlert({
        title: 'Save Failed',
        message: e instanceof Error ? e.message : 'Failed to save settings. Please try again.',
        variant: 'error',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const saveAccentColor = async (nextColor: string | null) => {
    if (!isPro && !isFreeAccentPreset(nextColor)) {
      setIsUpgradeOpen(true);
      return;
    }

    setIsSavingAccent(true);
    setAccentSaveSuccess(false);
    try {
      const res = await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accentColor: nextColor }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to save button color.');
      }
      setSavedAccent(nextColor);
      setAccentSaveSuccess(true);
      setTimeout(() => setAccentSaveSuccess(false), 2500);
    } catch (e) {
      customAlert({
        title: 'Save Failed',
        message: e instanceof Error ? e.message : 'Failed to save button color.',
        variant: 'error',
      });
    } finally {
      setIsSavingAccent(false);
    }
  };

  const handleCopyProfileLink = () => {
    if (!username || typeof navigator === 'undefined') return;
    void navigator.clipboard.writeText(`https://supertime.wtf/${username}`);
    setCopiedHandle(true);
    setTimeout(() => setCopiedHandle(false), 2000);
  };

  const activePresetName =
    ACCENT_PRESETS.find((p) => p.hex === accentColor)?.name ||
    (accentColor ? accentColor : 'Monochrome');

  const autoDefaults = resolveBookingRates({
    videoRate: pendingVideoRate,
    audioRate: pendingAudioRate,
  });

  const handleProfileAction = () => {
    if (onEditProfile) {
      onEditProfile();
    } else {
      router.push('/dashboard?tab=settings&section=profile');
    }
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
      className="max-w-2xl mx-auto w-full font-sans transition-colors duration-200 pb-10 space-y-6"
    >
      {/* HEADER */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
          Settings
        </h2>
        <button
          type="button"
          onClick={() => saveSettings()}
          disabled={isSaving}
          className={`btn btn-primary rounded-full px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold disabled:opacity-50 shrink-0 ${
            saveSuccess ? 'opacity-90' : ''
          }`}
        >
          {saveSuccess ? (
            <>
              <Check className="w-3.5 h-3.5" /> Saved
            </>
          ) : isSaving ? (
            'Saving...'
          ) : (
            <>
              <Save className="w-3.5 h-3.5" /> Save changes
            </>
          )}
        </button>
      </div>

      {/* GROUP 1: PROFILE (ON TOP) */}
      <section className="space-y-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted px-1">
          Profile
        </h3>
        <div className="bg-white dark:bg-surface border border-border rounded-2xl overflow-hidden divide-y divide-border/70">
          <button
            type="button"
            onClick={handleProfileAction}
            className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-foreground/[0.025] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <User className="w-4 h-4 text-muted shrink-0" />
              <span className="text-sm font-medium text-foreground">Edit Profile &amp; Bio</span>
            </div>
            <div className="flex items-center gap-2 shrink-0 max-w-[55%]">
              <span className="text-xs sm:text-sm text-muted truncate">
                Cover, avatar, MoveMe, FAQs
              </span>
              <ChevronRight className="w-4 h-4 text-muted shrink-0" />
            </div>
          </button>

          <button
            type="button"
            onClick={handleProfileAction}
            className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-foreground/[0.025] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Video className="w-4 h-4 text-muted shrink-0" />
              <span className="text-sm font-medium text-foreground">30s Intro Video</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs sm:text-sm text-muted">
                {hasIntroVideo ? 'Recorded' : 'Manage'}
              </span>
              <ChevronRight className="w-4 h-4 text-muted shrink-0" />
            </div>
          </button>
        </div>
      </section>

      {/* GROUP 2: PREFERENCES */}
      <section className="space-y-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted px-1">
          Preferences
        </h3>
        <div className="bg-white dark:bg-surface border border-border rounded-2xl overflow-hidden divide-y divide-border/70">
          {/* Theme Row (responsive: wraps cleanly on small phones) */}
          <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Sun className="w-4 h-4 text-muted shrink-0" />
              <span className="text-sm font-medium text-foreground">Theme</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {THEME_OPTIONS.map((opt) => {
                const isSelected = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    className={`px-3 py-1 rounded-full border text-xs transition-all cursor-pointer ${
                      isSelected
                        ? 'border-foreground text-foreground font-semibold bg-foreground/[0.06]'
                        : 'border-border text-muted hover:text-foreground hover:border-foreground/40'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Button Accent Row (expandable) */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('accent')}
              className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-foreground/[0.025] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Palette className="w-4 h-4 text-muted shrink-0" />
                <span className="text-sm font-medium text-foreground">Button Accent</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 max-w-[55%]">
                <span
                  className="w-3 h-3 rounded-full border border-border shrink-0"
                  style={{ backgroundColor: accentColor ?? 'var(--foreground)' }}
                />
                <span className="text-xs sm:text-sm text-muted truncate">{activePresetName}</span>
                <ChevronRight
                  className={`w-4 h-4 text-muted shrink-0 transition-transform duration-150 ${
                    openRow === 'accent' ? 'rotate-90' : ''
                  }`}
                />
              </div>
            </button>

            {openRow === 'accent' && (
              <div className="px-4 sm:pl-12 sm:pr-5 pb-4 pt-1 space-y-3 bg-foreground/[0.015]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAccentColor(null)}
                    title="Monochrome (Default)"
                    className={`h-8 px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                      accentColor === null
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-transparent text-foreground hover:border-foreground/50'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full bg-foreground border border-border" />
                    Mono
                  </button>

                  {ACCENT_PRESETS.map((preset) => {
                    const isActive = accentColor === preset.hex;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        title={`${preset.name} (${preset.hex})`}
                        onClick={() => {
                          setHexDraft(preset.hex);
                          setAccentColor(preset.hex);
                        }}
                        style={{
                          backgroundColor: preset.hex,
                          color: getContrastForeground(preset.hex),
                        }}
                        className={`h-8 w-8 rounded-full border flex items-center justify-center transition-transform cursor-pointer ${
                          isActive
                            ? 'ring-2 ring-offset-2 ring-offset-background ring-foreground scale-105 border-transparent'
                            : 'border-black/10 dark:border-white/15 hover:scale-105'
                        }`}
                      >
                        {isActive && <Check className="w-3.5 h-3.5" />}
                      </button>
                    );
                  })}

                  <label className="h-8 px-2.5 rounded-full border border-border bg-background flex items-center gap-2 cursor-pointer hover:border-foreground/50 transition-colors">
                    <input
                      type="color"
                      value={accentColor ?? hexDraft}
                      onChange={(e) => {
                        const normalized = normalizeAccentHex(e.target.value);
                        if (normalized) {
                          setHexDraft(normalized);
                          setAccentColor(normalized);
                        }
                      }}
                      aria-label="Pick custom button accent color"
                      className="w-4 h-4 rounded-full cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="font-mono text-[11px] font-semibold text-foreground">
                      {accentColor ?? 'Custom'}
                    </span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <span>
                      {needsProForAccent
                        ? 'Previewing custom hex · Pro required to save on your profile'
                        : 'Shown on your public supertime.wtf profile · 5 free colors + custom preview'}
                    </span>
                    {accentColor && (
                      <button
                        type="button"
                        onClick={() => setAccentColor(null)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Reset
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isSavingAccent}
                    onClick={() => saveAccentColor(accentColor)}
                    className="btn btn-primary rounded-full px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                  >
                    {accentSaveSuccess ? (
                      <>
                        <Check className="w-3 h-3" /> Saved
                      </>
                    ) : isSavingAccent ? (
                      'Saving...'
                    ) : needsProForAccent ? (
                      <>
                        <Lock className="w-3 h-3" /> Save Custom Color
                      </>
                    ) : accentColor !== savedAccent ? (
                      'Save Color'
                    ) : (
                      'Saved'
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* GROUP 3: CALLS & PAYOUTS */}
      <section className="space-y-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted px-1">
          Calls &amp; Payouts
        </h3>
        <div className="bg-white dark:bg-surface border border-border rounded-2xl overflow-hidden divide-y divide-border/70">
          {/* 1:1 Session Pricing */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('pricing')}
              className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-foreground/[0.025] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <PhoneCall className="w-4 h-4 text-muted shrink-0" />
                <span className="text-sm font-medium text-foreground">1:1 Session Pricing</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 max-w-[55%]">
                <span className="text-xs sm:text-sm text-muted truncate">
                  {pendingVideoRate} Video · {pendingAudioRate} Audio
                </span>
                <ChevronRight
                  className={`w-4 h-4 text-muted shrink-0 transition-transform duration-150 ${
                    openRow === 'pricing' ? 'rotate-90' : ''
                  }`}
                />
              </div>
            </button>

            {openRow === 'pricing' && (
              <div className="px-4 sm:pl-12 sm:pr-5 pb-4 pt-1 space-y-4 bg-foreground/[0.015]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 [&>div]:min-w-0">
                  <div>
                    <label className="text-[11px] font-semibold text-muted block mb-1">
                      Video Call (Credits / min)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={1000000}
                      step={1}
                      value={pendingVideoRate}
                      onChange={(e) => setPendingVideoRate(Number(e.target.value))}
                      className="min-w-0 w-full bg-background border border-border rounded-xl px-3 py-2 text-sm font-medium text-foreground outline-none focus:border-foreground"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-muted block mb-1">
                      Audio Call (Credits / min)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={1000000}
                      step={1}
                      value={pendingAudioRate}
                      onChange={(e) => setPendingAudioRate(Number(e.target.value))}
                      className="min-w-0 w-full bg-background border border-border rounded-xl px-3 py-2 text-sm font-medium text-foreground outline-none focus:border-foreground"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-semibold text-muted">
                      Booking Slider Overrides (Optional)
                    </span>
                    <span className="text-[11px] text-muted">Blank = auto</span>
                  </div>
                  <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-4 gap-2.5 [&>div]:min-w-0">
                    {[
                      { label: 'Hourly (₹)', val: pendingHourlyRate, set: setPendingHourlyRate, ph: autoDefaults.hourlyRate },
                      { label: 'Daily (₹)', val: pendingDailyRate, set: setPendingDailyRate, ph: autoDefaults.dailyRate },
                      { label: 'Weekly (₹)', val: pendingWeeklyRate, set: setPendingWeeklyRate, ph: autoDefaults.weeklyRate },
                      { label: 'Monthly (₹)', val: pendingMonthlyRate, set: setPendingMonthlyRate, ph: autoDefaults.monthlyRate },
                    ].map((tier) => (
                      <div key={tier.label}>
                        <label className="text-[11px] text-muted block mb-1">{tier.label}</label>
                        <input
                          type="number"
                          min={10}
                          max={10000000}
                          value={tier.val}
                          onChange={(e) => tier.set(e.target.value)}
                          placeholder={`₹${tier.ph.toLocaleString('en-IN')}`}
                          className="min-w-0 w-full bg-background border border-border rounded-xl px-2.5 py-1.5 text-xs font-medium text-foreground outline-none focus:border-foreground"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => saveSettings()}
                    disabled={isSaving}
                    className="btn btn-primary rounded-full px-4 py-1.5 text-xs font-semibold"
                  >
                    {isSaving ? 'Saving...' : 'Save Pricing'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Believer Monthly Pass */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('pass')}
              className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-foreground/[0.025] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Sparkles className="w-4 h-4 text-muted shrink-0" />
                <span className="text-sm font-medium text-foreground">Believer Monthly Pass</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs sm:text-sm text-muted">₹{pendingSubPrice} / mo</span>
                <ChevronRight
                  className={`w-4 h-4 text-muted shrink-0 transition-transform duration-150 ${
                    openRow === 'pass' ? 'rotate-90' : ''
                  }`}
                />
              </div>
            </button>

            {openRow === 'pass' && (
              <div className="px-4 sm:pl-12 sm:pr-5 pb-4 pt-1 space-y-3 bg-foreground/[0.015]">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="flex-1 max-w-xs">
                    <label className="text-[11px] font-semibold text-muted block mb-1">
                      Monthly Membership Price (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={pendingSubPrice}
                      onChange={(e) => setPendingSubPrice(Number(e.target.value))}
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm font-medium text-foreground outline-none focus:border-foreground"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => saveSettings()}
                    disabled={isSaving}
                    className="btn btn-primary rounded-full px-4 py-1.5 text-xs font-semibold self-start sm:self-auto"
                  >
                    {isSaving ? 'Saving...' : 'Save Pass'}
                  </button>
                </div>
                <p className="text-xs text-muted">
                  Believers get monthly recurring call credits and direct messaging access in your Inbox.
                </p>
              </div>
            )}
          </div>

          {/* Earnings Payout (UPI) */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('payout')}
              className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-foreground/[0.025] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <CreditCard className="w-4 h-4 text-muted shrink-0" />
                <span className="text-sm font-medium text-foreground">Earnings Payout (UPI)</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 max-w-[52%]">
                <span className="text-xs sm:text-sm text-muted truncate">
                  {pendingUpiId.trim() || 'Not set'}
                </span>
                <ChevronRight
                  className={`w-4 h-4 text-muted shrink-0 transition-transform duration-150 ${
                    openRow === 'payout' ? 'rotate-90' : ''
                  }`}
                />
              </div>
            </button>

            {openRow === 'payout' && (
              <div className="px-4 sm:pl-12 sm:pr-5 pb-4 pt-1 space-y-3 bg-foreground/[0.015]">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="flex-1">
                    <label className="text-[11px] font-semibold text-muted block mb-1">
                      Your UPI ID (VPA)
                    </label>
                    <input
                      type="text"
                      value={pendingUpiId}
                      onChange={(e) => setPendingUpiId(e.target.value)}
                      placeholder="username@okhdfcbank or 9876543210@paytm"
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm font-medium text-foreground outline-none focus:border-foreground"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => saveSettings()}
                    disabled={isSaving}
                    className="btn btn-primary rounded-full px-4 py-1.5 text-xs font-semibold self-start sm:self-auto"
                  >
                    {isSaving ? 'Saving...' : 'Save UPI'}
                  </button>
                </div>
                <p className="text-xs text-muted">
                  Withdrawals from your Wallet settle directly to this UPI address.
                </p>
              </div>
            )}
          </div>

          {/* Direct Messages Policy */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('dm')}
              className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-foreground/[0.025] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <MessageSquare className="w-4 h-4 text-muted shrink-0" />
                <span className="text-sm font-medium text-foreground">Direct Messages</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 max-w-[52%]">
                <span className="text-xs sm:text-sm text-muted truncate">
                  {pendingDmPolicy === 'free'
                    ? 'Free from Profile'
                    : `${pendingDmRate} tokens/msg`}
                </span>
                <ChevronRight
                  className={`w-4 h-4 text-muted shrink-0 transition-transform duration-150 ${
                    openRow === 'dm' ? 'rotate-90' : ''
                  }`}
                />
              </div>
            </button>

            {openRow === 'dm' && (
              <div className="px-4 sm:pl-12 sm:pr-5 pb-4 pt-1 space-y-3 bg-foreground/[0.015]">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingDmPolicy('paid')}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      pendingDmPolicy === 'paid'
                        ? 'bg-foreground text-background border-foreground'
                        : 'bg-background text-muted border-border hover:text-foreground'
                    }`}
                  >
                    Paid per Message (Default)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDmPolicy('free')}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      pendingDmPolicy === 'free'
                        ? 'bg-foreground text-background border-foreground'
                        : 'bg-background text-muted border-border hover:text-foreground'
                    }`}
                  >
                    Free from Profile
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div className="flex-1 max-w-xs">
                    <label className="text-[11px] font-semibold text-muted block mb-1">
                      Inbox / Paid DM Rate (Tokens per message)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      value={pendingDmRate}
                      onChange={(e) => setPendingDmRate(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm font-medium text-foreground outline-none focus:border-foreground"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => saveSettings()}
                    disabled={isSaving}
                    className="btn btn-primary rounded-full px-4 py-1.5 text-xs font-semibold self-start sm:self-auto"
                  >
                    {isSaving ? 'Saving...' : 'Save DM Policy'}
                  </button>
                </div>

                <p className="text-xs text-muted">
                  DMs are strictly paid everywhere unless you choose Free from Profile for visitors messaging from{' '}
                  <span className="font-mono text-foreground">/{username || 'you'}</span>. Active Creator Pass holders always message free.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* GROUP 4: ACCESS */}
      <section className="space-y-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted px-1">
          Access
        </h3>
        <div className="bg-white dark:bg-surface border border-border rounded-2xl overflow-hidden divide-y divide-border/70">
          <button
            type="button"
            onClick={() => {
              if (plan !== 'pro_plus') setIsUpgradeOpen(true);
            }}
            className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-foreground/[0.025] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <ShieldCheck className="w-4 h-4 text-muted shrink-0" />
              <span className="text-sm font-medium text-foreground">Plan</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full border border-border bg-background text-foreground">
                {PLAN_LABELS[plan]}
              </span>
              <ChevronRight className="w-4 h-4 text-muted shrink-0" />
            </div>
          </button>

          {username && (
            <button
              type="button"
              onClick={handleCopyProfileLink}
              className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-foreground/[0.025] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <AtSign className="w-4 h-4 text-muted shrink-0" />
                <span className="text-sm font-medium text-foreground">Public Handle</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 max-w-[55%]">
                <span className="text-xs sm:text-sm text-muted truncate">
                  {copiedHandle ? 'Copied!' : `supertime.wtf/${username}`}
                </span>
                {copiedHandle ? (
                  <Check className="w-3.5 h-3.5 text-foreground shrink-0" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-muted shrink-0" />
                )}
              </div>
            </button>
          )}
        </div>
      </section>

      {/* BOTTOM PRO UPGRADE CARD (SHOWN TO FREE USERS) */}
      {!isPro && (
        <div
          className="rounded-2xl border border-border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{
            background:
              'linear-gradient(125deg, color-mix(in srgb, var(--accent) 8%, var(--surface)) 0%, var(--surface) 100%)',
          }}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Zap className="w-4 h-4" />
              <span>Supertime Pro &amp; Pro Plus</span>
            </div>
            <p className="text-xs text-muted">
              Unlock the custom hex color picker, 500+ call minutes, and priority matching queue.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsUpgradeOpen(true)}
            className="btn btn-primary rounded-full px-5 py-2 text-xs font-semibold shrink-0 self-start sm:self-auto"
          >
            Upgrade
          </button>
        </div>
      )}

      <UpgradeModal isOpen={isUpgradeOpen} onClose={() => setIsUpgradeOpen(false)} />
      {AlertDialog}
    </div>
  );
}
