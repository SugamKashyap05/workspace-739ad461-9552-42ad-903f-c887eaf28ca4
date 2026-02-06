import { IPTVSource, ExtendedChannel, SourcePlaylist } from './types';

/**
 * Fetch specialized legal-only channels (Samsung TV Plus, LG Channels, etc.)
 */
export async function fetchLegalPlusChannels(
    country?: string
): Promise<SourcePlaylist> {
    try {
        // List of highly reliable legal sources updated for 2025
        const sources = [
            { name: 'Samsung TV Plus (US)', url: 'https://apsattv.com/ssungusa.m3u' },
            { name: 'LG Channels (US)', url: 'https://apsattv.com/lgusa.m3u' },
            { name: 'Pluto TV (Global)', url: 'https://i.mjh.nz/PlutoTV/all.m3u8' },
            { name: 'Stirr TV', url: 'https://i.mjh.nz/Stirr/all.m3u8' },
            { name: 'Plex Live TV', url: 'https://raw.githubusercontent.com/dtankdempse/free-iptv-channels/main/playlists/plex.m3u' },
        ];

        const results = await Promise.allSettled(
            sources.map(async (src) => {
                const response = await fetch(src.url, {
                    next: { revalidate: 3600 },
                });
                if (!response.ok) throw new Error(`Failed to fetch ${src.name}`);
                const content = await response.text();
                return { name: src.name, content };
            })
        );

        const allChannels: ExtendedChannel[] = [];
        const processedSources: string[] = [];

        results.forEach((res) => {
            if (res.status === 'fulfilled') {
                const parsed = parseM3U(res.value.content, 'legal-plus');
                allChannels.push(...parsed);
                processedSources.push(res.value.name);
            }
        });

        // Extract metadata
        const categories = [...new Set(
            allChannels.map(ch => ch.category).filter((c): c is string => !!c)
        )].sort();

        const countries = [...new Set(
            allChannels.map(ch => ch.country).filter((c): c is string => !!c)
        )].sort();

        const languages = [...new Set(
            allChannels.map(ch => ch.language).filter((l): l is string => !!l)
        )].sort();

        return {
            source: 'legal-plus',
            sourceUrl: sources.map(s => s.url).join(', '),
            channels: allChannels,
            lastUpdated: new Date(),
            categories,
            countries,
            languages,
        };
    } catch (error) {
        console.error('Error fetching Legal-Plus channels:', error);
        return {
            source: 'legal-plus',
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

            const tvgIdMatch = line.match(/tvg-id="([^"]+)"/);
            if (tvgIdMatch) {
                currentChannel.tvgId = tvgIdMatch[1];
            }

            const urlHash = Buffer.from(line).toString('base64').substring(0, 8);
            currentChannel.id = tvgIdMatch
                ? `legal-plus-${tvgIdMatch[1]}`
                : `legal-plus-gen-${urlHash}`;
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
