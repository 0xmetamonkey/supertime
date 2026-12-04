'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  TrendingUp,
  Sparkles,
  Coins,
  ShieldCheck,
  Share2,
  Check,
  Clock,
  Layers,
  ArrowUpRight,
  RotateCcw,
  Sliders,
  Info,
  DollarSign,
  Package,
} from 'lucide-react';
import {
  CurrencyCode,
  SUPPORTED_CURRENCIES,
  NetWorthCalculation,
  calculateNetWorth,
  formatCurrencyValue,
} from '@/app/lib/networth';
import { useWallet } from './WalletContext';

interface NetWorthModalProps {
  isOpen: boolean;
  onClose: () => void;
  username: string;
  initialData?: NetWorthCalculation | null;
  believersCount?: number;
  products?: any[];
  artifacts?: any[];
  hourlyVideoRate?: number;
  hourlyAudioRate?: number;
  liquidBalance?: number;
  withdrawable?: number;
}

export default function NetWorthModal({
  isOpen,
  onClose,
  username,
  initialData,
  believersCount = 0,
  products = [],
  artifacts = [],
  hourlyVideoRate = 100,
  hourlyAudioRate = 50,
  liquidBalance = 0,
  withdrawable = 0,
}: NetWorthModalProps) {
  const { currency: globalCurrency, setCurrency: setGlobalCurrency } = useWallet();
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>(globalCurrency || 'USD');
  const [data, setData] = useState<NetWorthCalculation | null>(initialData || null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [simulatedFaith, setSimulatedFaith] = useState<number | null>(null);
  // The server decides whose cash position is visible. Fail closed: until the API
  // says this is the owner's own account, the treasury card stays hidden.
  const [isOwner, setIsOwner] = useState<boolean>(Boolean(initialData));
  const [activeTab, setActiveTab] = useState<'overview' | 'artworks' | 'faith' | 'thesis'>('overview');

  // Fetch or calculate when opened
  useEffect(() => {
    if (!isOpen) return;

    if (!data) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(true);
      fetch(`/api/user/networth?username=${encodeURIComponent(username)}`)
        .then((res) => res.json())
        // eslint-disable-next-line react-hooks/set-state-in-effect
        .then((json) => {
          if (json.success && json.netWorth) {
            setData(json.netWorth);
            setIsOwner(Boolean(json.isOwner));
          } else {
            setIsOwner(false);
            // Fallback calculation using props
            const fallback = calculateNetWorth({
              username,
              believersCount,
              rawProducts: products,
              rawArtifacts: artifacts,
              hourlyVideoRate,
              hourlyAudioRate,
              liquidBalanceInr: liquidBalance,
              withdrawableInr: withdrawable,
            });
            setData(fallback);
          }
        })
        .catch(() => {
          const fallback = calculateNetWorth({
            username,
            believersCount,
            rawProducts: products,
            rawArtifacts: artifacts,
            hourlyVideoRate,
            hourlyAudioRate,
            liquidBalanceInr: liquidBalance,
            withdrawableInr: withdrawable,
          });
          setData(fallback);
        })
        .finally(() => setLoading(false));
    }
  }, [isOpen, username, data, believersCount, products, artifacts, hourlyVideoRate, hourlyAudioRate, liquidBalance, withdrawable]);

  // Recalculate when interactive slider moves
  const currentCalculation = useMemo(() => {
    if (!data) return null;
    if (simulatedFaith === null) return data;

    return calculateNetWorth({
      username,
      believersCount: data.faith.believersCount,
      subscribersCount: data.faith.subscribersCount,
      rawProducts: data.artworks.map((a) => ({
        id: a.id,
        name: a.name,
        description: a.description,
        price: a.basePriceInr,
        type: a.type,
        thumbnail: a.thumbnail,
      })),
      hourlyVideoRate,
      hourlyAudioRate,
      liquidBalanceInr: data.liquidTreasuryInr,
      withdrawableInr: 0,
      simulatedFaithBelievers: simulatedFaith,
    });
  }, [data, simulatedFaith, username, hourlyVideoRate, hourlyAudioRate]);

  if (!isOpen) return null;

  const currentCurrencyMeta = SUPPORTED_CURRENCIES[selectedCurrency] || SUPPORTED_CURRENCIES.USD;
  const currencyRate = currentCurrencyMeta.rateAgainstInr;

  const toSelectedCurrency = (inrAmount: number) => {
    return inrAmount / currencyRate;
  };

  const formatSelected = (inrAmount: number) => {
    return formatCurrencyValue(toSelectedCurrency(inrAmount), selectedCurrency);
  };

  const handleCopyLink = () => {
    if (typeof window !== 'undefined') {
      const url = `${window.location.origin}/${username}?tab=networth`;
      navigator.clipboard.writeText(url).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }
  };

  const handleShareX = () => {
    if (!currentCalculation) return;
    const networthStr = currentCalculation.formattedNetWorth[selectedCurrency];
    const text = `The sovereign wealth of @${username} on @supertime is valued at ${networthStr} (${currentCalculation.faith.believersCount} Believers · ${currentCalculation.faith.faithMultiplier}x Faith Multiplier).\n\nArtworks are valued in living time, not state fiat.\n\nVerify on the Time Ledger:`;
    const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(`https://supertime.wtf/${username}`)}`;
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
  };

  const faithMetrics = currentCalculation?.faith;
  const artworks = currentCalculation?.artworks || [];

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[650] flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/70 backdrop-blur-md"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ scale: 0.94, opacity: 0, y: 15 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.94, opacity: 0, y: 15 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="relative w-full max-w-2xl bg-white dark:bg-[#121214] border border-gray-200 dark:border-white/10 rounded-3xl shadow-2xl overflow-hidden my-auto z-10 flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-white/10 bg-gray-50/70 dark:bg-white/[0.02]">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center font-bold">
                <Coins className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-gray-900 dark:text-foreground">
                    @{username}&apos;s Net Worth
                  </h2>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold border border-emerald-500/20">
                    Live Ledger
                  </span>
                </div>
                <p className="text-xs text-gray-500 dark:text-muted">
                  Wealth dynamically linked to Artwork Market Value & Faith Level
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full border border-gray-200 dark:border-white/10 flex items-center justify-center text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Currency Switcher Bar */}
          <div className="px-6 py-2.5 bg-gray-100/60 dark:bg-black/30 border-b border-gray-100 dark:border-white/5 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mr-1 shrink-0 flex items-center gap-1">
              <DollarSign className="w-3 h-3" /> Currency:
            </span>
            {(Object.keys(SUPPORTED_CURRENCIES) as CurrencyCode[]).map((code) => {
              const meta = SUPPORTED_CURRENCIES[code];
              const isSelected = selectedCurrency === code;
              return (
                <button
                  key={code}
                  onClick={() => {
                    setSelectedCurrency(code);
                    setGlobalCurrency(code);
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 transition-all cursor-pointer flex items-center gap-1 ${
                    isSelected
                      ? 'bg-gray-900 text-white dark:bg-white dark:text-black shadow-xs scale-105'
                      : 'bg-white dark:bg-white/5 text-gray-600 dark:text-gray-400 border border-gray-200/80 dark:border-white/10 hover:border-gray-400'
                  }`}
                >
                  <span className="opacity-70">{meta.symbol}</span>
                  <span>{code}</span>
                </button>
              );
            })}
          </div>

          {/* Modal Scrollable Content */}
          <div className="p-6 overflow-y-auto space-y-6 flex-1">
            {/* Main Valuation Card */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-amber-500/10 via-amber-500/[0.03] to-transparent border border-amber-500/20 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1.5 mb-1">
                    <Sparkles className="w-3.5 h-3.5" /> Total Creative Net Worth
                  </span>
                  <div className="text-3xl sm:text-4xl font-extrabold tracking-tight text-gray-900 dark:text-white flex items-baseline gap-2">
                    <span>
                      {currentCalculation
                        ? formatSelected(currentCalculation.totalNetWorthInr)
                        : 'Calculating...'}
                    </span>
                    <span className="text-xs font-normal text-gray-400 uppercase">
                      {selectedCurrency}
                    </span>
                  </div>

                  {/* Equivalent values in other currencies */}
                  {currentCalculation && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-2 font-mono">
                      ≈ {formatCurrencyValue(currentCalculation.convertedNetWorth.INR, 'INR')} ·{' '}
                      {formatCurrencyValue(currentCalculation.convertedNetWorth.USD, 'USD')} ·{' '}
                      {formatCurrencyValue(currentCalculation.convertedNetWorth.BTC, 'BTC')} ·{' '}
                      {formatCurrencyValue(currentCalculation.convertedNetWorth.TIME, 'TIME')}
                    </p>
                  )}
                </div>

                {/* Faith Multiplier Pill */}
                {faithMetrics && (
                  <div className="bg-white/80 dark:bg-white/10 backdrop-blur-sm border border-amber-500/30 rounded-2xl p-3.5 shrink-0 text-center sm:text-right shadow-sm">
                    <span className="text-[10px] uppercase font-bold text-gray-400 block tracking-wider">
                      Faith Multiplier
                    </span>
                    <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
                      {faithMetrics.faithMultiplier}x
                    </div>
                    <span className="text-[11px] font-semibold text-gray-700 dark:text-gray-300">
                      {faithMetrics.badge}
                    </span>
                  </div>
                )}
              </div>

              {/* Appreciation Status */}
              <div className="mt-4 pt-4 border-t border-amber-500/10 flex flex-wrap items-center justify-between text-xs gap-2">
                <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                  <TrendingUp className="w-4 h-4" />
                  <span>
                    +{currentCalculation?.averageArtworkAppreciation || 45}% Creative Value Surge
                  </span>
                </div>
                <div className="text-gray-500 text-[11px]">
                  Governed by {faithMetrics?.believersCount || 0} Believers on Base/Ethereum
                </div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-gray-100 dark:border-white/10 gap-2">
              <button
                onClick={() => setActiveTab('overview')}
                className={`pb-2.5 text-xs font-semibold transition-colors flex items-center gap-1.5 border-b-2 cursor-pointer ${
                  activeTab === 'overview'
                    ? 'border-gray-900 text-gray-900 dark:border-white dark:text-white'
                    : 'border-transparent text-gray-400 hover:text-gray-600 dark:hover:text-gray-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> Breakdown
              </button>
              <button
                onClick={() => setActiveTab('artworks')}
                className={`pb-2.5 text-xs font-semibold transition-colors flex items-center gap-1.5 border-b-2 cursor-pointer ${
                  activeTab === 'artworks'
                    ? 'border-gray-900 text-gray-900 dark:border-white dark:text-white'
                    : 'border-transparent text-gray-400 hover:text-gray-600 dark:hover:text-gray-200'
                }`}
              >
                <Package className="w-3.5 h-3.5" /> Artworks Market Value ({artworks.length})
              </button>
              <button
                onClick={() => setActiveTab('faith')}
                className={`pb-2.5 text-xs font-semibold transition-colors flex items-center gap-1.5 border-b-2 cursor-pointer ${
                  activeTab === 'faith'
                    ? 'border-gray-900 text-gray-900 dark:border-white dark:text-white'
                    : 'border-transparent text-gray-400 hover:text-gray-600 dark:hover:text-gray-200'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" /> Faith Engine Simulator
              </button>
              <button
                onClick={() => setActiveTab('thesis')}
                className={`pb-2.5 text-xs font-semibold transition-colors flex items-center gap-1.5 border-b-2 cursor-pointer ${
                  activeTab === 'thesis'
                    ? 'border-gray-900 text-gray-900 dark:border-white dark:text-white'
                    : 'border-transparent text-gray-400 hover:text-gray-600 dark:hover:text-gray-200'
                }`}
              >
                <Info className="w-3.5 h-3.5" /> Valuation Thesis
              </button>
            </div>

            {/* TAB CONTENT: OVERVIEW BREAKDOWN */}
            {activeTab === 'overview' && currentCalculation && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Artworks Equity */}
                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs font-medium text-gray-500 mb-1">
                        <span className="flex items-center gap-1.5">
                          <Package className="w-4 h-4 text-purple-500" /> Artworks Present Value
                        </span>
                        <span className="font-mono text-purple-600 dark:text-purple-400 font-bold">
                          {artworks.length} Works
                        </span>
                      </div>
                      <div className="text-xl font-bold text-gray-900 dark:text-white mt-1">
                        {formatSelected(currentCalculation.totalArtworksPresentValueInr)}
                      </div>
                      <p className="text-[11px] text-gray-400 mt-1">
                        Listed craft multiplied by present market demand & faith.
                      </p>
                    </div>
                  </div>

                  {/* Faith Conviction Capital */}
                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs font-medium text-gray-500 mb-1">
                        <span className="flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-amber-500" /> Faith Capitalization
                        </span>
                        <span className="font-mono text-amber-600 dark:text-amber-400 font-bold">
                          {faithMetrics?.believersCount} Believers
                        </span>
                      </div>
                      <div className="text-xl font-bold text-gray-900 dark:text-white mt-1">
                        {formatSelected(currentCalculation.faithCapitalizationInr)}
                      </div>
                      <p className="text-[11px] text-gray-400 mt-1">
                        Collective belief reserve backed by patron network.
                      </p>
                    </div>
                  </div>

                  {/* Accumulated Presence & Time Assets */}
                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs font-medium text-gray-500 mb-1">
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-blue-500" /> Time Ledger Equity
                        </span>
                        <span className="font-mono text-blue-600 dark:text-blue-400 font-bold">
                          1:1 + Live
                        </span>
                      </div>
                      <div className="text-xl font-bold text-gray-900 dark:text-white mt-1">
                        {formatSelected(currentCalculation.accumulatedPresenceInr)}
                      </div>
                      <p className="text-[11px] text-gray-400 mt-1">
                        Accumulated hours mastering craft and delivering presence.
                      </p>
                    </div>
                  </div>

                  {/* Liquid Treasury & Balances — owner-only, see /api/user/networth */}
                  {isOwner && (
                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs font-medium text-gray-500 mb-1">
                        <span className="flex items-center gap-1.5">
                          <Coins className="w-4 h-4 text-emerald-500" /> Liquid Vault & Earnings
                        </span>
                        <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                          Settled
                        </span>
                      </div>
                      <div className="text-xl font-bold text-gray-900 dark:text-white mt-1">
                        {formatSelected(currentCalculation.liquidTreasuryInr)}
                      </div>
                      <p className="text-[11px] text-gray-400 mt-1">
                        Available protocol credits and withdrawable balance.
                      </p>
                    </div>
                  </div>
                  )}
                </div>

                {/* Quick Callout to Faith Linkage */}
                <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/15 flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0 mt-0.5">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-gray-900 dark:text-white">
                      Direct Market Linkage
                    </h4>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">
                      Every time a believer backs @{username}, their Faith Multiplier climbs.
                      This immediately elevates the present market valuation of all their cataloged
                      artworks, recordings, and digital assets.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT: ARTWORKS MARKET VALUE */}
            {activeTab === 'artworks' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-gray-500">
                  <span>
                    Evaluating {artworks.length} creations at{' '}
                    <strong className="text-amber-500">{faithMetrics?.faithMultiplier}x</strong>{' '}
                    Faith Index
                  </span>
                  <span>Denominated in {selectedCurrency}</span>
                </div>

                <div className="space-y-2.5 max-h-[350px] overflow-y-auto pr-1">
                  {artworks.map((art) => (
                    <div
                      key={art.id}
                      className="p-3.5 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5 hover:border-gray-300 dark:hover:border-white/20 transition-all flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {art.thumbnail ? (
                          <div className="w-12 h-12 rounded-xl overflow-hidden border border-gray-200 dark:border-white/10 shrink-0">
                            <img
                              src={art.thumbnail}
                              alt={art.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center shrink-0">
                            <Package className="w-6 h-6" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                              {art.name}
                            </h4>
                            <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 shrink-0">
                              {art.rarity}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-gray-400 mt-0.5">
                            <span>Base: {formatSelected(art.basePriceInr)}</span>
                            <span>·</span>
                            <span className="font-mono text-amber-500">
                              {art.marketMultiplier}x Mult
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-sm font-extrabold text-gray-900 dark:text-white">
                          {formatSelected(art.presentMarketValueInr)}
                        </div>
                        <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center justify-end gap-0.5">
                          <ArrowUpRight className="w-3 h-3" />
                          +{art.appreciationPercent}%
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-3 bg-gray-100 dark:bg-white/5 rounded-xl flex items-center justify-between text-xs">
                  <span className="font-medium text-gray-500">Total Artworks Portfolio</span>
                  <span className="font-bold text-gray-900 dark:text-white">
                    {formatSelected(currentCalculation?.totalArtworksPresentValueInr || 0)}
                  </span>
                </div>
              </div>
            )}

            {/* TAB CONTENT: FAITH ENGINE SIMULATOR */}
            {activeTab === 'faith' && faithMetrics && (
              <div className="space-y-5">
                <div className="p-5 rounded-2xl bg-gradient-to-r from-purple-500/10 to-amber-500/10 border border-purple-500/20">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <span className="text-xs uppercase font-bold text-gray-400 tracking-wider">
                        Current Faith Standing
                      </span>
                      <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                        <span>Level {faithMetrics.level}: {faithMetrics.title}</span>
                      </h3>
                    </div>
                    <div className="px-3 py-1 rounded-full bg-white dark:bg-black/50 border border-purple-500/30 text-xs font-bold text-purple-600 dark:text-purple-400 font-mono">
                      {faithMetrics.believersCount} Believers
                    </div>
                  </div>

                  {/* Progress bar to next tier */}
                  <div className="w-full bg-gray-200 dark:bg-white/10 h-2 rounded-full overflow-hidden mb-2">
                    <div
                      className="bg-gradient-to-r from-amber-500 to-purple-500 h-full transition-all duration-300"
                      style={{ width: `${faithMetrics.progressToNextTier}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-gray-400">
                    <span>Current: {faithMetrics.badge}</span>
                    <span>
                      {faithMetrics.nextTierMinBelievers
                        ? `${faithMetrics.nextTierMinBelievers} needed for next level`
                        : 'Max Sovereign Tier reached'}
                    </span>
                  </div>
                </div>

                {/* Interactive Slider */}
                <div className="p-5 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                        <Sliders className="w-3.5 h-3.5 text-amber-500" /> Simulate Faith & Believer Growth
                      </h4>
                      <p className="text-xs text-gray-400 mt-0.5">
                        Test how acquiring more believers scales artwork market values and total wealth.
                      </p>
                    </div>

                    {simulatedFaith !== null && (
                      <button
                        onClick={() => setSimulatedFaith(null)}
                        className="text-xs text-amber-500 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Reset
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-gray-500">Believer Count</span>
                      <span className="font-mono text-amber-600 dark:text-amber-400">
                        {simulatedFaith !== null ? simulatedFaith : faithMetrics.believersCount} Believers
                        {simulatedFaith !== null && ' (Simulated)'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="300"
                      step="1"
                      value={simulatedFaith !== null ? simulatedFaith : faithMetrics.believersCount}
                      onChange={(e) => setSimulatedFaith(parseInt(e.target.value, 10))}
                      className="w-full accent-amber-500 h-2 bg-gray-200 dark:bg-white/10 rounded-lg cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-gray-400 font-mono">
                      <span>0 (Genesis)</span>
                      <span>50 (Sovereign)</span>
                      <span>150 (Transcendent)</span>
                      <span>300+</span>
                    </div>
                  </div>

                  {simulatedFaith !== null && currentCalculation && (
                    <motion.div
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs flex items-center justify-between"
                    >
                      <div>
                        <span className="text-gray-400 text-[10px] block">Projected Net Worth</span>
                        <span className="font-bold text-gray-900 dark:text-white text-sm">
                          {formatSelected(currentCalculation.totalNetWorthInr)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-gray-400 text-[10px] block">New Multiplier</span>
                        <span className="font-bold text-amber-500 text-sm">
                          {currentCalculation.faith.faithMultiplier}x
                        </span>
                      </div>
                    </motion.div>
                  )}
                </div>
              </div>
            )}

            {/* TAB CONTENT: VALUATION THESIS */}
            {activeTab === 'thesis' && (
              <div className="space-y-4 text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5 space-y-2">
                  <h4 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-amber-500" /> The Time Ledger Thesis
                  </h4>
                  <p>
                    Traditional financial systems measure net worth strictly by inflationary fiat or corporate equity.
                    Supertime operates under a radically different premise:
                  </p>
                  <blockquote className="border-l-2 border-amber-500 pl-3 py-1 italic text-gray-500 dark:text-gray-400 font-serif">
                    &ldquo;Time is the only asset humans create from nothing. Every masterpiece, invention, and story is condensed time. An asset attracts belief. Belief attracts capital.&rdquo;
                  </blockquote>
                </div>

                <div className="space-y-2">
                  <h5 className="font-bold text-gray-900 dark:text-white">The Valuation Formula:</h5>
                  <div className="p-3 rounded-xl bg-black/5 dark:bg-white/5 font-mono text-[11px] space-y-1">
                    <div>Net Worth = Σ(Artwork Market Value) + Faith Reserve + Liquid Vault</div>
                    <div className="text-gray-400">Where: Artwork Market Value = Listed Price × Faith Multiplier × Rarity Factor</div>
                    <div className="text-gray-400">Faith Multiplier = 1.0 + log(1 + Believers) × α + Patrons × β</div>
                  </div>
                </div>

                <p>
                  Because believers cannot own another human being, they invest in conviction.
                  As an artist&apos;s faith circle expands, their historical and future creative assets
                  appreciate automatically across every sovereign currency.
                </p>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="px-6 py-4 bg-gray-50/70 dark:bg-white/[0.02] border-t border-gray-100 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-gray-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>Cryptographically indexed by ST Protocol</span>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={handleCopyLink}
                className="flex-1 sm:flex-initial px-4 py-2 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-semibold hover:border-gray-900 dark:hover:border-white transition-all flex items-center justify-center gap-1.5 cursor-pointer text-gray-800 dark:text-gray-200"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Share Valuation'}</span>
              </button>

              <button
                onClick={handleShareX}
                className="flex-1 sm:flex-initial px-4 py-2 rounded-xl bg-black text-white dark:bg-white dark:text-black text-xs font-bold hover:opacity-90 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Broadcast on 𝕏</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
