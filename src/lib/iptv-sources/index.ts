import { IPTVSource, ExtendedChannel, AggregatedPlaylist } from './types';
import { fetchIPTVOrgChannels } from './iptv-org';
import { fetchFreeTVChannels } from './free-tv';
import { fetchWorldIPTVChannels } from './world-iptv';
import { fetchLegalPlusChannels } from './legal-plus';
import { aggregatePlaylists } from './deduplicator';

/**
 * Main aggregator function to fetch channels from specified source(s)
 */
export async function fetchChannels(
  source: IPTVSource = 'iptv-org',
  country?: string,
  category?: string
): Promise<AggregatedPlaylist> {
  try {
    // Handle 'all' source
    if (source === 'all') {
      const [iptvOrg, freeTV, worldIPTV, legalPlus] = await Promise.allSettled([
        fetchIPTVOrgChannels(country),
        fetchFreeTVChannels(country),
        fetchWorldIPTVChannels(country, category),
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

      if (worldIPTV.status === 'fulfilled') {
        sourcePlaylists['world-iptv'] = {
          url: worldIPTV.value.sourceUrl,
          count: worldIPTV.value.channels.length,
          lastUpdated: worldIPTV.value.lastUpdated,
          channels: worldIPTV.value.channels,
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

      return aggregatePlaylists(sourcePlaylists);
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
      case 'world-iptv':
        playlist = await fetchWorldIPTVChannels(country, category);
        break;
      case 'legal-plus':
        playlist = await fetchLegalPlusChannels(country);
        break;
      default:
        throw new Error(`Unknown source: ${source}`);
    }

    return aggregatePlaylists({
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
    'world-iptv': false,
    'legal-plus': false,
    'all': false,
  };

  const checks = await Promise.allSettled([
    fetchIPTVOrgChannels().then(() => true).catch(() => false),
    fetchFreeTVChannels().then(() => true).catch(() => false),
    fetchWorldIPTVChannels().then(() => true).catch(() => false),
    fetchLegalPlusChannels().then(() => true).catch(() => false),
  ]);

  if (checks[0].status === 'fulfilled') statuses['iptv-org'] = checks[0].value;
  if (checks[1].status === 'fulfilled') statuses['free-tv'] = checks[1].value;
  if (checks[2].status === 'fulfilled') statuses['world-iptv'] = checks[2].value;
  if (checks[3].status === 'fulfilled') statuses['legal-plus'] = checks[3].value;

  return statuses;
}

/**
 * Get source display name
 */
export function getSourceName(source: IPTVSource): string {
  const names: Record<IPTVSource, string> = {
    'iptv-org': 'IPTV-org',
    'free-tv': 'Free-TV/IPTV',
    'world-iptv': 'Luluvise/World-IPTV',
    'legal-plus': 'Legal Plus (Premium FTA)',
    'all': 'All Sources',
  };
  return names[source];
}
