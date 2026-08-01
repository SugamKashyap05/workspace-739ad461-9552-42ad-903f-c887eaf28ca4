'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ThemeToggle } from '@/components/theme-toggle';
import { UserMenu } from '@/components/auth/UserMenu';
import {
  Clapperboard,
  ExternalLink,
  Flag,
  Globe,
  Library,
  Link2,
  MonitorPlay,
  PlayCircle,
  Search,
  Sparkles,
  Tv,
} from 'lucide-react';
import type {
  ContentKind,
  FreeCatalogSource,
  FreeContentItem,
  PlaybackMode,
  RegionCode,
} from '@/lib/free-catalog/types';

const kindLabels: Record<ContentKind | 'all', string> = {
  all: 'All formats',
  anime: 'Anime',
  movie: 'Movies',
  web_series: 'Web Series',
  tv_series: 'TV Series',
};

const regionLabels: Record<RegionCode | 'all', string> = {
  all: 'All regions',
  GLOBAL: 'Global',
  IN: 'India',
  US: 'United States',
  UK: 'United Kingdom',
  CA: 'Canada',
};

const playbackLabels: Record<PlaybackMode | 'all', string> = {
  all: 'All playback',
  link_out: 'Official link-out',
  embed: 'Safe embed',
  in_app: 'In-app',
};

interface SourceResponse {
  sources: FreeCatalogSource[];
  summary: {
    totalSources: number;
    contentTypes: ContentKind[];
    regions: RegionCode[];
    playbackModes: PlaybackMode[];
  };
}

interface ItemResponse {
  items: FreeContentItem[];
  total: number;
  filters: {
    genres: string[];
    languages: string[];
    playbackModes: PlaybackMode[];
    regions: RegionCode[];
    sources: Array<{ id: string; name: string }>;
    kinds: ContentKind[];
  };
}

function formatPlayback(mode: PlaybackMode) {
  return playbackLabels[mode];
}

function formatRegions(regions: RegionCode[]) {
  return regions.map((region) => regionLabels[region]).join(' • ');
}

function isEmbedReady(item: FreeContentItem) {
  return item.playbackMode === 'embed' && Boolean(item.embedUrl);
}

export default function DiscoverPage() {
  const [sources, setSources] = useState<FreeCatalogSource[]>([]);
  const [items, setItems] = useState<FreeContentItem[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKind, setSelectedKind] = useState<ContentKind | 'all'>('all');
  const [selectedSource, setSelectedSource] = useState<string>('all');
  const [selectedRegion, setSelectedRegion] = useState<RegionCode | 'all'>('IN');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('all');
  const [selectedGenre, setSelectedGenre] = useState<string>('all');
  const [selectedPlaybackMode, setSelectedPlaybackMode] = useState<PlaybackMode | 'all'>('all');
  const [contentFilterEnabled, setContentFilterEnabled] = useState(() => {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem('ott_content_filter') === 'true';
    }
    return false;
  });
  const [availableGenres, setAvailableGenres] = useState<string[]>([]);
  const [availableLanguages, setAvailableLanguages] = useState<string[]>([]);
  const [availableSources, setAvailableSources] = useState<Array<{ id: string; name: string }>>([]);

  const selectedItem = useMemo(
    () => items.find((item) => item.id === selectedItemId) ?? items[0] ?? null,
    [items, selectedItemId]
  );

  const filteredItems = useMemo(() => {
    if (!contentFilterEnabled) return items;
    return items.filter(
      (item) => !['TV-MA', 'NC-17', 'X', 'AO'].includes(item.rating || '')
    );
  }, [items, contentFilterEnabled]);

  useEffect(() => {
    let cancelled = false;

    async function loadSources() {
      const response = await fetch(`/api/catalog/sources?region=${selectedRegion}`);
      if (!response.ok) {
        throw new Error('Failed to fetch content sources');
      }

      const data = (await response.json()) as SourceResponse;
      if (!cancelled) {
        setSources(data.sources);
      }
    }

    void loadSources().catch((error) => {
      console.error(error);
      if (!cancelled) {
        setSources([]);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [selectedRegion]);

  useEffect(() => {
    let cancelled = false;

    async function loadItems() {
      setLoading(true);

      const params = new URLSearchParams({
        kind: selectedKind,
        source: selectedSource,
        region: selectedRegion,
        language: selectedLanguage,
        genre: selectedGenre,
        playbackMode: selectedPlaybackMode,
        q: searchQuery,
      });

      const response = await fetch(`/api/catalog/items?${params.toString()}`);
      if (!response.ok) {
        throw new Error('Failed to fetch catalog items');
      }

      const data = (await response.json()) as ItemResponse;

      if (!cancelled) {
        setItems(data.items);
        setAvailableGenres(data.filters.genres);
        setAvailableLanguages(data.filters.languages);
        setAvailableSources(data.filters.sources);
        setSelectedItemId((current) => {
          if (current && data.items.some((item) => item.id === current)) {
            return current;
          }

          return data.items[0]?.id ?? null;
        });
      }
    }

    void loadItems()
      .catch((error) => {
        console.error(error);
        if (!cancelled) {
          setItems([]);
          setSelectedItemId(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    searchQuery,
    selectedGenre,
    selectedKind,
    selectedLanguage,
    selectedPlaybackMode,
    selectedRegion,
    selectedSource,
  ]);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="container mx-auto px-4 py-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <Clapperboard className="h-6 w-6 text-primary" />
                <div>
                  <h1 className="text-2xl font-bold">Free Movies, Anime & Series</h1>
                  <p className="text-sm text-muted-foreground">
                    Legal discovery catalog for India + global streaming, built around official provider links.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">Official providers only</Badge>
                <Badge variant="outline">Link-out first</Badge>
                <Badge variant="outline">YouTube embeds where safe</Badge>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild variant="outline">
                <Link href="/">
                  <Tv className="h-4 w-4" />
                  Back to Live TV
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/f1">
                  <Flag className="h-4 w-4" />
                  F1
                </Link>
              </Button>
              <ThemeToggle />
              <UserMenu />
            </div>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6">
        <section className="grid gap-4 md:grid-cols-3">
          <Card className="border-primary/30 bg-gradient-to-br from-primary/10 via-card to-card">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Globe className="h-4 w-4 text-primary" />
                Region-aware catalog
              </CardTitle>
              <CardDescription>Focus on India first without hiding global legal options.</CardDescription>
            </CardHeader>
            <CardContent className="pt-0 text-sm text-muted-foreground">
              The region filter only keeps providers that publish titles in your target market or globally.
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Link2 className="h-4 w-4 text-primary" />
                Safe playback model
              </CardTitle>
              <CardDescription>Most services open on the official site instead of being restreamed here.</CardDescription>
            </CardHeader>
            <CardContent className="pt-0 text-sm text-muted-foreground">
              That keeps the app honest about licensing, DRM, region locks, and account requirements.
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-primary" />
                {sources.length} curated providers
              </CardTitle>
              <CardDescription>Anime, movies, web series, and TV series in one filterable surface.</CardDescription>
            </CardHeader>
            <CardContent className="pt-0 text-sm text-muted-foreground">
              Library-backed sources like Kanopy and hoopla stay clearly labeled before you click out.
            </CardContent>
          </Card>
        </section>

        <section className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(360px,0.9fr)]">
          <div className="space-y-4">
            <Card>
              <CardContent className="space-y-4 pt-6">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search titles, genres, providers, or languages"
                    className="pl-9"
                  />
                </div>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <Select value={selectedKind} onValueChange={(value) => setSelectedKind(value as ContentKind | 'all')}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Format" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(kindLabels).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={selectedRegion} onValueChange={(value) => setSelectedRegion(value as RegionCode | 'all')}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Region" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(regionLabels).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={selectedSource} onValueChange={setSelectedSource}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Provider" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All providers</SelectItem>
                      {availableSources.map((source) => (
                        <SelectItem key={source.id} value={source.id}>
                          {source.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={selectedPlaybackMode} onValueChange={(value) => setSelectedPlaybackMode(value as PlaybackMode | 'all')}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Playback" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(playbackLabels).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={selectedLanguage} onValueChange={setSelectedLanguage}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Language" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All languages</SelectItem>
                      {availableLanguages.map((language) => (
                        <SelectItem key={language} value={language}>
                          {language}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={selectedGenre} onValueChange={setSelectedGenre}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Genre" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All genres</SelectItem>
                      {availableGenres.map((genre) => (
                        <SelectItem key={genre} value={genre}>
                          {genre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>{loading ? 'Loading catalog...' : `${items.length} curated results`}</span>
              <span>Focus: {regionLabels[selectedRegion]}</span>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {filteredItems.map((item) => {
                const isActive = item.id === selectedItem?.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedItemId(item.id)}
                    className={`text-left transition ${isActive ? 'ring-2 ring-primary' : ''}`}
                  >
                    <Card className="h-full hover:border-primary/40">
                      <CardContent className="pt-6">
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <h2 className="text-lg font-semibold">{item.title}</h2>
                              <p className="text-sm text-muted-foreground">{item.sourceName}</p>
                            </div>
                            <Badge variant={item.playbackMode === 'embed' ? 'default' : 'outline'}>
                              {formatPlayback(item.playbackMode)}
                            </Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">{item.description}</p>
                          <div className="flex flex-wrap gap-2">
                            <Badge variant="secondary">{kindLabels[item.kind]}</Badge>
                            {item.rating && (
                              <Badge variant="secondary" className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
                                {item.rating}
                              </Badge>
                            )}
                            {item.genres.slice(0, 2).map((genre) => (
                              <Badge key={genre} variant="outline">
                                {genre}
                              </Badge>
                            ))}
                            {item.requiresAccount && <Badge variant="outline">Library account</Badge>}
                          </div>
                          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                            <span>{item.languages.join(', ')}</span>
                            <span>{formatRegions(item.regionAvailability)}</span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </button>
                );
              })}

              {!loading && items.length === 0 && (
                <Card className="lg:col-span-2">
                  <CardContent className="py-12 text-center">
                    <MonitorPlay className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
                    <h2 className="text-lg font-semibold">No matches for this filter set</h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                      Try loosening the region, language, or provider filters to widen the catalog.
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>

          <aside className="space-y-4 xl:sticky xl:top-6 xl:self-start">
            {selectedItem ? (
              <>
                <Card className="overflow-hidden">
                  <CardHeader className="bg-muted/40">
                    <CardTitle className="flex items-center gap-2 text-xl">
                      <PlayCircle className="h-5 w-5 text-primary" />
                      {selectedItem.title}
                    </CardTitle>
                    <CardDescription>
                      {selectedItem.sourceName} • {kindLabels[selectedItem.kind]} • {formatPlayback(selectedItem.playbackMode)}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5 pt-6">
                    {isEmbedReady(selectedItem) ? (
                      <div className="overflow-hidden rounded-xl border bg-black">
                        <div className="aspect-video">
                          <iframe
                            src={selectedItem.embedUrl}
                            title={selectedItem.title}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                            allowFullScreen
                            className="h-full w-full"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border bg-muted/40 p-5">
                        <div className="flex items-center gap-3">
                          <ExternalLink className="h-5 w-5 text-primary" />
                          <div>
                            <p className="font-medium">Official playback opens on {selectedItem.sourceName}</p>
                            <p className="text-sm text-muted-foreground">
                              This app stores discovery metadata and sends you to the provider instead of restreaming it.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="space-y-3">
                      <p className="text-sm text-muted-foreground">{selectedItem.description}</p>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant="secondary">{kindLabels[selectedItem.kind]}</Badge>
                        <Badge variant="outline">{formatRegions(selectedItem.regionAvailability)}</Badge>
                        <Badge variant="outline">{selectedItem.isAdSupported ? 'Ad-supported' : 'No ads noted'}</Badge>
                        {selectedItem.requiresAccount && (
                          <Badge variant="outline">
                            <Library className="mr-1 h-3 w-3" />
                            Account required
                          </Badge>
                        )}
                      </div>
                      <div className="grid gap-3 text-sm">
                        <div>
                          <p className="font-medium">Languages</p>
                          <p className="text-muted-foreground">{selectedItem.languages.join(', ')}</p>
                        </div>
                        <div>
                          <p className="font-medium">Genres</p>
                          <p className="text-muted-foreground">{selectedItem.genres.join(', ')}</p>
                        </div>
                        <div>
                          <p className="font-medium">Region notes</p>
                          <p className="text-muted-foreground">
                            {selectedItem.notes ?? 'Availability can change by market. Always confirm on the official provider page.'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <Button asChild>
                        <a href={selectedItem.playUrl} target="_blank" rel="noreferrer">
                          <ExternalLink className="h-4 w-4" />
                          Watch on {selectedItem.sourceName}
                        </a>
                      </Button>
                      <Button asChild variant="outline">
                        <a href={selectedItem.sourceUrl} target="_blank" rel="noreferrer">
                          Visit provider
                        </a>
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Provider summary</CardTitle>
                    <CardDescription>
                      {sources.find((source) => source.id === selectedItem.sourceId)?.notes ?? 'Official source details.'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">Searchable</span>
                      <span>{sources.find((source) => source.id === selectedItem.sourceId)?.searchable ? 'Yes' : 'Limited'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">Embedding allowed</span>
                      <span>{sources.find((source) => source.id === selectedItem.sourceId)?.embeddingAllowed ? 'Supported' : 'No'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">Account needed</span>
                      <span>{sources.find((source) => source.id === selectedItem.sourceId)?.requiresAccount ? 'Yes' : 'No'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-muted-foreground">Regions</span>
                      <span>{formatRegions(sources.find((source) => source.id === selectedItem.sourceId)?.regions ?? [])}</span>
                    </div>
                  </CardContent>
                </Card>
              </>
            ) : (
              <Card>
                <CardContent className="py-12 text-center">
                  <Clapperboard className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
                  <p className="text-muted-foreground">Select a catalog card to inspect the provider and watch options.</p>
                </CardContent>
              </Card>
            )}
          </aside>
        </section>
      </main>
    </div>
  );
}
