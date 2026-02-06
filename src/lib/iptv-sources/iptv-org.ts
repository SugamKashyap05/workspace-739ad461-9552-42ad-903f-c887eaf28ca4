import { IPTVSource, ExtendedChannel, SourcePlaylist } from './types';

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

function parseM3U(content: string, source: IPTVSource): ExtendedChannel[] {
  const channels: ExtendedChannel[] = [];
  const lines = content.split('\n');
  let currentChannel: Partial<ExtendedChannel> = {};

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Parse EXTINF line
    if (line.startsWith('#EXTINF:')) {
      currentChannel = { source };

      // Extract tvg-id
      const tvgIdMatch = line.match(/tvg-id="([^"]+)"/);
      if (tvgIdMatch) {
        currentChannel.tvgId = tvgIdMatch[1];
      }

      // Extract channel name
      const nameMatch = line.match(/,(.+)$/);
      if (nameMatch) {
        currentChannel.name = nameMatch[1].trim();
      }

      // Extract logo
      const logoMatch = line.match(/tvg-logo="([^"]+)"/);
      if (logoMatch) {
        currentChannel.logo = logoMatch[1];
      }

      // Extract category
      const groupMatch = line.match(/group-title="([^"]+)"/);
      if (groupMatch) {
        currentChannel.category = groupMatch[1];
      }

      // Extract country
      const countryMatch = line.match(/tvg-country="([^"]+)"/);
      if (countryMatch) {
        currentChannel.country = countryMatch[1];
      }

      // Extract language
      const langMatch = line.match(/tvg-language="([^"]+)"/);
      if (langMatch) {
        currentChannel.language = langMatch[1];
      }

      // Generate ID
      const idMatch = line.match(/tvg-id="([^"]+)"/);
      currentChannel.id = idMatch
        ? `iptv-org-${idMatch[1]}`
        : `iptv-org-${Math.random().toString(36).substring(7)}`;
      currentChannel.sourceUrl = line;
    }
    // Parse URL line (non-comment line)
    else if (line && !line.startsWith('#') && currentChannel.name) {
      currentChannel.url = line;
      channels.push(currentChannel as ExtendedChannel);
      currentChannel = {};
    }
  }

  return channels;
}
