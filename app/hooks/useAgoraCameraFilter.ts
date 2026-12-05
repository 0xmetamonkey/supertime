'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import AgoraRTC, { IAgoraRTCClient, ICameraVideoTrack, ILocalVideoTrack } from 'agora-rtc-sdk-ng';
import {
  CameraFilterId,
  FilteredVideoPipeline,
  createFilteredVideoPipeline,
  persistCameraFilter,
  readSavedCameraFilter,
} from '@/app/utils/cameraFilters';

interface UseAgoraCameraFilterOptions {
  client: IAgoraRTCClient | null;
  localTracks: any[] | null;
  setLocalTracks: React.Dispatch<React.SetStateAction<any>>;
  isConnected?: boolean;
  isBlocked?: boolean;
}

/**
 * Shared hook to apply real-time Supertime film & cinema camera filters over Agora
 * local video tracks (`CallStage` and `BroadcastHost`), publishing filtered frames to
 * remote participants cleanly while keeping the underlying hardware track intact.
 */
export function useAgoraCameraFilter({
  client,
  localTracks,
  setLocalTracks,
  isConnected = true,
  isBlocked = false,
}: UseAgoraCameraFilterOptions) {
  const [cameraFilter, setCameraFilterState] = useState<CameraFilterId>(() => readSavedCameraFilter());
  const [showFilterMenu, setShowFilterMenu] = useState(false);

  const baseCamTrackRef = useRef<ICameraVideoTrack | null>(null);
  const customAgoraTrackRef = useRef<ILocalVideoTrack | null>(null);
  const filterPipelineRef = useRef<FilteredVideoPipeline | null>(null);
  const filterMenuRef = useRef<HTMLDivElement | null>(null);
  const autoAppliedRef = useRef(false);

  // Capture base camera track once available (never overwrite with screen share or custom filtered track)
  useEffect(() => {
    const candidate = localTracks?.[1];
    if (candidate && candidate !== customAgoraTrackRef.current && !isBlocked && !baseCamTrackRef.current) {
      baseCamTrackRef.current = candidate;
    }
  }, [localTracks, isBlocked]);

  // Outside click to close filter popover
  useEffect(() => {
    if (!showFilterMenu) return;
    const onOutside = (e: PointerEvent) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
        setShowFilterMenu(false);
      }
    };
    window.addEventListener('pointerdown', onOutside);
    return () => window.removeEventListener('pointerdown', onOutside);
  }, [showFilterMenu]);

  const cleanupFilter = useCallback(() => {
    if (filterPipelineRef.current) {
      filterPipelineRef.current.destroy();
      filterPipelineRef.current = null;
    }
    if (customAgoraTrackRef.current) {
      try {
        customAgoraTrackRef.current.stop();
        customAgoraTrackRef.current.close();
      } catch {}
      customAgoraTrackRef.current = null;
    }
  }, []);

  const applyFilter = useCallback(
    async (nextId: CameraFilterId) => {
      if (!client || isBlocked || !baseCamTrackRef.current) return;
      const baseTrack = baseCamTrackRef.current;

      if (nextId === 'natural') {
        if (customAgoraTrackRef.current) {
          try {
            await client.unpublish([customAgoraTrackRef.current]);
          } catch {}
        }
        cleanupFilter();
        try {
          if (isConnected) await client.publish([baseTrack]);
        } catch {}
        setLocalTracks((prev: any) => {
          if (!prev) return prev;
          const next = [...prev];
          next[1] = baseTrack;
          return next;
        });
        return;
      }

      if (filterPipelineRef.current) {
        filterPipelineRef.current.setFilter(nextId);
        return;
      }

      const rawMsTrack = baseTrack.getMediaStreamTrack();
      if (!rawMsTrack) return;

      const pipeline = createFilteredVideoPipeline(rawMsTrack, nextId);
      if (!pipeline) return;
      filterPipelineRef.current = pipeline;

      const customTrack = AgoraRTC.createCustomVideoTrack({
        mediaStreamTrack: pipeline.track,
      });
      customAgoraTrackRef.current = customTrack;

      try {
        await client.unpublish([baseTrack]);
      } catch {}
      try {
        await client.publish([customTrack]);
      } catch (err) {
        console.warn('[AgoraFilter] Publish filtered track failed:', err);
      }

      setLocalTracks((prev: any) => {
        if (!prev) return prev;
        const next = [...prev];
        next[1] = customTrack;
        return next;
      });
    },
    [client, isBlocked, isConnected, setLocalTracks, cleanupFilter]
  );

  // Auto-apply persisted non-natural filter cleanly once connected
  useEffect(() => {
    if (autoAppliedRef.current) return;
    if (isConnected && client && baseCamTrackRef.current && !isBlocked) {
      autoAppliedRef.current = true;
      if (cameraFilter !== 'natural') {
        applyFilter(cameraFilter);
      }
    }
  }, [isConnected, client, isBlocked, cameraFilter, applyFilter]);

  useEffect(() => {
    return () => {
      cleanupFilter();
    };
  }, [cleanupFilter]);

  const selectCameraFilter = useCallback(
    async (nextId: CameraFilterId) => {
      setCameraFilterState(nextId);
      persistCameraFilter(nextId);
      await applyFilter(nextId);
      setShowFilterMenu(false);
    },
    [applyFilter]
  );

  return {
    cameraFilter,
    showFilterMenu,
    setShowFilterMenu,
    filterMenuRef,
    selectCameraFilter,
    cleanupFilter,
  };
}
