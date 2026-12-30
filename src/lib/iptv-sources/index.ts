import { IPTVSource, ExtendedChannel, AggregatedPlaylist } from './types';
import { fetchIPTVOrgChannels } from './iptv-org';
import { fetchFreeTVChannels } from './free-tv';
import { fetchLegalPlusChannels } from './legal-plus';
import { aggregatePlaylists } from './deduplicator';
import { getLegacyAwareSourceName, isSelectableIPTVSource } from './source-policy';
import { getCachedPlaylist, setCachedPlaylist } from '@/lib/playlist-server-cache';

/**
 * Main aggregator function to fetch channels from specified source(s)
 *
 * Results are cached server-side (TTL 10 min) so page refreshes and repeated
 * API calls don't re-fetch and re-parse the remote M3U every time.
 */
export async function fetchChannels(
  source: IPTVSource = 'iptv-org',
  country?: string,
  category?: string
): Promise<AggregatedPlaylist> {
  if (!isSelectableIPTVSource(source)) {
    throw new Error(`Unsupported active source: ${source}`);
  }

  // Serve from cache when available and not expired.
  const cached = getCachedPlaylist(source, country, category);
  if (cached) {
    return cached.data;
  }

  try {
    // Handle 'all' source
    if (source === 'all') {
      const [iptvOrg, freeTV, legalPlus] = await Promise.allSettled([
        fetchIPTVOrgChannels(country),
        fetchFreeTVChannels(country),
        fetchLegalPlusChannels(country),
      ]);

      const sourcePlaylists: any = {};

      if (iptvOrg.status === 'fulfilled') {
        sourcePlaylists['iptv-org'] = {
          url: iptvOrg.value.sourceUrl,
          count: iptvOrg.value.channels.length,
          lastUpdated: iptvOrg.value.lastUpdated,
          channels: iptvOrg.value.channels,
        };
      }

      if (freeTV.status === 'fulfilled') {
        sourcePlaylists['free-tv'] = {
          url: freeTV.value.sourceUrl,
          count: freeTV.value.channels.length,
          lastUpdated: freeTV.value.lastUpdated,
          channels: freeTV.value.channels,
        };
      }

      if (legalPlus.status === 'fulfilled') {
        sourcePlaylists['legal-plus'] = {
          source: 'legal-plus',
          sourceUrl: legalPlus.value.sourceUrl,
          count: legalPlus.value.channels.length,
          lastUpdated: legalPlus.value.lastUpdated,
          channels: legalPlus.value.channels,
        };
      }

      const result = aggregatePlaylists(sourcePlaylists);
      setCachedPlaylist(source, result, country, category);
      return result;
    }

    // Handle single source selection
    let playlist;
    switch (source) {
      case 'iptv-org':
        playlist = await fetchIPTVOrgChannels(country);
        break;
      case 'free-tv':
        playlist = await fetchFreeTVChannels(country);
        break;
      case 'legal-plus':
        playlist = await fetchLegalPlusChannels(country);
        break;
      default:
        throw new Error(`Unknown source: ${source}`);
    }

    const result = aggregatePlaylists({
      [source]: {
        source,
        sourceUrl: playlist.sourceUrl,
        channels: playlist.channels,
        lastUpdated: playlist.lastUpdated,
        categories: playlist.categories,
        countries: playlist.countries,
        languages: playlist.languages,
      },
    });
    setCachedPlaylist(source, result, country, category);
    return result;
  } catch (error) {
    console.error('Error aggregating channels:', error);
    throw error;
  }
}

/**
 * Get available sources with their status
 */
export async function getSourceStatus(): Promise<Record<IPTVSource, boolean>> {
  const statuses: Record<IPTVSource, boolean> = {
    'iptv-org': false,
    'free-tv': false,
    // Sealed legacy source. Keep display/read compatibility, but never runtime-fetch new data.
    'world-iptv': false,
    'legal-plus': false,
    'all': false,
  };

  const checks = await Promise.allSettled([
    fetchIPTVOrgChannels().then(() => true).catch(() => false),
    fetchFreeTVChannels().then(() => true).catch(() => false),
    fetchLegalPlusChannels().then(() => true).catch(() => false),
  ]);

  if (checks[0].status === 'fulfilled') statuses['iptv-org'] = checks[0].value;
  if (checks[1].status === 'fulfilled') statuses['free-tv'] = checks[1].value;
  if (checks[2].status === 'fulfilled') statuses['legal-plus'] = checks[2].value;

  return statuses;
}

