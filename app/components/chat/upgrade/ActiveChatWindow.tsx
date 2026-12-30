'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { Zap, MessageSquare, Trash2, Video, Mic } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ChatHeader from './ChatHeader';
import MessageBubble from './MessageBubble';
import ChatInput from './ChatInput';
import { buildReplyPreview, useChatConnection, type ChatUser } from './useChatConnection';
import { getProfileImage } from '../../../actions';
import { startRingbackTone, unlockSoundEffects, type CallToneController } from '../../../utils/soundEffects';

interface ActiveChatWindowProps {
  user: ChatUser;
  recipient: string;
  balance?: number;
  source?: 'profile' | 'inbox';
  onBalanceChange?: (newBalance: number) => void;
  onBack?: () => void;
  onDeleteChat?: () => void;
}

export default function ActiveChatWindow({
  user,
  recipient,
  balance = 0,
  source = 'inbox',
  onBalanceChange,
  onBack,
  onDeleteChat,
}: ActiveChatWindowProps) {
  const chat = useChatConnection(user, recipient, { source, onBalanceChange });

  // ── Call State ──
  const [isCalling, setIsCalling] = useState(false);
  const [callType, setCallType] = useState<'audio' | 'video' | null>(null);
  const [activeChannelName, setActiveChannelName] = useState<string | null>(null);
  const [callError, setCallError] = useState('');
  const [isPeerConnected, setIsPeerConnected] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [showLowBalanceModal, setShowLowBalanceModal] = useState(false);
  const [requiredRate, setRequiredRate] = useState(0);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [recipientRates, setRecipientRates] = useState<{
    videoRate: number;
    audioRate: number;
    dmPolicy: 'paid' | 'free';
    dmRate: number;
  } | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const hasInitialScrollRef = useRef(false);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const SuperCallRef = useRef<any>(null);
  const callerRingbackRef = useRef<CallToneController | null>(null);
  const ringingCancelRef = useRef<{
    shouldCancelOnExit: boolean;
    from: string;
    to: string;
    channelName: string | null;
  }>({ shouldCancelOnExit: false, from: user.username, to: recipient, channelName: null });

  const [recipientImage, setRecipientImage] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!recipient) return;
    setRecipientImage(undefined);
    fetch(`/api/chat/inbox?username=${encodeURIComponent(user.username)}`)
      .then(res => res.json())
      .then(data => {
        const conv = data.conversations?.find((c: any) => c.with.toLowerCase() === recipient.toLowerCase());
        if (conv?.profileImage) {
          setRecipientImage(conv.profileImage);
        } else {
          getProfileImage(recipient).then(img => {
            if (img) setRecipientImage(img);
          });
        }
      })
      .catch(() => {
        getProfileImage(recipient).then(img => {
          if (img) setRecipientImage(img);
        });
      });
  }, [recipient, user.username]);

  // Preload SuperCall SDK chunk + recipient rates so 1:1 calls dial instantaneously
  useEffect(() => {
    if (!SuperCallRef.current) {
      import('../../SuperCall').then((mod) => {
        SuperCallRef.current = mod.default;
      }).catch(() => {});
    }
    if (!recipient) return;
    fetch(`/api/user/rates?username=${encodeURIComponent(recipient)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((rateData) => {
        if (rateData) {
          setRecipientRates({
            videoRate: typeof rateData.videoRate === 'number' ? rateData.videoRate : 100,
            audioRate: typeof rateData.audioRate === 'number' ? rateData.audioRate : 50,
            dmPolicy: rateData.dmPolicy === 'free' ? 'free' : 'paid',
            dmRate: typeof rateData.dmRate === 'number' && rateData.dmRate >= 1 ? rateData.dmRate : 10,
          });
        }
      })
      .catch(() => {});
  }, [recipient]);

  useEffect(() => {
    if (isCalling && !SuperCallRef.current) {
      import('../../SuperCall').then((mod) => {
        SuperCallRef.current = mod.default;
        setActiveChannelName((prev) => prev);
      });
    }
  }, [isCalling]);

  // Call duration timer
  useEffect(() => {
    if (!isCalling || !isPeerConnected) return;
    const interval = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isCalling, isPeerConnected]);

  const formatCallTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const showCallError = (msg: string) => {
    setCallError(msg);
    setTimeout(() => setCallError(''), 4000);
  };

  const handleStartCall = useCallback(async (type: 'audio' | 'video') => {
    if (isCalling) return;
    unlockSoundEffects();

    try {
      // 1. Check recipient rates (use prefetched value for instant dial when ready)
      let reqRate = type === 'video' ? (recipientRates?.videoRate ?? 100) : (recipientRates?.audioRate ?? 50);
      if (!recipientRates) {
        const rateRes = await fetch(`/api/user/rates?username=${encodeURIComponent(recipient)}`);
        if (rateRes.ok) {
          const rateData = await rateRes.json();
          reqRate = type === 'video' ? rateData.videoRate : rateData.audioRate;
        }
      }

      // 2. Check balance
      if (balance < reqRate) {
        setRequiredRate(reqRate);
        setShowLowBalanceModal(true);
        return;
      }

      // 3. Pre-generate deterministic channelName so Agora starts joining immediately while push/Ably sends concurrently
      const generatedChannel = `supertime-${recipient.toLowerCase()}-${Date.now()}`;
      setCallType(type);
      setActiveChannelName(generatedChannel);
      setIsCalling(true);
      setCallDuration(0);
      setIsPeerConnected(false);

      const response = await fetch('/api/call/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'call',
          from: user.username,
          fromName: user.username,
          to: recipient,
          type,
          channelName: generatedChannel,
        }),
      });
      const data = await response.json();

      if (!data.success) {
        setIsCalling(false);
        setActiveChannelName(null);
        setCallType(null);
        showCallError('Failed to connect. Please try again.');
      }
    } catch (e) {
      console.error('[Chat Call] Error initiating call:', e);
      setIsCalling(false);
      setActiveChannelName(null);
      setCallType(null);
      showCallError('Connection error. Please try again.');
    }
  }, [isCalling, user.username, recipient, balance, recipientRates]);

  const handleEndCall = useCallback(async () => {
    const endedChannelName = activeChannelName;
    ringingCancelRef.current.shouldCancelOnExit = false;

    setIsCalling(false);
    setActiveChannelName(null);
    setIsPeerConnected(false);
    setCallDuration(0);
    setCallType(null);

    try {
      await fetch('/api/call/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          action: 'end',
          from: user.username,
          to: recipient,
          channelName: endedChannelName || '',
        }),
      });
    } catch (e) {
      console.error('[Chat Call] Error ending call:', e);
    }
  }, [user.username, recipient, activeChannelName]);

  // Caller ringback tone + rejection polling + 45s safety timeout + pagehide cancel
  useEffect(() => {
    const shouldRing = isCalling && !isPeerConnected;
    ringingCancelRef.current = {
      shouldCancelOnExit: shouldRing,
      from: user.username,
      to: recipient,
      channelName: activeChannelName,
    };

    if (shouldRing) {
      if (!callerRingbackRef.current) {
        callerRingbackRef.current = startRingbackTone();
      } else {
        callerRingbackRef.current.unlock();
      }
    } else if (callerRingbackRef.current) {
      callerRingbackRef.current.stop();
      callerRingbackRef.current = null;
    }

    if (!shouldRing) return;

    let cancelled = false;
    const pollRejection = async () => {
      try {
        const res = await fetch(`/api/call/signal?username=${encodeURIComponent(user.username)}`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled && data?.rejected) {
          handleEndCall();
          showCallError(`${recipient} declined the call.`);
        }
      } catch {
        // Ignore transient poll errors
      }
    };

    const pollInterval = setInterval(pollRejection, 2000);
    const timeoutTimer = setTimeout(() => {
      if (!cancelled) {
        handleEndCall();
        showCallError(`No answer from ${recipient}.`);
      }
    }, 45000);

    return () => {
      cancelled = true;
      clearInterval(pollInterval);
      clearTimeout(timeoutTimer);
      if (callerRingbackRef.current) {
        callerRingbackRef.current.stop();
        callerRingbackRef.current = null;
      }
    };
  }, [isCalling, isPeerConnected, user.username, recipient, activeChannelName, handleEndCall]);

  useEffect(() => {
    const cancelIfStillRinging = () => {
      const state = ringingCancelRef.current;
      if (!state.shouldCancelOnExit) return;
      state.shouldCancelOnExit = false;

      fetch('/api/call/signal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          action: 'end',
          from: state.from,
          to: state.to,
          channelName: state.channelName || '',
        }),
      }).catch(() => {});
    };

    window.addEventListener('pagehide', cancelIfStillRinging);
    return () => {
      window.removeEventListener('pagehide', cancelIfStillRinging);
      cancelIfStillRinging();
    };
  }, []);

  const handleDeleteChat = useCallback(async () => {
    setIsDeleting(true);
    try {
      const res = await fetch('/api/chat/inbox', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: user.username, recipient }),
      });
      if (res.ok) {
        setShowDeleteConfirm(false);
        onDeleteChat?.();
        onBack?.();
      }
    } catch (e) {
      console.error('[Chat] Failed to delete chat:', e);
    } finally {
      setIsDeleting(false);
    }
  }, [user.username, recipient, onDeleteChat, onBack]);

  // Reset instant bottom-snap whenever switching recipient or reloading chat
  useEffect(() => {
    hasInitialScrollRef.current = false;
    setHighlightedMsgId(null);
    chat.clearSendError();
  }, [recipient]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, []);

  const handleJumpToMessage = useCallback((messageId: string) => {
    const el = document.getElementById(`chat-msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedMsgId((prev) => (prev === messageId ? null : prev));
    }, 1400);
  }, []);

  // Snap instantly to latest message on open; smooth-scroll only for new incoming/sent messages near bottom
  useEffect(() => {
    const el = messagesScrollRef.current;
    if (!el || chat.loading || chat.messages.length === 0) return;

    if (!hasInitialScrollRef.current) {
      el.scrollTop = el.scrollHeight;
      hasInitialScrollRef.current = true;
      return;
    }

    const lastMsg = chat.messages[chat.messages.length - 1];
    const isFromMe = lastMsg?.from?.toLowerCase() === user.username?.toLowerCase();
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (isFromMe || distanceFromBottom < 180) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [chat.messages, chat.loading, user.username]);

  const SuperCallComponent = SuperCallRef.current;

  return (
    <>
      <div className="chat-active-panel">
        {/* Header */}
        <ChatHeader
          recipientName={recipient}
          recipientImage={recipientImage}
          isOnline={chat.recipientOnline}
          onBack={onBack}
          onAudioCall={() => handleStartCall('audio')}
          onVideoCall={() => handleStartCall('video')}
          onDeleteChat={() => setShowDeleteConfirm(true)}
          onPingSent={(dmMessage) => {
            if (dmMessage) chat.addMessage(dmMessage);
          }}
          isCallActive={isCalling}
        />

        {recipientRates && recipient.toLowerCase() !== user.username.toLowerCase() && (
          <div className="px-4 sm:px-5 py-1.5 border-b border-border/60 bg-surface/50 flex items-center justify-between text-[11px] text-muted shrink-0">
            <span>
              {source === 'profile' && recipientRates.dmPolicy === 'free'
                ? 'Free chat from profile'
                : `DM · ${recipientRates.dmRate} Credits/msg (free for Creator Pass)`}
            </span>
            <span className="font-mono text-foreground/80">{balance.toLocaleString()} Credits</span>
          </div>
        )}

        {/* Call Error Toast */}
        <AnimatePresence>
          {callError && (
            <motion.div
              initial={{ y: -40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -40, opacity: 0 }}
              className="absolute top-16 left-1/2 -translate-x-1/2 z-[200] px-4 py-2 bg-red-500/90 text-white rounded-lg text-sm shadow-lg font-medium backdrop-blur-sm"
            >
              {callError}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Messages Area */}
        <div
          ref={messagesScrollRef}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-none px-4 sm:px-5 py-4 chat-scroll"
        >
          {chat.loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <div className="w-10 h-10 border-3 border-muted border-t-foreground rounded-full animate-spin mx-auto mb-3" />
                <p className="font-medium text-muted text-xs">Loading messages...</p>
              </div>
            </div>
          ) : chat.messages.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-center max-w-xs">
                <div className="w-16 h-16 bg-foreground/5 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <MessageSquare className="w-8 h-8 text-muted" />
                </div>
                <h3 className="font-semibold text-foreground text-lg mb-1">Start a conversation</h3>
                <p className="text-muted text-sm">
                  Say hi to {recipient}! Messages are private between you two.
                </p>
              </div>
            </div>
          ) : (
            <>
              {chat.groupedMessages.map((group, gi) => (
                <div key={gi}>
                  {/* Date separator */}
                  <div className="flex items-center gap-3 mb-4 mt-5">
                    <div className="flex-1 h-px bg-border" />
                    <span className="font-medium text-[11px] text-muted px-2 uppercase tracking-wider">
                      {group.date}
                    </span>
                    <div className="flex-1 h-px bg-border" />
                  </div>

                  <div className="space-y-1">
                    {group.messages.map((msg) => (
                      <MessageBubble
                        key={msg.id}
                        message={msg}
                        isMe={msg.from?.toLowerCase() === user.username?.toLowerCase()}
                        formatTime={chat.formatTime}
                        isHighlighted={highlightedMsgId === msg.id}
                        onReply={chat.startReply}
                        onJumpToMessage={handleJumpToMessage}
                        onStartCall={handleStartCall}
                        onQuickReply={(replyText) => {
                          void chat.sendQuickReply(replyText, buildReplyPreview(msg));
                        }}
                      />
                    ))}
                  </div>
                </div>
              ))}
              <div ref={chat.bottomRef} />
            </>
          )}
        </div>

        {/* Typing Indicator */}
        {chat.typingUsers.size > 0 && (
          <div className="px-5 py-1.5 shrink-0">
            <p className="font-medium text-xs text-muted animate-pulse">
              {Array.from(chat.typingUsers.keys()).join(', ')}{' '}
              {chat.typingUsers.size === 1 ? 'is' : 'are'} typing...
            </p>
          </div>
        )}

        {chat.sendError && (
          <div className="px-4 sm:px-5 py-2 bg-red-500/10 border-t border-red-500/20 flex items-center justify-between gap-3 shrink-0">
            <p className="text-xs text-red-500 font-medium">{chat.sendError}</p>
            <div className="flex items-center gap-2 shrink-0">
              {chat.requiresTopUp && (
                <Link
                  href="/dashboard?tab=wallet"
                  className="px-2.5 py-1 rounded-full bg-foreground text-background text-[11px] font-semibold hover:opacity-90 transition-opacity"
                >
                  Add Credits
                </Link>
              )}
              <button
                type="button"
                onClick={chat.clearSendError}
                className="text-[11px] text-muted hover:text-foreground cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Input */}
        <ChatInput
          input={chat.input}
          onInputChange={chat.handleInputChange}
          onSend={chat.sendMessage}
          onAttachFile={chat.sendMediaMessage}
          mentions={chat.mentions}
          setMentions={chat.setMentions}
          selectMention={chat.selectMention}
          replyingTo={chat.replyingTo}
          onCancelReply={chat.cancelReply}
        />
      </div>

      {/* ── SuperCall Overlay (Obsidian Full-Screen HUD) ── */}
      {isCalling && activeChannelName && (
        <div className="fixed inset-0 z-[500] h-[100dvh] bg-[#060606]">
          {/* Top-Left Obsidian Call HUD */}
          <div className="absolute top-0 left-0 right-0 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] z-[510] flex items-center justify-start pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              <div className="bg-black/45 backdrop-blur-xl border border-white/[0.10] px-3.5 py-1.5 rounded-full flex items-center gap-2">
                {callType === 'video' ? (
                  <Video className="w-3.5 h-3.5 text-zinc-300" />
                ) : (
                  <Mic className="w-3.5 h-3.5 text-zinc-300" />
                )}
                <span className="text-zinc-200 text-xs font-medium">{recipient}</span>
              </div>
              <div className="bg-black/45 backdrop-blur-xl border border-white/[0.10] px-3.5 py-1.5 rounded-full">
                <span className="text-white font-mono text-xs tabular-nums">
                  {isPeerConnected ? formatCallTime(callDuration) : 'Ringing...'}
                </span>
              </div>
            </div>
          </div>

          {/* Preloaded SuperCall */}
          {SuperCallComponent ? (
            <SuperCallComponent
              key={activeChannelName}
              channelName={activeChannelName}
              uid={`caller-${user.id}`}
              type={callType!}
              isCreator={false}
              onDisconnect={handleEndCall}
              onPeerJoined={() => setIsPeerConnected(true)}
              onPeerLeft={() => setIsPeerConnected(false)}
            />
          ) : (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <div className="w-12 h-12 border-3 border-white/20 border-t-white rounded-full animate-spin mx-auto mb-4" />
                <p className="text-white/60 text-sm font-medium">Connecting call...</p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Delete Chat Confirmation Modal ── */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <div className="fixed inset-0 z-[600] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-surface border border-border rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl relative p-6 text-center"
            >
              <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-8 h-8 text-red-500" />
              </div>
              <h3 className="text-xl font-bold mb-2 text-foreground">Delete Chat</h3>
              <p className="text-sm text-muted mb-6">
                Are you sure you want to delete your conversation with <strong className="text-foreground">{recipient}</strong>? This chat will be removed from your inbox.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={isDeleting}
                  className="flex-1 px-4 py-2.5 rounded-xl font-semibold text-sm border border-border bg-background hover:bg-surface transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteChat}
                  disabled={isDeleting}
                  className="flex-1 px-4 py-2.5 rounded-xl font-semibold text-sm bg-red-500 text-white hover:bg-red-600 transition-colors flex items-center justify-center gap-2"
                >
                  {isDeleting ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Low Balance Modal ── */}
      <AnimatePresence>
        {showLowBalanceModal && (
          <div className="fixed inset-0 z-[600] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-surface border border-border rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl relative p-6 text-center"
            >
              <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <Zap className="w-8 h-8 text-red-500" />
              </div>
              <h3 className="text-xl font-bold mb-2 text-foreground">Low Balance</h3>
              <p className="text-sm text-muted mb-6">
                You need at least <strong className="text-foreground">{requiredRate} Credits</strong> to start this call. Your current balance is {balance} Credits.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowLowBalanceModal(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl font-semibold text-sm border border-border bg-background hover:bg-surface transition-colors"
                >
                  Cancel
                </button>
                <a
                  href="/dashboard?tab=wallet"
                  className="flex-1 px-4 py-2.5 rounded-xl font-semibold text-sm bg-foreground text-background hover:opacity-90 transition-opacity flex items-center justify-center"
                >
                  Top Up Credits
                </a>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
