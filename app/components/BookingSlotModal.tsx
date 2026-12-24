'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Clock, Loader2, ShoppingBag, X } from 'lucide-react';

interface TimeSlot {
  time: string;
  label: string;
  available: boolean;
  reason?: 'booked' | 'unavailable';
}

interface BookingSlotModalProps {
  username: string;
  bookingTemplate: {
    id: string;
    name: string;
    price: number;
    duration?: string | number;
    sliderBooking?: { unit: string; duration: number; callType: string };
  };
  isLoggedIn: boolean;
  buying: boolean;
  initialDate?: string;
  initialTime?: string;
  guestName: string;
  guestEmail: string;
  onGuestNameChange: (val: string) => void;
  onGuestEmailChange: (val: string) => void;
  onClose: () => void;
  onConfirm: (details: { date: string; time: string; guestName: string; guestEmail: string }) => void;
  onWarn: (title: string, message: string) => void;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function downloadIcsFile(filename: string, icsContent: string): void {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function BookingSlotModal({
  username,
  bookingTemplate,
  isLoggedIn,
  buying,
  initialDate = '',
  initialTime = '',
  guestName,
  guestEmail,
  onGuestNameChange,
  onGuestEmailChange,
  onClose,
  onConfirm,
  onWarn,
}: BookingSlotModalProps) {
  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const quickDays = useMemo(() => {
    const out: { iso: string; weekday: string; dayNum: string; month: string }[] = [];
    const base = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
      out.push({
        iso: toIsoDate(d),
        weekday: i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: String(d.getDate()),
        month: d.toLocaleDateString('en-US', { month: 'short' }),
      });
    }
    return out;
  }, []);

  const [date, setDate] = useState(initialDate || todayIso);
  const [time, setTime] = useState(initialTime);
  const [slots, setSlots] = useState<TimeSlot[]>([]);
  const [dayEnabled, setDayEnabled] = useState(true);
  const [bookedCount, setBookedCount] = useState(0);
  const [loadedDate, setLoadedDate] = useState<string>('');
  const loadingSlots = Boolean(date) && loadedDate !== date;

  const isMultiDay =
    bookingTemplate.sliderBooking &&
    ['day', 'week', 'month'].includes(bookingTemplate.sliderBooking.unit);

  useEffect(() => {
    if (!date) return;
    let cancelled = false;
    fetch(`/api/call/availability?username=${encodeURIComponent(username)}&date=${encodeURIComponent(date)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const nextSlots: TimeSlot[] = Array.isArray(data.slots) ? data.slots : [];
        setSlots(nextSlots);
        setDayEnabled(data.dayEnabled !== false);
        setBookedCount(Number(data.bookedCount) || 0);
        // Clear selection if the chosen slot is unavailable on the new date
        setTime((prev) => {
          if (!prev) return '';
          const match = nextSlots.find((s) => s.time === prev);
          return match && match.available ? prev : '';
        });
      })
      .catch(() => {
        if (!cancelled) {
          setSlots([]);
          setBookedCount(0);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadedDate(date);
      });
    return () => {
      cancelled = true;
    };
  }, [username, date]);

  const handleSubmit = () => {
    if (!date || !time) {
      onWarn('Select Date & Time', 'Please pick an available date and timeslot.');
      return;
    }
    if (!isLoggedIn && (!guestName.trim() || !guestEmail.trim())) {
      onWarn('Info Required', 'Please enter your name and email.');
      return;
    }
    onConfirm({
      date,
      time,
      guestName: guestName.trim(),
      guestEmail: guestEmail.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-[600] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-surface border border-border rounded-3xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 bg-background rounded-full hover:bg-foreground/10 transition-colors cursor-pointer"
          aria-label="Close booking modal"
        >
          <X className="w-5 h-5 text-muted" />
        </button>

        <div className="p-6 sm:p-7 space-y-5">
          {/* Header */}
          <div className="flex items-start gap-3.5 pr-8">
            <div className="w-11 h-11 bg-neo-pink/10 rounded-2xl flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5 text-neo-pink" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-foreground leading-tight">
                {isMultiDay ? 'Pick Kickoff Call Slot' : 'Pick a Date & Time'}
              </h2>
              <p className="text-xs text-muted mt-1">{bookingTemplate.name}</p>
              {isMultiDay && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
                  This reserves your 60-min kickoff call with @{username}. Ongoing time is coordinated after kickoff.
                </p>
              )}
            </div>
          </div>

          {/* 7-day Quick Date Strip */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-semibold text-muted uppercase tracking-wider">
                Date
              </label>
              <input
                type="date"
                min={todayIso}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="text-[11px] bg-background border border-border rounded-lg px-2.5 py-1 text-foreground outline-none focus:border-foreground"
              />
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {quickDays.map((d) => {
                const active = date === d.iso;
                return (
                  <button
                    key={d.iso}
                    type="button"
                    onClick={() => setDate(d.iso)}
                    className={`rounded-xl py-2 px-1 text-center transition-all cursor-pointer border ${
                      active
                        ? 'bg-foreground text-background border-foreground shadow-sm'
                        : 'bg-background text-foreground border-border hover:border-foreground/40'
                    }`}
                  >
                    <div className={`text-[10px] font-medium ${active ? 'text-background/75' : 'text-muted'}`}>
                      {d.weekday}
                    </div>
                    <div className="text-sm font-bold leading-tight mt-0.5">{d.dayNum}</div>
                    <div className={`text-[9px] ${active ? 'text-background/70' : 'text-muted/80'}`}>
                      {d.month}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Availability Slot Grid */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[11px] font-semibold text-muted uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Available Slots
              </label>
              {!loadingSlots && dayEnabled && (
                <span className="text-[10px] text-muted">
                  {slots.length - bookedCount} open
                  {bookedCount > 0 ? ` · ${bookedCount} booked` : ''}
                </span>
              )}
            </div>

            {loadingSlots ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-muted bg-background border border-border rounded-2xl">
                <Loader2 className="w-4 h-4 animate-spin" />
                Checking @{username}&apos;s availability…
              </div>
            ) : !dayEnabled || slots.length === 0 ? (
              <div className="py-7 px-4 text-center text-xs text-muted bg-background border border-dashed border-border rounded-2xl">
                @{username} isn&apos;t accepting bookings on this date. Pick another day above.
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
                {slots.map((slot) => {
                  const isSelected = time === slot.time && slot.available;
                  return (
                    <button
                      key={slot.time}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => setTime(slot.time)}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-all ${
                        !slot.available
                          ? 'bg-background/50 border-border/60 text-muted/40 line-through cursor-not-allowed'
                          : isSelected
                            ? 'bg-foreground text-background border-foreground shadow-sm cursor-pointer'
                            : 'bg-background text-foreground border-border hover:border-foreground/50 cursor-pointer'
                      }`}
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Guest fields */}
          {!isLoggedIn && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="text-[11px] font-semibold text-muted uppercase tracking-wider mb-1.5 block">
                  Your Name
                </label>
                <input
                  type="text"
                  placeholder="John Doe"
                  value={guestName}
                  onChange={(e) => onGuestNameChange(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm font-medium text-foreground outline-none focus:border-foreground transition-colors"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted uppercase tracking-wider mb-1.5 block">
                  Your Email
                </label>
                <input
                  type="email"
                  placeholder="john@example.com"
                  value={guestEmail}
                  onChange={(e) => onGuestEmailChange(e.target.value)}
                  className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm font-medium text-foreground outline-none focus:border-foreground transition-colors"
                />
              </div>
            </div>
          )}

          {/* CTA + .ics note */}
          <div className="pt-1 space-y-2.5">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={buying || loadingSlots || !dayEnabled}
              className="w-full bg-foreground text-background font-semibold py-3.5 rounded-xl hover:opacity-90 transition-opacity flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {buying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Processing...
                </>
              ) : (
                <>
                  <ShoppingBag className="w-4 h-4" /> Continue to Payment (₹{Number(bookingTemplate.price).toLocaleString('en-IN')})
                </>
              )}
            </button>
            <p className="text-[11px] text-muted text-center">
              Includes a <strong>.ics calendar invite</strong> (Gmail, Apple Mail & Outlook) + meeting link.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
