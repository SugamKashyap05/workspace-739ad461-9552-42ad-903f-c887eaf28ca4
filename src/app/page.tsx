'use client';



import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Hls from 'hls.js';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ThemeToggle } from '@/components/theme-toggle';
import { UserMenu } from '@/components/auth/UserMenu';
import { useHlsPlayer } from '@/hooks/use-hls-player';
import { RELIABILITY_THRESHOLD } from '@/lib/reliability';
import { useSession } from 'next-auth/react';
import { useToast } from "@/hooks/use-toast";
import {
  Play,
  RefreshCw,
  Tv,
  ZapOff,
  TrendingUp,
  Flag,
  Database,
  Star,
  Layout,
  Sparkles,
  Shield,
  Headphones,
  Circle,
} from 'lucide-react';
import { formatTimestamp } from '@/lib/format-utils';
import { getClientCache, setClientCache } from '@/lib/client-cache';
import type { IPTVSource } from '@/lib/iptv-sources/types';
import { getLegacyAwareSourceName } from '@/lib/iptv-sources/source-policy';
import { EPGProgram } from '@/types/iptv';
import { VideoPlayer } from '@/app/player';
import { ChannelList } from '@/app/player';
import { RecordingControl } from '@/app/player';
import { useRecordingStore } from '@/stores/recording-store';
import HelpModal from '@/app/player/help-modal';
import type { TabValue, QualityValue, SelectorSourceValue, ExtendedChannel, StreamAttempt } from '@/app/player/types';

const MAX_NETWORK_RECOVERY_ATTEMPTS = 2;

function resolveStreamAttempt(channel: ExtendedChannel, streamIndex: number): StreamAttempt {
  if (streamIndex > 0 && channel.alternatives?.[streamIndex - 1]) {
    const alternative = channel.alternatives[streamIndex - 1];
    return {
      channelId: alternative.id,
      channelName: alternative.name,
      url: alternative.url,
      source: alternative.source,
    };
  }

  return {
    channelId: channel.id,
    channelName: channel.name,
    url: channel.url,
    source: channel.source,
  };
}

export default function IPTVPlayer() {
  const [requestedChannelId, setRequestedChannelId] = useState<string | null>(null);
  const [requestedCountry, setRequestedCountry] = useState<string | null>(null);
  const [playlist, setPlaylist] = useState<any>(null);

  // O(1) channel lookup by id, replacing O(n) .find() scans in render loops.
  const channelMap = useMemo(() => {
    const map = new Map<string, ExtendedChannel>();
    if (playlist?.channels) {
      for (const ch of playlist.channels) {
        map.set(ch.id, ch);
      }
    }
    return map;
  }, [playlist]);
  const [selectedChannel, setSelectedChannel] = useState<ExtendedChannel | null>(null);
  const [filteredChannels, setFilteredChannels] = useState<ExtendedChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [playlistError, setPlaylistError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSource, setSelectedSource] = useState<SelectorSourceValue>('iptv-org');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedCountry, setSelectedCountry] = useState<string>('us');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('all');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [selectedQuality, setSelectedQuality] = useState<QualityValue>('auto');
  const [activeTab, setActiveTab] = useState<TabValue>('all');
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [sleepTimer, setSleepTimer] = useState<number | null>(null);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<string>('broken');
  const [feedbackDesc, setFeedbackDesc] = useState('');
  const [favorites, setFavorites] = useState<any[]>([]);
  const [watchlist, setWatchlist] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [trending, setTrending] = useState<any[]>([]);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [recentRecordings, setRecentRecordings] = useState<any[]>([]);
  const [episodes, setEpisodes] = useState<any[]>([]);
  const [episodesLoading, setEpisodesLoading] = useState(false);
  const [episodesError, setEpisodesError] = useState<string | null>(null);
  const [showBroken, setShowBroken] = useState(false);
  const [contentFilterEnabled, setContentFilterEnabled] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      setRequestedChannelId(params.get('channel'));
      setRequestedCountry(params.get('country'));
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('ott_content_filter');
      if (saved === 'true') {
        setContentFilterEnabled(true);
      }
    }
  }, []);

  const [channelReliability, setChannelReliability] = useState<any>(null);
  const [epgData, setEpgData] = useState<Record<string, EPGProgram>>({});
  const [isAutoplayBlocked, setIsAutoplayBlocked] = useState(false);
  const [isLowLatency, setIsLowLatency] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [activeSubtitleTrack, setActiveSubtitleTrack] = useState<string | null>(null);
  const [currentStreamIndex, setCurrentStreamIndex] = useState(0);
  const [isRetrying, setIsRetrying] = useState(false);
  const [activeStreamAttempt, setActiveStreamAttempt] = useState<StreamAttempt | null>(null);

  const { toast } = useToast();
  const { data: session, status } = useSession();

  // Advanced Player State
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [dvrWindow, setDvrWindow] = useState<{ start: number; end: number; current: number }>({ start: 0, end: 0, current: 0 });
  const [isLive, setIsLive] = useState(true);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [showShortcutsHelp, setShowShortcutsHelp] = useState(false);
  const [isBackgroundAudioEnabled, setIsBackgroundAudioEnabled] = useState(false);
  const [reminders, setReminders] = useState<any[]>([]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const playbackSessionIdRef = useRef(0);
  const trackedPlaybackSessionIdRef = useRef<number | null>(null);
  const lastSelectedChannelKeyRef = useRef<string | null>(null);
  const lastTrackedChannelRef = useRef<{
    channelId: string;
    channelName: string;
    channelUrl: string;
    channelLogo?: string;
    channelCountry?: string;
    channelSource: IPTVSource;
  } | null>(null);
  const goLiveManifestHandlerRef = useRef<(() => void) | null>(null);
  const currentStreamAttempt = useMemo(
    () => selectedChannel ? resolveStreamAttempt(selectedChannel, currentStreamIndex) : null,
    [selectedChannel, currentStreamIndex]
  );
  const { hlsRef, subtitleTracks } = useHlsPlayer({
    videoRef,
    streamAttempt: currentStreamAttempt,
    selectedQuality,
    isLowLatency,
    isBackgroundAudioEnabled,
    maxNetworkRecoveryAttempts: MAX_NETWORK_RECOVERY_ATTEMPTS,
    onAutoplayBlocked: setIsAutoplayBlocked,
    onPlaybackMessage: setPlaybackError,
    onDvrWindowChange: setDvrWindow,
    onLiveChange: setIsLive,
    onPlaybackError: (message, attempt) => handlePlaybackError(message, attempt as StreamAttempt),
  });

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Media Session API for lock screen controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    const setMediaMetadata = () => {
      if (!selectedChannel) return;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: selectedChannel.name,
        artist: selectedChannel.category || 'Live TV',
        album: selectedChannel.country ? `Live from ${selectedChannel.country}` : undefined,
      });
    };

    setMediaMetadata();

    navigator.mediaSession.setActionHandler('play', () => {
      videoRef.current?.play();
    });

    navigator.mediaSession.setActionHandler('pause', () => {
      videoRef.current?.pause();
    });

    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (videoRef.current && details.seekTime != null) {
        videoRef.current.currentTime = details.seekTime;
      }
    });

    return () => {
      navigator.mediaSession.setActionHandler('play', null);
      navigator.mediaSession.setActionHandler('pause', null);
      navigator.mediaSession.setActionHandler('seekto', null);
    };
  }, [selectedChannel]);

  // Player Helpers
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      videoRef.current?.parentElement?.requestFullscreen().catch(console.error);
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !videoRef.current.muted;
      setIsMuted(videoRef.current.muted);
      toast({ title: videoRef.current.muted ? "Muted" : "Unmuted", duration: 1500 });
    }
  };

  const adjustVolume = (change: number) => {
    if (videoRef.current) {
      const newVol = Math.min(Math.max(videoRef.current.volume + change, 0), 1);
      videoRef.current.volume = newVol;
      setVolume(newVol);
      toast({ title: `Volume: ${Math.round(newVol * 100)}%`, duration: 1500 });
    }
  };

  const seekRelative = (seconds: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime += seconds;
    }
  };

  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Reset playback speed and subtitle track on channel change
  useEffect(() => {
    setPlaybackSpeed(1);
    setActiveSubtitleTrack(null);
  }, [selectedChannel]);

  // Apply country from an EPG deep link before loading the matching playlist.
  useEffect(() => {
    if (requestedCountry && requestedCountry !== selectedCountry) {
      setSelectedCountry(requestedCountry);
    }
  }, [requestedCountry, selectedCountry]);

  // Fetch playlist on mount, source, and country change
  useEffect(() => {
    fetchPlaylist();
    fetchConfig();
    fetchTrending();
    fetchEPG();
  }, [selectedSource, selectedCountry, requestedChannelId]);

  // Fetch user data on session change
  useEffect(() => {
    if (session?.user) {
      fetchFavorites();
      fetchWatchlist();
      fetchHistory();
      fetchReminders();
      fetchRecommendations();
      fetchRecentRecordings();
    }
  }, [session]);

  const fetchConfig = async () => {
    try {
      const res = await fetch("/api/system/public-config");
      if (res.ok) {
        const config = await res.json();
        if (config.default_stream_quality && selectedQuality === 'auto') {
          setSelectedQuality(config.default_stream_quality as QualityValue);
          toast({ title: `Default Quality applied: ${config.default_stream_quality}`, duration: 2000 });
        }
      }
    } catch (e) {
      console.error("Failed to load system config", e);
    }
  };

  const fetchRecentRecordings = async () => {
    try {
      const res = await fetch("/api/dvr/recordings");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          // Only show completed recordings in the showcase
          setRecentRecordings(data.filter((r: any) => r.status === 'completed').slice(0, 5));
        } else {
          setRecentRecordings([]);
        }
      }
    } catch (e) {
      console.error("Failed to fetch recent recordings", e);
      setRecentRecordings([]);
    }
  };

  // Fetch reliability data when channel changes
  useEffect(() => {
    if (selectedChannel) {
      setCurrentStreamIndex(0);
      setIsRetrying(false);
      const channelKey = `${selectedChannel.id}:${selectedChannel.source}`;
      if (lastSelectedChannelKeyRef.current !== channelKey) {
        // Save the last position of the previously tracked channel before switching
        if (lastTrackedChannelRef.current && videoRef.current) {
          const currentTime = videoRef.current.currentTime;
          if (currentTime > 5) {
            addToHistory({
              ...lastTrackedChannelRef.current,
              lastPosition: Math.round(currentTime * 1000),
            });
          }
        }
        playbackSessionIdRef.current += 1;
        trackedPlaybackSessionIdRef.current = null;
        lastSelectedChannelKeyRef.current = channelKey;
      }
      setActiveStreamAttempt(resolveStreamAttempt(selectedChannel, 0));
    } else {
      setActiveStreamAttempt(null);
    }
  }, [selectedChannel]);

  useEffect(() => {
    setActiveStreamAttempt(currentStreamAttempt);
  }, [currentStreamAttempt]);

  useEffect(() => {
    if (activeStreamAttempt) {
      fetchChannelReliability(activeStreamAttempt);
    } else {
      setChannelReliability(null);
    }
  }, [activeStreamAttempt]);

  // Update filtered channels when filters change
  useEffect(() => {
    if (playlist) {
      let filtered = playlist.channels || [];

      // Filter by category
      if (selectedCategory !== 'all') {
        filtered = filtered.filter(ch => ch.category === selectedCategory);
      }

      // Filter by language
      if (selectedLanguage !== 'all') {
        filtered = filtered.filter(ch => ch.language === selectedLanguage);
      }

      // Filter by region (using country)
      if (selectedRegion !== 'all') {
        filtered = filtered.filter(ch => ch.country === selectedRegion);
      }

      // Filter by search query
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        filtered = filtered.filter(ch =>
          ch.name.toLowerCase().includes(query) ||
          ch.category?.toLowerCase().includes(query)
        );
      }

      // Filter out broken channels if option is disabled
      if (!showBroken) {
        filtered = filtered.filter(ch => {
          const score = ch.reliabilityScore || 100;
          return score >= RELIABILITY_THRESHOLD && !ch.isSoftDisabled;
        });
      }

      // Filter out mature content channels when content filter is enabled
      if (contentFilterEnabled) {
        filtered = filtered.filter(ch => {
          const rating = epgData[ch.tvgId || '']?.rating;
          return !['TV-MA', 'NC-17', 'X', 'AO'].includes(rating || '');
        });
      }

      setFilteredChannels(filtered);
    }
  }, [playlist, searchQuery, selectedCategory, selectedLanguage, selectedRegion, showBroken, contentFilterEnabled, epgData]);

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!selectedChannel || !videoRef.current) return;
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') return;

      const video = videoRef.current;

      switch (e.key.toLowerCase()) {
        case ' ':
        case 'k':
          e.preventDefault();
          if (video.paused) { video.play(); } else { video.pause(); }
          toast({ title: video.paused ? "Paused" : "Playing", duration: 1500 });
          break;
        case 'f':
          toggleFullscreen();
          break;
        case 'm':
          toggleMute();
          break;
        case 'arrowup':
          e.preventDefault();
          adjustVolume(0.1);
          break;
        case 'arrowdown':
          e.preventDefault();
          adjustVolume(-0.1);
          break;
        case 'arrowleft':
          if (!isLive || dvrWindow.end - dvrWindow.start > 30) {
            e.preventDefault();
            seekRelative(-10);
          }
          break;
        case 'arrowright':
          e.preventDefault();
          seekRelative(10);
          break;
        case 'l':
          setIsLowLatency(prev => {
            const newVal = !prev;
            toast({ title: newVal ? "Low Latency Mode: ON" : "Low Latency Mode: OFF", description: "Stream will reload to apply buffering settings.", duration: 3000 });
            return newVal;
          });
          break;
        case 's':
          setPlaybackSpeed(prev => {
            const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];
            const idx = speeds.indexOf(prev);
            const next = speeds[(idx + 1) % speeds.length];
            toast({ title: `Speed: ${next}x`, duration: 1500 });
            return next;
          });
          break;
        case '?':
          setShowShortcutsHelp(prev => !prev);
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedChannel, isMuted, volume, dvrWindow, isLive]);

  // Sleep timer effect
  useEffect(() => {
    if (sleepTimer !== null && sleepTimer > 0) {
      const timer = setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.pause();
          setSleepTimer(null);
        }
      }, sleepTimer * 60000);
      return () => clearTimeout(timer);
    }
  }, [sleepTimer]);

  function handlePlaybackError(error: string, failedAttempt: StreamAttempt | null = activeStreamAttempt) {
    console.warn('Playback error encountered:', error, failedAttempt);

    if (failedAttempt) {
      void reportBrokenChannel(failedAttempt);
    }

    // Attempt failover if possible
    if (selectedChannel) {
      const alternatives = selectedChannel.alternatives || [];
      const totalSources = 1 + alternatives.length; // Primary + Alternatives
      
      if (currentStreamIndex < alternatives.length) {
        const nextIndex = currentStreamIndex + 1;
        const nextAttempt = resolveStreamAttempt(selectedChannel, nextIndex);
        const nextSource = nextAttempt.source;

        setIsRetrying(true);
        toast({
          title: "Stream Issue Detected",
          description: `Attempting source ${nextIndex + 1} of ${totalSources}: ${getLegacyAwareSourceName(nextSource)}...`,
          duration: 3000,
        });

        // Short delay to allow UI to update and prevent rapid cycling
        setTimeout(() => {
          setCurrentStreamIndex(nextIndex);
          // Force a small reset on the attempt state to ensure hooks re-trigger
          setActiveStreamAttempt(null);
          setTimeout(() => setActiveStreamAttempt(nextAttempt), 50);
        }, 800);
        return;
      }
    }

    setIsRetrying(false);
    // If all alternatives failed, provide a clearer message
    const finalError = selectedChannel?.alternatives?.length 
      ? `All ${1 + selectedChannel.alternatives.length} stream sources failed. The channel might be offline.`
      : error;
    setPlaybackError(finalError);
  }

  const reportBrokenChannel = async (attempt: StreamAttempt) => {
    try {
      await fetch('/api/reliability', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelId: attempt.channelId,
          channelName: attempt.channelName,
          channelUrl: attempt.url,
          channelSource: attempt.source,
          issue: 'broken',
        }),
      });
      fetchChannelReliability(attempt);
    } catch (error) {
      console.error('Error reporting broken channel:', error);
    }
  };

  // Save selected channel to localStorage
  useEffect(() => {
    if (selectedChannel) {
      localStorage.setItem('lastPlayedChannelId', selectedChannel.id);
    }
  }, [selectedChannel]);

  const fetchPlaylist = async () => {
    const cacheKey = `playlist:${selectedSource}:${selectedCountry}:${!showBroken}`;
    const cached = getClientCache<any>(cacheKey);
    if (cached) {
      setPlaylist(cached);
      if (cached.channels && cached.channels.length > 0) {
        const lastPlayedId = localStorage.getItem('lastPlayedChannelId');
        const deepLinkedChannel = requestedChannelId
          ? cached.channels.find(
              (ch: ExtendedChannel) => ch.id === requestedChannelId || ch.tvgId === requestedChannelId
            )
          : null;
        const foundChannel = lastPlayedId
          ? cached.channels.find((ch: ExtendedChannel) => ch.id === lastPlayedId)
          : null;
        setSelectedChannel(deepLinkedChannel || foundChannel || cached.channels[0]);
      }
      setLoading(false);
      return;
    }

    setLoading(true);
    setPlaylistError(null);
    try {
      const response = await fetch(
        `/api/iptv/channels?source=${selectedSource}&country=${selectedCountry}&skipBroken=${!showBroken}`
      );
      if (!response.ok) throw new Error('Failed to fetch playlist');

      const data = await response.json();
      setPlaylist(data);
      setClientCache(cacheKey, data);

      if (data.channels && data.channels.length > 0) {
        // Try to restore last played channel
        const lastPlayedId = localStorage.getItem('lastPlayedChannelId');
        const deepLinkedChannel = requestedChannelId
          ? data.channels.find(
              (ch: ExtendedChannel) => ch.id === requestedChannelId || ch.tvgId === requestedChannelId
            )
          : null;
        const foundChannel = lastPlayedId
          ? data.channels.find((ch: ExtendedChannel) => ch.id === lastPlayedId)
          : null;

        setSelectedChannel(deepLinkedChannel || foundChannel || data.channels[0]);
      }
    } catch (error) {
      console.error('Error fetching playlist:', error);
      const message = error instanceof Error ? error.message : 'Failed to load channel list';
      setPlaylistError(message);
      toast({
        title: 'Unable to load channels',
        description: message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchFavorites = async () => {
    try {
      const response = await fetch(`/api/favorites`);
      if (response.ok) {
        const data = await response.json();
        setFavorites(data);
      }
    } catch (error) {
      console.error('Error fetching favorites:', error);
    }
  };

  const fetchWatchlist = async () => {
    try {
      const response = await fetch(`/api/watchlist`);
      if (response.ok) {
        const data = await response.json();
        setWatchlist(data);
      }
    } catch (error) {
      console.error('Error fetching watchlist:', error);
    }
  };

  const addToWatchlist = async (channel: ExtendedChannel) => {
    try {
      const response = await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelId: channel.id,
          channelName: channel.name,
          channelUrl: channel.url,
        }),
      });
      if (response.ok) {
        fetchWatchlist();
      }
    } catch (error) {
      console.error('Error adding to watchlist:', error);
    }
  };

  const removeFromWatchlist = async (itemId: string) => {
    try {
      const response = await fetch(`/api/watchlist/${itemId}`, {
        method: 'DELETE',
      });
      if (response.ok) {
        fetchWatchlist();
      }
    } catch (error) {
      console.error('Error removing from watchlist:', error);
    }
  };

  const handleGoLive = () => {
    if (hlsRef.current && videoRef.current) {
      const hls = hlsRef.current;
      const video = videoRef.current;

      // 1. Try using HLS.js internal live sync position
      if (hls.liveSyncPosition && isFinite(hls.liveSyncPosition)) {
        console.log("Syncing to HLS live position:", hls.liveSyncPosition);
        video.currentTime = hls.liveSyncPosition;
        video.play();
        return;
      }

      // 2. Fallback to calculated DVR window end
      if (dvrWindow.end > 0 && isFinite(dvrWindow.end)) {
        console.log("Syncing to DVR window end:", dvrWindow.end);
        video.currentTime = dvrWindow.end - 2;
        video.play();
        return;
      }

      // 3. Fallback: Force reload if we seem completely stuck
      console.warn("Live sync failed, reloading stream source...");
      hls.stopLoad();
      hls.loadSource(activeStreamAttempt?.url || selectedChannel?.url || "");
      hls.startLoad();
      // Remove any previously registered auto-play handler so repeated LIVE
      // clicks don't accumulate duplicate MANIFEST_PARSED listeners.
      if (goLiveManifestHandlerRef.current) {
        hls.off(Hls.Events.MANIFEST_PARSED, goLiveManifestHandlerRef.current);
      }
      const handler = () => {
        video.play();
      };
      goLiveManifestHandlerRef.current = handler;
      hls.once(Hls.Events.MANIFEST_PARSED, handler);
    }
  };

  const fetchHistory = async () => {
    try {
      const response = await fetch(`/api/history`);
      if (response.ok) {
        const data = await response.json();
        setHistory(data);
      }
    } catch (error) {
      console.error('Error fetching history:', error);
    }
  };


  const fetchTrending = async () => {
    try {
      const response = await fetch('/api/trending?limit=10');
      if (response.ok) {
        const data = await response.json();
        setTrending(data);
      }
    } catch (error) {
      console.error('Error fetching trending:', error);
    }
  };

  const fetchRecommendations = async () => {
    try {
      const response = await fetch('/api/recommendations');
      if (response.ok) {
        const data = await response.json();
        setRecommendations(data);
      }
    } catch (error) {
      console.error('Error fetching recommendations:', error);
    }
  };

  const fetchEpisodes = async (channelId: string) => {
    setEpisodesLoading(true);
    setEpisodesError(null);
    setEpisodes([]);

    try {
      const params = new URLSearchParams({
        source: selectedSource,
        country: selectedCountry,
      });
      const response = await fetch(`/api/epg/${encodeURIComponent(channelId)}?${params.toString()}`);
      if (!response.ok) {
        throw new Error(`EPG request failed (${response.status})`);
      }
      const data = await response.json();
      setEpisodes(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error fetching episodes:', error);
      setEpisodesError(error instanceof Error ? error.message : 'Unable to load EPG data');
    } finally {
      setEpisodesLoading(false);
    }
  };

  useEffect(() => {
    const channelId = selectedChannel?.tvgId || selectedChannel?.id;
    if (channelId) {
      fetchEpisodes(channelId);
    } else {
      setEpisodes([]);
      setEpisodesError(null);
      setEpisodesLoading(false);
    }
  }, [selectedChannel?.id, selectedChannel?.tvgId, selectedSource, selectedCountry]);

  const fetchEPG = async () => {
    try {
      if (selectedCountry === 'all') return;

      const epgCacheKey = `epg:${selectedCountry}`;
      const cached = getClientCache<Record<string, any>>(epgCacheKey);
      if (cached) {
        setEpgData(cached);
        return;
      }

      const response = await fetch(`/api/iptv/epg?country=${selectedCountry}`);
      if (response.ok) {
        const data = await response.json();
        setEpgData(data);
        setClientCache(epgCacheKey, data);
      }
    } catch (error) {
      console.error('Error fetching EPG:', error);
    }
  };

  const fetchChannelReliability = async (attempt: Pick<StreamAttempt, 'channelId' | 'source'>) => {
    try {
      const response = await fetch(
        `/api/reliability?channelId=${attempt.channelId}&source=${attempt.source}`
      );
      if (response.ok) {
        const data = await response.json();
        setChannelReliability(data);
      }
    } catch (error) {
      console.error('Error fetching reliability:', error);
    }
  };

  const addToFavorites = async (channel: ExtendedChannel) => {
    try {
      const response = await fetch('/api/favorites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelId: channel.id,
          channelName: channel.name,
          channelUrl: channel.url,
          channelLogo: channel.logo,
          channelCountry: channel.country,
          channelSource: channel.source,
        }),
      });
      if (response.ok) {
        fetchFavorites();
      }
    } catch (error) {
      console.error('Error adding favorite:', error);
    }
  };

  const fetchReminders = async () => {
    try {
      const res = await fetch('/api/reminders');
      if (res.ok) {
        const data = await res.json();
        setReminders(data);
      }
    } catch (e) {
      console.error('Error fetching reminders:', e);
    }
  };

  const toggleReminder = async () => {
    await fetchReminders();
  };

  const shownReminderIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!session?.user) return;

    // Only poll reminders when the tab is visible; pause when hidden to avoid
    // unnecessary network requests while the user is not looking at the page.
    const pollReminders = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await fetch('/api/reminders');
        if (res.ok) {
          const data = await res.json();
          setReminders(data);
          const now = new Date();
          const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
          for (const reminder of data) {
            if (reminder.notifiedAt && new Date(reminder.notifiedAt) > fiveMinutesAgo) {
              if (!shownReminderIdsRef.current.has(reminder.id)) {
                shownReminderIdsRef.current.add(reminder.id);
                toast({
                  title: 'Reminder',
                  description: `${reminder.programTitle} on ${reminder.channelName} starts soon`,
                });
              }
            }
          }
        }
      } catch (e) {
        console.error('Error polling reminders:', e);
      }
    };

    pollReminders();
    const interval = setInterval(pollReminders, 60000);
    return () => clearInterval(interval);
  }, [session, toast]);

  const removeFromFavorites = async (channelId: string) => {
    try {
      const response = await fetch(`/api/favorites?channelId=${channelId}`, {
        method: 'DELETE',
      });
      if (response.ok) {
        fetchFavorites();
      }
    } catch (error) {
      console.error('Error removing favorite:', error);
    }
  };

  const addToHistory = async (channel: {
    channelId: string;
    channelName: string;
    channelUrl: string;
    channelLogo?: string;
    channelCountry?: string;
    channelSource: IPTVSource;
    lastPosition?: number;
  }) => {
    try {
      await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelId: channel.channelId,
          channelName: channel.channelName,
          channelUrl: channel.channelUrl,
          channelLogo: channel.channelLogo,
          channelCountry: channel.channelCountry,
          channelSource: channel.channelSource,
          lastPosition: channel.lastPosition,
        }),
      });
    } catch (error) {
      console.error('Error adding to history:', error);
    }
  };

  const trackPlaybackSuccess = () => {
    if (!selectedChannel || !activeStreamAttempt) {
      return;
    }

    if (trackedPlaybackSessionIdRef.current === playbackSessionIdRef.current) {
      return;
    }

    trackedPlaybackSessionIdRef.current = playbackSessionIdRef.current;

    lastTrackedChannelRef.current = {
      channelId: activeStreamAttempt.channelId,
      channelName: activeStreamAttempt.channelName,
      channelUrl: activeStreamAttempt.url,
      channelLogo: selectedChannel.logo,
      channelCountry: selectedChannel.country,
      channelSource: activeStreamAttempt.source,
    };

    void addToHistory({
      channelId: activeStreamAttempt.channelId,
      channelName: activeStreamAttempt.channelName,
      channelUrl: activeStreamAttempt.url,
      channelLogo: selectedChannel.logo,
      channelCountry: selectedChannel.country,
      channelSource: activeStreamAttempt.source,
    });
  };

  const handleRecordChannel = async (channelId: string, channelName: string, channelUrl: string) => {
    if (status !== 'authenticated') {
      toast({ title: 'Authentication Required', description: 'Please sign in to record streams.', variant: 'destructive' });
      return;
    }

    try {
      const now = new Date();
      const end = new Date(now.getTime() + 2 * 60 * 60 * 1000);

      const res = await fetch('/api/dvr/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelId,
          channelUrl,
          title: `${channelName} (Live Recording)`,
          start: now.toISOString(),
          end: end.toISOString(),
          concurrencyPolicy: 'prioritize_recording',
        }),
      });

      const data = await res.json();

      if (res.ok && data.schedule) {
        useRecordingStore.getState().setRecording(true, data.schedule.id);
        toast({ title: 'Recording Scheduled', description: `Scheduled ${channelName} for 2 hours. It will begin shortly.` });
      } else {
        toast({ title: 'Error', description: data.error || 'Failed to schedule recording.', variant: 'destructive' });
      }
    } catch (e) {
      console.error(e);
      toast({ title: 'Error', description: 'Failed to schedule recording.', variant: 'destructive' });
    }
  };

  const submitFeedback = async () => {
    if (!selectedChannel || !activeStreamAttempt) return;
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelId: activeStreamAttempt.channelId,
          channelName: activeStreamAttempt.channelName,
          channelUrl: activeStreamAttempt.url,
          channelSource: activeStreamAttempt.source,
          issueType: feedbackType,
          description: feedbackDesc,
        }),
      });
      if (response.ok) {
        setFeedbackOpen(false);
        setFeedbackDesc('');
        fetchChannelReliability(activeStreamAttempt);
      }
    } catch (error) {
      console.error('Error submitting feedback:', error);
    }
  };

  const isFavorite = (channelId: string) => {
    return favorites.some(fav => fav.channelId === channelId);
  };

  const getReliabilityColor = (score: number): string => {
    if (score >= 80) return 'text-green-500';
    if (score >= RELIABILITY_THRESHOLD) return 'text-yellow-500';
    if (score >= 40) return 'text-orange-500';
    return 'text-red-500';
  };

  const getReliabilityBadge = (score: number): { color: string; text: string } => {
    if (score >= 80) return { color: 'bg-green-500', text: 'Excellent' };
    if (score >= RELIABILITY_THRESHOLD) return { color: 'bg-yellow-500', text: 'Good' };
    if (score >= 40) return { color: 'bg-orange-500', text: 'Fair' };
    return { color: 'bg-red-500', text: 'Poor' };
  };

  const collections = [
    { name: 'Sports Weekend', icon: Tv, categories: ['Sports', 'Football', 'Basketball', 'Tennis'] },
    { name: 'Movie Night', icon: Tv, categories: ['Movies', 'Entertainment', 'Cinema'] },
    { name: 'News Central', icon: Tv, categories: ['News', 'Documentary'] },
    { name: 'Kids Zone', icon: Tv, categories: ['Kids', 'Cartoons', 'Animation'] },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-3">
              <Tv className="h-6 w-6 text-primary" />
              <div>
                <h1 className="text-2xl font-bold">IPTV Live TV</h1>
                <p className="text-sm text-muted-foreground">Live channels on this page, official movies and series on the new discovery catalog.</p>
              </div>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <Button asChild variant="outline" size="sm">
                <Link href="/discover">
                  <Database className="h-4 w-4" />
                  Free Movies & Series
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/f1">
                  <Flag className="h-4 w-4" />
                  F1
                </Link>
              </Button>

              {/* EPG Grid */}
              <Button asChild variant="outline" size="sm">
                <Link href="/epg-grid">
                  <Layout className="h-4 w-4" />
                  EPG Grid
                </Link>
              </Button>

              {/* DVR Recordings */}
              <Button asChild variant="outline" size="sm">
                <Link href="/dvr">
                  <Circle className="h-3 w-3 text-red-500 fill-red-500 animate-pulse" />
                  Recordings
                </Link>
              </Button>

              {/* Source Selector */}
              <Select value={selectedSource} onValueChange={(v) => setSelectedSource(v as SelectorSourceValue)}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Source" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="iptv-org">IPTV-org</SelectItem>
                  <SelectItem value="free-tv">Free-TV/IPTV</SelectItem>
                  <SelectItem value="legal-plus">Legal Plus (Premium FTA)</SelectItem>
                  <SelectItem value="all">All Sources</SelectItem>
                </SelectContent>
              </Select>

              {/* Country Selector */}
              <Select value={selectedCountry} onValueChange={setSelectedCountry}>
                <SelectTrigger className="w-40">
                  <SelectValue placeholder="Country" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="us">United States</SelectItem>
                  <SelectItem value="gb">United Kingdom</SelectItem>
                  <SelectItem value="ca">Canada</SelectItem>
                  <SelectItem value="de">Germany</SelectItem>
                  <SelectItem value="fr">France</SelectItem>
                  <SelectItem value="es">Spain</SelectItem>
                  <SelectItem value="in">India</SelectItem>
                </SelectContent>
              </Select>

              {/* Show Broken Channels Toggle */}
              <Button
                variant={showBroken ? "default" : "outline"}
                size="sm"
                onClick={() => setShowBroken(!showBroken)}
                className="flex items-center gap-2"
              >
                <ZapOff className="h-4 w-4" />
                {showBroken ? 'Hide Broken' : 'Show Broken'}
              </Button>

              <Button
                variant={contentFilterEnabled ? 'default' : 'outline'}
                size="sm"
                onClick={() => {
                  const next = !contentFilterEnabled;
                  setContentFilterEnabled(next);
                  localStorage.setItem('ott_content_filter', String(next));
                }}
                className="flex items-center gap-2"
              >
                <Shield className="h-4 w-4" />
                {contentFilterEnabled ? 'Filter: ON' : 'Filter: OFF'}
              </Button>
              <Button variant="outline" size="icon" onClick={fetchPlaylist}>
                <RefreshCw className="h-4 w-4" />
              </Button>
              <ThemeToggle />
              <UserMenu />
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 container mx-auto px-4 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Video Player Section */}
          <div className="lg:col-span-2">
            <VideoPlayer
              selectedChannel={selectedChannel}
              isPlaying={isPlaying}
              isAutoplayBlocked={isAutoplayBlocked}
              isMounted={isMounted}
              isMuted={isMuted}
              volume={volume}
              dvrWindow={dvrWindow}
              isLive={isLive}
              isFullscreen={isFullscreen}
              playbackError={playbackError}
              sleepTimer={sleepTimer}
              selectedQuality={selectedQuality}
              onQualityChange={setSelectedQuality}
              playbackSpeed={playbackSpeed}
              onPlaybackSpeedChange={setPlaybackSpeed}
              subtitleTracks={subtitleTracks}
              activeSubtitleTrack={activeSubtitleTrack}
              onSubtitleToggle={setActiveSubtitleTrack}
              isLowLatency={isLowLatency}
              currentStreamAttempt={currentStreamAttempt}
              activeStreamAttempt={activeStreamAttempt}
              channelReliability={channelReliability}
              epgData={epgData}
              favorites={favorites}
              currentStreamIndex={currentStreamIndex}
              videoRef={videoRef}
              hlsRef={hlsRef}
              feedbackOpen={feedbackOpen}
              feedbackType={feedbackType}
              feedbackDesc={feedbackDesc}
              onToggleFullscreen={toggleFullscreen}
              onToggleMute={toggleMute}
              onGoLive={handleGoLive}
              onAddToFavorites={addToFavorites}
              onRemoveFromFavorites={removeFromFavorites}
              onSubmitFeedback={submitFeedback}
              onReportBrokenChannel={reportBrokenChannel}
              onTrackPlaybackSuccess={trackPlaybackSuccess}
              onPlaybackError={handlePlaybackError}
              onSetIsPlaying={setIsPlaying}
              onSetIsAutoplayBlocked={setIsAutoplayBlocked}
              onSetFeedbackOpen={setFeedbackOpen}
              onSetFeedbackType={setFeedbackType}
              onSetFeedbackDesc={setFeedbackDesc}
              onSetSelectedChannel={setSelectedChannel}
              onIsFavorite={isFavorite}
              rating={selectedChannel?.tvgId ? epgData[selectedChannel.tvgId]?.rating : undefined}
              isBackgroundAudioEnabled={isBackgroundAudioEnabled}
              onBackgroundAudioChange={setIsBackgroundAudioEnabled}
            />

            {/* Genre Collections */}
            <div className="mt-6">
              <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                <Tv className="h-5 w-5" /> Curated Collections
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {collections.map((collection) => (
                  <Button
                    key={collection.name}
                    variant="outline"
                    className="h-20 flex-col gap-1"
                    onClick={() => {
                      if (collection.categories[0]) {
                        setSelectedCategory(collection.categories[0]);
                      }
                    }}
                  >
                    <collection.icon className="h-5 w-5" />
                    <span className="text-xs font-medium">{collection.name}</span>
                  </Button>
                ))}
              </div>
            </div>

            {/* Trending Channels */}
            {trending.length > 0 && (
              <div className="mt-6">
                <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                  <TrendingUp className="h-5 w-5" /> Trending Now
                </h3>
                <ScrollArea className="w-full">
                  <div className="flex gap-3 pb-2">
                    {trending.map((item, index) => (
                      <Card
                        key={item.id}
                        className="min-w-[200px] cursor-pointer hover:bg-accent transition-colors"
                        onClick={() => {
                          const channel = channelMap.get(item.channelId);
                          if (channel) setSelectedChannel(channel);
                        }}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-center gap-2 mb-2">
                            <Badge className="text-xs">#{index + 1}</Badge>
                            <div className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Play className="h-3 w-3" />
                              {item.viewCount}
                            </div>
                          </div>
                          <p className="font-medium text-sm truncate">{item.channelName}</p>
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Star className="h-3 w-3" />
                            {item.favoriteCount}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </ScrollArea>
              </div>
            )}

            {/* Continue Watching */}
            {(() => {
              type HistoryEntry = {
                id: string;
                userId: string;
                channelId: string;
                channelName: string;
                channelUrl: string;
                channelLogo: string | null;
                channelCountry: string | null;
                channelSource: string;
                watchedAt: Date;
                lastPosition: number | null;
              };
              const continueWatching = history
                .filter((item: HistoryEntry) => item.lastPosition != null)
                .reduce((acc: HistoryEntry[], item: HistoryEntry) => {
                  const key = `${item.channelId}:${item.channelSource}`;
                  if (!acc.some((a: HistoryEntry) => `${a.channelId}:${a.channelSource}` === key)) {
                    acc.push(item);
                  }
                  return acc;
                }, [])
                .slice(0, 10);

              if (continueWatching.length === 0) return null;

              return (
                <div className="mt-6">
                  <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                    <Play className="h-5 w-5" /> Continue Watching
                  </h3>
                  <ScrollArea className="w-full">
                    <div className="flex gap-3 pb-2">
                      {continueWatching.map((item: HistoryEntry) => (
                        <Card
                          key={`continue-${item.channelId}-${item.channelSource}`}
                          className="min-w-[200px] cursor-pointer hover:bg-accent transition-colors"
                          onClick={() => {
                            const channel = channelMap.get(item.channelId);
                            if (channel) setSelectedChannel(channel);
                          }}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-center gap-2 mb-2">
                              {item.channelLogo && (
                                <img src={item.channelLogo} alt={item.channelName} className="h-8 w-8 rounded object-cover" />
                              )}
                              <span className="text-xs text-muted-foreground">Resume</span>
                            </div>
                            <p className="font-medium text-sm truncate">{item.channelName}</p>
                            <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                              <Badge variant="outline" className="text-xs">{Math.round(item.lastPosition! / 1000)}s</Badge>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </ScrollArea>
                </div>
              );
            })()}

            {/* Recommended For You */}
            {recommendations.length > 0 && (
              <div className="mt-6">
                <h3 className="text-lg font-semibold mb-3 flex items-center gap-2">
                  <Sparkles className="h-5 w-5" /> Recommended For You
                </h3>
                <ScrollArea className="w-full">
                  <div className="flex gap-3 pb-2">
                    {recommendations.map((item, index) => (
                      <Card
                        key={`${item.type}-${item.channelId || item.title}`}
                        className="min-w-[200px] cursor-pointer hover:bg-accent transition-colors"
                        onClick={() => {
                          if (item.type === 'channel' && item.channelId) {
                            const channel = channelMap.get(item.channelId);
                            if (channel) setSelectedChannel(channel);
                          } else if (item.type === 'program' && item.channelId) {
                            const channel = channelMap.get(item.channelId);
                            if (channel) setSelectedChannel(channel);
                          }
                        }}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-center gap-2 mb-2">
                            <Badge className="text-xs">{item.type === 'program' ? 'Live' : 'Recomm.'}</Badge>
                          </div>
                          <p className="font-medium text-sm truncate">{item.channelName || item.title}</p>
                          {item.startTime && (
                            <div className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Play className="h-3 w-3" />
                              {new Date(item.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </ScrollArea>
              </div>
            )}
          </div>

          {/* Channel List Section */}
          <div className="flex flex-col gap-6">
            {/* Recent Recordings Showcase */}
            {recentRecordings.length > 0 && (
              <Card className="overflow-hidden border-red-500/20 shadow-md">
                <div className="bg-red-500/10 px-4 py-2 flex items-center justify-between border-b border-red-500/20">
                  <h3 className="text-sm font-bold flex items-center gap-2 text-red-600 dark:text-red-400">
                    <Circle className="h-3 w-3 fill-current animate-pulse" />
                    Recent Recordings
                  </h3>
                  <Button variant="ghost" size="sm" asChild className="h-6 text-xs px-2">
                    <Link href="/dvr">View All</Link>
                  </Button>
                </div>
                <CardContent className="p-0">
                  <ScrollArea className="h-[200px]">
                    <div className="divide-y divide-border">
                      {recentRecordings.map((rec) => (
                        <Link
                          key={rec.id}
                          href={`/dvr?play=${rec.id}`}
                          className="flex items-center gap-3 p-3 hover:bg-muted/50 transition-colors group"
                        >
                          <div className="w-20 aspect-video bg-black rounded overflow-hidden flex-shrink-0 relative">
                            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/40">
                              <Play className="h-6 w-6 text-white fill-current" />
                            </div>
                            <div className="w-full h-full bg-secondary flex items-center justify-center">
                              <Tv className="h-6 w-6 text-muted-foreground/40" />
                            </div>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold truncate">{rec.title}</p>
                            <p className="text-[10px] text-muted-foreground truncate">
                              {new Date(rec.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            )}

            <ChannelList
              activeTab={activeTab}
            filteredChannels={filteredChannels}
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
            selectedLanguage={selectedLanguage}
            selectedRegion={selectedRegion}
            selectedQuality={selectedQuality}
            sleepTimer={sleepTimer}
            isLowLatency={isLowLatency}
            favorites={favorites}
            history={history}
            trending={trending}
            episodes={episodes}
            episodesLoading={episodesLoading}
            episodesError={episodesError}
            onRetryEpisodes={() => {
              const channelId = selectedChannel?.tvgId || selectedChannel?.id;
              if (channelId) fetchEpisodes(channelId);
            }}
            loading={loading}
            playlistError={playlistError}
            showBroken={showBroken}
            selectedChannel={selectedChannel}
            channelReliability={channelReliability}
            playlist={playlist}
            selectedSource={selectedSource}
            selectedCountry={selectedCountry}
            setSelectedChannel={setSelectedChannel}
            setFilteredChannels={setFilteredChannels}
            setSearchQuery={setSearchQuery}
            setSelectedCategory={setSelectedCategory}
            setSelectedLanguage={setSelectedLanguage}
            setSelectedRegion={setSelectedRegion}
            setSelectedQuality={setSelectedQuality}
            setSleepTimer={setSleepTimer}
            setIsLowLatency={setIsLowLatency}
            setActiveTab={setActiveTab}
            onAddToFavorites={addToFavorites}
            watchlist={watchlist}
            onAddToWatchlist={addToWatchlist}
            onRemoveFromWatchlist={removeFromWatchlist}
            onRecordChannel={handleRecordChannel}
            onFetchPlaylist={fetchPlaylist}
            isFavorite={isFavorite}
            isInWatchlist={(id) => watchlist.some(w => w.channelId === id)}
            getLegacyAwareSourceName={getLegacyAwareSourceName}
            getReliabilityColor={getReliabilityColor}
            getReliabilityBadge={getReliabilityBadge}
            formatTimestamp={formatTimestamp}
            onPlaybackError={handlePlaybackError}
            onReportBrokenChannel={reportBrokenChannel}
            reminders={reminders}
            onToggleReminder={toggleReminder}
          />
          </div>
        </div>
      </main>

      {/* RecordingControl */}
      <RecordingControl channelId={selectedChannel?.id} />

      {/* Keyboard Shortcuts Help */}
      <HelpModal
        open={showShortcutsHelp}
        onOpenChange={setShowShortcutsHelp}
      />

      {/* Footer */}
      <footer className="border-t py-4 mt-auto bg-card">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          <p className="flex items-center justify-center gap-2">
            <Database className="h-4 w-4" />
            Powered by IPTV-org, Free-TV, and Legal Plus • 100% Legal Free-to-Air Channels
          </p>
          <p className="mt-1 text-xs">
            Multiple sources • Reliability tracking • Channel alternates available
          </p>
        </div>
      </footer>
    </div>
  );
}
