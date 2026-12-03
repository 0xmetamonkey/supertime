'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Compass,
  Rocket,
  Sparkles,
  MapPin,
  Heart,
  Check,
  Loader2,
  Pencil,
  Users,
  Trash2,
} from 'lucide-react';
import {
  MoveDirection,
  MoveMeConfig,
  MoveMeSupporter,
  INWARD_MOVE_PRESETS,
  OUTWARD_MOVE_PRESETS,
} from '@/app/lib/moveme';

interface MoveMeModalProps {
  isOpen: boolean;
  onClose: () => void;
  username: string;
  profileImage?: string;
  moveMe?: MoveMeConfig | null;
  supporters?: MoveMeSupporter[];
  isOwner?: boolean;
  isPreview?: boolean;
  onMoveUpdated?: (next: MoveMeConfig | null) => void;
  onDonationSuccess?: (
    supporter: MoveMeSupporter,
    newRaisedAmount: number,
    newSupportersCount: number
  ) => void;
}

export default function MoveMeModal({
  isOpen,
  onClose,
  username,
  profileImage = '',
  moveMe = null,
  supporters = [],
  isOwner = false,
  isPreview = false,
  onMoveUpdated,
  onDonationSuccess,
}: MoveMeModalProps) {
  const [amount, setAmount] = useState('99');
  const [donorName, setDonorName] = useState('');
  const [donorNote, setDonorNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Owner inline editing state
  const [isEditing, setIsEditing] = useState(false);
  const [editDirection, setEditDirection] = useState<MoveDirection>(
    moveMe?.direction || 'outward'
  );
  const [editDestination, setEditDestination] = useState(
    moveMe?.destination || ''
  );
  const [editNote, setEditNote] = useState(moveMe?.note || '');
  const [editGoal, setEditGoal] = useState(
    moveMe?.goalAmount ? String(moveMe.goalAmount) : ''
  );
  const [savingMove, setSavingMove] = useState(false);

  // Sync editor fields when moveMe changes or modal opens
  useEffect(() => {
    if (isOpen) {
      setEditDirection(moveMe?.direction || 'outward');
      setEditDestination(moveMe?.destination || '');
      setEditNote(moveMe?.note || '');
      setEditGoal(moveMe?.goalAmount ? String(moveMe.goalAmount) : '');
      setErrorMsg('');
      setSuccess(false);
      // If owner opens modal and hasn't set a move yet, open straight into editor
      setIsEditing(Boolean(isOwner && !isPreview && !moveMe?.destination));
    }
  }, [isOpen, moveMe, isOwner, isPreview]);

  // ESC key dismissal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const activeDirection: MoveDirection = moveMe?.direction || 'outward';
  const activeDestination = moveMe?.destination || '';
  const raisedAmount = Number(moveMe?.raisedAmount) || 0;
  const supportersCount = Number(moveMe?.supportersCount) || 0;
  const goalAmount = Number(moveMe?.goalAmount) || 0;
  const progressPercent =
    goalAmount > 0 ? Math.min(100, Math.round((raisedAmount / goalAmount) * 100)) : 0;

  const isMars = activeDestination.toLowerCase().includes('mars');

  const handleSaveMove = async () => {
    const trimmedDest = editDestination.trim();
    if (!trimmedDest) {
      setErrorMsg('Tell people where or what you are moving toward.');
      return;
    }
    setSavingMove(true);
    setErrorMsg('');
    try {
      const payload: MoveMeConfig = {
        direction: editDirection,
        destination: trimmedDest.slice(0, 120),
        note: editNote.trim().slice(0, 280),
        goalAmount: editGoal && Number(editGoal) > 0 ? Math.round(Number(editGoal)) : 0,
        raisedAmount: moveMe?.raisedAmount || 0,
        supportersCount: moveMe?.supportersCount || 0,
      };
      const res = await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moveMe: payload }),
      });
      if (!res.ok) throw new Error('Failed to save move');
      const data = await res.json();
      const savedMove = data.moveMe || payload;
      onMoveUpdated?.(savedMove);
      setIsEditing(false);
    } catch (err) {
      console.error('Save move error:', err);
      setErrorMsg('Could not save your move. Please try again.');
    } finally {
      setSavingMove(false);
    }
  };

  const handleClearMove = async () => {
    setSavingMove(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/studio/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moveMe: null }),
      });
      if (!res.ok) throw new Error('Failed to clear move');
      onMoveUpdated?.(null);
      setIsEditing(false);
    } catch (err) {
      console.error('Clear move error:', err);
      setErrorMsg('Could not clear your move. Please try again.');
    } finally {
      setSavingMove(false);
    }
  };

  const handleDonate = async () => {
    const parsedAmount = parseInt(amount, 10);
    if (!parsedAmount || parsedAmount < 1) return;

    if (isPreview) {
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        onClose();
      }, 1500);
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/payment/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: parsedAmount,
          creatorUsername: username,
          type: 'move',
          moveDirection: activeDirection,
          moveDestination: activeDestination || 'Next Move',
          donorName: donorName.trim() || 'Anonymous',
          donorNote: donorNote.trim(),
        }),
      });
      const order = await res.json();
      if (!order.orderId) {
        setErrorMsg(order.error || 'Unable to start payment.');
        setSubmitting(false);
        return;
      }

      interface RazorpaySuccessResponse {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }
      type RazorpayWindow = Window & {
        Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
      };

      const loadRazorpay = () =>
        new Promise<boolean>((resolve) => {
          if ((window as RazorpayWindow).Razorpay) return resolve(true);
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.onload = () => resolve(true);
          script.onerror = () => resolve(false);
          document.body.appendChild(script);
        });

      const isLoaded = await loadRazorpay();
      if (!isLoaded) {
        throw new Error('Razorpay SDK failed to load.');
      }

      const moveDesc = activeDestination
        ? `Move @${username} → ${activeDestination}`
        : `Move @${username}`;

      const options = {
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: `Move @${username}`,
        description: `₹${parsedAmount} · ${moveDesc}`,
        handler: async (response: RazorpaySuccessResponse) => {
          try {
            const verifyRes = await fetch('/api/payment/purchase', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'verify',
                amount: parsedAmount,
                creatorUsername: username,
                buyerName: donorName.trim() || undefined,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes.json();
            if (verifyRes.ok && verifyData.success) {
              const newSupporter: MoveMeSupporter = verifyData.supporter || {
                id: response.razorpay_payment_id,
                name: donorName.trim() || 'Anonymous',
                amount: parsedAmount,
                message: donorNote.trim(),
                direction: activeDirection,
                destination: activeDestination || 'Next Move',
                timestamp: Date.now(),
              };
              const nextRaised =
                verifyData.moveMe?.raisedAmount ?? raisedAmount + parsedAmount;
              const nextCount =
                verifyData.moveMe?.supportersCount ?? supportersCount + 1;
              onDonationSuccess?.(newSupporter, nextRaised, nextCount);
            }
            setSuccess(true);
            setAmount('99');
            setDonorNote('');
            setSubmitting(false);
            setTimeout(() => {
              setSuccess(false);
              onClose();
            }, 2200);
          } catch (verifyErr) {
            console.error('Move verify error:', verifyErr);
            setSubmitting(false);
            setErrorMsg('Payment verification failed. Please contact support if charged.');
          }
        },
        modal: { ondismiss: () => setSubmitting(false) },
        theme: { color: '#000000' },
      };

      const RazorpayConstructor = (window as RazorpayWindow).Razorpay;
      if (!RazorpayConstructor) {
        throw new Error('Razorpay SDK failed to initialize.');
      }
      const rzp = new RazorpayConstructor(options);
      rzp.open();
    } catch (err) {
      console.error('Move Me payment error:', err);
      setErrorMsg('Something went wrong starting payment.');
      setSubmitting(false);
    }
  };

  const presets =
    editDirection === 'inward' ? INWARD_MOVE_PRESETS : OUTWARD_MOVE_PRESETS;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[400] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ y: '100%', opacity: 0.8 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="bg-surface dark:bg-surface border border-border/80 dark:border-white/10 rounded-t-3xl sm:rounded-2xl shadow-2xl p-6 w-full sm:max-w-md max-h-[90vh] overflow-y-auto"
          >
            {/* Mobile drag handle */}
            <div className="w-10 h-1 bg-border rounded-full mx-auto mb-4 sm:hidden" />

            {/* Modal Header */}
            <div className="flex justify-between items-start mb-5">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full overflow-hidden border border-border bg-background shrink-0">
                  {profileImage ? (
                    <img
                      src={profileImage}
                      alt={username}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={`https://api.dicebear.com/7.x/initials/svg?seed=${username}`}
                      alt={username}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-semibold text-foreground flex items-center gap-1.5">
                    <span>Move @{username}</span>
                    {activeDirection === 'inward' ? (
                      <Compass className="w-4 h-4 text-amber-500" />
                    ) : (
                      <Rocket className="w-4 h-4 text-emerald-500" />
                    )}
                  </h3>
                  <p className="text-xs text-muted">
                    {activeDestination
                      ? activeDirection === 'inward'
                        ? 'Moving inwards · gear, studio & craft'
                        : 'Moving outwards · places & horizons'
                      : 'Fuel their next inward or outward move'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {isOwner && !isPreview && (
                  <button
                    type="button"
                    onClick={() => setIsEditing((v) => !v)}
                    className="px-2.5 py-1.5 rounded-full text-[11px] font-semibold border border-border hover:border-foreground/30 text-foreground flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>{isEditing ? 'Back' : activeDestination ? 'Edit' : 'Set Move'}</span>
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="w-8 h-8 rounded-full hover:bg-foreground/5 flex items-center justify-center text-muted hover:text-foreground transition-colors cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs font-medium text-rose-500">
                {errorMsg}
              </div>
            )}

            {isEditing ? (
              /* ── OWNER INLINE EDITOR ── */
              <div className="space-y-4">
                <div>
                  <label className="text-[11px] font-semibold text-muted uppercase tracking-wider block mb-2">
                    Direction of your move
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditDirection('inward')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        editDirection === 'inward'
                          ? 'bg-amber-500/10 border-amber-500/50 text-foreground'
                          : 'bg-background border-border text-muted hover:text-foreground'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground mb-0.5">
                        <Compass className="w-3.5 h-3.5 text-amber-500" />
                        <span>Moving Inwards</span>
                      </div>
                      <p className="text-[11px] text-muted leading-snug">
                        Studio monitors, gear, craft, retreat
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditDirection('outward')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        editDirection === 'outward'
                          ? 'bg-emerald-500/10 border-emerald-500/50 text-foreground'
                          : 'bg-background border-border text-muted hover:text-foreground'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground mb-0.5">
                        <Rocket className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Moving Outwards</span>
                      </div>
                      <p className="text-[11px] text-muted leading-snug">
                        Himachal, Goa, residency, Mars
                      </p>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-muted uppercase tracking-wider block mb-2">
                    {editDirection === 'inward'
                      ? 'What do you need inward?'
                      : 'Where are you moving?'}
                  </label>
                  <input
                    type="text"
                    value={editDestination}
                    onChange={(e) => setEditDestination(e.target.value)}
                    placeholder={
                      editDirection === 'inward'
                        ? 'e.g. Studio monitors'
                        : 'e.g. Himachal, Goa, or Mars'
                    }
                    maxLength={120}
                    className="w-full bg-background text-foreground border border-border rounded-xl px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:border-foreground transition-colors"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {presets.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setEditDestination(preset)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-background border border-border hover:border-foreground/40 text-muted hover:text-foreground transition-colors cursor-pointer"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-muted uppercase tracking-wider block mb-2">
                    Why this move? (optional)
                  </label>
                  <textarea
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder={
                      editDirection === 'inward'
                        ? 'Mixing the new EP and need proper monitors...'
                        : 'Packing bags for the hills / actually Mars ;p'
                    }
                    rows={2}
                    maxLength={280}
                    className="w-full bg-background text-foreground border border-border rounded-xl px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:border-foreground transition-colors resize-none"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-muted uppercase tracking-wider block mb-2">
                    Target Goal in ₹ (optional)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">
                      ₹
                    </span>
                    <input
                      type="number"
                      value={editGoal}
                      onChange={(e) => setEditGoal(e.target.value)}
                      placeholder="Leave blank for open-ended"
                      min="0"
                      className="w-full bg-background text-foreground border border-border rounded-xl pl-8 pr-4 py-2.5 text-sm font-medium focus:outline-none focus:border-foreground transition-colors"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  {moveMe?.destination && (
                    <button
                      type="button"
                      onClick={handleClearMove}
                      disabled={savingMove}
                      className="px-3.5 py-3 rounded-xl border border-border text-rose-500 hover:bg-rose-500/10 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveMove}
                    disabled={savingMove || !editDestination.trim()}
                    className="flex-1 bg-foreground text-background font-semibold py-3 rounded-xl text-sm disabled:opacity-50 hover:opacity-90 flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    {savingMove ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Save Move</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              /* ── DONATION / BACKING VIEW ── */
              <>
                {activeDestination ? (
                  <div className="mb-5 p-4 rounded-2xl bg-background border border-border">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider border ${
                          activeDirection === 'inward'
                            ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25'
                            : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                        }`}
                      >
                        {activeDirection === 'inward' ? (
                          <>
                            <Sparkles className="w-3 h-3" />
                            Moving Inwards
                          </>
                        ) : (
                          <>
                            {isMars ? (
                              <Rocket className="w-3 h-3" />
                            ) : (
                              <MapPin className="w-3 h-3" />
                            )}
                            Moving Outwards
                          </>
                        )}
                      </span>
                      {supportersCount > 0 && (
                        <span className="text-[11px] font-medium text-muted flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          {supportersCount}{' '}
                          {supportersCount === 1 ? 'backer' : 'backers'}
                        </span>
                      )}
                    </div>

                    <h4 className="text-base font-semibold text-foreground tracking-tight">
                      {activeDirection === 'inward'
                        ? `Needs: ${activeDestination}`
                        : `Destination: ${activeDestination}`}
                    </h4>

                    {moveMe?.note && (
                      <p className="text-xs text-muted mt-1 leading-relaxed">
                        {moveMe.note}
                      </p>
                    )}

                    {(goalAmount > 0 || raisedAmount > 0) && (
                      <div className="mt-3 pt-3 border-t border-border/70">
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-semibold text-foreground">
                            ₹{raisedAmount.toLocaleString()} raised
                          </span>
                          {goalAmount > 0 && (
                            <span className="text-muted">
                              of ₹{goalAmount.toLocaleString()} ({progressPercent}%)
                            </span>
                          )}
                        </div>
                        {goalAmount > 0 && (
                          <div className="w-full h-1.5 bg-surface rounded-full overflow-hidden border border-border/50">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                activeDirection === 'inward'
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                              }`}
                              style={{ width: `${progressPercent}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mb-5 p-3.5 rounded-2xl bg-background border border-border/70 text-xs text-muted leading-relaxed">
                    Back <strong className="text-foreground">@{username}</strong>{' '}
                    on their next creative or physical move — whether it&apos;s
                    studio gear inwards or a ticket somewhere far outwards.
                  </div>
                )}

                {/* Preset Amounts */}
                <div className="mb-4">
                  <label className="text-[11px] font-semibold text-muted uppercase tracking-wider block mb-2">
                    Select an amount
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[99, 299, 499, 999].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setAmount(String(amt))}
                        className={`py-2.5 rounded-xl text-sm font-semibold border transition-all cursor-pointer ${
                          amount === String(amt)
                            ? 'bg-foreground text-background border-foreground shadow-xs'
                            : 'bg-background border-border hover:border-foreground/30 text-foreground'
                        }`}
                      >
                        ₹{amt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Amount Input */}
                <div className="mb-4">
                  <label className="text-[11px] font-semibold text-muted uppercase tracking-wider block mb-2">
                    Or enter custom amount
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">
                      ₹
                    </span>
                    <input
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="Enter amount"
                      min="1"
                      className="w-full bg-background text-foreground border border-border rounded-xl pl-8 pr-4 py-2.5 text-sm font-medium focus:outline-none focus:border-foreground transition-colors"
                    />
                  </div>
                </div>

                {/* Optional Supporter Name & Note */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-5">
                  <input
                    type="text"
                    value={donorName}
                    onChange={(e) => setDonorName(e.target.value)}
                    placeholder="Your name (optional)"
                    maxLength={60}
                    className="w-full bg-background text-foreground border border-border rounded-xl px-3.5 py-2 text-xs font-medium focus:outline-none focus:border-foreground transition-colors"
                  />
                  <input
                    type="text"
                    value={donorNote}
                    onChange={(e) => setDonorNote(e.target.value)}
                    placeholder={
                      activeDestination
                        ? `Note for ${activeDestination}...`
                        : 'Leave a note (optional)'
                    }
                    maxLength={140}
                    className="w-full bg-background text-foreground border border-border rounded-xl px-3.5 py-2 text-xs font-medium focus:outline-none focus:border-foreground transition-colors"
                  />
                </div>

                {/* Submit CTA */}
                <button
                  type="button"
                  onClick={handleDonate}
                  disabled={submitting || !amount || parseInt(amount, 10) < 1}
                  className="w-full bg-foreground text-background font-semibold py-3 rounded-xl text-sm disabled:opacity-50 hover:opacity-90 flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-[0.99]"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Processing...</span>
                    </>
                  ) : success ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400" />
                      <span>Move Fueled! Thank you ❤️</span>
                    </>
                  ) : (
                    <>
                      <Heart className="w-4 h-4 fill-current" />
                      <span>
                        {amount && parseInt(amount, 10) > 0
                          ? activeDestination
                            ? `Send ₹${amount} toward ${activeDestination}`
                            : `Send ₹${amount} to Move @${username}`
                          : `Move @${username}`}
                      </span>
                    </>
                  )}
                </button>

                {/* Recent Move Backers */}
                {supporters.length > 0 && (
                  <div className="mt-5 pt-4 border-t border-border/70">
                    <p className="text-[11px] font-semibold text-muted uppercase tracking-wider mb-2.5">
                      Recent Move Backers
                    </p>
                    <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                      {supporters.slice(0, 5).map((s) => (
                        <div
                          key={s.id}
                          className="flex items-start justify-between gap-3 text-xs bg-background border border-border/60 rounded-xl px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground truncate">
                              {s.name || 'Anonymous'}
                            </p>
                            {s.message && (
                              <p className="text-[11px] text-muted truncate">
                                &ldquo;{s.message}&rdquo;
                              </p>
                            )}
                          </div>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                            ₹{s.amount}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
