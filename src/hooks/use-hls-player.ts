'use client';

import { MutableRefObject, useEffect, useRef, useState } from 'react';
import Hls, { ErrorData } from 'hls.js';

export type HlsFailureCategory =
  | 'dead_source'
  | 'cors_likely'
  | 'geo_or_auth_likely'
  | 'media_or_codec'
  | 'drm_protected'
  | 'unknown';

export interface HlsStreamAttempt {
  channelId: string;
  channelName: string;
  url: string;
  source: string;
}

export interface SubtitleTrack {
  kind: string;
  language: string;
  label: string;
  src: string;
}

interface DvrWindow {
  start: number;
  end: number;
  current: number;
}

interface UseHlsPlayerOptions {
  videoRef: MutableRefObject<HTMLVideoElement | null>;
  streamAttempt: HlsStreamAttempt | null;
  selectedQuality: string;
  isLowLatency: boolean;
  isBackgroundAudioEnabled?: boolean;
  maxNetworkRecoveryAttempts?: number;
  onAutoplayBlocked: (blocked: boolean) => void;
  onPlaybackError: (message: string, attempt: HlsStreamAttempt, category: HlsFailureCategory) => void;
  onPlaybackMessage: (message: string | null) => void;
  onDvrWindowChange: (updater: (prev: DvrWindow) => DvrWindow) => void;
  onLiveChange: (updater: (prev: boolean) => boolean) => void;
}

function classifyHlsFailure(data?: ErrorData): HlsFailureCategory {
  if (!data) {
    return 'unknown';
  }

  if (data.type === Hls.ErrorTypes.KEY_SYSTEM_ERROR) {
    return 'drm_protected';
  }

  if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
    return 'media_or_codec';
  }

  const status = data.response?.code;
  if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
    if (status === 401 || status === 403) {
      return 'geo_or_auth_likely';
    }

    if (status === 404) {
      return 'dead_source';
    }

    if (status === 0 || status === undefined) {
      return 'cors_likely';
    }
  }

  return 'unknown';
}

export function getPlaybackErrorMessage(category: HlsFailureCategory) {
  switch (category) {
    case 'geo_or_auth_likely':
      return 'Currently unavailable in this region or source requires access.';
    case 'dead_source':
      return 'Currently unavailable. This stream source is not reachable.';
    case 'cors_likely':
      return 'Currently unavailable in this browser. The source may block web playback.';
    case 'media_or_codec':
      return 'This stream format is not playing correctly in the browser.';
    case 'drm_protected':
      return 'This stream appears to require protected playback.';
    default:
      return 'Currently unavailable. Try another channel or source.';
  }
}

export function useHlsPlayer({
  videoRef,
  streamAttempt,
  selectedQuality,
  isLowLatency,
  isBackgroundAudioEnabled = false,
  maxNetworkRecoveryAttempts = 2,
  onAutoplayBlocked,
  onPlaybackError,
  onPlaybackMessage,
  onDvrWindowChange,
  onLiveChange,
}: UseHlsPlayerOptions) {
  const hlsRef = useRef<Hls | null>(null);
  const networkRecoveryCountRef = useRef(0);
  const [subtitleTracks, setSubtitleTracks] = useState<SubtitleTrack[]>([]);
  const callbacksRef = useRef({
    onAutoplayBlocked,
    onPlaybackError,
    onPlaybackMessage,
    onDvrWindowChange,
    onLiveChange,
  });

  useEffect(() => {
    callbacksRef.current = {
      onAutoplayBlocked,
      onPlaybackError,
      onPlaybackMessage,
      onDvrWindowChange,
      onLiveChange,
    };
  }, [onAutoplayBlocked, onDvrWindowChange, onLiveChange, onPlaybackError, onPlaybackMessage]);

  useEffect(() => {
    const video = videoRef.current;
    if (!streamAttempt || !video) {
      return;
    }

    callbacksRef.current.onPlaybackMessage(null);
    callbacksRef.current.onAutoplayBlocked(false);
    networkRecoveryCountRef.current = 0;

    // URL changes are a full lifecycle reset: destroy first, then attach the new instance.
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const failPlayback = (message: string, category: HlsFailureCategory = 'unknown') => {
      callbacksRef.current.onPlaybackError(message, streamAttempt, category);
    };

    const playVideo = () => {
      video.play().catch((err) => {
        if (err.name === 'NotAllowedError') {
          callbacksRef.current.onAutoplayBlocked(true);
        } else if (err.name !== 'AbortError') {
          console.error('Playback failed:', err);
          failPlayback(getPlaybackErrorMessage('unknown'), 'unknown');
        }
      });
    };

    // Visibility change listener for background audio mode:
    // when page becomes hidden, hide the video element but keep playback active
    const handleVisibilityChange = () => {
      if (!videoRef.current) return;
      if (document.hidden && isBackgroundAudioEnabled) {
        videoRef.current.style.display = 'none';
        if (videoRef.current.paused) {
          void videoRef.current.play().catch(() => {});
        }
      } else if (!document.hidden && !isBackgroundAudioEnabled) {
        videoRef.current.style.display = '';
      }
    };

    const streamUrl = streamAttempt.url;

    if (streamUrl.includes('.m3u8')) {
      if (Hls.isSupported()) {
        const baseBufferLength = isLowLatency ? 5 : 30;
        const baseMaxBufferLength = isLowLatency ? 10 : 60;
        // Reduce buffer sizes when background audio mode is active to save bandwidth
        const audioOnlyBufferScale = isBackgroundAudioEnabled ? 0.3 : 1;
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: isLowLatency,
          maxBufferLength: Math.max(2, Math.round(baseBufferLength * audioOnlyBufferScale)),
          maxMaxBufferLength: Math.max(4, Math.round(baseMaxBufferLength * audioOnlyBufferScale)),
          debug: false,
          liveSyncDurationCount: 2,
          liveMaxLatencyDurationCount: 10,
          maxLiveSyncPlaybackRate: 2.0,
          manifestLoadingTimeOut: 10000,
          levelLoadingTimeOut: 10000,
        });

        hlsRef.current = hls;
        hls.attachMedia(video);
        hls.loadSource(streamUrl);

        hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
          const levels = data.levels;
          if (levels.length > 0 && selectedQuality !== 'auto') {
            const targetHeight = parseInt(selectedQuality, 10);
            const levelIndex = levels.findIndex((level) => level.height === targetHeight);
            if (levelIndex !== -1) {
              hls.currentLevel = levelIndex;
            }
          }
          playVideo();
        });

        hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_event, data) => {
          const tracks = (data.subtitleTracks || []).map((track: any) => ({
            kind: track.kind || 'subtitle',
            language: track.language || track.lang || 'unknown',
            label: track.name || track.label || track.language || 'Unknown',
            src: track.url || '',
          }));
          setSubtitleTracks(tracks);
        });

        hls.on(Hls.Events.LEVEL_LOADED, (_event, data) => {
          if (data.details.live && data.details.fragments.length > 0) {
            const start = data.details.fragments[0].start;
            const lastFragment = data.details.fragments[data.details.fragments.length - 1];
            const end = lastFragment.start + lastFragment.duration;

            callbacksRef.current.onDvrWindowChange((prev) => {
              if (Math.abs(prev.start - start) < 2 && Math.abs(prev.end - end) < 2) {
                return prev;
              }
              return { start, end, current: video.currentTime };
            });

            const liveStatus = end - video.currentTime < 15;
            callbacksRef.current.onLiveChange((prev) => (prev === liveStatus ? prev : liveStatus));
          }
        });

        hls.on(Hls.Events.ERROR, (_event, data) => {
          const category = classifyHlsFailure(data);

          // Buffer stall recovery: a stalled live stream is transient. Snap back to
          // the live edge and resume loading instead of freezing or failing over.
          if (data.details === 'bufferStalledError') {
            if (networkRecoveryCountRef.current < maxNetworkRecoveryAttempts) {
              networkRecoveryCountRef.current += 1;
              if (typeof hls.liveSyncPosition === 'number' && isFinite(hls.liveSyncPosition)) {
                const latency = hls.liveSyncPosition - video.currentTime;
                if (latency > 5) {
                  video.currentTime = hls.liveSyncPosition;
                }
              }
              callbacksRef.current.onPlaybackMessage('Reconnecting…');
              hls.startLoad();
            } else {
              hls.destroy();
              hlsRef.current = null;
              failPlayback(getPlaybackErrorMessage(category), category);
            }
            return;
          }

          // Enhanced logging for all errors, fatal or not, to help debug manifest issues
          if (data.fatal || data.details === 'manifestLoadError' || data.details === 'levelLoadError') {
            console.error('HLS Error Details:', {
              type: data.type,
              details: data.details,
              fatal: data.fatal,
              url: data.url || streamUrl,
              response: data.response ? {
                code: data.response.code,
                text: data.response.text,
              } : null,
            });
          }

          if (!data.fatal) {
            // Special handling for non-fatal manifest load errors that might need a manual retry
            if (data.details === 'manifestLoadError' && networkRecoveryCountRef.current < maxNetworkRecoveryAttempts) {
               networkRecoveryCountRef.current += 1;
               console.warn(`Non-fatal manifestLoadError, retrying load (${networkRecoveryCountRef.current}/${maxNetworkRecoveryAttempts})`);
               hls.loadSource(streamUrl);
            }
            return;
          }

          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            if (networkRecoveryCountRef.current < maxNetworkRecoveryAttempts) {
              networkRecoveryCountRef.current += 1;
              
              // If it's a manifest load error, we might need to re-load the source entirely
              if (data.details === 'manifestLoadError') {
                hls.loadSource(streamUrl);
              } else {
                hls.startLoad();
              }
              
              callbacksRef.current.onPlaybackMessage(`Network error, retrying (${networkRecoveryCountRef.current}/${maxNetworkRecoveryAttempts})...`);
            } else {
              hls.destroy();
              hlsRef.current = null;
              failPlayback(getPlaybackErrorMessage(category), category);
            }
            return;
          }

          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
            callbacksRef.current.onPlaybackMessage('Media error, attempting to recover...');
            return;
          }

          hls.destroy();
          hlsRef.current = null;
          failPlayback(getPlaybackErrorMessage(category), category);
        });

        document.addEventListener('visibilitychange', handleVisibilityChange);

      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = streamUrl;
        playVideo();
      }
    } else {
      video.src = streamUrl;
      playVideo();
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      setSubtitleTracks([]);
      if (videoRef.current) {
        videoRef.current.style.display = '';
      }
    };
  }, [
    isLowLatency,
    maxNetworkRecoveryAttempts,
    selectedQuality,
    isBackgroundAudioEnabled,
    streamAttempt,
    videoRef,
  ]);

  return { hlsRef, subtitleTracks };
}
