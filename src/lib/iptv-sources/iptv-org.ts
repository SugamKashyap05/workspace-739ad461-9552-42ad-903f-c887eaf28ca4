import { IPTVSource, ExtendedChannel, SourcePlaylist } from './types';
import { parseM3U } from './m3u-parser';

const BASE_URL = 'https://iptv-org.github.io/iptv';

export async function fetchIPTVOrgChannels(
  country?: string
): Promise<SourcePlaylist> {
  try {
    // Build URL based on country
    const url = country
      ? `${BASE_URL}/countries/${country}.m3u`
      : `${BASE_URL}/index.m3u`;

    const response = await fetch(url, {
      next: { revalidate: 3600 }, // Cache for 1 hour
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch IPTV-org playlist: ${response.statusText}`);
    }

    const content = await response.text();
    const channels = parseM3U(content, 'iptv-org');

    // Extract metadata
    const categories = [...new Set(
      channels.map(ch => ch.category).filter((c): c is string => !!c)
    )].sort();

    const countries = [...new Set(
      channels.map(ch => ch.country).filter((c): c is string => !!c)
    )].sort();

    const languages = [...new Set(
      channels.map(ch => ch.language).filter((l): l is string => !!l)
    )].sort();

    return {
      source: 'iptv-org',
      sourceUrl: url,
      channels,
      lastUpdated: new Date(),
      categories,
      countries,
      languages,
    };
  } catch (error) {
    console.error('Error fetching IPTV-org channels:', error);
    throw error;
  }
}
