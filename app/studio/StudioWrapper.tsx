'use client';

import { useEffect, useState } from 'react';
import { AblyProvider, useAbly, useCallSignaling } from '@/app/lib/ably';
import StudioClient from './StudioClient';
import { IncomingCallRing } from '@/app/components/IncomingCallRing';
import { IncomingTalkTimeInvite } from '@/app/components/IncomingTalkTimeInvite';
import { useTelephone } from '@/app/components/TelephoneContext';

interface StudioWrapperProps {
  username: string | null;
  session: { user: { id: string; email: string } } | null;
  initialSettings: Record<string, unknown>;
}

interface TalkTimeInvite {
  from: string;
  fromEmail: string;
  roomId: string;
  roomTitle: string;
  joinUrl: string;
}

function StudioWithSignaling({ username, session, initialSettings }: StudioWrapperProps) {
  const telephone = useTelephone();
  const isSimulatedOnly = !telephone.username;
  const fallbackSignaling = useCallSignaling(isSimulatedOnly ? (username || 'anonymous') : '');
  const signaling = telephone.username ? telephone : fallbackSignaling;
  const { subscribe, isConnected } = useAbly();
  const [talkTimeInvite, setTalkTimeInvite] = useState<TalkTimeInvite | null>(null);

  // Listen for incoming TalkTime invites on user's Ably channel
  useEffect(() => {
    if (!isConnected || !username) return;
    const email = session?.user?.email?.toLowerCase();
    if (!email) return;

    const unsubscribe = subscribe(`user:${email}`, (message: any) => {
      if (message?.name === 'talktime:invite') {
        setTalkTimeInvite(message.data as TalkTimeInvite);
      }
    });
    return unsubscribe;
  }, [isConnected, username, session?.user?.email, subscribe]);

  return (
    <>
      {isSimulatedOnly && (
        <IncomingCallRing
          incomingCall={fallbackSignaling.incomingCall}
          onAccept={async () => {
            await fallbackSignaling.acceptCall();
          }}
          onReject={async () => {
            await fallbackSignaling.rejectCall();
          }}
        />
      )}
      <IncomingTalkTimeInvite
        invite={talkTimeInvite}
        onDismiss={() => setTalkTimeInvite(null)}
      />
      <StudioClient
        username={username}
        session={session}
        initialSettings={{
          ...initialSettings,
          _ablySignaling: signaling,
        }}
      />
    </>
  );
}

export default function StudioWrapper(props: StudioWrapperProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  const isSimulated = typeof window !== 'undefined' && window.location.search.includes('sim=true');
  const rawId = props.username || props.session?.user?.email || (isSimulated ? 'test-creator' : 'anonymous');
  const clientId = rawId.toLowerCase();

  if (!mounted) {
    return (
      <AblyProvider clientId={clientId}>
        <StudioClient {...props} />
      </AblyProvider>
    );
  }

  return (
    <AblyProvider clientId={clientId}>
      <StudioWithSignaling {...props} />
    </AblyProvider>
  );
}
