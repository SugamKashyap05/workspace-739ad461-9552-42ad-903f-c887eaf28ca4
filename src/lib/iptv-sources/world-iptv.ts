import { IPTVSource, ExtendedChannel, SourcePlaylist } from './types';

export async function fetchWorldIPTVChannels(
  country?: string,
  category?: string
): Promise<SourcePlaylist> {
  try {
    // Determine the best source URL from iptv-org indexes
    let url = 'https://iptv-org.github.io/iptv/index.m3u';

    if (category) {
      url = `https://iptv-org.github.io/iptv/categories/${category}.m3u`;
    } else if (country && country !== 'all') {
      url = `https://iptv-org.github.io/iptv/countries/${country}.m3u`;
    }

    const response = await fetch(url, {
      next: { revalidate: 3600 }, // Cache for 1 hour
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch World-IPTV playlist: ${response.statusText}`);
    }

    const content = await response.text();
    const channels = parseM3U(content, 'world-iptv');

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
      source: 'world-iptv',
      sourceUrl: url,
      channels,
      lastUpdated: new Date(),
      categories,
      countries,
      languages,
    };
  } catch (error) {
    console.error('Error fetching World-IPTV channels:', error);
    // Return empty playlist on error instead of throwing
    return {
      source: 'world-iptv',
      sourceUrl: '',
      channels: [],
      lastUpdated: new Date(),
      categories: [],
      countries: [],
      languages: [],
    };
  }
}

function parseM3U(content: string, source: IPTVSource): ExtendedChannel[] {
  const channels: ExtendedChannel[] = [];
  const lines = content.split('\n');
  let currentChannel: Partial<ExtendedChannel> = {};

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (line.startsWith('#EXTINF:')) {
      currentChannel = { source };

      const tvgIdMatch = line.match(/tvg-id="([^"]+)"/);
      if (tvgIdMatch) {
        currentChannel.tvgId = tvgIdMatch[1];
      }

      const nameMatch = line.match(/,(.+)$/);
      if (nameMatch) {
        currentChannel.name = nameMatch[1].trim();
      }

      const logoMatch = line.match(/tvg-logo="([^"]+)"/);
      if (logoMatch) {
        currentChannel.logo = logoMatch[1];
      }

      const groupMatch = line.match(/group-title="([^"]+)"/);
      if (groupMatch) {
        currentChannel.category = groupMatch[1];
      }

      const countryMatch = line.match(/tvg-country="([^"]+)"/);
      if (countryMatch) {
        currentChannel.country = countryMatch[1];
      }

      const langMatch = line.match(/tvg-language="([^"]+)"/);
      if (langMatch) {
        currentChannel.language = langMatch[1];
      }

      const idMatch = line.match(/tvg-id="([^"]+)"/);
      const urlHash = Buffer.from(line).toString('base64').substring(0, 8);
      currentChannel.id = idMatch
        ? `world-iptv-${idMatch[1]}`
        : `world-iptv-gen-${urlHash}`;
      currentChannel.sourceUrl = line;
    }
    else if (line && !line.startsWith('#') && currentChannel.name) {
      currentChannel.url = line;
      channels.push(currentChannel as ExtendedChannel);
      currentChannel = {};
    }
  }

  return channels;
}
