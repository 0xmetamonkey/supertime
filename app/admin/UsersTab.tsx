'use client';

import { useMemo, useState } from 'react';
import { Search, Activity, Radio } from 'lucide-react';
import { useConfirmDialog } from '../components/ConfirmDialog';
import { useAlertDialog } from '../components/AlertDialog';
import { AdminUser, formatRelativeTime } from './types';

interface UsersTabProps {
  users: AdminUser[];
  loading: boolean;
  onRefresh: () => void;
  onInspectUser: (email: string) => void;
}

export default function UsersTab({
  users,
  loading,
  onRefresh,
  onInspectUser,
}: UsersTabProps) {
  const [actionLoading, setActionLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'Creator' | 'Caller'>('all');
  const [giveTargetEmail, setGiveTargetEmail] = useState<string | null>(null);
  const [giveAmount, setGiveAmount] = useState('1000');

  const { confirm, ConfirmDialog } = useConfirmDialog();
  const { alert: customAlert, AlertDialog } = useAlertDialog();

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.lastPath || '').toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, search]);

  const handleAction = async (
    action: string,
    email: string,
    amount?: number,
    plan?: string
  ) => {
    const label = action === 'set_plan' ? `set ${plan} plan for` : action;
    const ok = await confirm({
      title: `${label.charAt(0).toUpperCase() + label.slice(1)}?`,
      message: `Are you sure you want to ${label} ${email}?`,
      confirmLabel: 'Confirm',
      cancelLabel: 'Cancel',
      variant: action === 'delete' || action === 'disable' ? 'danger' : 'default',
    });
    if (!ok) return;
    setActionLoading(true);
    try {
      const res = await fetch('/api/admin/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, email, amount, plan }),
      });
      if (res.ok) {
        customAlert({
          title: 'Success',
          message: 'Action completed successfully!',
          variant: 'success',
        });
        onRefresh();
      } else {
        customAlert({
          title: 'Action Failed',
          message: 'Failed to execute the requested admin action.',
          variant: 'error',
        });
      }
    } catch {
      customAlert({
        title: 'Error',
        message: 'An error occurred while executing the action.',
        variant: 'error',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const submitGive = async () => {
    if (!giveTargetEmail) return;
    const parsed = parseInt(giveAmount, 10);
    if (isNaN(parsed) || parsed <= 0) {
      customAlert({
        title: 'Invalid Amount',
        message: 'Enter a positive whole number of Credits.',
        variant: 'warning',
      });
      return;
    }
    const target = giveTargetEmail;
    setGiveTargetEmail(null);
    await handleAction('give', target, parsed);
  };

  if (loading && users.length === 0) {
    return <div className="p-10 text-muted">Loading Users...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="bg-surface border border-border rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-2">
          {(['all', 'Creator', 'Caller'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRoleFilter(r)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                roleFilter === r
                  ? 'bg-foreground text-background'
                  : 'bg-background border border-border text-muted hover:text-foreground'
              }`}
            >
              {r === 'all' ? `All (${users.length})` : r === 'Creator' ? 'Creators' : 'Callers'}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search email, username, route..."
            className="w-full bg-background border border-border rounded-xl pl-9 pr-3 py-2 text-xs text-foreground focus:outline-none focus:border-neo-pink"
          />
        </div>
      </div>

      <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm">
        <div className="p-5 border-b border-border flex justify-between items-center bg-background/50">
          <h2 className="text-lg font-bold text-foreground">Registered Users</h2>
          <span className="bg-background border border-border text-muted px-3 py-1 rounded-full text-xs font-mono font-medium">
            {filteredUsers.length} Shown
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface text-muted uppercase font-bold text-xs tracking-wider border-b border-border">
              <tr>
                <th className="p-4">User</th>
                <th className="p-4">Role</th>
                <th className="p-4">Balance / Earned</th>
                <th className="p-4">Last Activity</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredUsers.map((u) => (
                <tr key={u.email} className="hover:bg-background/50 transition-colors">
                  <td className="p-4">
                    <button
                      onClick={() => onInspectUser(u.email)}
                      className="text-left group cursor-pointer"
                    >
                      <div className="font-bold text-foreground group-hover:text-neo-pink flex items-center gap-1.5">
                        {u.username !== 'N/A' ? u.username : 'No username'}
                        {u.isLive && (
                          <span className="inline-flex items-center gap-1 text-[10px] bg-neo-pink/10 text-neo-pink px-1.5 py-0.5 rounded font-bold">
                            <Radio className="w-2.5 h-2.5 animate-pulse" /> LIVE
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-muted text-xs">{u.email}</div>
                    </button>
                  </td>
                  <td className="p-4">
                    <div className="flex flex-col gap-1 items-start">
                      <span
                        className={`px-2.5 py-1 rounded-md text-[10px] uppercase tracking-widest font-bold ${
                          u.role === 'Creator'
                            ? 'bg-neo-pink/10 text-neo-pink border border-neo-pink/20'
                            : 'bg-background border border-border text-muted'
                        }`}
                      >
                        {u.role}
                      </span>
                      <select
                        value={u.plan || 'free'}
                        disabled={actionLoading}
                        onChange={(e) => void handleAction('set_plan', u.email, undefined, e.target.value)}
                        aria-label={`Plan tier for ${u.email}`}
                        className="bg-surface border border-border rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-foreground cursor-pointer"
                      >
                        <option value="free">Free</option>
                        <option value="pro">Pro</option>
                        <option value="pro_plus">Pro Plus</option>
                        <option value="enterprise">Enterprise</option>
                      </select>
                    </div>
                  </td>
                  <td className="p-4 font-mono text-xs">
                    <div className="text-emerald-500 font-bold">{u.balance} Credits</div>
                    {u.withdrawable > 0 && (
                      <div className="text-muted">₹{u.withdrawable} earn</div>
                    )}
                  </td>
                  <td className="p-4 text-xs">
                    <div className="text-foreground font-mono">
                      {formatRelativeTime(u.lastSeenAt)}
                    </div>
                    {u.lastPath && (
                      <div className="text-[11px] font-mono text-muted truncate max-w-[160px]">
                        {u.lastPath} {u.lastEvent ? `(${u.lastEvent})` : ''}
                      </div>
                    )}
                  </td>
                  <td className="p-4">
                    <div className="flex flex-col gap-1 items-start">
                      {u.isVerified && (
                        <span className="bg-blue-500/10 text-blue-500 border border-blue-500/20 px-2 py-0.5 rounded text-[10px] font-bold uppercase">
                          Verified
                        </span>
                      )}
                      {u.isDisabled && (
                        <span className="bg-red-500/10 text-red-500 border border-red-500/20 px-2 py-0.5 rounded text-[10px] font-bold uppercase">
                          Disabled
                        </span>
                      )}
                      {!u.isVerified && !u.isDisabled && (
                        <span className="bg-background border border-border text-muted px-2 py-0.5 rounded text-[10px] font-bold uppercase">
                          Active
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="p-4 text-right">
                    <div className="flex justify-end gap-1.5 flex-wrap">
                      <button
                        onClick={() => onInspectUser(u.email)}
                        className="bg-surface hover:bg-background text-foreground border border-border px-2.5 py-1.5 rounded-lg font-bold text-xs inline-flex items-center gap-1 transition-colors cursor-pointer"
                        title="Inspect user timeline"
                      >
                        <Activity className="w-3 h-3 text-neo-pink" />
                        Logs
                      </button>
                      <button
                        onClick={() => {
                          setGiveAmount('1000');
                          setGiveTargetEmail(u.email);
                        }}
                        className="bg-surface hover:bg-green-500/10 text-green-500 border border-border hover:border-green-500/30 px-2.5 py-1.5 rounded-lg font-bold text-xs transition-colors cursor-pointer"
                        disabled={actionLoading}
                      >
                        + $
                      </button>

                      {u.isVerified ? (
                        <button
                          onClick={() => handleAction('unverify', u.email)}
                          className="bg-surface hover:bg-background text-muted border border-border px-2.5 py-1.5 rounded-lg font-bold text-xs transition-colors cursor-pointer"
                          disabled={actionLoading}
                        >
                          Unverify
                        </button>
                      ) : (
                        <button
                          onClick={() => handleAction('verify', u.email)}
                          className="bg-surface hover:bg-blue-500/10 text-blue-500 border border-border hover:border-blue-500/30 px-2.5 py-1.5 rounded-lg font-bold text-xs transition-colors cursor-pointer"
                          disabled={actionLoading}
                        >
                          Verify
                        </button>
                      )}

                      {u.isDisabled ? (
                        <button
                          onClick={() => handleAction('enable', u.email)}
                          className="bg-surface hover:bg-green-500/10 text-green-500 border border-border hover:border-green-500/30 px-2.5 py-1.5 rounded-lg font-bold text-xs transition-colors cursor-pointer"
                          disabled={actionLoading}
                        >
                          Enable
                        </button>
                      ) : (
                        <button
                          onClick={() => handleAction('disable', u.email)}
                          className="bg-surface hover:bg-red-500/10 text-red-500 border border-border hover:border-red-500/30 px-2.5 py-1.5 rounded-lg font-bold text-xs transition-colors cursor-pointer"
                          disabled={actionLoading}
                        >
                          Ban
                        </button>
                      )}

                      <button
                        onClick={() => handleAction('delete', u.email)}
                        className="bg-surface hover:bg-red-500 text-red-500 hover:text-white border border-border hover:border-red-500 px-2.5 py-1.5 rounded-lg font-bold text-xs transition-colors cursor-pointer"
                        disabled={actionLoading}
                      >
                        DEL
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {giveTargetEmail && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setGiveTargetEmail(null)}
          />
          <div className="relative bg-surface border border-border rounded-2xl p-6 w-full max-w-sm shadow-2xl space-y-4 z-10">
            <h3 className="text-lg font-bold text-foreground">Grant Credits</h3>
            <p className="text-xs text-muted font-mono break-all">{giveTargetEmail}</p>
            <input
              type="number"
              value={giveAmount}
              onChange={(e) => setGiveAmount(e.target.value)}
              className="w-full bg-background border border-border rounded-xl px-4 py-2.5 text-sm font-mono text-foreground focus:outline-none focus:border-neo-pink"
              placeholder="Amount in Credits"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setGiveTargetEmail(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-border text-muted hover:text-foreground cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={submitGive}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 text-white hover:bg-emerald-600 cursor-pointer"
              >
                Send Credits
              </button>
            </div>
          </div>
        </div>
      )}

      {ConfirmDialog}
      {AlertDialog}
    </div>
  );
}
