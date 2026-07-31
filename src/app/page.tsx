'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Hls from 'hls.js';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ThemeToggle } from '@/components/theme-toggle';
import { UserMenu } from '@/components/auth/UserMenu';
import { useHlsPlayer } from '@/hooks/use-hls-player';
import { RELIABILITY_THRESHOLD } from '@/lib/reliability';
import { useSession } from 'next-auth/react';
import { useToast } from "@/hooks/use-toast";
import {
  Play,
  Search,
  RefreshCw,
  Tv,
  Filter,
  AlertTriangle,
  Star,
  Clock,
  TrendingUp,
  MapPin,
  Zap,
  Flag,
  Moon,
  Database,
  Shield,
  ZapOff,
  CheckCircle,
  ListVideo,
  Circle,
} from 'lucide-react';
import type { IPTVSource } from '@/lib/iptv-sources/types';
import { getLegacyAwareSourceName } from '@/lib/iptv-sources/source-policy';

type TabValue = 'all' | 'favorites' | 'history' | 'trending' | 'episodes';
type QualityValue = 'auto' | '360p' | '480p' | '720p' | '1080p';
type SelectorSourceValue = 'iptv-org' | 'free-tv' | 'legal-plus' | 'all';

interface ExtendedChannel {
  id: string;
  name: string;
  url: string;
  logo?: string;
  category?: string;
  language?: string;
  country?: string;
  source: IPTVSource;
  reliabilityScore?: number;
  brokenReports?: number;
  healthStatus?: string;
  healthErrorType?: string | null;
  isSoftDisabled?: boolean;
  lastProbeAt?: string | Date | null;
  alternatives?: ExtendedChannel[];
  tvgId?: string;
}

interface StreamAttempt {
  channelId: string;
  channelName: string;
  url: string;
  source: IPTVSource;
}

import { EPGProgram } from '@/types/iptv';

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
  const [playlist, setPlaylist] = useState<any>(null);
  const [selectedChannel, setSelectedChannel] = useState<ExtendedChannel | null>(null);
  const [filteredChannels, setFilteredChannels] = useState<ExtendedChannel[]>([]);
  const [loading, setLoading] = useState(true);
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
  const [history, setHistory] = useState<any[]>([]);
  const [trending, setTrending] = useState<any[]>([]);
  const [episodes, setEpisodes] = useState<any[]>([]);
  const [showBroken, setShowBroken] = useState(false);

  const [channelReliability, setChannelReliability] = useState<any>(null);
  const [epgData, setEpgData] = useState<Record<string, EPGProgram>>({});
  const [isAutoplayBlocked, setIsAutoplayBlocked] = useState(false);
  const [isLowLatency, setIsLowLatency] = useState(false);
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

  const videoRef = useRef<HTMLVideoElement>(null);
  const playbackSessionIdRef = useRef(0);
  const trackedPlaybackSessionIdRef = useRef<number | null>(null);
  const lastSelectedChannelKeyRef = useRef<string | null>(null);
  const currentStreamAttempt = useMemo(
    () => selectedChannel ? resolveStreamAttempt(selectedChannel, currentStreamIndex) : null,
    [selectedChannel, currentStreamIndex]
  );
  const { hlsRef } = useHlsPlayer({
    videoRef,
    streamAttempt: currentStreamAttempt,
    selectedQuality,
    isLowLatency,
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

  // Player Helpers
  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      // Find the container to request fullscreen on (video wrapper)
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

  // Fetch playlist on mount, source, and country change
  useEffect(() => {
    fetchPlaylist();
    fetchConfig(); // Fetch system settings
    fetchTrending();
    fetchEPG();
  }, [selectedSource, selectedCountry]);

  // Fetch user dat on session change (avoids reloading playlist on window focus)
  useEffect(() => {
    if (session?.user) {
      fetchFavorites();
      fetchHistory();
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

  // Fetch reliability data when channel changes
  useEffect(() => {
    if (selectedChannel) {
      setCurrentStreamIndex(0);
      setIsRetrying(false);
      const channelKey = `${selectedChannel.id}:${selectedChannel.source}`;
      if (lastSelectedChannelKeyRef.current !== channelKey) {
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

      setFilteredChannels(filtered);
    }
  }, [playlist, searchQuery, selectedCategory, selectedLanguage, selectedRegion, showBroken]);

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
          video.paused ? video.play() : video.pause();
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
          // Seek back 10s if DVR available, else ignore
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

    if (failedAttempt) {
      void reportBrokenChannel(failedAttempt);
    }

    // Attempt failover if possible
    if (selectedChannel) {
      const alternatives = selectedChannel.alternatives || [];
      if (currentStreamIndex < alternatives.length) {
        const nextIndex = currentStreamIndex + 1;
        const nextSource = alternatives[nextIndex - 1].source;

        setIsRetrying(true);
        toast({
          title: "Stream Issue Detected",
          description: `Switching to alternative source: ${getLegacyAwareSourceName(nextSource)}...`,
          duration: 3000,
        });

        // Short delay to allow UI to update and prevent rapid cycling
        setTimeout(() => {
          setCurrentStreamIndex(nextIndex);
        }, 500);
        return;
      }
    }

    setIsRetrying(false);
    setPlaybackError(error);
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
    setLoading(true);
    try {
      const response = await fetch(
        `/api/iptv/channels?source=${selectedSource}&country=${selectedCountry}&skipBroken=${!showBroken}`
      );
      if (!response.ok) throw new Error('Failed to fetch playlist');

      const data = await response.json();
      setPlaylist(data);

      if (data.channels && data.channels.length > 0) {
        // Try to restore last played channel
        const lastPlayedId = localStorage.getItem('lastPlayedChannelId');
        const foundChannel = lastPlayedId
          ? data.channels.find((ch: ExtendedChannel) => ch.id === lastPlayedId)
          : null;

        setSelectedChannel(foundChannel || data.channels[0]);
      }
    } catch (error) {
      console.error('Error fetching playlist:', error);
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
        video.currentTime = dvrWindow.end - 2; // Buffer safety
        video.play();
        return;
      }

      // 3. Fallback: Force reload if we seem completely stuck
      console.warn("Live sync failed, reloading stream source...");
      hls.stopLoad();
      hls.loadSource(activeStreamAttempt?.url || selectedChannel?.url || "");
      hls.startLoad();
      hls.once(Hls.Events.MANIFEST_PARSED, () => {
        video.play();
      });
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

  const fetchEpisodes = async (channelId: string) => {
    try {
      const response = await fetch(`/api/epg/${channelId}`);
      if (response.ok) {
        const data = await response.json();
        setEpisodes(data);
      }
    } catch (error) {
      console.error('Error fetching episodes:', error);
    }
  };

  useEffect(() => {
    if (selectedChannel) {
      fetchEpisodes(selectedChannel.id);
    }
  }, [selectedChannel]);

  const fetchEPG = async () => {
    try {
      if (selectedCountry === 'all') return;

      const response = await fetch(`/api/iptv/epg?country=${selectedCountry}`);
      if (response.ok) {
        const data = await response.json();
        setEpgData(data);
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

    void addToHistory({
      channelId: activeStreamAttempt.channelId,
      channelName: activeStreamAttempt.channelName,
      channelUrl: activeStreamAttempt.url,
      channelLogo: selectedChannel.logo,
      channelCountry: selectedChannel.country,
      channelSource: activeStreamAttempt.source,
    });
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

  const handleRecordChannel = async (channelId: string, channelName: string, channelUrl: string) => {
    if (status !== 'authenticated') {
      toast({ title: 'Authentication Required', description: 'Please sign in to record streams.', variant: 'destructive' });
      return;
    }
    
    try {
      const now = new Date();
      const end = new Date(now.getTime() + 2 * 60 * 60 * 1000); // default 2 hours
      const programId = `manual-${now.getTime()}`;
      
      const res = await fetch('/api/dvr/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          channelId,
          channelUrl,
          programId,
          title: `${channelName} (Live Recording)`,
          start: now.toISOString(),
          end: end.toISOString(),
          concurrencyPolicy: 'prioritize_recording' 
        })
      });
      
      const data = await res.json();
      
      if (res.ok) {
        toast({ title: 'Recording Scheduled', description: `Scheduled ${channelName} for 2 hours. It will begin shortly.` });
      } else {
        toast({ title: 'Error', description: data.error || 'Failed to schedule recording.', variant: 'destructive' });
      }
    } catch(e) {
      console.error(e);
      toast({ title: 'Error', description: 'Failed to schedule recording.', variant: 'destructive' });
    }
  };

  const isFavorite = (channelId: string) => {
    return favorites.some(fav => fav.channelId === channelId);
  };

  const formatTimestamp = (date: string) => {
    const d = new Date(date);
    const now = new Date();
    const diffMs = now.getTime() - d.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString();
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

  const getCurrentSource = () => {
    return activeStreamAttempt?.source || selectedChannel?.source || 'iptv-org';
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
            <Card>
              <CardContent className="p-0">
                <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
                  {selectedChannel ? (
                    <video
                      ref={videoRef}
                      className="w-full h-full cursor-pointer"
                      onClick={() => {
                        if (videoRef.current) {
                          videoRef.current.paused ? videoRef.current.play() : videoRef.current.pause();
                        }
                      }}
                      onPlay={() => {
                        setIsPlaying(true);
                        setIsAutoplayBlocked(false);
                        trackPlaybackSuccess();
                      }}
                      onPause={() => setIsPlaying(false)}
                      autoPlay
                      playsInline
                      controls={false}
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center text-gray-400">
                      <div className="text-center">
                        <Tv className="h-16 w-16 mx-auto mb-4" />
                        <p>Select a channel to start watching</p>
                      </div>
                    </div>
                  )}

                  {/* Autoplay Blocked Overlay */}
                  {isMounted && isAutoplayBlocked && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm z-20">
                      <div className="text-center">
                        <Button
                          onClick={() => {
                            videoRef.current?.play();
                            setIsAutoplayBlocked(false);
                          }}
                          className="h-16 w-16 rounded-full flex items-center justify-center bg-primary hover:bg-primary/90 transition-transform hover:scale-110 shadow-lg"
                        >
                          <Play className="h-8 w-8 fill-current text-primary-foreground" />
                        </Button>
                        <p className="mt-4 text-white font-medium">Click to Resume Playback</p>
                        <p className="text-white/60 text-xs mt-1">Browser blocked automatic playback</p>
                      </div>
                    </div>
                  )}

                  {/* Use Overlay Controls */}
                  {isMounted && (
                    <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/90 via-black/60 to-transparent transition-opacity opacity-0 hover:opacity-100 focus-within:opacity-100 z-10">
                      <div className="flex items-center gap-4 text-white">
                        <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-white/20 text-white" onClick={() => videoRef.current?.paused ? videoRef.current.play() : videoRef.current?.pause()}>
                          {isPlaying ? <span className="font-bold">||</span> : <Play className="h-5 w-5 fill-current" />}
                        </Button>

                        {/* Volume Control */}
                        <div className="flex items-center gap-2 group/volume">
                          <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-white/20 text-white flex-shrink-0" onClick={toggleMute}>
                            {isMuted || volume === 0 ? <ZapOff className="h-5 w-5" /> : <Zap className="h-5 w-5" />}
                          </Button>
                          <div className="w-0 overflow-hidden group-hover/volume:w-20 transition-all duration-300 ease-out">
                            <input
                              type="range"
                              min="0"
                              max="1"
                              step="0.1"
                              value={isMuted ? 0 : volume}
                              className="w-20 h-1 bg-white/30 rounded-lg appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:rounded-full"
                              onChange={(e) => {
                                const newVol = parseFloat(e.target.value);
                                if (videoRef.current) {
                                  videoRef.current.volume = newVol;
                                  videoRef.current.muted = newVol === 0;
                                }
                                setVolume(newVol);
                                setIsMuted(newVol === 0);
                              }}
                            />
                          </div>
                        </div>

                        {/* DVR Timeline - Only show if we have a >60s buffer window */}
                        {dvrWindow.end - dvrWindow.start > 60 ? (
                          <div className="flex-1 flex items-center gap-2">
                            <span className="text-xs font-mono tabular-nums">
                              {isLive ? 'LIVE' : formatTimestamp(new Date(Date.now() - (dvrWindow.end - videoRef.current!.currentTime) * 1000).toISOString())}
                            </span>
                            <input
                              type="range"
                              min={dvrWindow.start}
                              max={dvrWindow.end}
                              step="1"
                              value={dvrWindow.current || 0}
                              className="flex-1 h-1 bg-white/30 rounded-lg appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:rounded-full hover:h-2 transition-all"
                              onChange={(e) => {
                                if (videoRef.current) {
                                  const seekTime = parseFloat(e.target.value);
                                  videoRef.current.currentTime = seekTime;
                                  setDvrWindow(prev => ({ ...prev, current: seekTime }));
                                }
                              }}
                            />
                          </div>
                        ) : (
                          <div className="flex-1 flex items-center gap-2 px-2">
                            <div className="flex items-center gap-1.5 px-2 py-1 bg-red-600/20 text-red-500 rounded text-xs font-bold tracking-wider border border-red-600/30">
                              <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                              LIVE BROADCAST
                            </div>
                            <div className="flex-1" />
                          </div>
                        )}

                        <Button
                          variant={isLive ? "default" : "secondary"}
                          size="sm"
                          className={`h-6 text-xs font-bold gap-1 ${isLive ? 'bg-red-600 hover:bg-red-700 text-white border-0' : 'bg-white/20 text-white/70 hover:bg-white/30'}`}
                          onClick={handleGoLive}
                        >
                          <div className={`w-2 h-2 rounded-full ${isLive ? 'bg-white animate-pulse' : 'bg-gray-400'}`} />
                          LIVE
                        </Button>

                        <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-white/20 text-white" onClick={toggleFullscreen}>
                          <Tv className="h-5 w-5" />
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Playback Error */}
                  {playbackError && (
                    <div className="absolute top-4 left-4 right-4 bg-destructive/90 text-destructive-foreground px-4 py-3 rounded-lg backdrop-blur-sm z-10">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <p className="font-semibold text-sm">Playback Error</p>
                          <p className="text-xs mt-1">{playbackError}</p>
                          <p className="text-xs mt-2 opacity-75">Try selecting another channel or alternative source</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Sleep Timer Indicator */}
                  {sleepTimer !== null && (
                    <div className="absolute top-4 left-4 bg-primary/90 text-primary-foreground px-4 py-2 rounded-lg backdrop-blur-sm z-10">
                      <div className="flex items-center gap-2">
                        <Moon className="h-4 w-4" />
                        <span className="text-sm font-medium">Sleep Timer: {sleepTimer}m</span>
                      </div>
                    </div>
                  )}

                  {/* Channel Availability Warning */}
                  {(selectedChannel?.isSoftDisabled || (channelReliability && channelReliability.reliabilityScore < RELIABILITY_THRESHOLD)) && (
                    <div className="absolute bottom-4 left-4 right-4 bg-destructive/90 text-destructive-foreground px-4 py-3 rounded-lg backdrop-blur-sm z-10">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5 flex-shrink-0" />
                        <div className="flex-1">
                          <p className="font-semibold text-sm">Currently unavailable</p>
                          <p className="text-xs mt-1">
                            {selectedChannel?.isSoftDisabled
                              ? `Last checked ${selectedChannel.lastProbeAt ? formatTimestamp(String(selectedChannel.lastProbeAt)) : 'recently'}.`
                              : `This channel has ${channelReliability?.brokenCount || 0} reliability reports.`}
                          </p>
                          {selectedChannel?.isSoftDisabled && isFavorite(selectedChannel.id) && (
                            <p className="text-xs mt-2 opacity-80">We&apos;ll keep checking this stream.</p>
                          )}
                          {selectedChannel?.alternatives && selectedChannel.alternatives.length > 0 && (
                            <p className="text-xs mt-2 opacity-75">
                              Try alternative source: {getLegacyAwareSourceName(selectedChannel.alternatives[0].source)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Channel Info & Controls */}
                {selectedChannel && (
                  <div className="p-4 border-t">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 flex-1">
                        {selectedChannel.logo ? (
                          <div className="relative w-12 h-12 flex-shrink-0">
                            <img
                              src={selectedChannel.logo}
                              alt={selectedChannel.name}
                              className="w-12 h-12 object-contain rounded"
                              loading="lazy"
                              onError={(e) => {
                                // Silent error to prevent console spam
                                e.currentTarget.style.display = 'none';
                                e.currentTarget.nextElementSibling?.classList.remove('hidden');
                              }}
                            />
                            <div className="hidden absolute inset-0 rounded bg-primary/10 flex items-center justify-center border border-primary/20">
                              <Tv className="h-6 w-6 text-primary/40" />
                            </div>
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded bg-primary/10 flex items-center justify-center border border-primary/20">
                            <Tv className="h-6 w-6 text-primary/40" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="text-xl font-semibold truncate">{selectedChannel.name}</h2>
                            <Badge variant={currentStreamIndex > 0 ? "secondary" : "outline"} className="text-xs">
                              <Database className="h-3 w-3 mr-1" />
                              {getLegacyAwareSourceName(getCurrentSource())}
                              {currentStreamIndex > 0 && " (Alt)"}
                            </Badge>

                          </div>

                          {/* Current Program Info */}
                          {selectedChannel.tvgId && epgData[selectedChannel.tvgId] && (
                            <div className="mt-2 bg-muted/50 p-2 rounded text-sm border-l-2 border-primary">
                              <p className="font-semibold text-primary">{epgData[selectedChannel.tvgId].title}</p>
                              {epgData[selectedChannel.tvgId].desc && (
                                <p className="text-muted-foreground text-xs line-clamp-1 mt-0.5">
                                  {epgData[selectedChannel.tvgId].desc}
                                </p>
                              )}
                              <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                                <Clock className="h-3 w-3" />
                                <span>
                                  {new Date(epgData[selectedChannel.tvgId].start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  {' - '}
                                  {new Date(epgData[selectedChannel.tvgId].stop).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                            </div>
                          )}

                          <div className="flex gap-2 mt-2 flex-wrap">
                            {selectedChannel.category && (
                              <Badge variant="secondary">{selectedChannel.category}</Badge>
                            )}
                            {selectedChannel.country && (
                              <Badge variant="outline">{selectedChannel.country}</Badge>
                            )}
                            {selectedChannel.language && (
                              <Badge variant="outline">{selectedChannel.language}</Badge>
                            )}
                          </div>
                          {/* Reliability Score */}
                          {channelReliability && (
                            <div className="flex items-center gap-2 mt-2">
                              <Shield className={`h-4 w-4 ${getReliabilityColor(channelReliability.reliabilityScore)}`} />
                              <span className={`text-sm font-medium ${getReliabilityColor(channelReliability.reliabilityScore)}`}>
                                {getReliabilityBadge(channelReliability.reliabilityScore).text} ({Math.round(channelReliability.reliabilityScore)}%)
                              </span>
                              {channelReliability.brokenCount > 0 && (
                                <Badge variant="destructive" className="text-xs">
                                  {channelReliability.brokenCount} reports
                                </Badge>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            if (isFavorite(selectedChannel.id)) {
                              removeFromFavorites(selectedChannel.id);
                            } else {
                              addToFavorites(selectedChannel);
                            }
                          }}
                        >
                          <Star
                            className={`h-5 w-5 ${isFavorite(selectedChannel.id) ? 'fill-yellow-400 text-yellow-400' : ''
                              }`}
                          />
                        </Button>
                        <Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}>
                          <DialogTrigger asChild>
                            <Button variant="ghost" size="icon">
                              <Flag className="h-5 w-5" />
                            </Button>
                          </DialogTrigger>
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle>Report Channel Issue</DialogTitle>
                              <DialogDescription>
                                Your feedback helps us maintain a high-quality stream list.
                              </DialogDescription>
                            </DialogHeader>
                            <div className="space-y-4">
                              <Select value={feedbackType} onValueChange={setFeedbackType}>
                                <SelectTrigger>
                                  <SelectValue placeholder="Select issue type" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="broken">Stream Broken</SelectItem>
                                  <SelectItem value="low_quality">Low Quality</SelectItem>
                                  <SelectItem value="wrong_content">Wrong Content</SelectItem>
                                  <SelectItem value="other">Other Issue</SelectItem>
                                </SelectContent>
                              </Select>
                              <Textarea
                                placeholder="Describe issue (optional)..."
                                value={feedbackDesc}
                                onChange={(e) => setFeedbackDesc(e.target.value)}
                              />
                              <Button onClick={submitFeedback}>Submit Report</Button>
                            </div>
                          </DialogContent>
                        </Dialog>
                      </div>
                    </div>

                    {/* Alternative Sources */}
                    {selectedChannel.alternatives && selectedChannel.alternatives.length > 0 && (selectedChannel.isSoftDisabled || (channelReliability && channelReliability.reliabilityScore < RELIABILITY_THRESHOLD)) && (
                      <div className="mt-3 p-3 bg-secondary/50 rounded-lg">
                        <p className="text-sm font-medium mb-2">Alternative Sources Available:</p>
                        <div className="flex flex-wrap gap-2">
                          {selectedChannel.alternatives.map((alt) => (
                            <Button
                              key={alt.id}
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedChannel(alt)}
                              className="flex items-center gap-1"
                            >
                              <Database className="h-3 w-3" />
                              {getLegacyAwareSourceName(alt.source)}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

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
                          const channel = playlist?.channels.find((ch: any) => ch.id === item.channelId);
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
          </div>

          {/* Channel List Section */}
          <div className="lg:col-span-1">
            <Card className="h-full">
              <CardContent className="p-4 h-full flex flex-col">
                {/* Tabs */}
                <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as TabValue)} className="w-full">
                  <TabsList className="grid w-full grid-cols-5">
                    <TabsTrigger value="all" className="text-xs px-1">All</TabsTrigger>
                    <TabsTrigger value="favorites" className="text-xs px-1">
                      <Star className="h-3 w-3 mr-1" /> Fav
                    </TabsTrigger>
                    <TabsTrigger value="history" className="text-xs px-1">
                      <Clock className="h-3 w-3 mr-1" /> Hist
                    </TabsTrigger>
                    <TabsTrigger value="trending" className="text-xs px-1">
                      <TrendingUp className="h-3 w-3 mr-1" /> Trend
                    </TabsTrigger>
                    <TabsTrigger value="episodes" className="text-xs px-1">
                      <ListVideo className="h-3 w-3 mr-1" /> EPG
                    </TabsTrigger>
                  </TabsList>

                  {/* Search and Filters */}
                  {activeTab === 'all' && (
                    <div className="space-y-3 mt-4">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                          placeholder="Search channels..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="pl-10"
                        />
                      </div>

                      {playlist && playlist.categories && playlist.categories.length > 0 && (
                        <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                          <SelectTrigger>
                            <Filter className="h-4 w-4 mr-2" />
                            <SelectValue placeholder="All Categories" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Categories</SelectItem>
                            {playlist.categories.map((category: string) => (
                              <SelectItem key={category} value={category}>
                                {category}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}

                      {playlist && playlist.languages && playlist.languages.length > 0 && (
                        <Select value={selectedLanguage} onValueChange={setSelectedLanguage}>
                          <SelectTrigger>
                            <SelectValue placeholder="All Languages" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Languages</SelectItem>
                            {playlist.languages.map((lang: string) => (
                              <SelectItem key={lang} value={lang}>{lang}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}

                      {playlist && playlist.countries && playlist.countries.length > 0 && (
                        <Select value={selectedRegion} onValueChange={setSelectedRegion}>
                          <SelectTrigger>
                            <MapPin className="h-4 w-4 mr-2" />
                            <SelectValue placeholder="All Regions" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">All Regions</SelectItem>
                            {playlist.countries.map((country: string) => (
                              <SelectItem key={country} value={country}>{country}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}

                      <Select value={selectedQuality} onValueChange={(v) => setSelectedQuality(v as QualityValue)}>
                        <SelectTrigger>
                          <Zap className="h-4 w-4 mr-2" />
                          <SelectValue placeholder="Quality" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="auto">Auto</SelectItem>
                          <SelectItem value="360p">360p</SelectItem>
                          <SelectItem value="480p">480p</SelectItem>
                          <SelectItem value="720p">720p</SelectItem>
                          <SelectItem value="1080p">1080p</SelectItem>
                        </SelectContent>
                      </Select>

                      <Select
                        value={sleepTimer?.toString() || 'off'}
                        onValueChange={(v) => setSleepTimer(v === 'off' ? null : parseInt(v))}
                      >
                        <SelectTrigger>
                          <Moon className="h-4 w-4 mr-2" />
                          <SelectValue placeholder="Sleep Timer" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="off">Off</SelectItem>
                          <SelectItem value="5">5 minutes</SelectItem>
                          <SelectItem value="15">15 minutes</SelectItem>
                          <SelectItem value="30">30 minutes</SelectItem>
                          <SelectItem value="60">60 minutes</SelectItem>
                        </SelectContent>
                      </Select>

                      <div className="flex items-center justify-between p-2 border rounded-md">
                        <div className="flex items-center gap-2">
                          <Zap className="h-4 w-4 text-primary" />
                          <span className="text-sm font-medium">Low Latency Mode</span>
                        </div>
                        <Button
                          variant={isLowLatency ? "default" : "outline"}
                          size="sm"
                          onClick={() => setIsLowLatency(!isLowLatency)}
                        >
                          {isLowLatency ? "On" : "Off"}
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Channel Lists */}
                  <TabsContent value="all" className="mt-4 flex-1">
                    <ScrollArea className="h-[400px]">
                      {loading ? (
                        <div className="space-y-3 p-2">
                          {[...Array(8)].map((_, i) => (
                            <Skeleton key={i} className="h-16 w-full" />
                          ))}
                        </div>
                      ) : filteredChannels.length > 0 ? (
                        <div className="space-y-2 p-2">
                          {filteredChannels.map((channel) => (
                            <button
                              key={channel.id}
                              onClick={() => setSelectedChannel(channel)}
                              className={`w-full text-left p-3 rounded-lg transition-colors ${selectedChannel?.id === channel.id
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-secondary/50 hover:bg-secondary'
                                }`}
                            >
                              <div className="flex items-center gap-3">
                                {channel.logo ? (
                                  <div className="relative w-10 h-10 flex-shrink-0">
                                    <img
                                      src={channel.logo}
                                      alt={channel.name}
                                      className="w-10 h-10 object-contain rounded"
                                      loading="lazy"
                                      onError={(e) => {
                                        e.currentTarget.style.display = 'none';
                                        e.currentTarget.nextElementSibling?.classList.remove('hidden');
                                      }}
                                    />
                                    <div className="hidden absolute inset-0 rounded bg-muted flex items-center justify-center border border-muted-foreground/10">
                                      <Tv className="h-4 w-4 text-muted-foreground/40" />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="w-10 h-10 rounded bg-muted flex items-center justify-center border border-muted-foreground/10">
                                    <Tv className="h-4 w-4 text-muted-foreground/40" />
                                  </div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium truncate text-sm">{channel.name}</p>
                                  <div className="flex items-center gap-1 mt-1">
                                    {/* Source Badge */}
                                    <Badge variant="outline" className="text-[10px] px-1 py-0">
                                      {getLegacyAwareSourceName(channel.source)}
                                    </Badge>
                                    {channel.category && (
                                      <p className="text-xs opacity-75 truncate">
                                        {channel.category}
                                      </p>
                                    )}
                                  </div>
                                  {/* Reliability Indicator */}
                                  {channel.reliabilityScore !== undefined && (
                                    <div className={`flex items-center gap-1 text-xs ${getReliabilityColor(channel.reliabilityScore)}`}>
                                      <Shield className="h-3 w-3" />
                                      {Math.round(channel.reliabilityScore)}%
                                    </div>
                                  )}
                                </div>
                                <div className="flex items-center gap-2">
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-6 w-6 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRecordChannel(channel.id, channel.name, channel.url);
                                    }}
                                    title="Record Live Stream (2 hours)"
                                  >
                                    <Circle className="h-4 w-4 fill-current" />
                                  </Button>
                                  <Star
                                    className={`h-4 w-4 ${isFavorite(channel.id) ? 'fill-yellow-400 text-yellow-400' : ''}`}
                                  />
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-8 text-muted-foreground">
                          <p>No channels found</p>
                          <p className="text-xs mt-1">Try adjusting your search or filters</p>
                        </div>
                      )}
                    </ScrollArea>
                  </TabsContent>

                  <TabsContent value="favorites" className="mt-4 flex-1">
                    <ScrollArea className="h-[400px]">
                      {favorites.length > 0 ? (
                        <div className="space-y-2 p-2">
                          {favorites.map((fav) => (
                            <button
                              key={fav.id}
                              onClick={() => setSelectedChannel({
                                id: fav.channelId,
                                name: fav.channelName,
                                url: fav.channelUrl,
                                logo: fav.channelLogo,
                                country: fav.channelCountry,
                                source: fav.channelSource,
                              })}
                              className="w-full text-left p-3 rounded-lg transition-colors bg-secondary/50 hover:bg-secondary"
                            >
                              <div className="flex items-center gap-3">
                                {fav.channelLogo ? (
                                  <div className="relative w-10 h-10 flex-shrink-0">
                                    <img
                                      src={fav.channelLogo}
                                      alt={fav.channelName}
                                      className="w-10 h-10 object-contain rounded"
                                      loading="lazy"
                                      onError={(e) => {
                                        e.currentTarget.style.display = 'none';
                                        e.currentTarget.nextElementSibling?.classList.remove('hidden');
                                      }}
                                    />
                                    <div className="hidden absolute inset-0 rounded bg-muted flex items-center justify-center">
                                      <Tv className="h-4 w-4 text-muted-foreground/40" />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="w-10 h-10 rounded bg-muted flex items-center justify-center">
                                    <Tv className="h-4 w-4 text-muted-foreground/40" />
                                  </div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium truncate text-sm">{fav.channelName}</p>
                                  {fav.channelCountry && (
                                    <p className="text-xs opacity-75 truncate">
                                      {fav.channelCountry}
                                    </p>
                                  )}
                                </div>
                                <Badge variant="outline" className="text-[10px] px-1 py-0">
                                  {getLegacyAwareSourceName(fav.channelSource)}
                                </Badge>
                                <div className="flex items-center gap-2">
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-6 w-6 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRecordChannel(fav.channelId, fav.channelName, fav.channelUrl);
                                    }}
                                    title="Record Live Stream (2 hours)"
                                  >
                                    <Circle className="h-4 w-4 fill-current" />
                                  </Button>
                                  <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-8 text-muted-foreground">
                          <p>No favorites yet</p>
                          <p className="text-xs mt-1">Click the star icon to add favorites</p>
                        </div>
                      )}
                    </ScrollArea>
                  </TabsContent>

                  <TabsContent value="history" className="mt-4 flex-1">
                    <ScrollArea className="h-[400px]">
                      {history.length > 0 ? (
                        <div className="space-y-2 p-2">
                          {history.map((hist) => (
                            <button
                              key={hist.id}
                              onClick={() => setSelectedChannel({
                                id: hist.channelId,
                                name: hist.channelName,
                                url: hist.channelUrl,
                                logo: hist.channelLogo,
                                country: hist.channelCountry,
                                source: hist.channelSource,
                              })}
                              className="w-full text-left p-3 rounded-lg transition-colors bg-secondary/50 hover:bg-secondary"
                            >
                              <div className="flex items-center gap-3">
                                {hist.channelLogo ? (
                                  <div className="relative w-10 h-10 flex-shrink-0">
                                    <img
                                      src={hist.channelLogo}
                                      alt={hist.channelName}
                                      className="w-10 h-10 object-contain rounded"
                                      loading="lazy"
                                      onError={(e) => {
                                        e.currentTarget.style.display = 'none';
                                        e.currentTarget.nextElementSibling?.classList.remove('hidden');
                                      }}
                                    />
                                    <div className="hidden absolute inset-0 rounded bg-muted flex items-center justify-center">
                                      <Tv className="h-4 w-4 text-muted-foreground/40" />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="w-10 h-10 rounded bg-muted flex items-center justify-center">
                                    <Tv className="h-4 w-4 text-muted-foreground/40" />
                                  </div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium truncate text-sm">{hist.channelName}</p>
                                  <p className="text-xs opacity-75 truncate flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    {formatTimestamp(hist.watchedAt)}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <Badge variant="outline" className="text-[10px] px-1 py-0">
                                    {getLegacyAwareSourceName(hist.channelSource)}
                                  </Badge>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-6 w-6 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRecordChannel(hist.channelId, hist.channelName, hist.channelUrl);
                                    }}
                                    title="Record Live Stream (2 hours)"
                                  >
                                    <Circle className="h-4 w-4 fill-current" />
                                  </Button>
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-8 text-muted-foreground">
                          <p>No watch history</p>
                          <p className="text-xs mt-1">Your recently watched channels will appear here</p>
                        </div>
                      )}
                    </ScrollArea>
                  </TabsContent>

                  <TabsContent value="trending" className="mt-4 flex-1">
                    <ScrollArea className="h-[400px]">
                      {trending.length > 0 ? (
                        <div className="space-y-2 p-2">
                          {trending.map((item, index) => (
                            <button
                              key={item.id}
                              onClick={() => {
                                const channel = playlist?.channels.find((ch: any) => ch.id === item.channelId);
                                if (channel) setSelectedChannel(channel);
                              }}
                              className="w-full text-left p-3 rounded-lg transition-colors bg-secondary/50 hover:bg-secondary"
                            >
                              <div className="flex items-center gap-3">
                                <Badge className="text-xs">#{index + 1}</Badge>
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium truncate text-sm">{item.channelName}</p>
                                  <div className="flex items-center gap-2 text-xs opacity-75 mt-1">
                                    <span className="flex items-center gap-1">
                                      <Play className="h-3 w-3" />
                                      {item.viewCount}
                                    </span>
                                    <span className="flex items-center gap-1">
                                      <Star className="h-3 w-3" />
                                      {item.favoriteCount}
                                    </span>
                                  </div>
                                </div>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-6 w-6 text-red-500 hover:text-red-600 hover:bg-red-500/10 ml-auto"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const channel = playlist?.channels.find((ch: any) => ch.id === item.channelId);
                                    if (channel) {
                                      handleRecordChannel(channel.id, channel.name, channel.url);
                                    }
                                  }}
                                  title="Record Live Stream (2 hours)"
                                >
                                  <Circle className="h-4 w-4 fill-current" />
                                </Button>
                              </div>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-8 text-muted-foreground">
                          <p>No trending data yet</p>
                          <p className="text-xs mt-1">Popular channels will appear here</p>
                        </div>
                      )}
                    </ScrollArea>
                  </TabsContent>

                  <TabsContent value="episodes" className="mt-4 flex-1">
                    <ScrollArea className="h-[400px]">
                      {episodes.length > 0 ? (
                        <div className="space-y-2 p-2">
                          {episodes.map((episode) => (
                            <div key={episode.id} className="w-full text-left p-3 rounded-lg bg-secondary/50 flex flex-col gap-2">
                              <div>
                                <p className="font-medium text-sm">{episode.title}</p>
                                {episode.description && <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{episode.description}</p>}
                              </div>
                              <div className="flex items-center justify-between mt-2">
                                <div className="text-xs opacity-75">
                                  {new Date(episode.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - 
                                  {new Date(episode.stop || episode.end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </div>
                                <Button 
                                  size="sm" 
                                  variant="secondary" 
                                  className="h-6 text-xs px-2"
                                  onClick={async () => {
                                    try {
                                      const res = await fetch('/api/dvr/schedule', {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ programId: episode.id, concurrencyPolicy: 'prioritize_recording' })
                                      });
                                      if (res.ok) {
                                        toast({ title: 'Recording Scheduled', description: 'Episode added to DVR.' });
                                      } else {
                                        toast({ title: 'Error', description: 'Failed to schedule recording.', variant: 'destructive' });
                                      }
                                    } catch(e) {
                                      console.error(e);
                                    }
                                  }}
                                >
                                  Record
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-8 text-muted-foreground">
                          <p>No episodes available</p>
                          <p className="text-xs mt-1">Select a channel with EPG data</p>
                        </div>
                      )}
                    </ScrollArea>
                  </TabsContent>

                  {/* Channel Count */}
                  {playlist && activeTab === 'all' && (
                    <div className="pt-3 border-t text-sm text-muted-foreground">
                      {filteredChannels.length} of {playlist.channels.length} channels
                      {playlist.totalChannels && (
                        <span className="ml-2">
                          ({playlist.totalChannels} from {selectedSource === 'all' ? 'all sources' : getLegacyAwareSourceName(selectedSource)})
                        </span>
                      )}
                    </div>
                  )}
                </Tabs>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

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
