'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import WebRTCCallStage, { type WebRTCCallStageProps } from './WebRTCCallStage';

interface ActiveCallConfig extends Omit<WebRTCCallStageProps, 'onDisconnect'> {
  returnPath?: string;
}

interface GlobalCallContextValue {
  activeCall: ActiveCallConfig | null;
  isMinimized: boolean;
  startCall: (config: ActiveCallConfig) => void;
  minimizeCall: () => void;
  expandCall: () => void;
  endCall: () => void;
}

const GlobalCallContext = createContext<GlobalCallContextValue>({
  activeCall: null,
  isMinimized: false,
  startCall: () => {},
  minimizeCall: () => {},
  expandCall: () => {},
  endCall: () => {},
});

export function useGlobalCall() {
  return useContext(GlobalCallContext);
}

export function GlobalCallProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [activeCall, setActiveCall] = useState<ActiveCallConfig | null>(null);
  const [isMinimized, setIsMinimized] = useState(false);

  const startCall = useCallback((config: ActiveCallConfig) => {
    setActiveCall(config);
    setIsMinimized(false);
  }, []);

  const minimizeCall = useCallback(() => {
    setIsMinimized(true);
    router.push('/explore');
  }, [router]);

  const expandCall = useCallback(() => {
    setIsMinimized(false);
    if (activeCall?.returnPath) {
      router.push(activeCall.returnPath);
    }
  }, [activeCall, router]);

  const endCall = useCallback(() => {
    setActiveCall(null);
    setIsMinimized(false);
  }, []);

  return (
    <GlobalCallContext.Provider
      value={{ activeCall, isMinimized, startCall, minimizeCall, expandCall, endCall }}
    >
      {children}
      {activeCall && (
        <div
          className={
            isMinimized
              ? 'fixed bottom-4 right-4 z-[100] w-56 h-36 rounded-2xl overflow-hidden shadow-2xl border border-white/20'
              : 'fixed inset-0 z-[100] bg-black'
          }
        >
          <WebRTCCallStage
            {...activeCall}
            onDisconnect={endCall}
          />
        </div>
      )}
    </GlobalCallContext.Provider>
  );
}
