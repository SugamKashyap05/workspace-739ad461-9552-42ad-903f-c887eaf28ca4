export type TabValue = 'all' | 'favorites' | 'watchlist' | 'history' | 'trending' | 'episodes';
export type QualityValue = 'auto' | '360p' | '480p' | '720p' | '1080p';
export type SelectorSourceValue = 'iptv-org' | 'free-tv' | 'legal-plus' | 'all';

export interface SubtitleTrack {
  kind: string;
  language: string;
  label: string;
  src: string;
}

import type { IPTVSource } from '@/lib/iptv-sources/types';

export interface ExtendedChannel {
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
  lastStatus?: string;
  lastErrorType?: string | null;
  isSoftDisabled?: boolean;
  lastProbeAt?: string | Date | null;
  alternatives?: ExtendedChannel[];
  tvgId?: string;
}

export interface StreamAttempt {
  channelId: string;
  channelName: string;
  url: string;
  source: IPTVSource;
}
