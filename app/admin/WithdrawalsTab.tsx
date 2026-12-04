'use client';

import React, { useState } from 'react';
import { CheckCircle2, XCircle, Server, Wallet, Clock } from 'lucide-react';
import { useConfirmDialog } from '../components/ConfirmDialog';
import { useAlertDialog } from '../components/AlertDialog';
import { AdminConfig, AdminWithdrawal, formatRelativeTime } from './types';

interface WithdrawalsTabProps {
  withdrawals: AdminWithdrawal[];
  config: AdminConfig | null;
  onRefresh: () => void;
  onInspectUser: (email: string) => void;
}

export default function WithdrawalsTab({
  withdrawals,
  config,
  onRefresh,
  onInspectUser,
}: WithdrawalsTabProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const { confirm, ConfirmDialog } = useConfirmDialog();
  const { alert: customAlert, AlertDialog } = useAlertDialog();

  const handleWithdrawal = async (
    withdrawalId: string,
    action: 'mark_withdrawal_paid' | 'reject_withdrawal',
    email: string,
    amount: number
  ) => {
    const isReject = action === 'reject_withdrawal';
    const ok = await confirm({
      title: isReject ? 'Reject Withdrawal?' : 'Mark Withdrawal Paid?',
      message: isReject
        ? `Reject ₹${amount} payout for ${email}? The funds will be refunded to their withdrawable balance.`
        : `Confirm you have sent ₹${amount} via UPI to ${email}?`,
      confirmLabel: isReject ? 'Reject & Refund' : 'Mark Paid',
      cancelLabel: 'Cancel',
      variant: isReject ? 'danger' : 'default',
    });
    if (!ok) return;

    setBusyId(withdrawalId);
    try {
      const res = await fetch('/api/admin/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, withdrawalId }),
      });
      if (res.ok) {
        customAlert({
          title: 'Updated',
          message: isReject ? 'Withdrawal rejected and refunded.' : 'Withdrawal marked as paid!',
          variant: 'success',
        });
        onRefresh();
      } else {
        const err = await res.json().catch(() => ({}));
        customAlert({
          title: 'Error',
          message: err.error || 'Failed to update withdrawal.',
          variant: 'error',
        });
      }
    } catch {
      customAlert({
        title: 'Error',
        message: 'Network error updating withdrawal.',
        variant: 'error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const pending = withdrawals.filter((w) => w.status === 'PENDING');
  const pendingTotal = pending.reduce((sum, w) => sum + (Number(w.amount) || 0), 0);

  return (
    <div className="space-y-8">
      {/* PAYOUT QUEUE */}
      <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm">
        <div className="p-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-background/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-foreground">Withdrawal Queue</h2>
              <p className="text-xs text-muted">
                {pending.length} pending · ₹{pendingTotal.toLocaleString()} total awaiting payout
              </p>
            </div>
          </div>
          <span className="text-xs font-mono bg-background border border-border px-3 py-1.5 rounded-full text-muted">
            {withdrawals.length} Total Requests
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface text-muted uppercase font-bold text-xs border-b border-border">
              <tr>
                <th className="p-4">Creator</th>
                <th className="p-4">UPI ID</th>
                <th className="p-4">Amount</th>
                <th className="p-4">Requested</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {withdrawals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-muted">
                    No withdrawal requests yet.
                  </td>
                </tr>
              ) : (
                withdrawals.map((w) => (
                  <tr key={w.id} className="hover:bg-background/50 transition-colors">
                    <td className="p-4">
                      <button
                        onClick={() => onInspectUser(w.email)}
                        className="font-mono text-xs text-foreground hover:text-neo-pink underline decoration-dotted cursor-pointer"
                      >
                        {w.email}
                      </button>
                    </td>
                    <td className="p-4 font-mono text-xs text-foreground">{w.upiId}</td>
                    <td className="p-4 font-bold text-emerald-500 font-mono">₹{w.amount}</td>
                    <td className="p-4 text-xs text-muted">
                      <div className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatRelativeTime(w.timestamp)}
                      </div>
                    </td>
                    <td className="p-4">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                          w.status === 'PENDING'
                            ? 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                            : w.status === 'COMPLETED'
                            ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                            : 'bg-red-500/10 text-red-500 border-red-500/20'
                        }`}
                      >
                        {w.status}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      {w.status === 'PENDING' ? (
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() =>
                              handleWithdrawal(w.id, 'mark_withdrawal_paid', w.email, w.amount)
                            }
                            disabled={busyId === w.id}
                            className="inline-flex items-center gap-1 bg-emerald-500/10 hover:bg-emerald-500 text-emerald-500 hover:text-white border border-emerald-500/30 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Pay
                          </button>
                          <button
                            onClick={() =>
                              handleWithdrawal(w.id, 'reject_withdrawal', w.email, w.amount)
                            }
                            disabled={busyId === w.id}
                            className="inline-flex items-center gap-1 bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white border border-red-500/30 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted font-mono">
                          {w.processedAt ? formatRelativeTime(w.processedAt) : 'Processed'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* INFRASTRUCTURE CONFIG STATUS */}
      <div className="bg-surface border border-border rounded-2xl p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
            <Server className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-foreground">Infrastructure & Keys Status</h3>
            <p className="text-xs text-muted">Runtime environment checks for core services</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <StatusItem label="Vercel KV (Redis)" ok={Boolean(config?.kvConnected)} detail={config?.kvConnected ? 'Connected' : 'In-Memory Fallback'} />
          <StatusItem label="Ably Realtime" ok={Boolean(config?.ablyConfigured)} detail={config?.ablyConfigured ? 'Configured' : 'Missing ABLY_API_KEY'} />
          <StatusItem label="Razorpay Payments" ok={Boolean(config?.razorpayConfigured)} detail={config?.razorpayConfigured ? 'Configured' : 'Missing Secret'} />
          <StatusItem label="Resend Email" ok={Boolean(config?.resendConfigured)} detail={config?.resendConfigured ? 'Configured' : 'Missing RESEND_API_KEY'} />
          <StatusItem label="Agora App ID" ok={Boolean(config?.agoraAppId && config.agoraAppId !== 'MISSING')} detail={config?.agoraAppId || 'Checking...'} />
          <StatusItem label="Agora Certificate" ok={Boolean(config?.agoraCert && !config.agoraCert.startsWith('MISSING'))} detail={config?.agoraCert || 'Checking...'} />
        </div>
      </div>

      {ConfirmDialog}
      {AlertDialog}
    </div>
  );
}

function StatusItem({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <div className="bg-background border border-border rounded-xl p-3.5 flex items-center justify-between gap-3">
      <div>
        <div className="font-semibold text-foreground">{label}</div>
        <div className="text-[11px] font-mono text-muted mt-0.5">{detail}</div>
      </div>
      <span
        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
          ok ? 'bg-emerald-500' : 'bg-amber-500'
        }`}
      />
    </div>
  );
}
