'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Mail, Send, Bell, Smartphone, Search, Sparkles, Users, Download, RefreshCw } from 'lucide-react';
import type { AdminUser } from './types';

interface MarketingTabProps {
  users?: AdminUser[];
}

export default function MarketingTab({ users = [] }: MarketingTabProps) {
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [emailAudience, setEmailAudience] = useState('all');
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  const [pushTitle, setPushTitle] = useState('');
  const [pushBody, setPushBody] = useState('');
  const [pushAudience, setPushAudience] = useState('all');
  const [pushTargetUser, setPushTargetUser] = useState('');
  const [showUserDropdown, setShowUserDropdown] = useState(false);
  const userPickerRef = useRef<HTMLDivElement | null>(null);
  const [pushUrl, setPushUrl] = useState('');
  const [genMode, setGenMode] = useState<'philosophy' | 'day' | 'month' | 'event' | 'promo'>('philosophy');
  const [genOccasion, setGenOccasion] = useState('');
  const [isGeneratingPush, setIsGeneratingPush] = useState(false);
  const [isSendingPush, setIsSendingPush] = useState(false);

  const [reachStats, setReachStats] = useState<{
    usersWithAlerts: number;
    totalDevices: number;
    pwaUsers: number;
    pwaDevices: number;
    pwaInstalls: number;
  } | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  const fetchReachStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const res = await fetch('/api/admin/push/stats');
      if (res.ok) {
        const data = await res.json();
        setReachStats(data);
      }
    } catch {
      // Non-critical stats strip
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    void fetchReachStats();
  }, [fetchReachStats]);

  const previewRecipient = useMemo(() => {
    if (pushAudience === 'single' && pushTargetUser.trim()) {
      const clean = pushTargetUser.trim().replace(/^@/, '');
      const first = (clean.split(/[@\s._-]+/)[0] || clean);
      const name = first.charAt(0).toUpperCase() + first.slice(1);
      return { name, username: clean.split('@')[0].toLowerCase(), handle: `@${clean.split('@')[0].toLowerCase()}` };
    }
    return { name: 'Alex', username: 'alex', handle: '@alex' };
  }, [pushAudience, pushTargetUser]);

  const applyPreviewTokens = (text: string) =>
    text
      .replace(/\{\{\s*name\s*\}\}/gi, previewRecipient.name)
      .replace(/\{\{\s*username\s*\}\}/gi, previewRecipient.username)
      .replace(/\{\{\s*handle\s*\}\}/gi, previewRecipient.handle);

  const handleGeneratePush = async () => {
    setIsGeneratingPush(true);
    try {
      const res = await fetch('/api/admin/push/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: genMode,
          occasion: genOccasion.trim(),
          audience: pushAudience,
          includeName: true,
          previousTitle: pushTitle.trim(),
          previousBody: pushBody.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.title && data.body) {
        setPushTitle(data.title);
        setPushBody(data.body);
        if (data.url) {
          setPushUrl(data.url);
        }
      } else {
        alert(data.error || 'Could not generate notification.');
      }
    } catch {
      alert('Network error while generating notification.');
    } finally {
      setIsGeneratingPush(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const query = pushTargetUser.trim().replace(/^@/, '').toLowerCase();
    const sorted = [...users].sort((a, b) => {
      const aHasName = a.username && a.username !== 'N/A';
      const bHasName = b.username && b.username !== 'N/A';
      if (aHasName !== bHasName) return aHasName ? -1 : 1;
      const aLabel = aHasName ? a.username : a.email;
      const bLabel = bHasName ? b.username : b.email;
      return aLabel.localeCompare(bLabel);
    });
    if (!query) return sorted.slice(0, 50);
    return sorted
      .filter(
        (u) =>
          (u.username && u.username !== 'N/A' && u.username.toLowerCase().includes(query)) ||
          u.email.toLowerCase().includes(query)
      )
      .slice(0, 50);
  }, [users, pushTargetUser]);

  const handleSendEmail = async () => {
    if (!emailSubject || !emailBody) {
      alert("Please fill out the email subject and body.");
      return;
    }
    if (!confirm(`Are you sure you want to broadcast this email to ${emailAudience}?`)) {
      return;
    }
    setIsSendingEmail(true);
    try {
      const res = await fetch('/api/admin/broadcast', {
        method: 'POST',
        body: JSON.stringify({
          subject: emailSubject,
          body: emailBody,
          audience: emailAudience
        })
      });
      const data = await res.json();
      if (res.ok) {
        alert(`Success! Sent email to ${data.count} users in the ${emailAudience} segment.`);
        setEmailSubject('');
        setEmailBody('');
      } else {
        alert(`Error: ${data.error}`);
      }
    } catch (e) {
      alert("Network error failed to send broadcast.");
    } finally {
      setIsSendingEmail(false);
    }
  };

  const handleSendPush = async () => {
    if (!pushTitle.trim() || !pushBody.trim()) {
      alert("Please fill out the push notification title and body.");
      return;
    }
    if (pushAudience === 'single' && !pushTargetUser.trim()) {
      alert("Please enter a target username or email.");
      return;
    }
    const targetLabel = pushAudience === 'single' ? pushTargetUser.trim() : `${pushAudience} users`;
    if (!confirm(`Send this push + in-app notification to ${targetLabel}?`)) {
      return;
    }
    setIsSendingPush(true);
    try {
      const res = await fetch('/api/admin/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: pushTitle.trim(),
          body: pushBody.trim(),
          audience: pushAudience,
          targetUser: pushAudience === 'single' ? pushTargetUser.trim() : undefined,
          url: pushUrl.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        alert(
          `Notification dispatched!\n• Targeted: ${data.targetedUsers}\n• Push delivered: ${data.pushSent}/${data.pushTokens} device(s)\n• In-app events: ${data.inAppSent}`
        );
        setPushTitle('');
        setPushBody('');
        setPushUrl('');
        if (pushAudience === 'single') setPushTargetUser('');
        void fetchReachStats();
      } else {
        alert(`Error: ${data.error || 'Failed to send push notification.'}`);
      }
    } catch {
      alert("Network error failed to send push notification.");
    } finally {
      setIsSendingPush(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* AUDIENCE REACH STRIP */}
      <div className="bg-surface border border-border rounded-2xl p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-muted">Audience Reach</h2>
            <p className="text-xs text-muted mt-0.5">
              Live push-alert reach and standalone PWA installs (PWA tracking starts from today).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchReachStats()}
            disabled={loadingStats}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-medium text-muted hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingStats ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-border bg-background/60 p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="text-2xl font-bold text-foreground leading-none">
                {reachStats ? reachStats.usersWithAlerts : '—'}
              </div>
              <div className="text-xs text-muted mt-1">People with Alerts ON</div>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-background/60 p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-neo-pink/10 text-neo-pink flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="text-2xl font-bold text-foreground leading-none">
                {reachStats ? reachStats.totalDevices : '—'}
              </div>
              <div className="text-xs text-muted mt-1">Registered Devices (unique)</div>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-background/60 p-4 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <div className="text-2xl font-bold text-foreground leading-none">
                {reachStats ? Math.max(reachStats.pwaUsers, reachStats.pwaDevices) : '—'}
              </div>
              <div className="text-xs text-muted mt-1">
                PWA Users{reachStats ? ` (${reachStats.pwaInstalls} installs)` : ''}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* EMAIL CAMPAIGN SECTION */}
      <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-border bg-background/50 flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-500/10 rounded-xl flex items-center justify-center text-blue-500">
            <Mail className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground">Email Campaigns</h2>
            <p className="text-sm text-muted">Blast emails to your creators and users.</p>
          </div>
        </div>
        
        <div className="p-6 space-y-5">
          <div>
            <label className="block text-sm font-bold text-foreground mb-2">Target Audience</label>
            <select 
              value={emailAudience}
              onChange={(e) => setEmailAudience(e.target.value)}
              className="w-full bg-background border border-border rounded-xl px-4 py-3 text-foreground focus:outline-none focus:border-neo-pink transition-colors"
            >
              <option value="all">All Users</option>
              <option value="creators">Creators Only</option>
              <option value="fans">Fans Only</option>
              <option value="unverified">Unverified Creators</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-bold text-foreground mb-2">Subject Line</label>
            <input 
              type="text" 
              placeholder="e.g. New Features are Live!"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              className="w-full bg-background border border-border rounded-xl px-4 py-3 text-foreground focus:outline-none focus:border-neo-pink transition-colors"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-foreground mb-2">Email Body (HTML/Text)</label>
            <textarea 
              rows={6}
              placeholder="Write your email content here..."
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
              className="w-full bg-background border border-border rounded-xl px-4 py-3 text-foreground focus:outline-none focus:border-neo-pink transition-colors resize-y custom-scrollbar"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button 
              onClick={handleSendEmail}
              disabled={isSendingEmail}
              className="bg-blue-500 hover:bg-blue-600 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {isSendingEmail ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <><Send className="w-4 h-4" /> Send Broadcast</>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* PUSH NOTIFICATION SECTION */}
      <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-border bg-background/50 flex items-center gap-3">
          <div className="w-10 h-10 bg-neo-pink/10 rounded-xl flex items-center justify-center text-neo-pink">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground">Push Notifications</h2>
            <p className="text-sm text-muted">Send app notifications instantly via Firebase FCM.</p>
          </div>
        </div>
        
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-bold text-foreground mb-2">Target Audience</label>
                <select 
                  value={pushAudience}
                  onChange={(e) => setPushAudience(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-4 py-3 text-foreground focus:outline-none focus:border-neo-pink transition-colors"
                >
                  <option value="all">All Users</option>
                  <option value="creators">Creators Only</option>
                  <option value="fans">Fans Only</option>
                  <option value="unverified">Unverified Creators</option>
                  <option value="single">Specific User (Email / @username)</option>
                </select>
              </div>

              {pushAudience === 'single' && (
                <div ref={userPickerRef} className="relative">
                  <label className="block text-sm font-bold text-foreground mb-2">Target User</label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Search @username or email..."
                      value={pushTargetUser}
                      onFocus={() => setShowUserDropdown(true)}
                      onBlur={() => {
                        // Delay close so dropdown option click registers first
                        setTimeout(() => setShowUserDropdown(false), 150);
                      }}
                      onChange={(e) => {
                        setPushTargetUser(e.target.value);
                        setShowUserDropdown(true);
                      }}
                      autoComplete="off"
                      className="w-full bg-background border border-border rounded-xl pl-10 pr-4 py-3 text-foreground focus:outline-none focus:border-neo-pink transition-colors"
                    />
                  </div>
                  {showUserDropdown && (
                    <div className="absolute z-30 mt-1.5 w-full max-h-60 overflow-y-auto bg-surface border border-border rounded-xl shadow-2xl divide-y divide-border/50">
                      {filteredUsers.length > 0 ? (
                        filteredUsers.map((u) => {
                          const hasUsername = u.username && u.username !== 'N/A';
                          const selectValue = hasUsername ? u.username : u.email;
                          return (
                            <button
                              key={u.email}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setPushTargetUser(selectValue);
                                setShowUserDropdown(false);
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-background/80 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-foreground truncate">
                                  {hasUsername ? `@${u.username}` : u.email}
                                </div>
                                {hasUsername && (
                                  <div className="text-xs text-muted font-mono truncate">{u.email}</div>
                                )}
                              </div>
                              <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-background border border-border text-muted shrink-0">
                                {u.role}
                              </span>
                            </button>
                          );
                        })
                      ) : (
                        <div className="px-4 py-3 text-xs text-muted">
                          No matching users found. You can still type an exact email or username.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-sm font-bold text-foreground mb-2">Click URL (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. /explore or https://supertime.wtf/..."
                  value={pushUrl}
                  onChange={(e) => setPushUrl(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-4 py-3 text-foreground focus:outline-none focus:border-neo-pink transition-colors"
                />
              </div>

              <div className="rounded-xl border border-border bg-background/60 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-neo-pink" />
                    Auto-Generate Copy
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={genMode}
                    onChange={(e) => setGenMode(e.target.value as typeof genMode)}
                    className="flex-1 bg-background border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-neo-pink transition-colors"
                  >
                    <option value="philosophy">Supertime Philosophy</option>
                    <option value="day">Today / Day of Week</option>
                    <option value="month">This Month</option>
                    <option value="event">Event / Festival (e.g. New Year, Diwali)</option>
                    <option value="promo">Feature / Promo</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleGeneratePush}
                    disabled={isGeneratingPush}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-foreground text-background text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {isGeneratingPush ? (
                      <div className="w-4 h-4 border-2 border-background/30 border-t-background rounded-full animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {isGeneratingPush ? 'Generating...' : 'Generate'}
                  </button>
                </div>
                {(genMode === 'event' || genMode === 'promo') && (
                  <input
                    type="text"
                    placeholder={genMode === 'event' ? 'e.g. New Year, Diwali, Christmas...' : 'e.g. Live audio calls are now faster...'}
                    value={genOccasion}
                    onChange={(e) => setGenOccasion(e.target.value)}
                    className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-neo-pink transition-colors"
                  />
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="block text-sm font-bold text-foreground">Notification Title</label>
                  <button
                    type="button"
                    onClick={() => setPushTitle((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}{{name}}`)}
                    className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-background border border-border text-muted hover:text-foreground hover:border-foreground/30 transition-colors cursor-pointer"
                  >
                    + {'{{name}}'}
                  </button>
                </div>
                <input 
                  type="text" 
                  placeholder="e.g. Happy New Year, {{name}}!"
                  value={pushTitle}
                  onChange={(e) => setPushTitle(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-4 py-3 text-foreground focus:outline-none focus:border-neo-pink transition-colors"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="block text-sm font-bold text-foreground">Notification Message</label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPushBody((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}{{name}}`)}
                      className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-background border border-border text-muted hover:text-foreground hover:border-foreground/30 transition-colors cursor-pointer"
                    >
                      + {'{{name}}'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPushBody((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}{{handle}}`)}
                      className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-background border border-border text-muted hover:text-foreground hover:border-foreground/30 transition-colors cursor-pointer"
                    >
                      + {'{{handle}}'}
                    </button>
                  </div>
                </div>
                <textarea 
                  rows={3}
                  placeholder="Each user automatically sees their own name wherever you put {{name}}..."
                  value={pushBody}
                  onChange={(e) => setPushBody(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-4 py-3 text-foreground focus:outline-none focus:border-neo-pink transition-colors resize-none"
                />
                <p className="text-[11px] text-muted mt-1.5">
                  Broadcasts are personalized per user — <code className="font-mono text-foreground/80">{'{{name}}'}</code> and <code className="font-mono text-foreground/80">{'{{handle}}'}</code> are replaced with each recipient&apos;s own name on delivery.
                </p>
              </div>

              <div className="flex justify-start pt-2">
                <button 
                  onClick={handleSendPush}
                  disabled={isSendingPush}
                  className="bg-neo-pink hover:bg-neo-pink/90 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 transition-colors disabled:opacity-50"
                >
                  {isSendingPush ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <><Smartphone className="w-4 h-4" /> Send Push</>
                  )}
                </button>
              </div>
            </div>

            {/* Notification Preview */}
            <div className="bg-background border border-border rounded-xl p-6 flex flex-col items-center justify-center">
              <span className="text-xs font-bold uppercase tracking-widest text-muted mb-6">iOS Preview</span>
              <div className="w-full max-w-xs bg-[#1C1C1E] rounded-2xl p-4 shadow-xl border border-[#2C2C2E]">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-8 h-8 bg-neo-pink rounded-lg flex items-center justify-center text-white font-bold text-xs">S</div>
                  <div className="flex-1">
                    <span className="text-white/50 text-xs font-medium uppercase">Supertime</span>
                  </div>
                  <span className="text-white/50 text-xs">now</span>
                </div>
                <h4 className="text-white font-bold text-sm mb-1">
                  {pushTitle ? applyPreviewTokens(pushTitle) : 'Notification Title'}
                </h4>
                <p className="text-white/80 text-sm leading-snug line-clamp-2">
                  {pushBody
                    ? applyPreviewTokens(pushBody)
                    : 'This is how your message will appear on their lock screen.'}
                </p>
              </div>
              <p className="text-[11px] text-muted mt-4">
                Preview shown for <span className="text-foreground font-medium">{previewRecipient.name}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
