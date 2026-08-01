export type ContentKind = 'anime' | 'movie' | 'web_series' | 'tv_series';

export type PlaybackMode = 'link_out' | 'embed' | 'in_app';

export type RegionCode = 'IN' | 'US' | 'GLOBAL' | 'UK' | 'CA';

export interface FreeCatalogSource {
  id: string;
  name: string;
  website: string;
  contentTypes: ContentKind[];
  regions: RegionCode[];
  playbackMode: PlaybackMode;
  embeddingAllowed: boolean;
  searchable: boolean;
  requiresAccount: boolean;
  notes: string;
}

export interface FreeContentItem {
  id: string;
  title: string;
  kind: ContentKind;
  genres: string[];
  languages: string[];
  country: string;
  poster?: string;
  description: string;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  playUrl: string;
  playbackMode: PlaybackMode;
  regionAvailability: RegionCode[];
  isFree: boolean;
  isAdSupported: boolean;
  youtubeVideoId?: string;
  embedUrl?: string;
  requiresAccount?: boolean;
  notes?: string;
  featured?: boolean;
  rating?: string;
}

export interface FreeCatalogFilters {
  kind?: ContentKind | 'all';
  source?: string | 'all';
  region?: RegionCode | 'all';
  language?: string | 'all';
  genre?: string | 'all';
  playbackMode?: PlaybackMode | 'all';
  q?: string;
}
