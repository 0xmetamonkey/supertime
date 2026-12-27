'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Home,
  Zap,
  MessageSquare,
  LayoutDashboard,
  ExternalLink,
  Check,
  X,
  ChevronDown,
  Sparkles,
  Smartphone,
  Layers,
  Radio,
  ShieldCheck,
  Video,
  Wallet,
  Settings,
  Calendar,
  Compass,
} from 'lucide-react';

type ScreenCategory = 'all' | 'public' | 'webrtc' | 'creator' | 'redirects' | 'internal';

interface ScreenItem {
  id: string;
  name: string;
  route: string;
  category: 'public' | 'webrtc' | 'creator' | 'redirects' | 'internal';
  categoryLabel: string;
  description: string;
  components: string[];
  isRedundant?: boolean;
  file: string;
  testable: boolean;
}

const SCREENS: ScreenItem[] = [
  {
    id: 'home',
    name: 'Home / Landing Page',
    route: '/',
    category: 'public',
    categoryLabel: 'PUBLIC',
    description: 'Webcam selfie preview, username claim bar (supertime.wtf/you), presence counter, and featured creator feed.',
    components: ['LandingPageClient', 'Header', 'Footer'],
    file: 'app/page.tsx',
    testable: true,
  },
  {
    id: 'creator',
    name: 'Creator Storefront',
    route: '/0xmetamonkey',
    category: 'public',
    categoryLabel: 'PUBLIC STOREFRONT',
    description: 'Dynamic profile with live broadcast player, 1:1 paid booking card, Feast feed, and digital product checkout.',
    components: ['CreatorClient', 'BroadcastViewer', 'Razorpay Checkout'],
    file: 'app/[username]/page.tsx',
    testable: true,
  },
  {
    id: 'supertalks',
    name: '⚡ Supertalks',
    route: '/supertalks',
    category: 'webrtc',
    categoryLabel: 'LIVE VIDEO',
    description: '30-second spontaneous 1-on-1 video conversations with instant live matching queue.',
    components: ['SupertalksClient', 'Agora RTC', 'P2P Matcher'],
    file: 'app/supertalks/page.tsx',
    testable: true,
  },
  {
    id: 'talktime',
    name: 'TalkTime Collab Room',
    route: '/talktime/demo-room',
    category: 'webrtc',
    categoryLabel: 'COLLABORATIVE ROOM',
    description: 'Instant 2-click split room: Agora video on the left + SharedOmniPad (Ably real-time text & media canvas) on the right.',
    components: ['TalkTimeClient', 'SharedOmniPad', 'Ably Realtime'],
    file: 'app/talktime/[roomId]/page.tsx',
    testable: true,
  },
  {
    id: 'live',
    name: 'Live 1:1 & Broadcast Stage',
    route: '/live/demo-stage',
    category: 'webrtc',
    categoryLabel: 'LIVE STAGE',
    description: 'Paid booking call stage with screen share, tipping, PiP window, and MediaRecorder auto-upload to vault.',
    components: ['CallRoomClient', 'CallStage', 'ScreenShare'],
    file: 'app/live/[roomId]/page.tsx',
    testable: true,
  },
  {
    id: 'dashboard',
    name: 'Creator Backstage Hub',
    route: '/dashboard',
    category: 'creator',
    categoryLabel: 'AUTHENTICATED HUB',
    description: 'Central hub with 5 tabs: Overview (metrics & quick studio link), Bookings, Wallet, Settings, and Inbox.',
    components: ['OverviewTab', 'WalletTab', 'BookingsTab', 'MessagesPanel'],
    file: 'app/dashboard/page.tsx',
    testable: true,
  },
  {
    id: 'studio',
    name: 'Studio Mission Control',
    route: '/studio',
    category: 'creator',
    categoryLabel: 'BROADCAST COCKPIT',
    description: 'Sole broadcast state controller. BroadcastHost stream, call availability switch, OmniPad, and Highlights Vault.',
    components: ['StudioClient', 'BroadcastHost', 'OmniPad'],
    file: 'app/studio/page.tsx',
    testable: true,
  },
  {
    id: 'pricing',
    name: 'Pricing & Passes',
    route: '/pricing',
    category: 'public',
    categoryLabel: 'PUBLIC',
    description: 'Platform pricing tiers, believer pass purchases, and geo-detected INR/USD rates. (Currently missing from nav!)',
    components: ['PricingClient', 'GeoIP Detector'],
    file: 'app/pricing/page.tsx',
    testable: true,
  },
  {
    id: 'protocol',
    name: 'Supertime Protocol',
    route: '/protocol',
    category: 'public',
    categoryLabel: 'WEB3 PROTOCOL',
    description: 'Sovereign time ledger & tokenized reputation: ST-ID identities, EVM/Solana wallets, and treasury tracking. (Currently missing from nav!)',
    components: ['ProtocolClient', 'Viem', 'ST-ID Resolver'],
    file: 'app/protocol/page.tsx',
    testable: true,
  },
  {
    id: 'about',
    name: 'About Supertime',
    route: '/about',
    category: 'public',
    categoryLabel: 'PUBLIC',
    description: 'Platform manifesto, mission statement, and core philosophy.',
    components: ['About Page'],
    file: 'app/about/page.tsx',
    testable: true,
  },
  {
    id: 'roadmap',
    name: 'Public Roadmap',
    route: '/roadmap',
    category: 'public',
    categoryLabel: 'PUBLIC',
    description: 'Phased development milestones from V1 launch to tokenized DAO governance.',
    components: ['Roadmap Timeline'],
    file: 'app/roadmap/page.tsx',
    testable: true,
  },
  {
    id: 'terms',
    name: 'Terms of Service (+ Secret DAO)',
    route: '/terms',
    category: 'public',
    categoryLabel: 'LEGAL / EASTER EGG',
    description: 'Standard terms of service, with a secret pirate DAO modal unlocked by clicking Terms 4 times.',
    components: ['Terms Content', 'Secret DAO Modal'],
    file: 'app/terms/page.tsx',
    testable: true,
  },
  {
    id: 'privacy',
    name: 'Privacy Policy',
    route: '/privacy',
    category: 'public',
    categoryLabel: 'LEGAL',
    description: 'Data usage, video recording consent, and security policy.',
    components: ['Privacy Content'],
    file: 'app/privacy/page.tsx',
    testable: true,
  },
  {
    id: 'setup',
    name: 'Creator Onboarding Flow',
    route: '/setup',
    category: 'creator',
    categoryLabel: 'ONBOARDING',
    description: 'Post-signup wizard to claim handle, select role (Creator vs Believer), and set initial call rates.',
    components: ['Setup Wizard'],
    file: 'app/setup/page.tsx',
    testable: true,
  },
  {
    id: 'fundraise',
    name: 'Creator Crowdfunding',
    route: '/fundraise/0xmetamonkey',
    category: 'public',
    categoryLabel: 'CAMPAIGN',
    description: 'Crowdfunding campaign page with goal progress bar, donor leaderboard, and creator pitch video.',
    components: ['FundraiserClient', 'Payment Razorpay'],
    file: 'app/fundraise/[username]/page.tsx',
    testable: true,
  },
  // Redundancies
  {
    id: 'roulette',
    name: 'Roulette (Legacy)',
    route: '/roulette',
    category: 'redirects',
    categoryLabel: 'REDUNDANT ALIAS',
    description: 'Legacy speed networking link that immediately redirects to /supertalks.',
    components: ['Redirect /supertalks'],
    file: 'app/roulette/page.tsx',
    isRedundant: true,
    testable: true,
  },
  {
    id: 'hourglass',
    name: 'Hourglass (Legacy)',
    route: '/hourglass',
    category: 'redirects',
    categoryLabel: 'REDUNDANT ALIAS',
    description: 'Legacy link that immediately redirects to /supertalks.',
    components: ['Redirect /supertalks'],
    file: 'app/hourglass/page.tsx',
    isRedundant: true,
    testable: true,
  },
  {
    id: 'explore',
    name: 'Explore (Legacy)',
    route: '/explore',
    category: 'redirects',
    categoryLabel: 'REDUNDANT ALIAS',
    description: 'Dead directory route that immediately redirects to /.',
    components: ['Redirect /'],
    file: 'app/explore/page.tsx',
    isRedundant: true,
    testable: true,
  },
  {
    id: 'wallet',
    name: 'Wallet (Legacy Direct Route)',
    route: '/wallet',
    category: 'redirects',
    categoryLabel: 'REDUNDANT ALIAS',
    description: 'Standalone route that immediately redirects to /dashboard?tab=wallet.',
    components: ['Redirect /dashboard?tab=wallet'],
    file: 'app/wallet/page.tsx',
    isRedundant: true,
    testable: true,
  },
  {
    id: 'chat',
    name: 'Chat (Legacy Direct Route)',
    route: '/chat',
    category: 'redirects',
    categoryLabel: 'REDUNDANT ALIAS',
    description: 'Standalone route that immediately redirects to /dashboard?tab=inbox.',
    components: ['Redirect /dashboard?tab=inbox'],
    file: 'app/chat/page.tsx',
    isRedundant: true,
    testable: true,
  },
  // Internal
  {
    id: 'admin',
    name: 'Admin Dashboard',
    route: '/admin',
    category: 'internal',
    categoryLabel: 'INTERNAL ADMIN',
    description: 'Supertime owner console for user inspection, system metrics, and broadcast announcements.',
    components: ['AdminClient', 'UsersTab', 'MarketingTab'],
    file: 'app/admin/page.tsx',
    testable: true,
  },
  {
    id: 'history',
    name: 'Landing Design History',
    route: '/history',
    category: 'internal',
    categoryLabel: 'DEV ARCHIVE',
    description: 'Visual sandbox displaying historical landing page versions (v1 minimalist, v2 energy exchange, v3).',
    components: ['History Version Switcher'],
    file: 'app/history/page.tsx',
    testable: true,
  },
  {
    id: 'sentry',
    name: 'Sentry Test Page',
    route: '/sentry-example-page',
    category: 'internal',
    categoryLabel: 'DEBUG',
    description: 'Internal verification route for Sentry error capturing and performance tracing.',
    components: ['Sentry Client'],
    file: 'app/sentry-example-page/page.tsx',
    testable: true,
  },
];

export default function DemoPage() {
  const [activeTab, setActiveTab] = useState<'screens' | 'mobilenav' | 'components' | 'toolkit'>('screens');
  const [screenFilter, setScreenFilter] = useState<ScreenCategory>('all');

  // MobileNav state
  const [navMode, setNavMode] = useState<'current' | 'proposed'>('proposed');
  const [simulatedTab, setSimulatedTab] = useState<'home' | 'supertalks' | 'inbox' | 'backstage' | 'studio'>('supertalks');

  // Component Demo state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeviceMenuOpen, setIsDeviceMenuOpen] = useState(false);
  const [selectedDevice, setSelectedDevice] = useState('FaceTime HD Camera (Built-in)');
  const [isAcceptingCalls, setIsAcceptingCalls] = useState(true);

  // UI Toolkit Demos State (Sonner, Vaul, cmdk, NumberFlow, ShitUI)
  const [toasts, setToasts] = useState<Array<{ id: string; title: string; desc: string; type: 'tip' | 'call' | 'system' }>>([]);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isCmdkOpen, setIsCmdkOpen] = useState(false);
  const [cmdkSearch, setCmdkSearch] = useState('');
  const [balanceCounter, setBalanceCounter] = useState(48250);
  const [onlineCounter, setOnlineCounter] = useState(1420);

  const addToast = (type: 'tip' | 'call' | 'system') => {
    const id = Math.random().toString(36).substring(7);
    let title = '';
    let desc = '';
    if (type === 'tip') {
      title = '₹250 Tip Received!';
      desc = 'From 0xmetamonkey for your TalkTime podcast.';
    } else if (type === 'call') {
      title = '📞 Incoming Supercall Ring';
      desc = 'Fan requesting 30m paid session (₹100/30m).';
    } else {
      title = '📹 Hardware Switched';
      desc = 'Active video switched to Sony Alpha A7 IV.';
    }
    setToasts((prev) => [...prev, { id, title, desc, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const filteredScreens = SCREENS.filter((s) => screenFilter === 'all' || s.category === screenFilter);

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-[#F3F4F6] p-4 md:p-8 font-sans antialiased">
      <div className="max-w-6xl mx-auto space-y-8">
        
        {/* Top Notification Banner */}
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-sm">
              ✓
            </div>
            <div>
              <p className="text-xs font-bold text-white">Live Search Engine Sitemap Ready</p>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                Dynamic sitemap with all public pages &amp; claimed profiles is running live at{' '}
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-400 underline font-mono hover:text-emerald-300 inline-flex items-center gap-1"
                >
                  /sitemap.xml <ExternalLink className="w-3 h-3" />
                </a>
              </p>
            </div>
          </div>
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 bg-emerald-500 text-black text-xs font-bold rounded-lg hover:bg-emerald-400 transition-colors shadow-sm self-stretch sm:self-auto text-center"
          >
            View Live XML
          </a>
        </div>

        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-black">⚡ supertime</span>
              <span className="text-[10px] font-mono uppercase bg-white/10 text-neutral-300 border border-white/15 px-2 py-0.5 rounded-full font-semibold">
                Visual Showcase
              </span>
            </div>
            <p className="text-xs text-neutral-400 mt-1">
              Explore all 26 built screens, test the MobileNav comparison live, and preview the Base UI component library.
            </p>
          </div>

          {/* Navigation Pill Bar */}
          <div className="flex bg-neutral-900 border border-white/10 p-1 rounded-xl self-start md:self-auto">
            <button
              onClick={() => setActiveTab('screens')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                activeTab === 'screens'
                  ? 'bg-white text-black shadow-md'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              🗺️ All Screens ({SCREENS.length})
            </button>
            <button
              onClick={() => setActiveTab('mobilenav')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                activeTab === 'mobilenav'
                  ? 'bg-white text-black shadow-md'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              📱 MobileNav Demo
            </button>
            <button
              onClick={() => setActiveTab('components')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                activeTab === 'components'
                  ? 'bg-white text-black shadow-md'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              🧩 Component Setup
            </button>
            <button
              onClick={() => setActiveTab('toolkit')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                activeTab === 'toolkit'
                  ? 'bg-white text-black shadow-md'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              🎨 UI Toolkit (5)
            </button>
          </div>
        </header>

        {/* ============================================================== */}
        {/* TAB 1: ALL SCREENS DIRECTORY                                  */}
        {/* ============================================================== */}
        {activeTab === 'screens' && (
          <section className="space-y-6">
            
            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-neutral-900/60 border border-white/10 p-3 rounded-2xl">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-neutral-500 font-mono uppercase text-[10px] mr-1">Filter:</span>
                <button
                  onClick={() => setScreenFilter('all')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                    screenFilter === 'all'
                      ? 'bg-white/20 text-white'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  All ({SCREENS.length})
                </button>
                <button
                  onClick={() => setScreenFilter('public')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                    screenFilter === 'public'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Public Pages
                </button>
                <button
                  onClick={() => setScreenFilter('webrtc')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                    screenFilter === 'webrtc'
                      ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  ⚡ Real-Time Rooms
                </button>
                <button
                  onClick={() => setScreenFilter('creator')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                    screenFilter === 'creator'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Creator Backstage
                </button>
                <button
                  onClick={() => setScreenFilter('redirects')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                    screenFilter === 'redirects'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  🔀 Redundancies
                </button>
                <button
                  onClick={() => setScreenFilter('internal')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                    screenFilter === 'internal'
                      ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  Internal / Dev
                </button>
              </div>

              <div className="text-[11px] font-mono text-neutral-400">
                Click <span className="text-white font-bold">&quot;Open Screen ↗&quot;</span> to view on localhost:3000
              </div>
            </div>

            {/* Grid of Screen Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredScreens.map((screen) => (
                <div
                  key={screen.id}
                  className={`bg-neutral-900/60 border rounded-2xl p-5 flex flex-col justify-between transition-all hover:bg-neutral-900 ${
                    screen.isRedundant
                      ? 'border-rose-500/30 hover:border-rose-500/60'
                      : screen.category === 'webrtc'
                      ? 'border-purple-500/40 hover:border-purple-400'
                      : 'border-white/10 hover:border-white/30'
                  }`}
                >
                  <div>
                    {/* Header Pill */}
                    <div className="flex items-center justify-between mb-3">
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${
                          screen.category === 'public'
                            ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800'
                            : screen.category === 'webrtc'
                            ? 'bg-purple-950/80 text-purple-400 border border-purple-800'
                            : screen.category === 'creator'
                            ? 'bg-amber-950/80 text-amber-400 border border-amber-800'
                            : screen.category === 'redirects'
                            ? 'bg-rose-950/80 text-rose-400 border border-rose-800'
                            : 'bg-neutral-800 text-neutral-300 border border-neutral-700'
                        }`}
                      >
                        {screen.categoryLabel}
                      </span>
                      <span className="text-xs font-mono text-neutral-400">{screen.route}</span>
                    </div>

                    <h3 className="text-base font-bold text-white">{screen.name}</h3>
                    <p className="text-xs text-neutral-400 mt-2 leading-relaxed">
                      {screen.description}
                    </p>

                    {/* Component Tags */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {screen.components.map((comp) => (
                        <span
                          key={comp}
                          className="text-[10px] bg-white/5 border border-white/10 px-2 py-0.5 rounded text-neutral-300"
                        >
                          {comp}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Card Bottom / Action */}
                  <div className="mt-5 pt-3 border-t border-white/5 flex items-center justify-between text-xs">
                    <span className="text-[10px] font-mono text-neutral-500 truncate mr-2">
                      {screen.file}
                    </span>
                    <a
                      href={screen.route}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-white hover:text-emerald-400 flex items-center gap-1 transition-colors shrink-0"
                    >
                      Open ↗
                    </a>
                  </div>
                </div>
              ))}
            </div>

          </section>
        )}

        {/* ============================================================== */}
        {/* TAB 2: MOBILENAV INTERACTIVE DEMO                             */}
        {/* ============================================================== */}
        {activeTab === 'mobilenav' && (
          <section className="bg-neutral-900/60 border border-white/10 rounded-3xl p-6 md:p-8">
            <div className="flex flex-col lg:flex-row items-center justify-center gap-10">

              {/* Phone Simulator */}
              <div className="w-[330px] h-[640px] bg-[#0E0F12] border-4 border-neutral-700 rounded-[44px] shadow-2xl relative flex flex-col justify-between overflow-hidden shrink-0">
                
                {/* Notch / Status Bar */}
                <div className="pt-3 px-6 flex justify-between items-center text-[10px] font-mono text-neutral-400 select-none z-20">
                  <span>9:41</span>
                  <div className="w-20 h-4 bg-neutral-950 rounded-full mx-auto" />
                  <span>100%</span>
                </div>

                {/* Simulated Screen View */}
                <div className="flex-1 p-6 flex flex-col items-center justify-center text-center">
                  <div className="w-14 h-14 rounded-2xl bg-neutral-800/80 border border-white/10 flex items-center justify-center text-2xl mb-3 shadow-inner">
                    {simulatedTab === 'home' && '🏠'}
                    {simulatedTab === 'supertalks' && '⚡'}
                    {simulatedTab === 'inbox' && '💬'}
                    {(simulatedTab === 'backstage' || simulatedTab === 'studio') && '🎛️'}
                  </div>

                  <h4 className="text-lg font-bold text-white">
                    {simulatedTab === 'home' && 'Home Storefront'}
                    {simulatedTab === 'supertalks' && 'Supertalks Live Stage'}
                    {simulatedTab === 'inbox' && 'Direct Messages & Inbox'}
                    {simulatedTab === 'backstage' && 'Creator Backstage'}
                    {simulatedTab === 'studio' && 'Dashboard Overview'}
                  </h4>

                  <p className="text-xs text-neutral-400 mt-2 max-w-[220px] leading-relaxed">
                    {simulatedTab === 'home' && 'Webcam selfie preview, claim bar, and creator roster.'}
                    {simulatedTab === 'supertalks' && '30s spontaneous 1-on-1 video conversations in your browser.'}
                    {simulatedTab === 'inbox' && 'Chat channels and unread message indicators powered by Ably.'}
                    {simulatedTab === 'backstage' && 'Creator earnings (₹), calendar bookings, and settings.'}
                    {simulatedTab === 'studio' && 'Overview stats, wallet ledger, and bookings.'}
                  </p>

                  <div className="mt-4 text-[10px] font-mono px-3 py-1 rounded-full bg-neutral-950 border border-white/10 text-neutral-300">
                    Route:{' '}
                    {simulatedTab === 'home' && '/'}
                    {simulatedTab === 'supertalks' && '/supertalks'}
                    {simulatedTab === 'inbox' && '/dashboard?tab=inbox'}
                    {simulatedTab === 'backstage' && '/dashboard'}
                    {simulatedTab === 'studio' && '/dashboard'}
                  </div>
                </div>

                {/* THE BOTTOM NAV COMPONENT */}
                <div className="bg-neutral-950/90 backdrop-blur-xl border-t border-white/10 px-4 py-2 relative z-30">
                  {navMode === 'current' ? (
                    // Current 3-tab nav
                    <div className="flex items-center justify-around">
                      <button
                        onClick={() => setSimulatedTab('home')}
                        className="flex flex-col items-center flex-1 py-1 transition-all"
                      >
                        <Home className={`w-5 h-5 ${simulatedTab === 'home' ? 'text-white' : 'text-neutral-500'}`} />
                        <span className={`text-[10px] mt-1 ${simulatedTab === 'home' ? 'text-white font-bold' : 'text-neutral-500'}`}>
                          Home
                        </span>
                      </button>

                      <button
                        onClick={() => setSimulatedTab('inbox')}
                        className="flex flex-col items-center flex-1 py-1 transition-all"
                      >
                        <MessageSquare className={`w-5 h-5 ${simulatedTab === 'inbox' ? 'text-white' : 'text-neutral-500'}`} />
                        <span className={`text-[10px] mt-1 ${simulatedTab === 'inbox' ? 'text-white font-bold' : 'text-neutral-500'}`}>
                          Inbox
                        </span>
                      </button>

                      <button
                        onClick={() => setSimulatedTab('studio')}
                        className="flex flex-col items-center flex-1 py-1 transition-all"
                      >
                        <LayoutDashboard className={`w-5 h-5 ${simulatedTab === 'studio' ? 'text-white' : 'text-neutral-500'}`} />
                        <span className={`text-[10px] mt-1 ${simulatedTab === 'studio' ? 'text-white font-bold' : 'text-neutral-500'}`}>
                          Studio
                        </span>
                      </button>
                    </div>
                  ) : (
                    // Proposed 4-tab nav with Supertalks center
                    <div className="flex items-center justify-around">
                      <button
                        onClick={() => setSimulatedTab('home')}
                        className="flex flex-col items-center flex-1 py-1 transition-all"
                      >
                        <Home className={`w-5 h-5 ${simulatedTab === 'home' ? 'text-white' : 'text-neutral-500'}`} />
                        <span className={`text-[10px] mt-1 ${simulatedTab === 'home' ? 'text-white font-bold' : 'text-neutral-500'}`}>
                          Home
                        </span>
                      </button>

                      <button
                        onClick={() => setSimulatedTab('supertalks')}
                        className="flex flex-col items-center flex-1 py-1 transition-all relative"
                      >
                        <div className="relative">
                          <Zap className={`w-5 h-5 ${simulatedTab === 'supertalks' ? 'text-emerald-400 fill-emerald-400' : 'text-neutral-400'}`} />
                          <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                          <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-500" />
                        </div>
                        <span className={`text-[10px] mt-1 ${simulatedTab === 'supertalks' ? 'text-emerald-400 font-bold' : 'text-neutral-400'}`}>
                          Supertalks
                        </span>
                      </button>

                      <button
                        onClick={() => setSimulatedTab('inbox')}
                        className="flex flex-col items-center flex-1 py-1 transition-all"
                      >
                        <MessageSquare className={`w-5 h-5 ${simulatedTab === 'inbox' ? 'text-white' : 'text-neutral-500'}`} />
                        <span className={`text-[10px] mt-1 ${simulatedTab === 'inbox' ? 'text-white font-bold' : 'text-neutral-500'}`}>
                          Inbox
                        </span>
                      </button>

                      <button
                        onClick={() => setSimulatedTab('backstage')}
                        className="flex flex-col items-center flex-1 py-1 transition-all"
                      >
                        <LayoutDashboard className={`w-5 h-5 ${simulatedTab === 'backstage' ? 'text-white' : 'text-neutral-500'}`} />
                        <span className={`text-[10px] mt-1 ${simulatedTab === 'backstage' ? 'text-white font-bold' : 'text-neutral-500'}`}>
                          Backstage
                        </span>
                      </button>
                    </div>
                  )}
                </div>

              </div>

              {/* Controls & Explanation */}
              <div className="flex-1 max-w-lg space-y-6">
                <div>
                  <span className="text-xs font-mono uppercase text-emerald-400 font-semibold tracking-wider">
                    Interactive Navigation Simulator
                  </span>
                  <h2 className="text-2xl font-bold text-white mt-1">
                    Tap the tabs on the phone
                  </h2>
                  <p className="text-xs text-neutral-400 mt-2 leading-relaxed">
                    Compare how the current navigation hides Supertime&apos;s spontaneous video features versus how the proposed layout brings them right to the user&apos;s thumb.
                  </p>
                </div>

                {/* Mode Selector Buttons */}
                <div className="grid grid-cols-2 gap-3 p-1.5 bg-neutral-950 border border-white/10 rounded-2xl">
                  <button
                    onClick={() => {
                      setNavMode('current');
                      setSimulatedTab('home');
                    }}
                    className={`p-3 rounded-xl text-left transition-all ${
                      navMode === 'current'
                        ? 'bg-white/10 border border-white/20 text-white'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Option A: Current</span>
                      <span className="text-[10px] font-mono bg-neutral-800 px-1.5 py-0.5 rounded">3 Tabs</span>
                    </div>
                    <p className="text-[11px] text-neutral-400 mt-1">Home, Inbox, Studio</p>
                  </button>

                  <button
                    onClick={() => {
                      setNavMode('proposed');
                      setSimulatedTab('supertalks');
                    }}
                    className={`p-3 rounded-xl text-left transition-all ${
                      navMode === 'proposed'
                        ? 'bg-emerald-500/10 border border-emerald-500/40 text-white'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-emerald-400">Option B: Proposed</span>
                      <span className="text-[10px] font-mono bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded">
                        4 Tabs
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-300 mt-1">Home, ⚡ Supertalks, Inbox, Backstage</p>
                  </button>
                </div>

                {/* Key Insights */}
                <div className="bg-neutral-950 border border-white/10 rounded-2xl p-4 text-xs space-y-3">
                  <h4 className="font-bold text-white flex items-center gap-2">
                    <span>💡</span> Why Option B is recommended:
                  </h4>
                  <ul className="space-y-2 text-neutral-300 leading-relaxed">
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-400 font-bold">✓</span>
                      <span>
                        <strong>Supertalks is reachable on mobile:</strong> In Option A, mobile visitors have no clue spontaneous speed talks exist unless they stumble upon a link.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-400 font-bold">✓</span>
                      <span>
                        <strong>No &quot;Studio&quot; naming mismatch:</strong> Option A labels the button &quot;Studio&quot; but routes to <code>/dashboard</code> (analytics &amp; wallet). Option B names it <strong>Backstage</strong>.
                      </span>
                    </li>
                  </ul>
                </div>

              </div>

            </div>
          </section>
        )}

        {/* ============================================================== */}
        {/* TAB 3: COMPONENT SETUP (SHADCN + BASE UI)                      */}
        {/* ============================================================== */}
        {activeTab === 'components' && (
          <section className="bg-neutral-900/60 border border-white/10 rounded-3xl p-6 md:p-8 space-y-8">
            <div>
              <span className="text-xs font-mono uppercase text-emerald-400 font-semibold tracking-wider">
                Headless Component Demos
              </span>
              <h2 className="text-2xl font-bold text-white mt-1">
                shadcn/ui + Base UI in Action
              </h2>
              <p className="text-xs text-neutral-400 mt-2 max-w-2xl leading-relaxed">
                Experience how Base UI primitives look when styled with Supertime&apos;s dark Neo-Brutalist theme. Zero closed-box CSS, 100% accessible keyboard navigation, and native React 19 compatibility.
              </p>
            </div>

            {/* 3 Live Interactive Components */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

              {/* Demo 1: Accessible Dialog */}
              <div className="bg-neutral-950 border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                      Base UI Dialog
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">render prop</span>
                  </div>
                  <h4 className="font-bold text-white text-sm">TalkTime Session Modal</h4>
                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                    Replaces 179 lines of manual focus/escape listener logic in <code>AlertDialog.tsx</code> with one declarative component.
                  </p>
                </div>

                <button
                  onClick={() => setIsModalOpen(true)}
                  className="mt-6 w-full py-2.5 bg-white text-black font-bold text-xs rounded-xl hover:bg-neutral-200 transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-95"
                >
                  <span>Open Demo Dialog</span> ⚡
                </button>
              </div>

              {/* Demo 2: Hardware Device Selector */}
              <div className="bg-neutral-950 border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-mono text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                      Base UI Select
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">Floating UI</span>
                  </div>
                  <h4 className="font-bold text-white text-sm">Camera Hardware Selector</h4>
                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                    Accessible dropdown without prop-clashing issues common to Radix&apos;s <code>asChild</code>.
                  </p>
                </div>

                <div className="mt-6 relative">
                  <button
                    onClick={() => setIsDeviceMenuOpen(!isDeviceMenuOpen)}
                    className="w-full py-2.5 px-3 bg-neutral-900 border border-white/15 rounded-xl text-xs text-white flex items-center justify-between hover:border-white/30 transition-all"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Video className="w-3.5 h-3.5 text-neutral-400" /> {selectedDevice}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  </button>

                  {isDeviceMenuOpen && (
                    <div className="absolute bottom-full mb-1 left-0 right-0 bg-neutral-900 border border-white/15 rounded-xl shadow-2xl p-1 z-30 space-y-0.5 text-xs">
                      {[
                        'FaceTime HD Camera (Built-in)',
                        'Sony Alpha A7 IV (USB-C)',
                        'OBS Virtual Camera',
                      ].map((dev) => (
                        <button
                          key={dev}
                          onClick={() => {
                            setSelectedDevice(dev);
                            setIsDeviceMenuOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 text-neutral-200 hover:text-white flex items-center justify-between transition-colors"
                        >
                          <span>{dev}</span>
                          {selectedDevice === dev && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Demo 3: Live Availability Toggle */}
              <div className="bg-neutral-950 border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-mono text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/20">
                      Base UI Switch
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">Tactile State</span>
                  </div>
                  <h4 className="font-bold text-white text-sm">Studio Availability Toggle</h4>
                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                    Smooth tactile switch for creator call availability and broadcast status.
                  </p>
                </div>

                <div className="mt-6 p-3 bg-neutral-900 rounded-xl border border-white/10 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-semibold text-white block">
                      {isAcceptingCalls ? 'Accepting Calls' : 'Do Not Disturb'}
                    </span>
                    <span className={`text-[10px] font-mono ${isAcceptingCalls ? 'text-emerald-400' : 'text-neutral-500'}`}>
                      {isAcceptingCalls ? '₹100 / 30m Active' : 'Calls Paused'}
                    </span>
                  </div>
                  <button
                    onClick={() => setIsAcceptingCalls(!isAcceptingCalls)}
                    className={`w-12 h-6 rounded-full p-0.5 transition-colors relative cursor-pointer ${
                      isAcceptingCalls ? 'bg-emerald-500' : 'bg-neutral-700'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 bg-white rounded-full transition-transform shadow ${
                        isAcceptingCalls ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

            </div>

            {/* Code Comparison Card */}
            <div className="border-t border-white/10 pt-6">
              <h3 className="text-sm font-bold text-white mb-3">
                Radix UI (<code>asChild</code>) vs Base UI (<code>render</code>) in React 19
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                <div className="bg-neutral-950 border border-white/10 rounded-2xl p-4 font-mono text-[11px] leading-relaxed">
                  <div className="text-rose-400 font-bold mb-2 pb-1 border-b border-white/5 flex items-center justify-between">
                    <span>Radix UI (Legacy Pattern)</span>
                    <span className="text-[10px] text-neutral-500 font-normal">Slot Cloning</span>
                  </div>
                  <pre className="text-neutral-300 overflow-x-auto whitespace-pre-wrap">{`// Radix requires forwardRef on custom buttons
<Dialog.Trigger asChild>
  <CustomButton className="super-neo-btn">
    Start Supercall
  </CustomButton>
</Dialog.Trigger>

❌ React 19 deprecates forwardRef
❌ Prop-merging bugs on custom onClick
❌ Requires data-[state=open] CSS hacks`}</pre>
                </div>

                <div className="bg-neutral-950 border border-emerald-500/30 rounded-2xl p-4 font-mono text-[11px] leading-relaxed">
                  <div className="text-emerald-400 font-bold mb-2 pb-1 border-b border-white/5 flex items-center justify-between">
                    <span>Base UI (Modern Standard)</span>
                    <span className="text-[10px] text-emerald-400 font-normal">Function Render</span>
                  </div>
                  <pre className="text-neutral-300 overflow-x-auto whitespace-pre-wrap">{`// Base UI passes state directly without cloning!
<Dialog.Trigger
  render={(state) => (
    <button className={\`super-neo-btn \${state.open ? 'border-emerald-400' : ''}\`}>
      Start Supercall
    </button>
  )}
/>

✓ Native React 19 refs without wrappers
✓ Direct state access in className
✓ Tailwind v4 CSS variables out-of-the-box`}</pre>
                </div>

              </div>
            </div>

          </section>
        )}

        {/* ============================================================== */}
        {/* TAB 4: CURATED UI TOOLKIT (SONNER, VAUL, CMDK, NUMBERFLOW, SHITUI) */}
        {/* ============================================================== */}
        {activeTab === 'toolkit' && (
          <section className="bg-neutral-900/60 border border-white/10 rounded-3xl p-6 md:p-8 space-y-8">
            <div>
              <span className="text-xs font-mono uppercase text-emerald-400 font-semibold tracking-wider">
                Curated Design System Extensions
              </span>
              <h2 className="text-2xl font-bold text-white mt-1">
                Sonner, Vaul, cmdk, Number Flow &amp; ShitUI
              </h2>
              <p className="text-xs text-neutral-400 mt-2 max-w-2xl leading-relaxed">
                These five lightweight, unstyled libraries integrate seamlessly into Supertime&apos;s calm, mobile-first design philosophy and existing Tailwind v4 + Framer Motion stack.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

              {/* 1. SONNER (TOASTS) */}
              <div className="bg-neutral-950 border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                      sonner
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">Emil Kowalski</span>
                  </div>
                  <h4 className="font-bold text-white text-sm">Stacked Real-Time Toasts</h4>
                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                    Swipeable, stacked toasts for wallet credits, incoming call alerts, and clipboard feedback without layout shift.
                  </p>
                </div>

                <div className="mt-6 space-y-2">
                  <button
                    onClick={() => addToast('tip')}
                    className="w-full py-2 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20 text-xs font-semibold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <span>⚡ Trigger Tip Toast (+₹250)</span>
                  </button>
                  <button
                    onClick={() => addToast('call')}
                    className="w-full py-2 bg-purple-500/10 border border-purple-500/30 text-purple-300 hover:bg-purple-500/20 text-xs font-semibold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <span>📞 Trigger Call Request Toast</span>
                  </button>
                  <button
                    onClick={() => addToast('system')}
                    className="w-full py-2 bg-white/5 border border-white/10 text-neutral-300 hover:bg-white/10 text-xs font-semibold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <span>📹 Trigger Device Switch Toast</span>
                  </button>
                </div>
              </div>

              {/* 2. VAUL (DRAWER) */}
              <div className="bg-neutral-950 border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-mono text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                      vaul
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">Mobile Sheet</span>
                  </div>
                  <h4 className="font-bold text-white text-sm">Mobile-First Gesture Drawer</h4>
                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                    Native iOS-style drag-to-dismiss bottom sheet for creator links, tip flows, and hardware selection on touchscreens.
                  </p>
                </div>

                <div className="mt-6">
                  <button
                    onClick={() => setIsDrawerOpen(true)}
                    className="w-full py-3 bg-white text-black font-bold text-xs rounded-xl hover:bg-neutral-200 transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer active:scale-95"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>Open Mobile Drawer (Vaul)</span>
                  </button>
                </div>
              </div>

              {/* 3. CMDK (COMMAND MENU) */}
              <div className="bg-neutral-950 border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-mono text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                      cmdk
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">Paco Coursey</span>
                  </div>
                  <h4 className="font-bold text-white text-sm">Cockpit Command Menu</h4>
                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                    Fast keyboard-driven palette (Cmd+K). Creators can jump between Studio, Wallet, Availability, and Supertalks instantly.
                  </p>
                </div>

                <div className="mt-6">
                  <button
                    onClick={() => setIsCmdkOpen(true)}
                    className="w-full py-3 bg-neutral-900 border border-white/20 text-white font-bold text-xs rounded-xl hover:bg-neutral-800 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                  >
                    <span>Open Command Bar (Cmd+K)</span>
                    <span className="text-[10px] font-mono bg-white/10 px-1.5 py-0.5 rounded text-neutral-400">⌘K</span>
                  </button>
                </div>
              </div>

              {/* 4. NUMBER FLOW */}
              <div className="bg-neutral-950 border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-mono text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                      @number-flow/react
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">Barvian</span>
                  </div>
                  <h4 className="font-bold text-white text-sm">Fluid Rolling Digits</h4>
                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                    Continuous smooth transitions for creator balances, live participant counters, and 30s timers.
                  </p>
                </div>

                <div className="mt-6 space-y-3">
                  <div className="bg-neutral-900 border border-white/10 p-3 rounded-xl flex items-center justify-between">
                    <span className="text-xs text-neutral-400 font-mono">Withdrawable:</span>
                    <span className="text-xl font-black text-emerald-400 font-mono tracking-tight transition-all duration-300">
                      ₹{balanceCounter.toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => setBalanceCounter((prev) => prev + 250)}
                      className="py-1.5 bg-white/5 border border-white/10 hover:bg-white/10 text-[11px] font-mono text-white rounded-lg transition-all"
                    >
                      +₹250
                    </button>
                    <button
                      onClick={() => setBalanceCounter((prev) => prev + 1500)}
                      className="py-1.5 bg-white/5 border border-white/10 hover:bg-white/10 text-[11px] font-mono text-white rounded-lg transition-all"
                    >
                      +₹1,500
                    </button>
                    <button
                      onClick={() => setBalanceCounter((prev) => Math.max(0, prev - 500))}
                      className="py-1.5 bg-white/5 border border-white/10 hover:bg-white/10 text-[11px] font-mono text-neutral-400 rounded-lg transition-all"
                    >
                      -₹500
                    </button>
                  </div>
                </div>
              </div>

              {/* 5. SHITUI */}
              <div className="bg-neutral-950 border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-mono text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20">
                      shitui.in
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">shadcn Registry</span>
                  </div>
                  <h4 className="font-bold text-white text-sm">Kinetic Motion Components</h4>
                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                    Copy-paste animated React components with Tailwind and Motion. Zero runtime dependency lock-in.
                  </p>
                </div>

                <div className="mt-6 space-y-2">
                  <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-950/20 hover:border-rose-400 transition-all group cursor-pointer">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white group-hover:text-rose-300 transition-colors">
                        Glow Action Primitive
                      </span>
                      <span className="text-[10px] font-mono bg-rose-500/20 text-rose-300 px-1.5 py-0.5 rounded">
                        Motion
                      </span>
                    </div>
                    <p className="text-[11px] text-neutral-400 mt-1">
                      Adds kinetic micro-interactions to broadcast and tipping buttons.
                    </p>
                  </div>

                  <div className="text-[10px] font-mono text-neutral-500 bg-black/60 p-2 rounded-lg border border-white/5 truncate">
                    npx shadcn@latest add https://shitui.in/r/...
                  </div>
                </div>
              </div>

              {/* Summary Architecture Note */}
              <div className="bg-neutral-950 border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-mono text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/20">
                      Architecture
                    </span>
                    <span className="text-[10px] font-mono text-neutral-500">Unstyled Core</span>
                  </div>
                  <h4 className="font-bold text-white text-sm">Why This Combo Wins</h4>
                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                    None of these libraries impose heavy visual opinions. They provide physics, accessibility, and primitives while Supertime owns 100% of the Tailwind styling and tokens.
                  </p>
                </div>

                <div className="mt-6 pt-3 border-t border-white/5 flex items-center justify-between text-xs">
                  <span className="text-emerald-400 font-mono text-[11px]">Recorded in docs/design_system.md</span>
                </div>
              </div>

            </div>
          </section>
        )}

      </div>

      {/* ============================================================== */}
      {/* FLOATING SONNER TOAST CONTAINER (STACKED)                      */}
      {/* ============================================================== */}
      {toasts.length > 0 && (
        <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
          {toasts.map((toast, idx) => (
            <div
              key={toast.id}
              className={`p-4 rounded-2xl border shadow-2xl backdrop-blur-xl pointer-events-auto transition-all animate-in slide-in-from-bottom duration-200 ${
                toast.type === 'tip'
                  ? 'bg-neutral-900/95 border-emerald-500/40 text-white'
                  : toast.type === 'call'
                  ? 'bg-neutral-900/95 border-purple-500/40 text-white'
                  : 'bg-neutral-900/95 border-white/20 text-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h5 className="font-bold text-xs">{toast.title}</h5>
                <button
                  onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                  className="text-neutral-400 hover:text-white text-xs p-1"
                >
                  ✕
                </button>
              </div>
              <p className="text-[11px] text-neutral-300 mt-1">{toast.desc}</p>
            </div>
          ))}
        </div>
      )}

      {/* ============================================================== */}
      {/* VAUL MOBILE DRAWER SIMULATOR                                   */}
      {/* ============================================================== */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end justify-center">
          <div className="bg-neutral-900 border-t border-x border-white/20 rounded-t-[32px] max-w-md w-full p-6 shadow-2xl space-y-5 animate-in slide-in-from-bottom duration-300">
            {/* Drag Handle */}
            <div className="w-12 h-1.5 bg-neutral-700 rounded-full mx-auto" />

            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-white text-base">Creator Quick Actions</h3>
                <p className="text-xs text-neutral-400">Powered by Vaul drawer physics</p>
              </div>
              <button
                onClick={() => setIsDrawerOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => {
                  alert('Launching Supertalks matching...');
                  setIsDrawerOpen(false);
                }}
                className="p-3 bg-neutral-950 border border-white/10 rounded-xl text-left hover:border-emerald-500 transition-all"
              >
                <span className="text-emerald-400 font-bold text-xs block">⚡ Supertalks</span>
                <span className="text-[10px] text-neutral-400 mt-0.5 block">Start 30s Speed Call</span>
              </button>

              <button
                onClick={() => {
                  alert('Opening TalkTime invite modal...');
                  setIsDrawerOpen(false);
                  setIsModalOpen(true);
                }}
                className="p-3 bg-neutral-950 border border-white/10 rounded-xl text-left hover:border-purple-500 transition-all"
              >
                <span className="text-purple-400 font-bold text-xs block">🎙️ TalkTime Room</span>
                <span className="text-[10px] text-neutral-400 mt-0.5 block">Invite guest to split pad</span>
              </button>
            </div>

            <button
              onClick={() => setIsDrawerOpen(false)}
              className="w-full py-3 bg-white text-black font-bold text-xs rounded-xl hover:bg-neutral-200 transition-all"
            >
              Close Drawer
            </button>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* CMDK COMMAND PALETTE SIMULATOR                                 */}
      {/* ============================================================== */}
      {isCmdkOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center pt-20 p-4">
          <div className="bg-neutral-900 border border-white/20 rounded-2xl max-w-lg w-full p-4 shadow-2xl space-y-3 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-2 px-2 pb-2 border-b border-white/10">
              <span className="text-neutral-400 font-mono text-xs">🔍</span>
              <input
                type="text"
                value={cmdkSearch}
                onChange={(e) => setCmdkSearch(e.target.value)}
                placeholder="Type a command or jump to screen..."
                className="w-full bg-transparent text-white placeholder-neutral-500 text-xs outline-none"
                autoFocus
              />
              <button
                onClick={() => setIsCmdkOpen(false)}
                className="text-neutral-400 hover:text-white text-xs px-1.5 py-0.5 rounded bg-white/5"
              >
                ESC
              </button>
            </div>

            <div className="max-h-60 overflow-y-auto space-y-1 text-xs">
              <span className="text-[10px] font-mono text-neutral-500 uppercase px-2 block">Suggestions</span>
              {[
                { name: 'Launch Supertalks Speed Call', route: '/supertalks', badge: 'Live' },
                { name: 'Open Creator Cockpit Studio', route: '/studio', badge: 'Host' },
                { name: 'View Wallet & Payout Ledger', route: '/dashboard', badge: 'Earnings' },
                { name: 'Sovereign Time Ledger Protocol', route: '/protocol', badge: 'Web3' },
                { name: 'Toggle Call Availability', route: '#toggle', badge: 'Status' },
              ]
                .filter((item) => item.name.toLowerCase().includes(cmdkSearch.toLowerCase()))
                .map((cmd) => (
                  <button
                    key={cmd.name}
                    onClick={() => {
                      setIsCmdkOpen(false);
                      if (cmd.route === '#toggle') {
                        setIsAcceptingCalls((prev) => !prev);
                        addToast('system');
                      } else {
                        window.open(cmd.route, '_blank');
                      }
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/10 text-neutral-200 hover:text-white flex items-center justify-between transition-colors"
                  >
                    <span>{cmd.name}</span>
                    <span className="text-[10px] font-mono bg-white/10 px-1.5 py-0.5 rounded text-neutral-400">
                      {cmd.badge}
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Demo Modal Dialog */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-white/20 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-sm">
                  ⚡
                </div>
                <h3 className="font-bold text-white text-base">Start TalkTime Session</h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-neutral-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-neutral-300 leading-relaxed">
              Invite anyone to join your private live split-screen room. You&apos;ll get instant browser audio/video and a synced collaborative pad.
            </p>

            <div className="bg-neutral-950 border border-white/10 p-3 rounded-xl flex items-center justify-between">
              <span className="text-xs font-mono text-neutral-300 truncate mr-2">
                supertime.wtf/talktime/st-9x81a
              </span>
              <button
                onClick={() => alert('Link copied to clipboard!')}
                className="text-[11px] font-bold bg-white text-black px-2.5 py-1 rounded hover:bg-neutral-200 transition-all shrink-0"
              >
                Copy
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-neutral-400 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  alert('Launching TalkTime room...');
                  setIsModalOpen(false);
                }}
                className="px-4 py-2 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-black rounded-lg transition-all shadow"
              >
                Enter Room
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
