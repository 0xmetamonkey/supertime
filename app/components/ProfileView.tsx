'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Zap,
  Globe,
  Heart,
  Clock,
  Sparkles,
  Mic,
  Video,
  Instagram,
  Send,
  HelpCircle,
  ChevronDown,
  ShoppingBag,
  Package,
  Calendar,
  Youtube,
  Link as LinkIcon,
  QrCode,
  Coins,
  Play,
  Compass,
  Rocket,
} from 'lucide-react';
import ProfileQRModal from './ProfileQRModal';
import CreatorLinksSheet from './CreatorLinksSheet';
import STIdentityModal from './protocol/STIdentityModal';
import SupertimeLogo from './SupertimeLogo';
import LaughsAvatar from './LaughsAvatar';
import NetWorthModal from './NetWorthModal';
import IntroVideoModal from './IntroVideoModal';
import MoveMeModal from './MoveMeModal';
import { MoveMeConfig } from '@/app/lib/moveme';
import { getContrastForeground } from '@/app/lib/theme';

// FAQ Accordion — purely presentational
function FAQSection({ faqs }: { faqs: { id: string; question: string; answer: string }[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <HelpCircle className="w-5 h-5 text-[#6B6B6B]" />
        <h3 className="text-lg font-semibold text-[#111111]">FAQ</h3>
      </div>
      <div className="border border-[#E8E8E8] rounded-2xl bg-white overflow-hidden shadow-sm">
        {faqs.map((faq, index) => (
          <div key={faq.id} className={`border-b border-[#E8E8E8] last:border-b-0`}>
            <button
              onClick={() => setOpenId(openId === faq.id ? null : faq.id)}
              className="w-full flex justify-between items-center p-5 text-left group"
            >
              <span className="text-sm font-medium text-[#111111] pr-4">{faq.question}</span>
              <ChevronDown className={`w-4 h-4 text-[#6B6B6B] shrink-0 transition-transform duration-200 ${openId === faq.id ? 'rotate-180' : ''}`} />
            </button>
            {openId === faq.id && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="px-5 pb-5"
              >
                <p className="text-sm text-[#6B6B6B] leading-relaxed">{faq.answer}</p>
              </motion.div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const productTypeConfig: Record<string, { icon: any; label: string }> = {
  digital: { icon: Package, label: 'Digital Product' },
  link: { icon: LinkIcon, label: 'Link / Course' },
  booking: { icon: Calendar, label: 'Booking / Call' },
};

export interface ProfileViewProps {
  username: string;
  profileImage?: string;
  coverImage?: string;
  introVideo?: string;
  displayName?: string;
  isVerified?: boolean;
  socials?: { instagram?: string; x?: string; youtube?: string; website?: string };
  faqs?: { id: string; question: string; answer: string }[];
  templates?: any[];
  products?: any[];
  admirerCount?: number;
  isAdmiring?: boolean;
  isLive?: boolean;
  isPreview?: boolean;
  bio?: string;
  moveMe?: MoveMeConfig | null;
  accentColor?: string | null;
}

export default function ProfileView({
  username,
  profileImage = '',
  coverImage = '',
  introVideo = '',
  displayName = '',
  isVerified = false,
  socials = {},
  faqs = [],
  templates = [],
  products = [],
  admirerCount = 0,
  isAdmiring = false,
  isLive = false,
  isPreview = false,
  bio = '',
  moveMe = null,
  accentColor = null,
}: ProfileViewProps) {
  const [profileTab, setProfileTab] = useState<'store' | 'courses' | 'about'>('store');
  const [showQRModal, setShowQRModal] = useState(false);
  const [showLinksSheet, setShowLinksSheet] = useState(false);
  const [showMoveMeModal, setShowMoveMeModal] = useState(false);
  const [showSTModal, setShowSTModal] = useState(false);
  const [showNetWorthModal, setShowNetWorthModal] = useState(false);
  const [showIntroVideoModal, setShowIntroVideoModal] = useState(false);

  const tabClass = (tab: 'store' | 'courses' | 'about') => 
    profileTab === tab 
      ? 'flex-1 py-4 text-sm font-semibold text-[#111111] border-b-2 border-[#111111] transition-all text-center' 
      : 'flex-1 py-4 text-sm font-medium text-[#6B6B6B] hover:text-[#111111] transition-all text-center';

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
      className={`bg-[#F8F8F6] text-[#111111] font-sans ${isPreview ? '' : 'min-h-screen selection:bg-[#111111] selection:text-white pb-20'}`}
    >
      <main className={`mx-auto ${isPreview ? 'px-4 pt-4' : 'max-w-4xl px-6 pt-10 md:pt-16'} relative`}>
        {coverImage && (
          <div className={`w-full bg-zinc-200 overflow-hidden rounded-2xl border border-[#E8E8E8] shadow-sm mb-6 ${isPreview ? 'h-24' : 'h-40 md:h-48'}`}>
            <img src={coverImage} alt="Cover" className="w-full h-full object-cover" />
          </div>
        )}
        {/* HEADER BAR — social links + call buttons */}
        <div className="flex justify-between items-center mb-8 md:mb-12">
          <div className="flex items-center gap-2 md:gap-3">
            {!isPreview && (
              <>
                <button className="p-2.5 bg-white border border-[#E8E8E8] text-[#111111] hover:border-[#111111] rounded-full transition-all shadow-sm" title="Video Call">
                  <Video className="w-4 h-4 md:w-5 md:h-5" />
                </button>
                <button className="p-2.5 bg-white border border-[#E8E8E8] text-[#111111] hover:border-[#111111] rounded-full transition-all shadow-sm" title="Audio Call">
                  <Mic className="w-4 h-4 md:w-5 md:h-5" />
                </button>
              </>
            )}
            {isPreview && (
              <>
                <div className="p-2 bg-white border border-[#E8E8E8] text-[#6B6B6B] opacity-60 rounded-full"><Video className="w-4 h-4" /></div>
                <div className="p-2 bg-white border border-[#E8E8E8] text-[#6B6B6B] opacity-60 rounded-full"><Mic className="w-4 h-4" /></div>
              </>
            )}
            {isLive && (
              <div className="flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-100 rounded-full">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className={`font-semibold text-emerald-600 ${isPreview ? 'text-[8px]' : 'text-[10px]'}`}>Live</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 md:gap-3">
            <span
              onClick={() => setShowQRModal(true)}
              className="w-8 h-8 rounded-full border border-[#E8E8E8] bg-white flex items-center justify-center text-[#6B6B6B] hover:text-[#111111] hover:border-[#111111] transition-all shadow-sm cursor-pointer"
              title="QR Code & Share"
            >
              <QrCode className="w-4 h-4" />
            </span>
            <span
              onClick={() => {
                if (navigator.share) {
                  navigator.share({ title: username, url: window.location.href }).catch(() => {});
                } else {
                  setShowQRModal(true);
                }
              }}
              className="w-8 h-8 rounded-full border border-[#E8E8E8] bg-white flex items-center justify-center text-[#6B6B6B] hover:text-[#111111] hover:border-[#111111] transition-all shadow-sm cursor-pointer"
              title="Share"
            >
              <Send className="w-4 h-4" />
            </span>
          </div>
        </div>

        {/* PROFILE HERO */}
        <div className={`flex flex-col items-center text-center ${isPreview ? 'mb-6' : 'mb-14'}`}>
          <div className="relative mb-5 md:mb-6">
            {introVideo ? (
              <button
                type="button"
                onClick={() => setShowIntroVideoModal(true)}
                className="relative block rounded-full p-[3px] bg-gradient-to-tr from-purple-500 via-pink-500 to-amber-400 shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer"
                title="Watch 30s Intro Video"
              >
                <div className={`bg-white rounded-full overflow-hidden p-0.5 ${isPreview ? 'w-20 h-20' : 'w-28 h-28 md:w-36 md:h-36'}`}>
                  <LaughsAvatar src={profileImage} seed={username} alt={username} className="w-full h-full object-cover rounded-full" />
                </div>
                {/* Story Play Badge Pill */}
                <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 text-white font-bold text-[9px] tracking-wider uppercase flex items-center gap-1 shadow-md border border-white/40 whitespace-nowrap">
                  <Play className="w-2 h-2 fill-white" />
                  <span>Intro</span>
                </div>
              </button>
            ) : (
              <div className={`bg-white border border-[#E8E8E8] rounded-full overflow-hidden ${isPreview ? 'w-20 h-20 shadow-sm' : 'w-28 h-28 md:w-36 md:h-36 shadow-md'}`}>
                <LaughsAvatar src={profileImage} seed={username} alt={username} className="w-full h-full object-cover" />
              </div>
            )}
          </div>
          <h1 className={`font-semibold tracking-tight text-[#111111] leading-none mb-3 md:mb-4 flex flex-wrap items-center justify-center gap-2 ${isPreview ? 'text-2xl' : 'text-3xl md:text-5xl'}`}>
            <span>{username}</span>
            <button
              onClick={() => setShowSTModal(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/20 text-xs font-mono font-bold tracking-tight hover:bg-amber-500/20 active:scale-95 transition-all cursor-pointer shadow-2xs"
              title="Universal ST Identity & Wallets"
            >
              <span>{username.endsWith('.st') ? username : `${username}.st`}</span>
            </button>
            {isVerified && <Zap className={`text-[#111111] fill-[#111111] shrink-0 ${isPreview ? 'w-4 h-4' : 'w-6 h-6 md:w-7 md:h-7'}`} />}
            <button
              onClick={() => setShowLinksSheet(true)}
              className="inline-flex items-center justify-center text-[#6B6B6B] hover:text-[#111111] p-1 rounded-md hover:bg-black/5 active:scale-95 transition-all cursor-pointer"
              title="All artist links"
              aria-label={`Open all links for ${username}`}
            >
              <LinkIcon className={`text-[#6B6B6B] hover:text-[#111111] transition-colors ${isPreview ? 'w-3.5 h-3.5' : 'w-4 h-4 md:w-5 md:h-5'}`} />
              <span className="sr-only">All artist links</span>
            </button>
          </h1>
          <div className="flex items-center justify-center gap-2 mb-2">
            <button className={`flex items-center gap-1.5 border rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-2xs transition-all duration-200 ${isAdmiring ? 'bg-rose-50 text-rose-600 border-rose-200' : 'bg-white border-[#E8E8E8] text-[#111111] hover:border-[#111111]'}`}>
              <Heart className={`w-3.5 h-3.5 ${isAdmiring ? 'fill-rose-500 text-rose-500' : 'text-[#6B6B6B]'}`} /> {isAdmiring ? 'Believing' : 'Believe'}
            </button>
            <span className="text-xs text-[#6B6B6B] px-2 py-1">
              <strong className="text-[#111111]">{admirerCount}</strong> {admirerCount === 1 ? 'believer' : 'believers'}
            </span>
          </div>
          <div className="flex items-center justify-center gap-2 mb-4 md:mb-6">
            <button
              onClick={() => setShowMoveMeModal(true)}
              className="flex items-center gap-1.5 border border-[#E8E8E8] rounded-full px-3.5 py-1.5 text-xs font-medium bg-white text-[#111111] hover:border-[#111111] shadow-2xs transition-all cursor-pointer"
            >
              {moveMe?.direction === 'inward' ? (
                <Compass className="w-3.5 h-3.5 text-amber-500" />
              ) : (
                <Rocket className="w-3.5 h-3.5 text-emerald-500" />
              )}
              <span>Move Me</span>
              {moveMe?.destination && (
                <span className="text-[#6B6B6B] max-w-[110px] truncate">· {moveMe.destination}</span>
              )}
            </button>
            <button
              onClick={() => setShowNetWorthModal(true)}
              className="flex items-center gap-1.5 border border-amber-500/20 rounded-full px-3.5 py-1.5 text-xs font-semibold bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 shadow-2xs transition-all cursor-pointer"
              title="View Net Worth & Artwork Market Valuations"
            >
              <Coins className="w-3.5 h-3.5 text-amber-500" /> Net Worth
            </button>
          </div>
          <p className={`max-w-xl text-[#6B6B6B] leading-relaxed ${isPreview ? 'text-[10px]' : 'text-sm font-medium'}`}>
            {bio || "Scaling human connection through time-based digital assets and elegant, meaningful conversation."}
          </p>

          {/* Watch 30s Intro Pill */}
          {introVideo && (
            <button
              type="button"
              onClick={() => setShowIntroVideoModal(true)}
              className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-xs font-semibold hover:bg-purple-100 transition-colors shadow-2xs cursor-pointer"
            >
              <span className="w-3.5 h-3.5 rounded-full bg-purple-600 text-white flex items-center justify-center">
                <Play className="w-2 h-2 ml-0.5 fill-white text-white" />
              </span>
              <span>Watch 30s Intro</span>
            </button>
          )}
        </div>

        {/* TAB SYSTEM */}
        <div className={`bg-white border border-[#E8E8E8] rounded-2xl overflow-hidden flex flex-col shadow-sm ${isPreview ? 'min-h-[200px]' : 'min-h-[500px]'}`}>
          <div className="flex border-b border-[#E8E8E8] bg-white">
            <button onClick={() => setProfileTab('store')} className={tabClass('store')}>Store</button>
            <button onClick={() => setProfileTab('courses')} className={tabClass('courses')}>Courses</button>
            <button onClick={() => setProfileTab('about')} className={tabClass('about')}>About</button>
          </div>

          <div className={`flex-1 ${isPreview ? 'p-4' : 'p-6 md:p-10'}`}>
            {profileTab === 'store' && (
              <div className="space-y-6 md:space-y-8">
                <div className={`grid gap-6 ${isPreview ? 'grid-cols-1' : 'md:grid-cols-2'}`}>
                  {/* Real Products */}
                  {products && products.length > 0 && products.map((prod: any) => {
                    const typeConf = productTypeConfig[prod.type] || productTypeConfig.digital;
                    const TypeIcon = typeConf.icon;
                    return (
                      <div
                        key={prod.id}
                        className="bg-white border border-[#E8E8E8] rounded-2xl overflow-hidden shadow-sm hover:border-[#111111] hover:shadow-md transition-all duration-300 flex flex-col"
                      >
                        {prod.thumbnail ? (
                          <div className={`bg-[#F8F8F6] border-b border-[#E8E8E8] overflow-hidden ${isPreview ? 'h-24' : 'h-44'}`}>
                            <img src={prod.thumbnail} alt={prod.name} className="w-full h-full object-cover" />
                          </div>
                        ) : (
                          <div className={`bg-[#F8F8F6] border-b border-[#E8E8E8] flex items-center justify-center ${isPreview ? 'h-16' : 'h-24'}`}>
                            <TypeIcon className={`text-[#6B6B6B] opacity-30 ${isPreview ? 'w-5 h-5' : 'w-7 h-7'}`} />
                          </div>
                        )}
                        <div className={`flex-1 flex flex-col justify-between ${isPreview ? 'p-4' : 'p-6'}`}>
                          <div>
                            <div className="flex justify-between items-center mb-3">
                              <span className="text-[9px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#F8F8F6] text-[#6B6B6B]">{typeConf.label}</span>
                              {prod.type === 'booking' && prod.duration && (
                                <span className="text-[10px] font-medium text-[#6B6B6B] flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {prod.duration}</span>
                              )}
                            </div>
                            <h4 className={`font-semibold text-[#111111] tracking-tight leading-snug mb-1.5 ${isPreview ? 'text-sm' : 'text-lg'}`}>{prod.name}</h4>
                            {prod.description && (
                              <p className="text-xs text-[#6B6B6B] leading-relaxed line-clamp-2">{prod.description}</p>
                            )}
                          </div>
                          <div className={`mt-5 pt-4 border-t border-[#F1F1F1] flex justify-between items-center`}>
                            <span className={`font-semibold text-[#111111] ${isPreview ? 'text-sm' : 'text-lg'}`}>₹{prod.price}</span>
                            <button className="btn btn-primary bg-[#111111] text-white px-4 py-2 rounded-full font-medium text-[11px] transition-colors flex items-center gap-1.5">
                              <ShoppingBag className="w-3.5 h-3.5" /> Buy Now
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Session Templates */}
                  {templates && templates.length > 0 && templates.map((tpl: any) => (
                    <div key={tpl.id} className="bg-white border border-[#E8E8E8] rounded-2xl p-5 md:p-6 shadow-sm hover:border-[#111111] hover:shadow-md transition-all duration-300 flex flex-col justify-between">
                      <div>
                        <div className="flex justify-between items-start mb-4">
                          <span className={`text-[9px] font-semibold px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-600`}>
                            {tpl.duration} Min {tpl.type}
                          </span>
                          <Sparkles className="w-4 h-4 text-zinc-300" />
                        </div>
                        <h4 className={`font-semibold text-[#111111] tracking-tight mb-2 ${isPreview ? 'text-sm' : 'text-lg'}`}>{tpl.duration} Min Session</h4>
                        <p className="text-xs text-[#6B6B6B] leading-relaxed line-clamp-2">{tpl.description || 'Instant 1:1 access for high-value consulting.'}</p>
                      </div>
                      <div className="mt-6 pt-4 border-t border-[#F1F1F1] flex justify-between items-center">
                        <span className="font-semibold text-[#111111]">{tpl.price} Credits</span>
                        <span className="text-xs font-semibold text-[#111111] underline underline-offset-4 cursor-pointer">Call Now</span>
                      </div>
                    </div>
                  ))}

                  {(!products || products.length === 0) && (!templates || templates.length === 0) && (
                    <div className={`py-16 bg-[#F8F8F6]/50 border border-dashed border-[#E8E8E8] rounded-2xl flex flex-col items-center justify-center opacity-70 ${isPreview ? '' : 'col-span-2'}`}>
                      <Clock className="w-8 h-8 text-[#6B6B6B] opacity-40 mb-3" />
                      <p className="text-xs font-semibold text-[#6B6B6B]">Store items arriving soon...</p>
                    </div>
                  )}
                </div>

              </div>
            )}

            {profileTab === 'courses' && (
              <div className={`flex flex-col items-center justify-center border border-dashed border-[#E8E8E8] bg-[#F8F8F6]/50 rounded-2xl ${isPreview ? 'h-32' : 'h-64'}`}>
                <Sparkles className="mb-3 text-[#6B6B6B] opacity-40 w-8 h-8" />
                <h3 className="font-semibold text-base text-[#111111]">Workshops & Training</h3>
                <p className="text-xs text-[#6B6B6B] mt-1.5">Curating high-performance curriculum...</p>
              </div>
            )}

            {profileTab === 'about' && (
              <div className="space-y-8 md:space-y-12">
                {faqs && faqs.length > 0 && <FAQSection faqs={faqs} />}
                <div className="bg-[#F8F8F6]/50 border border-[#E8E8E8] rounded-2xl p-6 md:p-8 shadow-sm">
                  <h4 className="font-semibold text-lg text-[#111111] mb-3">The Vision</h4>
                  <p className="text-sm text-[#6B6B6B] leading-relaxed">
                    Maximizing human potential through synchronized time. Every minute spent here is an intentional investment in your creative growth.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Footer — only in full mode */}
      {!isPreview && (
        <footer className="mt-24 py-12 border-t border-[#E8E8E8] bg-[#F8F8F6] text-[#6B6B6B]">
          <div className="max-w-7xl mx-auto px-6 text-center">
            <div className="inline-flex items-center gap-2 mb-4 opacity-60 hover:opacity-100 transition-opacity">
              <SupertimeLogo size="sm" variant="mark" />
              <span className="font-semibold text-xs tracking-tight">supertime.</span>
            </div>
            <p className="text-[10px] font-medium uppercase tracking-[0.2em] opacity-40">A Calm Sanctuary</p>
          </div>
        </footer>
      )}

      <ProfileQRModal
        isOpen={showQRModal}
        onClose={() => setShowQRModal(false)}
        username={username}
        profileImage={profileImage}
        bio={bio}
      />

      <CreatorLinksSheet
        isOpen={showLinksSheet}
        onClose={() => setShowLinksSheet(false)}
        username={username}
        profileImage={profileImage}
        isVerified={isVerified}
        socials={socials}
        bio={bio}
      />

      {/* Move Me Modal Preview */}
      <MoveMeModal
        isOpen={showMoveMeModal}
        onClose={() => setShowMoveMeModal(false)}
        username={username}
        profileImage={profileImage}
        moveMe={moveMe}
        isPreview={true}
      />

      {/* ST IDENTITY RESOLUTION MODAL */}
      <STIdentityModal
        isOpen={showSTModal}
        onClose={() => setShowSTModal(false)}
        username={username}
      />

      {/* NET WORTH & CREATIVE WEALTH MODAL */}
      <NetWorthModal
        isOpen={showNetWorthModal}
        onClose={() => setShowNetWorthModal(false)}
        username={username}
        believersCount={admirerCount}
        products={products}
        artifacts={templates}
      />

      {/* INTRO VIDEO STORY MODAL */}
      <IntroVideoModal
        isOpen={showIntroVideoModal}
        onClose={() => setShowIntroVideoModal(false)}
        videoUrl={introVideo}
        username={username}
        profileImage={profileImage}
        displayName={displayName}
        bio={bio}
        isVerified={isVerified}
      />
    </div>
  );
}
