'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  Play,
  ZapOff,
  Zap,
  AlertTriangle,
  Tv,
  Shield,
  Moon,
  Clock,
  Database,
  Star,
  Clipboard,
  Square,
  Sound,
  Headphones,
  Circle,
} from 'lucide-react';
import { useRecordingControl } from './recording-control';
import { useRecordingStore } from '@/stores/recording-store';
import type { ExtendedChannel, StreamAttempt, QualityValue, SubtitleTrack } from './types';
import { EPGProgram } from '@/types/iptv';
import { getLegacyAwareSourceName } from '@/lib/iptv-sources/source-policy';
import { RELIABILITY_THRESHOLD } from '@/lib/reliability';
import { formatTimestamp } from '@/lib/format-utils';

interface VideoPlayerActions {
  onToggleFullscreen: () => void;
  onToggleMute: () => void;
  onGoLive: () => void;
  onAddToFavorites: (channel: ExtendedChannel) => void;
  onRemoveFromFavorites: (channelId: string) => void;
  onSubmitFeedback: () => void;
  onReportBrokenChannel: (attempt: StreamAttempt) => void;
  onTrackPlaybackSuccess: () => void;
  onPlaybackError: (message: string, attempt: StreamAttempt | null) => void;
  onSetIsPlaying: (val: boolean) => void;
  onSetIsAutoplayBlocked: (val: boolean) => void;
  onSetFeedbackOpen: (val: boolean) => void;
  onSetFeedbackType: (val: string) => void;
  onSetFeedbackDesc: (val: string) => void;
  onSetSelectedChannel: (channel: ExtendedChannel) => void;
  onIsFavorite: (channelId: string) => boolean;
}

interface VideoPlayerProps {
  selectedChannel: ExtendedChannel | null;
  isPlaying: boolean;
  isAutoplayBlocked: boolean;
  isMounted: boolean;
  isMuted: boolean;
  volume: number;
  dvrWindow: { start: number; end: number; current: number };
  isLive: boolean;
  isFullscreen: boolean;
  playbackError: string | null;
  sleepTimer: number | null;
  selectedQuality: QualityValue;
  onQualityChange?: (q: QualityValue) => void;
  playbackSpeed: number;
  onPlaybackSpeedChange?: (speed: number) => void;
  subtitleTracks: SubtitleTrack[];
  activeSubtitleTrack: string | null;
  onSubtitleToggle: (trackId: string | null) => void;
  isLowLatency: boolean;
  currentStreamAttempt: StreamAttempt | null;
  activeStreamAttempt: StreamAttempt | null;
  channelReliability: any;
  epgData: Record<string, EPGProgram>;
  favorites: any[];
  currentStreamIndex: number;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  hlsRef: React.RefObject<any | null>;
  feedbackOpen: boolean;
  feedbackType: string;
  feedbackDesc: string;
  rating?: string;
  isBackgroundAudioEnabled?: boolean;
  onBackgroundAudioChange?: (enabled: boolean) => void;
}

function VideoPlayer({
  selectedChannel,
  isPlaying,
  isAutoplayBlocked,
  isMounted,
  isMuted,
  volume,
  dvrWindow,
  isLive,
  isFullscreen,
  playbackError,
  sleepTimer,
  selectedQuality,
  onQualityChange,
  playbackSpeed,
  onPlaybackSpeedChange,
  subtitleTracks,
  activeSubtitleTrack,
  onSubtitleToggle,
  isLowLatency,
  currentStreamAttempt,
  activeStreamAttempt,
  channelReliability,
  epgData,
  favorites,
  currentStreamIndex,
  videoRef,
  hlsRef,
  feedbackOpen,
  feedbackType,
  feedbackDesc,
  rating,
  onToggleFullscreen,
  onToggleMute,
  onGoLive,
  onAddToFavorites,
  onRemoveFromFavorites,
  onSubmitFeedback,
  onReportBrokenChannel,
  onTrackPlaybackSuccess,
  onPlaybackError,
  onSetIsPlaying,
  onSetIsAutoplayBlocked,
  onSetFeedbackOpen,
  onSetFeedbackType,
  onSetFeedbackDesc,
  onSetSelectedChannel,
  onIsFavorite,
  isBackgroundAudioEnabled,
  onBackgroundAudioChange,
}: VideoPlayerProps & VideoPlayerActions) {
  const getCurrentSource = () => {
    return activeStreamAttempt?.source || selectedChannel?.source || 'iptv-org';
  };

  // Apply playback speed to the video element
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, videoRef]);

  // Clip creation state
  const [clipStartTime, setClipStartTime] = useState<number | null>(null);
  const [clipCreating, setClipCreating] = useState(false);
  const [clipTitle, setClipTitle] = useState('');
  const [clipTitleOpen, setClipTitleOpen] = useState(false);

  // Recording control
  const { handleRecordChannel, handleStopRecording } = useRecordingControl();
  const isRecording = useRecordingStore((state) => state.isRecording);
  const recordingChannelIds = useRecordingStore((state) => state.recordingChannelIds);
  const showingRecording = isRecording || recordingChannelIds.includes(selectedChannel?.id || '');

  // Sync video visibility with background audio mode
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.style.display = isBackgroundAudioEnabled ? 'none' : '';
    }
  }, [isBackgroundAudioEnabled, videoRef]);

  const handleClipStart = () => {
    if (videoRef.current) {
      setClipStartTime(Math.floor(videoRef.current.currentTime));
    }
  };

  const handleClipStop = () => {
    if (videoRef.current) {
      const end = Math.floor(videoRef.current.currentTime);
      const start = clipStartTime ?? end;
      setClipStartTime(start);
      setClipCreating(true);
    }
  };

  const handleClipSave = async () => {
    if (clipStartTime === null || !selectedChannel) return;
    const endTime = Math.floor(videoRef.current?.currentTime || clipStartTime);
    setClipCreating(false);
    try {
      const response = await fetch('/api/clips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: clipTitle || `Clip from ${selectedChannel.name}`,
          channelId: selectedChannel.id,
          channelName: selectedChannel.name,
          startTime: clipStartTime,
          endTime,
        }),
      });
      if (response.ok) {
        const data = await response.json();
        setClipTitle('');
        setClipStartTime(null);
      }
    } catch (error) {
      console.error('Error saving clip:', error);
    }
  };

  const handleClipCancel = () => {
    setClipCreating(false);
    setClipStartTime(null);
    setClipTitle('');
  };

  return (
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
                onSetIsPlaying(true);
                onSetIsAutoplayBlocked(false);
                onTrackPlaybackSuccess();
              }}
              onPause={() => onSetIsPlaying(false)}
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
                    onSetIsAutoplayBlocked(false);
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
                  {isPlaying ? <span className="font-bold">{"||"}</span> : <Play className="h-5 w-5 fill-current" />}
                </Button>

                {/* Volume Control */}
                <div className="flex items-center gap-2 group/volume">
                  <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-white/20 text-white flex-shrink-0" onClick={onToggleMute}>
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

                {/* Clip Creation Controls */}
                {clipStartTime !== null && (
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30 text-xs">
                      <Clock className="h-3 w-3 mr-1" />
                      In: {formatTimestamp(new Date(clipStartTime * 1000))}
                    </Badge>
                    {clipCreating ? (
                      <>
                        <Button
                          variant="default"
                          size="sm"
                          className="h-6 text-xs gap-1 bg-green-600 hover:bg-green-700"
                          onClick={handleClipSave}
                        >
                          <Shield className="h-3 w-3" /> Save
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-6 text-xs"
                          onClick={handleClipCancel}
                        >
                          Cancel
                        </Button>
                        <Dialog open={clipTitleOpen} onOpenChange={setClipTitleOpen}>
                          <DialogTrigger asChild>
                            <Button variant="secondary" size="sm" className="h-6 text-xs gap-1">
                              <Clipboard className="h-3 w-3" /> Title
                            </Button>
                          </DialogTrigger>
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle>Clip Title</DialogTitle>
                              <DialogDescription>Set a title for your clip.</DialogDescription>
                            </DialogHeader>
                            <Textarea
                              value={clipTitle}
                              onChange={(e) => setClipTitle(e.target.value)}
                              placeholder="Enter clip title..."
                              className="mt-2"
                            />
                            <Button className="mt-3" size="sm" onClick={() => setClipTitleOpen(false)}>
                              Done
                            </Button>
                          </DialogContent>
                        </Dialog>
                      </>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        className="h-6 text-xs gap-1 bg-white/10 text-white/70 hover:bg-white/20"
                        onClick={handleClipStop}
                      >
                        <Square className="h-3 w-3" /> Stop
                      </Button>
                    )}
                  </div>
                )}
                {clipStartTime === null && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-6 text-xs gap-1 bg-white/10 text-white/70 hover:bg-white/20 border-white/20"
                    onClick={handleClipStart}
                  >
                    <Clipboard className="h-3 w-3" /> Clip
                  </Button>
                )}

                {/* Audio-Only / Background Audio Toggle */}
                <Button
                  variant={isBackgroundAudioEnabled ? "default" : "ghost"}
                  size="sm"
                  className={`h-6 text-xs gap-1 ${isBackgroundAudioEnabled ? 'bg-primary hover:bg-primary/90 text-primary-foreground border-0' : 'bg-white/10 text-white/70 hover:bg-white/20'}`}
                  onClick={() => onBackgroundAudioChange?.(!isBackgroundAudioEnabled)}
                  title={isBackgroundAudioEnabled ? 'Disable background audio' : 'Enable background audio'}
                >
                  <Headphones className="h-3 w-3" />
                  {isBackgroundAudioEnabled ? 'Audio Only' : 'Audio'}
                </Button>

                <Button
                  variant={isLive ? "default" : "secondary"}
                  size="sm"
                  className={`h-6 text-xs font-bold gap-1 ${isLive ? 'bg-red-600 hover:bg-red-700 text-white border-0' : 'bg-white/20 text-white/70 hover:bg-white/30'}`}
                  onClick={onGoLive}
                >
                  <div className={`w-2 h-2 rounded-full ${isLive ? 'bg-white animate-pulse' : 'bg-gray-400'}`} />
                  LIVE
                </Button>

                {/* Recording Status */}
                {showingRecording ? (
                  <Badge variant="destructive" className="flex items-center gap-1 h-8 text-xs">
                    <Circle className="h-2 w-2 animate-pulse" />
                    Recording
                  </Badge>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 bg-black/50 text-white/70 border-white/20 hover:bg-white/20 hover:text-white text-xs gap-1"
                    onClick={() => {
                      if (selectedChannel) {
                        handleRecordChannel(selectedChannel.id, selectedChannel.name, selectedChannel.url);
                      }
                    }}
                    title="Record this channel"
                  >
                    <Circle className="h-3 w-3" />
                    Record
                  </Button>
                )}

                {showingRecording && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 px-2 bg-red-600/30 text-white border-red-500/30 hover:bg-red-600/50 text-xs gap-1"
                    onClick={() => handleStopRecording()}
                    title="Stop recording"
                  >
                    <Square className="h-3 w-3" />
                    Stop
                  </Button>
                )}

                <Select value={selectedQuality} onValueChange={(val) => onQualityChange?.(val as QualityValue)}>
                  <SelectTrigger className="w-24 h-8 bg-black/50 text-white border-white/20">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Auto</SelectItem>
                    <SelectItem value="360p">360p</SelectItem>
                    <SelectItem value="480p">480p</SelectItem>
                    <SelectItem value="720p">720p</SelectItem>
                    <SelectItem value="1080p">1080p</SelectItem>
                  </SelectContent>
                </Select>

                {/* Playback Speed Button */}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 bg-black/50 text-white border-white/20 text-xs font-mono hover:bg-white/20"
                  onClick={() => {
                    const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];
                    const currentIndex = speeds.indexOf(playbackSpeed);
                    const nextIndex = (currentIndex + 1) % speeds.length;
                    onPlaybackSpeedChange?.(speeds[nextIndex]);
                  }}
                >
                  {playbackSpeed}x
                </Button>

                {/* Subtitle Toggle */}
                {subtitleTracks.length > 0 && (
                  <Select value={activeSubtitleTrack || ''} onValueChange={(val) => onSubtitleToggle(val || null)}>
                    <SelectTrigger className="w-20 h-8 bg-black/50 text-white border-white/20">
                      <SelectValue placeholder="CC" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">Off</SelectItem>
                      {subtitleTracks.map((track) => (
                        <SelectItem key={track.src + track.language} value={track.src}>
                          {track.label} ({track.language})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-white/20 text-white" onClick={onToggleFullscreen}>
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
                  {selectedChannel?.isSoftDisabled && onIsFavorite(selectedChannel.id) && (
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
                    {rating && (
                      <Badge variant="secondary" className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
                        {rating}
                      </Badge>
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
                    if (onIsFavorite(selectedChannel.id)) {
                      onRemoveFromFavorites(selectedChannel.id);
                    } else {
                      onAddToFavorites(selectedChannel);
                    }
                  }}
                >
                  <Star
                    className={`h-5 w-5 ${onIsFavorite(selectedChannel.id) ? 'fill-yellow-400 text-yellow-400' : ''}`}
                  />
                </Button>
                <Dialog open={feedbackOpen} onOpenChange={onSetFeedbackOpen}>
                  <DialogTrigger asChild>
                    <Button variant="ghost" size="icon">
                      <AlertTriangle className="h-5 w-5" />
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
                      <Select value={feedbackType} onValueChange={onSetFeedbackType}>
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
                        onChange={(e) => onSetFeedbackDesc(e.target.value)}
                      />
                      <Button onClick={onSubmitFeedback}>Submit Report</Button>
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
                      onClick={() => onSetSelectedChannel(alt)}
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
  );
}

function getReliabilityColor(score: number): string {
  if (score >= 80) return 'text-green-500';
  if (score >= RELIABILITY_THRESHOLD) return 'text-yellow-500';
  if (score >= 40) return 'text-orange-500';
  return 'text-red-500';
}

function getReliabilityBadge(score: number): { color: string; text: string } {
  if (score >= 80) return { color: 'bg-green-500', text: 'Excellent' };
  if (score >= RELIABILITY_THRESHOLD) return { color: 'bg-yellow-500', text: 'Good' };
  if (score >= 40) return { color: 'bg-orange-500', text: 'Fair' };
  return { color: 'bg-red-500', text: 'Poor' };
}

export default VideoPlayer;
