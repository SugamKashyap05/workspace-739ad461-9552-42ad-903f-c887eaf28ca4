import { IPTVSource, ExtendedChannel, SourcePlaylist } from './types';
import { parseM3U } from './m3u-parser';

export async function fetchFreeTVChannels(
  country?: string
): Promise<SourcePlaylist> {
  try {
    // Official Free-TV/IPTV repository playlist
    const url = 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8';

    const response = await fetch(url, {
      next: { revalidate: 3600 }, // Cache for 1 hour
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch Free-TV playlist: ${response.statusText}`);
    }

    const content = await response.text();
    const channels = parseM3U(content, 'free-tv');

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
      source: 'free-tv',
      sourceUrl: url,
      channels,
      lastUpdated: new Date(),
      categories,
      countries,
      languages,
    };
  } catch (error) {
    console.error('Error fetching Free-TV channels:', error);
    throw error;
  }
}
