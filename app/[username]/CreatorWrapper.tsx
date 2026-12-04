'use client';

import { useEffect, useState } from 'react';
import { AblyProvider, useCallSignaling } from '@/app/lib/ably';
import CreatorClient from './CreatorClient';
import { IncomingCallRing } from '@/app/components/IncomingCallRing';
import { MoveMeConfig, MoveMeSupporter } from '@/app/lib/moveme';
import { useTelephone } from '@/app/components/TelephoneContext';

interface CreatorWrapperProps {
  username: string;
  user: any;
  isOwner: boolean;
  ownerEmail: string;
  isVerified?: boolean;
  socials?: any;
  videoRate?: number;
  audioRate?: number;
  profileImage?: string;
  coverImage?: string;
  introVideo?: string;
  fundraiser?: any;
  isLive?: boolean;
  isAcceptingCalls?: boolean;
  templates?: any[];
  availability?: any;
  artifacts?: any[];
  faqs?: any[];
  roomType?: 'audio' | 'video';
  isRoomFree?: boolean;
  studioMode?: 'solitude' | 'theatre' | 'private';
  bio?: string;
  subscriptionPrice?: number;
  subscriptionBenefits?: string[];
  moveMe?: MoveMeConfig | null;
  moveMeSupporters?: MoveMeSupporter[];
  norpoEnabled?: boolean;
}

function CreatorWithSignaling(props: CreatorWrapperProps & { clientId: string }) {
  const telephone = useTelephone();
  const useGlobal = Boolean(telephone.username);
  const fallbackSignaling = useCallSignaling(useGlobal ? '' : props.clientId);
  const signaling = useGlobal ? telephone : fallbackSignaling;

  return (
    <>
      {!useGlobal && (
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
      <CreatorClient
        {...props}
        norpoEnabled={props.norpoEnabled}
        _ablySignaling={signaling}
      />
    </>
  );
}

export default function CreatorWrapper(props: CreatorWrapperProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const clientId = props.isOwner
    ? props.username.toLowerCase()
    : (props.user?.id || props.user?.email || `visitor-${Math.random().toString(36).slice(2, 8)}`).toLowerCase();

  if (!mounted) {
    return (
      <AblyProvider clientId={clientId}>
        <CreatorClient {...props} norpoEnabled={props.norpoEnabled} />
      </AblyProvider>
    );
  }

  return (
    <AblyProvider clientId={clientId}>
      <CreatorWithSignaling {...props} clientId={clientId} norpoEnabled={props.norpoEnabled} />
    </AblyProvider>
  );
}
