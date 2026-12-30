'use client';

import React from 'react';
import { useRecordingStore } from '@/stores/recording-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import {
  Search,
  Tv,
  Filter,
  MapPin,
  Zap,
  Moon,
  Star,
  Plus,
  Clock,
  TrendingUp,
  ListVideo,
  Shield,
  Circle,
  Play,
  Bell,
  Radio,
  RefreshCw,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { getLegacyAwareSourceName } from '@/lib/iptv-sources/source-policy';
import type { ExtendedChannel, StreamAttempt, TabValue, QualityValue, SelectorSourceValue } from './types';
import { RELIABILITY_THRESHOLD } from '@/lib/reliability';

interface ChannelListProps {
  activeTab: TabValue;
  filteredChannels: ExtendedChannel[];
  searchQuery: string;
  selectedCategory: string;
  selectedLanguage: string;
  selectedRegion: string;
  selectedQuality: QualityValue;
  sleepTimer: number | null;
  isLowLatency: boolean;
  favorites: any[];
  watchlist: any[];
  history: any[];
  trending: any[];
  episodes: any[];
  episodesLoading: boolean;
  episodesError: string | null;
  onRetryEpisodes: () => void;
  loading: boolean;
  playlistError: string | null;
  showBroken: boolean;
  selectedChannel: ExtendedChannel | null;
  channelReliability: any;
  playlist: any;
  selectedSource: SelectorSourceValue;
  selectedCountry: string;
  setSelectedChannel: (channel: ExtendedChannel | null) => void;
  setFilteredChannels: (channels: ExtendedChannel[]) => void;
  setSearchQuery: (query: string) => void;
  setSelectedCategory: (cat: string) => void;
  setSelectedLanguage: (lang: string) => void;
  setSelectedRegion: (region: string) => void;
  setSelectedQuality: (quality: QualityValue) => void;
  setSleepTimer: (minutes: number | null) => void;
  setIsLowLatency: (val: boolean) => void;
  setActiveTab: (tab: TabValue) => void;
  onAddToFavorites: (channel: ExtendedChannel) => void;
  onAddToWatchlist: (channel: ExtendedChannel) => void;
  onRemoveFromWatchlist: (channelId: string) => void;
  onRecordChannel: (channelId: string, channelName: string, channelUrl: string) => void;
  onFetchPlaylist: () => void;
  isFavorite: (channelId: string) => boolean;
  isInWatchlist: (channelId: string) => boolean;
  getLegacyAwareSourceName: (source: string) => string;
  getReliabilityColor: (score: number) => string;
  getReliabilityBadge: (score: number) => { color: string; text: string };
  formatTimestamp: (date: string) => string;
  onPlaybackError: (message: string, attempt: StreamAttempt | null) => void;
  onReportBrokenChannel: (attempt: StreamAttempt) => void;
  reminders: any[];
  onToggleReminder: (programId: string, channelId: string, channelName: string, programTitle: string, startTime: string) => void;
}

function ChannelList({
  activeTab,
  filteredChannels,
  searchQuery,
  selectedCategory,
  selectedLanguage,
  selectedRegion,
  selectedQuality,
  sleepTimer,
  isLowLatency,
  favorites,
  watchlist,
  history,
  trending,
  episodes,
  episodesLoading,
  episodesError,
  onRetryEpisodes,
  loading,
  playlistError,
  showBroken,
  selectedChannel,
  channelReliability,
  playlist,
  selectedSource,
  selectedCountry,
  setSelectedChannel,
  setFilteredChannels,
  setSearchQuery,
  setSelectedCategory,
  setSelectedLanguage,
  setSelectedRegion,
  setSelectedQuality,
  setSleepTimer,
  setIsLowLatency,
  setActiveTab,
  onAddToFavorites,
  onAddToWatchlist,
  onRemoveFromWatchlist,
  onRecordChannel,
  onFetchPlaylist,
  isFavorite,
  isInWatchlist,
  getLegacyAwareSourceName,
  getReliabilityColor,
  getReliabilityBadge,
  formatTimestamp,
  onPlaybackError,
  onReportBrokenChannel,
  reminders,
  onToggleReminder,
}: ChannelListProps) {
  const { toast } = useToast();
  const recordingChannelIds = useRecordingStore((state) => state.recordingChannelIds);

  const isRecording = (channelId: string) => recordingChannelIds.includes(channelId);

  return (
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
              <TabsTrigger value="watchlist" className="text-xs px-1">
                <Plus className="h-3 w-3 mr-1" /> My List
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
                ) : playlistError ? (
                  <div className="text-center py-8 px-4">
                    <div className="mx-auto w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center mb-3">
                      <Radio className="h-6 w-6 text-destructive" />
                    </div>
                    <p className="font-medium text-foreground">Couldn't load channels</p>
                    <p className="text-sm text-muted-foreground mt-1">{playlistError}</p>
                    <Button variant="outline" size="sm" className="mt-4" onClick={onFetchPlaylist}>
                      <RefreshCw className="h-4 w-4 mr-2" />
                      Retry
                    </Button>
                  </div>
                ) : filteredChannels.length > 0 ? (
                  <div className="space-y-2 p-2">
                    {filteredChannels.map((channel) => (
                      <div
                        key={channel.id}
                        onClick={() => setSelectedChannel(channel)}
                        className={`w-full text-left p-3 rounded-lg transition-colors cursor-pointer ${selectedChannel?.id === channel.id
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
                            <div className="flex items-center gap-1 mt-1 flex-wrap">
                              {/* Source Badge */}
                              <Badge variant="outline" className="text-[10px] px-1 py-0">
                                {getLegacyAwareSourceName(channel.source)}
                              </Badge>
                              {isRecording(channel.id) && (
                                <Badge variant="destructive" className="text-[10px] px-1 py-0 flex items-center gap-1">
                                  <Circle className="h-2 w-2 animate-pulse" />
                                  Recording
                                </Badge>
                              )}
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
                                onRecordChannel(channel.id, channel.name, channel.url);
                              }}
                              title="Record Live Stream (2 hours)"
                            >
                              <Circle className="h-4 w-4 fill-current" />
                            </Button>
                            <span title="Add to My List">
                              <Plus
                                className={`h-4 w-4 cursor-pointer ${isInWatchlist(channel.id) ? 'text-blue-400 fill-blue-400' : 'text-muted-foreground hover:text-blue-400'}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isInWatchlist(channel.id)) {
                                    const item = watchlist.find(w => w.channelId === channel.id);
                                    if (item) onRemoveFromWatchlist(item.id);
                                  } else {
                                    onAddToWatchlist(channel);
                                  }
                                }}
                              />
                            </span>
                            <Star
                              className={`h-4 w-4 ${isFavorite(channel.id) ? 'fill-yellow-400 text-yellow-400' : ''}`}
                            />
                          </div>
                        </div>
                      </div>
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
                      <div
                        key={fav.id}
                        onClick={() => setSelectedChannel({
                          id: fav.channelId,
                          tvgId: fav.channelId,
                          name: fav.channelName,
                          url: fav.channelUrl,
                          logo: fav.channelLogo,
                          country: fav.channelCountry,
                          source: fav.channelSource,
                        })}
                        className="w-full text-left p-3 rounded-lg transition-colors bg-secondary/50 hover:bg-secondary cursor-pointer"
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
                          <div className="flex items-center gap-1">
                            <Badge variant="outline" className="text-[10px] px-1 py-0">
                              {getLegacyAwareSourceName(fav.channelSource)}
                            </Badge>
                            {isRecording(fav.channelId) && (
                              <Badge variant="destructive" className="text-[10px] px-1 py-0 flex items-center gap-1">
                                <Circle className="h-2 w-2 animate-pulse" />
                                Recording
                              </Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRecordChannel(fav.channelId, fav.channelName, fav.channelUrl);
                              }}
                              title="Record Live Stream (2 hours)"
                            >
                              <Circle className="h-4 w-4 fill-current" />
                            </Button>
                            <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                          </div>
                        </div>
                      </div>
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

            <TabsContent value="watchlist" className="mt-4 flex-1">
              <ScrollArea className="h-[400px]">
                {watchlist.length > 0 ? (
                  <div className="space-y-2 p-2">
                    {watchlist.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => {
                          setSelectedChannel({
                            id: item.channelId,
                            tvgId: item.channelId,
                            name: item.channelName,
                            url: item.channelUrl || '',
                            logo: undefined,
                            category: undefined,
                            language: undefined,
                            country: selectedCountry,
                            source: selectedSource,
                            alternatives: [],
                            reliabilityScore: 100,
                            isSoftDisabled: false,
                            healthStatus: 'healthy',
                            lastStatus: 'healthy',
                            healthErrorType: null,
                          } as ExtendedChannel);
                        }}
                        className="w-full text-left p-3 rounded-lg transition-colors bg-secondary/50 hover:bg-secondary flex items-center justify-between cursor-pointer"
                      >
                        <div className="flex-1 min-w-0 flex items-center gap-2">
                          <p className="font-medium truncate text-sm">{item.channelName}</p>
                          {isRecording(item.channelId) && (
                            <Badge variant="destructive" className="text-[10px] px-1 py-0 flex items-center gap-1 flex-shrink-0">
                              <Circle className="h-2 w-2 animate-pulse" />
                              Recording
                            </Badge>
                          )}
                        </div>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveFromWatchlist(item.id);
                          }}
                          title="Remove from My List"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <p>No channels in your list yet</p>
                    <p className="text-xs mt-1">Click the + icon on any channel to add it</p>
                  </div>
                )}
              </ScrollArea>
            </TabsContent>

            <TabsContent value="history" className="mt-4 flex-1">
              <ScrollArea className="h-[400px]">
                {history.length > 0 ? (
                  <div className="space-y-2 p-2">
                    {history.map((hist) => (
                      <div
                        key={hist.id}
                        onClick={() => setSelectedChannel({
                          id: hist.channelId,
                          tvgId: hist.channelId,
                          name: hist.channelName,
                          url: hist.channelUrl,
                          logo: hist.channelLogo,
                          country: hist.channelCountry,
                          source: hist.channelSource,
                        })}
                        className="w-full text-left p-3 rounded-lg transition-colors bg-secondary/50 hover:bg-secondary cursor-pointer"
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
                            {isRecording(hist.channelId) && (
                              <Badge variant="destructive" className="text-[10px] px-1 py-0 flex items-center gap-1">
                                <Circle className="h-2 w-2 animate-pulse" />
                                Recording
                              </Badge>
                            )}
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6 text-red-500 hover:text-red-600 hover:bg-red-500/10"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRecordChannel(hist.channelId, hist.channelName, hist.channelUrl);
                              }}
                              title="Record Live Stream (2 hours)"
                            >
                              <Circle className="h-4 w-4 fill-current" />
                            </Button>
                          </div>
                        </div>
                      </div>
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
                      <div
                        key={item.id}
                        onClick={() => {
                          const channel = playlist?.channels.find((ch: any) => ch.id === item.channelId);
                          if (channel) setSelectedChannel(channel);
                        }}
                        className="w-full text-left p-3 rounded-lg transition-colors bg-secondary/50 hover:bg-secondary cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <Badge className="text-xs">#{index + 1}</Badge>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium truncate text-sm">{item.channelName}</p>
                            {isRecording(item.channelId) && (
                              <Badge variant="destructive" className="text-[10px] px-1 py-0 flex items-center gap-1 mt-1 w-fit">
                                <Circle className="h-2 w-2 animate-pulse" />
                                Recording
                              </Badge>
                            )}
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
                                onRecordChannel(channel.id, channel.name, channel.url);
                              }
                            }}
                            title="Record Live Stream (2 hours)"
                          >
                            <Circle className="h-4 w-4 fill-current" />
                          </Button>
                        </div>
                      </div>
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
                {episodesLoading ? (
                  <div className="space-y-2 p-2">
                    {[...Array(4)].map((_, index) => (
                      <Skeleton key={index} className="h-20 w-full" />
                    ))}
                  </div>
                ) : episodesError ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <p className="text-destructive">Unable to load EPG</p>
                    <p className="text-xs mt-1">{episodesError}</p>
                    <Button size="sm" variant="outline" className="mt-3" onClick={onRetryEpisodes}>
                      Retry
                    </Button>
                  </div>
                ) : episodes.length > 0 && (
                  <div className="flex justify-end px-2 pb-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={async () => {
                        if (!selectedChannel) return;
                        try {
                          const res = await fetch('/api/dvr/schedule', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              channelId: selectedChannel.id,
                              channelUrl: selectedChannel.url,
                              title: episodes[0]?.show?.name || 'Series Recording: ' + selectedChannel.name,
                              start: new Date().toISOString(),
                              end: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
                              recordSeries: true,
                              showId: episodes[0]?.showId,
                              concurrencyPolicy: 'prioritize_recording',
                            }),
                          });
                          if (res.ok) {
                            toast({ title: 'Series Recording', description: 'Upcoming episodes will be recorded.' });
                          } else {
                            toast({ title: 'Error', description: 'Failed to set up series recording.', variant: 'destructive' });
                          }
                        } catch (e) {
                          console.error(e);
                        }
                      }}
                    >
                      Record Series
                    </Button>
                  </div>
                )}
                {!episodesLoading && !episodesError && episodes.length > 0 ? (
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
                            {new Date(episode.end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                          <Button
                            size="sm"
                            variant="secondary"
                            className="h-6 text-xs px-2"
                            onClick={async () => {
                              if (!selectedChannel) return;
                              try {
                                const res = await fetch('/api/dvr/schedule', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    channelId: selectedChannel.id,
                                    channelUrl: selectedChannel.url,
                                    programId: episode.id,
                                    title: episode.title,
                                    start: episode.start,
                                    end: episode.end,
                                    concurrencyPolicy: 'prioritize_recording',
                                  })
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
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 w-6 text-muted-foreground hover:text-yellow-400"
                            onClick={async () => {
                              if (!selectedChannel) return;
                              const exists = reminders.some(r => r.programId === episode.id);
                              try {
                                if (exists) {
                                  await fetch('/api/reminders', {
                                    method: 'DELETE',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ id: reminders.find(r => r.programId === episode.id)?.id }),
                                  });
                                } else {
                                  await fetch('/api/reminders', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                      programId: episode.id,
                                      channelId: selectedChannel.id,
                                      channelName: selectedChannel.name,
                                      programTitle: episode.title,
                                      startTime: episode.start,
                                    }),
                                  });
                                }
                                onToggleReminder(episode.id, selectedChannel.id, selectedChannel.name, episode.title, episode.start);
                              } catch (e) {
                                console.error(e);
                              }
                            }}
                            title={reminders.some(r => r.programId === episode.id) ? 'Remove Reminder' : 'Set Reminder'}
                          >
                            <Bell className={`h-4 w-4 ${reminders.some(r => r.programId === episode.id) ? 'fill-yellow-400 text-yellow-400' : ''}`} />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : !episodesLoading && !episodesError ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <p>No episodes available</p>
                    <p className="text-xs mt-1">This channel has no guide data for the selected source.</p>
                    <Button size="sm" variant="outline" className="mt-3" onClick={onRetryEpisodes}>
                      Check Again
                    </Button>
                  </div>
                ) : null}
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
  );
}

export default ChannelList;
