/* eslint-disable @typescript-eslint/no-explicit-any, @next/next/no-img-element */
import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { useRouter } from 'next/navigation';

function formatMessageDate(timestamp: number | string | Date): string {
  const date = new Date(timestamp);
  const now = new Date();

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const compareDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  if (compareDate.getTime() === today.getTime()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } else if (compareDate.getTime() === yesterday.getTime()) {
    return 'Yesterday';
  } else {
    return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
}

export default function InboxTab({
  username,
  onSelectChat,
  unreadFrom,
  setUnreadFrom,
  selectedForAction,
  onSelectForAction,
}: {
  username: string;
  onSelectChat?: (chatUser: string) => void;
  unreadFrom: Set<string>;
  setUnreadFrom: React.Dispatch<React.SetStateAction<Set<string>>>;
  selectedForAction?: string | null;
  onSelectForAction?: (chatUser: string | null) => void;
}) {
  const [conversations, setConversations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef(false);

  const clearPressTimer = () => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  useEffect(() => {
    return () => clearPressTimer();
  }, []);

  useEffect(() => {
    fetch(`/api/chat/inbox?username=${encodeURIComponent(username)}`)
      .then(res => res.json())
      .then(data => {
        if (data.conversations) {
          setConversations(data.conversations);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [username]);

  const handleLongPress = (chatUser: string) => {
    longPressFiredRef.current = true;
    try {
      navigator.vibrate?.(30);
    } catch {}
    if (onSelectForAction) {
      onSelectForAction(
        selectedForAction?.toLowerCase() === chatUser.toLowerCase() ? null : chatUser
      );
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="w-8 h-8 border-2 border-muted border-t-foreground rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="bg-background sm:bg-surface sm:rounded-2xl overflow-hidden">
      {conversations.length === 0 ? (
        <div className="text-center py-16 px-6">
          <MessageSquare className="w-8 h-8 text-muted mx-auto mb-3 opacity-50" />
          <h3 className="font-medium text-foreground">No messages yet</h3>
          <p className="text-sm text-muted">When fans message you, they will appear here.</p>
        </div>
      ) : (
        <div>
          {conversations.map((conv, i) => {
            const isUnread = unreadFrom.has(conv.with.toLowerCase());
            const isSelected = Boolean(
              selectedForAction && selectedForAction.toLowerCase() === conv.with.toLowerCase()
            );

            return (
              <div
                key={i}
                onPointerDown={(e) => {
                  longPressFiredRef.current = false;
                  pressOriginRef.current = { x: e.clientX, y: e.clientY };
                  pressTimerRef.current = setTimeout(() => {
                    handleLongPress(conv.with);
                  }, 480);
                }}
                onPointerMove={(e) => {
                  if (!pressOriginRef.current) return;
                  const dx = Math.abs(e.clientX - pressOriginRef.current.x);
                  const dy = Math.abs(e.clientY - pressOriginRef.current.y);
                  if (dx > 10 || dy > 10) {
                    clearPressTimer();
                  }
                }}
                onPointerUp={clearPressTimer}
                onPointerCancel={clearPressTimer}
                onPointerLeave={clearPressTimer}
                onContextMenu={(e) => {
                  e.preventDefault();
                  clearPressTimer();
                  handleLongPress(conv.with);
                }}
                onClick={() => {
                  if (longPressFiredRef.current) {
                    longPressFiredRef.current = false;
                    return;
                  }
                  // If selection mode is active, tapping toggles/clears selection
                  if (selectedForAction) {
                    onSelectForAction?.(isSelected ? null : conv.with);
                    return;
                  }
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
                className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 cursor-pointer select-none transition-colors ${
                  isSelected
                    ? 'bg-rose-500/12 dark:bg-rose-500/15'
                    : isUnread
                      ? 'bg-neo-pink/[0.05] hover:bg-neo-pink/[0.08]'
                      : 'hover:bg-surface/80 active:bg-surface'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="relative shrink-0">
                    <div className={`w-12 h-12 bg-surface rounded-full overflow-hidden flex items-center justify-center shrink-0 transition-transform ${
                      isSelected ? 'ring-2 ring-rose-500 scale-95' : ''
                    }`}>
                      {conv.profileImage ? (
                        <img src={conv.profileImage} alt={conv.with} className="w-full h-full object-cover" draggable={false} />
                      ) : (
                        <span className="font-semibold text-foreground uppercase">{conv.with.charAt(0)}</span>
                      )}
                    </div>
                    {isUnread && !isSelected && (
                      <span className="absolute -top-0.5 -right-0.5 flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-neo-pink opacity-75" />
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-neo-pink border-2 border-background" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className={`text-foreground truncate text-sm sm:text-base ${isUnread ? 'font-semibold' : 'font-medium'}`}>
                      @{conv.with}
                    </h4>
                    <p className={`text-xs sm:text-sm truncate mt-0.5 ${isUnread ? 'text-foreground/75 font-medium' : 'text-muted'}`}>
                      <span className="font-medium text-foreground/80">{conv.from === conv.with ? '' : 'You: '}</span>
                      {conv.lastMessage}
                    </p>
                  </div>
                </div>
                <span className={`text-xs whitespace-nowrap tabular-nums shrink-0 ${isUnread ? 'text-neo-pink font-semibold' : 'text-muted'}`}>
                  {formatMessageDate(conv.timestamp)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
