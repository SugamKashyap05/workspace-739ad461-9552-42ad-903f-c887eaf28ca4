import type { IPTVSource, ExtendedChannel } from './types';

function hashString(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(16).padStart(8, '0');
}

export function parseM3U(content: string, source: IPTVSource): ExtendedChannel[] {
  const channels: ExtendedChannel[] = [];
  let currentChannel: Partial<ExtendedChannel> | null = null;

  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (line.startsWith('#EXTINF:')) {
      const nameMatch = line.match(/,\s*(.+)$/);
      const tvgIdMatch = line.match(/tvg-id="([^"]+)"/);
      const logoMatch = line.match(/tvg-logo="([^"]+)"/);
      const countryMatch = line.match(/tvg-country="([^"]+)"/);
      const languageMatch = line.match(/tvg-language="([^"]+)"/);
      const groupMatch = line.match(/group-title="([^"]+)"/);

      currentChannel = {
        name: nameMatch ? nameMatch[1].trim() : 'Unknown',
        tvgId: tvgIdMatch ? tvgIdMatch[1] : undefined,
        logo: logoMatch ? logoMatch[1] : undefined,
        country: countryMatch ? countryMatch[1] : undefined,
        language: languageMatch ? languageMatch[1] : undefined,
        category: groupMatch ? groupMatch[1] : undefined,
        source,
        sourceUrl: line,
      };
    } else if (line && !line.startsWith('#') && currentChannel?.name) {
      const id = currentChannel.tvgId
        ? `${source}-${currentChannel.tvgId}`
        : `${source}-${hashString(currentChannel.name + source)}`;

      channels.push({
        id,
        name: currentChannel.name,
        url: line,
        logo: currentChannel.logo,
        country: currentChannel.country,
        language: currentChannel.language,
        category: currentChannel.category,
        source,
        tvgId: currentChannel.tvgId,
        sourceUrl: currentChannel.sourceUrl ?? line,
      } as ExtendedChannel);

      currentChannel = null;
    }
  }

  return channels;
}
