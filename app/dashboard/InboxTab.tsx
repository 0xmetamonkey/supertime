/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, @next/next/no-img-element */
import React, { useEffect, useState } from 'react';
import { MessageSquare, ArrowRight, CheckCircle, AlertCircle, Bell, X, Trash2, PhoneMissed } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';

function formatMessageDate(timestamp: number | string | Date): string {
  const date = new Date(timestamp);
  const now = new Date();

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const compareDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  if (compareDate.getTime() === today.getTime()) {
    return 'Today';
  } else if (compareDate.getTime() === yesterday.getTime()) {
    return 'Yesterday';
  } else {
    return date.toLocaleDateString();
  }
}

export default function InboxTab({
  username,
  onSelectChat,
  unreadFrom,
  setUnreadFrom,
}: {
  username: string;
  onSelectChat?: (chatUser: string) => void;
  unreadFrom: Set<string>;
  setUnreadFrom: React.Dispatch<React.SetStateAction<Set<string>>>;
}) {
  const [conversations, setConversations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'missed'>('all');
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: async () => {},
  });
  const [modal, setModal] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    type: 'success' | 'error' | 'info';
  }>({
    isOpen: false,
    title: '',
    description: '',
    type: 'info'
  });
  const router = useRouter();

  useEffect(() => {
    // Check if push is already permitted
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') {
        setPushEnabled(true);
      }
    }

    const loadInbox = () => {
      fetch(`/api/chat/inbox?username=${encodeURIComponent(username)}`, { cache: 'no-store' })
        .then(res => res.json())
        .then(data => {
          if (data.conversations) {
            setConversations(data.conversations);
          }
          setLoading(false);
        })
        .catch(() => setLoading(false));
    };

    loadInbox();
    window.addEventListener('supertime:inbox-updated', loadInbox);
    window.addEventListener('supertime:unread-chat', loadInbox);
    return () => {
      window.removeEventListener('supertime:inbox-updated', loadInbox);
      window.removeEventListener('supertime:unread-chat', loadInbox);
    };
  }, [username]);

  const showModal = (title: string, description: string, type: 'success' | 'error' | 'info') => {
    setModal({ isOpen: true, title, description, type });
  };

  const enablePushNotifications = async () => {
    try {
      const { requestForToken } = await import('../lib/firebase');
      const token = await requestForToken();
      if (token) {
        await fetch('/api/push/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, username })
        });
        setPushEnabled(true);
        showModal(
          'Notifications Enabled',
          'You will now receive instant push notifications when fans message you.',
          'success'
        );
      } else {
        if (typeof window !== 'undefined' && 'Notification' in window) {
          if (Notification.permission === 'granted') {
            setPushEnabled(true);
            showModal(
              'Notifications Enabled',
              'Notifications have been allowed in your browser successfully.',
              'success'
            );
          } else {
            showModal(
              'Permission Required',
              'Please allow notification permissions in your browser settings to receive messages.',
              'info'
            );
          }
        } else {
          showModal(
            'Not Supported',
            'Push notifications are not supported on this browser/device.',
            'info'
          );
        }
      }
    } catch (e) {
      console.error('Push setup failed', e);
      showModal(
        'Setup Failed',
        'We encountered an error setting up push notifications. Please try again.',
        'error'
      );
    }
  };

  const handleDeleteSingleChat = (recipient: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmModal({
      isOpen: true,
      title: 'Close Chat',
      message: `Are you sure you want to close your chat with @${recipient}?`,
      onConfirm: async () => {
        try {
          await fetch('/api/chat/inbox', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, recipient }),
          });
          setConversations(prev => prev.filter(c => c.with.toLowerCase() !== recipient.toLowerCase()));
          setUnreadFrom(prev => {
            const next = new Set(prev);
            next.delete(recipient.toLowerCase());
            return next;
          });
        } catch (err) {
          console.error('Failed to delete chat:', err);
        }
      },
    });
  };

  const handleCloseAllChats = () => {
    setConfirmModal({
      isOpen: true,
      title: 'Close All Chats',
      message: `Are you sure you want to close all ${conversations.length} open chats? They will be removed from your inbox.`,
      onConfirm: async () => {
        try {
          await fetch('/api/chat/inbox', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, deleteAll: true }),
          });
          setConversations([]);
          setUnreadFrom(new Set());
          showModal('Chats Closed', 'All active chats have been removed from your inbox.', 'success');
        } catch (err) {
          console.error('Failed to close all chats:', err);
          showModal('Error', 'Failed to close all chats. Please try again.', 'error');
        }
      },
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="w-8 h-8 border-2 border-muted border-t-foreground rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="bg-surface border border-border p-6 rounded-2xl shadow-sm">

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <MessageSquare className="w-5 h-5 text-foreground" />
          <h2 className="text-lg font-semibold text-foreground">Inbox</h2>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-background border border-border text-muted font-medium">
            {conversations.length} {conversations.length === 1 ? 'chat' : 'chats'}
          </span>
          <div className="flex items-center gap-1 ml-1">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-foreground text-background'
                  : 'bg-background text-muted hover:text-foreground border border-border'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('missed')}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1 ${
                filterMode === 'missed'
                  ? 'bg-rose-500 text-white'
                  : 'bg-background text-muted hover:text-foreground border border-border'
              }`}
            >
              <PhoneMissed className="w-3 h-3" />
              <span>Missed Calls</span>
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {conversations.length > 0 && (
            <button
              onClick={handleCloseAllChats}
              className="text-xs px-3 py-1.5 border border-red-500/20 text-red-500 hover:bg-red-500/10 font-medium rounded-lg transition-colors flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Close All Chats
            </button>
          )}
          {!pushEnabled && (
            <button
              onClick={enablePushNotifications}
              className="text-xs px-3 py-1.5 bg-foreground text-background font-medium rounded-lg hover:opacity-90 transition-opacity flex items-center gap-1.5"
            >
              Enable Push Notifications
            </button>
          )}
        </div>
      </div>

      {(() => {
        const displayedConversations =
          filterMode === 'missed'
            ? conversations.filter(
                (c) =>
                  (c.missedCallCount || 0) > 0 ||
                  c.hasAnyMissedCall ||
                  c.lastCallStatus === 'missed' ||
                  c.lastCallStatus === 'declined'
              )
            : conversations;

        if (displayedConversations.length === 0) {
          return (
            <div className="text-center py-12 border border-dashed border-border rounded-xl">
              {filterMode === 'missed' ? (
                <PhoneMissed className="w-8 h-8 text-muted mx-auto mb-3" />
              ) : (
                <MessageSquare className="w-8 h-8 text-muted mx-auto mb-3" />
              )}
              <h3 className="font-medium text-foreground">
                {filterMode === 'missed' ? 'No missed calls' : 'No messages yet'}
              </h3>
              <p className="text-sm text-muted">
                {filterMode === 'missed'
                  ? 'Missed audio and video calls will show up here.'
                  : 'When fans message you, they will appear here.'}
              </p>
            </div>
          );
        }

        return (
        <div className="space-y-2">
          {displayedConversations.map((conv, i) => {
            const hasMissed = (conv.missedCallCount || 0) > 0;
            const isLastMissed =
              conv.lastMessageType === 'call' &&
              (conv.lastCallStatus === 'missed' || conv.lastCallStatus === 'declined');
            const isHighlighted = unreadFrom.has(conv.with.toLowerCase()) || hasMissed;

            return (
            <div
              key={conv.with || i}
              onClick={() => {
                // Clear unread state for this conversation
                setUnreadFrom(prev => {
                  const next = new Set(prev);
                  next.delete(conv.with.toLowerCase());
                  return next;
                });
                if (onSelectChat) {
                  onSelectChat(conv.with);
                } else {
                  router.push(`/dashboard?tab=inbox&to=${conv.with}`);
                }
              }}
              className={`group flex items-center justify-between p-4 bg-background border rounded-xl hover:border-foreground/20 cursor-pointer transition-all ${isHighlighted
                  ? 'border-rose-500/30 bg-rose-500/[0.03]'
                  : 'border-border'
                }`}
            >
              <div className="flex items-center gap-4">
                <div className="relative">
                  <div className="w-12 h-12 bg-surface border border-border rounded-full overflow-hidden flex items-center justify-center shrink-0">
                    {conv.profileImage ? (
                      <img src={conv.profileImage} alt={conv.with} className="w-full h-full object-cover" />
                    ) : (
                      <span className="font-semibold text-foreground uppercase">{conv.with.charAt(0)}</span>
                    )}
                  </div>
                  {isHighlighted && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75" />
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500 border-2 border-background" />
                    </span>
                  )}
                </div>
                <div>
                  <h4 className={`text-foreground flex items-center gap-2 ${isHighlighted ? 'font-semibold' : 'font-medium'}`}>
                    <span>@{conv.with}</span>
                    {hasMissed && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 border border-rose-500/20">
                        <PhoneMissed className="w-3 h-3" />
                        {conv.missedCallCount} missed
                      </span>
                    )}
                  </h4>
                  <p className={`text-sm line-clamp-1 max-w-md mt-0.5 flex items-center gap-1.5 ${isLastMissed || hasMissed ? 'text-rose-500 font-medium' : isHighlighted ? 'text-foreground/70 font-medium' : 'text-muted'}`}>
                    {isLastMissed && <PhoneMissed className="w-3.5 h-3.5 shrink-0" />}
                    <span>
                      {conv.lastMessageType === 'call' ? (
                        conv.lastMessage
                      ) : (
                        <>
                          <span className="font-medium text-foreground/80">{conv.from === conv.with ? '' : 'You: '}</span>
                          {conv.lastMessage}
                        </>
                      )}
                    </span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className={`text-xs ${isHighlighted ? 'text-rose-500 font-semibold' : 'text-muted'}`}>
                  {formatMessageDate(conv.timestamp)}
                </span>
                <button
                  onClick={(e) => handleDeleteSingleChat(conv.with, e)}
                  title="Close chat"
                  className="p-1.5 text-muted hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <div className="w-8 h-8 rounded-full bg-surface flex items-center justify-center group-hover:bg-foreground group-hover:text-background transition-colors text-muted">
                  <ArrowRight className="w-4 h-4" />
                </div>
              </div>
            </div>
            );
          })}
        </div>
        );
      })()}

      {/* Custom Modal */}
      <AnimatePresence>
        {modal.isOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModal(prev => ({ ...prev, isOpen: false }))}
              className="absolute inset-0 bg-black/40 backdrop-blur-xs"
            />
            {/* Card */}
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              className="relative max-w-sm w-full bg-surface border border-border rounded-2xl p-6 shadow-xl z-10 flex flex-col items-center text-center"
            >
              {/* Close Button */}
              <button
                onClick={() => setModal(prev => ({ ...prev, isOpen: false }))}
                className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-background transition-colors text-muted hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Icon */}
              <div className={`w-12 h-12 rounded-full flex items-center justify-center mb-4 ${modal.type === 'success' ? 'bg-green-500/10 text-green-500' :
                  modal.type === 'error' ? 'bg-red-500/10 text-red-500' :
                    'bg-blue-500/10 text-blue-500'
                }`}>
                {modal.type === 'success' && <CheckCircle className="w-6 h-6" />}
                {modal.type === 'error' && <AlertCircle className="w-6 h-6" />}
                {modal.type === 'info' && <Bell className="w-6 h-6" />}
              </div>

              {/* Text */}
              <h3 className="text-lg font-semibold text-foreground mb-1">{modal.title}</h3>
              <p className="text-sm text-muted mb-6 leading-relaxed">{modal.description}</p>

              {/* Action Button */}
              <button
                onClick={() => setModal(prev => ({ ...prev, isOpen: false }))}
                className="w-full py-2.5 bg-foreground text-background font-semibold rounded-xl hover:opacity-90 transition-opacity"
              >
                Got it
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Confirmation Modal */}
      <AnimatePresence>
        {confirmModal.isOpen && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
              className="absolute inset-0 bg-black/40 backdrop-blur-xs"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              className="relative max-w-sm w-full bg-surface border border-border rounded-2xl p-6 shadow-xl z-10 flex flex-col items-center text-center"
            >
              <h3 className="text-lg font-semibold text-foreground mb-1">{confirmModal.title}</h3>
              <p className="text-sm text-muted mb-6 leading-relaxed">{confirmModal.message}</p>
              <div className="flex gap-3 w-full">
                <button
                  onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                  className="flex-1 py-2.5 bg-background border border-border text-foreground font-semibold rounded-xl hover:bg-surface transition-colors text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    setConfirmModal(prev => ({ ...prev, isOpen: false }));
                    await confirmModal.onConfirm();
                  }}
                  className="flex-1 py-2.5 bg-red-600 text-white font-semibold rounded-xl hover:bg-red-700 transition-colors text-sm"
                >
                  Confirm
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
