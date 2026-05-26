export type IPTVSource = 'iptv-org' | 'free-tv' | 'world-iptv' | 'legal-plus' | 'all';
export type ActiveIPTVSource = 'iptv-org' | 'free-tv' | 'legal-plus';

export interface IPTVChannel {
  id: string;
  name: string;
  url: string;
  logo?: string;
  category?: string;
  language?: string;
  country?: string;
  tvgId?: string;
}

export interface ExtendedChannel extends IPTVChannel {
  source: IPTVSource;
  sourceUrl: string;
  reliabilityScore?: number;
  brokenReports?: number;
  healthStatus?: string;
  healthErrorType?: string | null;
  isSoftDisabled?: boolean;
  lastProbeAt?: string | Date | null;
  alternatives?: ExtendedChannel[];
}

export interface SourcePlaylist {
  source: IPTVSource;
  sourceUrl: string;
  channels: ExtendedChannel[];
  lastUpdated: Date;
  categories: string[];
  countries: string[];
  languages: string[];
}

export interface AggregatedPlaylist {
  channels: ExtendedChannel[];
  sources: Record<IPTVSource, {
    url: string;
    count: number;
    lastUpdated: Date;
  }>;
  totalChannels: number;
  deduplicatedCount: number;
  categories: string[];
  countries: string[];
  languages: string[];
}

export interface ChannelReliability {
  channelId: string;
  source: IPTVSource;
  channelName: string;
  reliabilityScore: number;
  brokenCount: number;
  lastBrokenReport: Date | null;
}
