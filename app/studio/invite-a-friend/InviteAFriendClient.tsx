'use client';

import React, { useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import Header from '@/app/components/Header';
import { ArrowLeft, Check, Copy, Users, UserPlus } from 'lucide-react';
import type { InvitedFriend } from '@/app/lib/referral';
import { REFERRAL_CONSTANTS } from '@/app/lib/referralConstants';

interface InviteAFriendClientProps {
  code: string;
  invitedCount: number;
  invitedFriends: InvitedFriend[];
}

export default function InviteAFriendClient({
  code,
  invitedCount,
  invitedFriends,
}: InviteAFriendClientProps) {
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => 'https://supertime.wtf'
  );
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const shareUrl = `${origin}/?${REFERRAL_CONSTANTS.QUERY_PARAM}=${encodeURIComponent(code)}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch (err) {
      console.error('Failed to copy referral link:', err);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch (err) {
      console.error('Failed to copy referral code:', err);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Header />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-foreground transition-colors mb-4"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard</span>
          </Link>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-surface border border-border flex items-center justify-center shadow-xs">
              <UserPlus className="w-5 h-5 text-foreground" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Invite a Friend</h1>
              <p className="text-xs sm:text-sm text-muted">
                Share your personal Supertime link and see who joined using your code.
              </p>
            </div>
          </div>
        </div>

        {/* Referral Code & Shareable Link Card */}
        <section className="rounded-2xl bg-surface border-2 border-border p-5 sm:p-6 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-border/70">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
                Your Referral Code
              </p>
              <p className="text-2xl font-mono font-bold tracking-wider mt-1">{code}</p>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-border bg-background hover:bg-surface text-xs font-semibold transition-all cursor-pointer active:scale-95"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Code Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Code</span>
                </>
              )}
            </button>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="referral-share-link"
              className="block text-[11px] font-bold uppercase tracking-wider text-muted"
            >
              Your Invite Link
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="referral-share-link"
                type="text"
                readOnly
                value={shareUrl}
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-border bg-background text-xs sm:text-sm font-mono text-foreground focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-foreground text-background text-xs font-bold hover:opacity-90 transition-all cursor-pointer active:scale-95 shrink-0"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Invited Friends Stats & List */}
        <section className="rounded-2xl bg-surface border-2 border-border p-5 sm:p-6 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-muted" />
              <h2 className="text-sm font-bold tracking-tight">Friends Who Joined</h2>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-background border border-border text-xs font-bold">
              {invitedCount} {invitedCount === 1 ? 'Friend' : 'Friends'}
            </span>
          </div>

          {invitedFriends.length === 0 ? (
            <div className="py-8 text-center rounded-xl border border-dashed border-border bg-background/50">
              <p className="text-sm font-medium text-foreground">No friends have joined yet</p>
              <p className="text-xs text-muted mt-1">
                Copy your invite link above and share it with friends to get started.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {invitedFriends.map((friend) => (
                <li
                  key={friend.email}
                  className="py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <span className="font-medium text-foreground truncate">{friend.email}</span>
                  <span className="text-xs text-muted shrink-0">
                    {new Date(friend.joinedAt).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
