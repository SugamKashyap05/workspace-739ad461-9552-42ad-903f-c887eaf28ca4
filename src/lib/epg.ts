
import { XMLParser } from 'fast-xml-parser';
import { unzipSync } from 'zlib';

// Cache EPG data in memory (simple caching)
// In production, use Redis or similar
const epgCache = new Map<string, { data: Record<string, EPGProgram[]>, timestamp: number }>();
const CACHE_TTL = 3600 * 1000; // 1 hour

export interface EPGProgram {
    start: string; // YYYYMMDDHHMMSS +0000
    stop: string;
    title: string;
    desc?: string;
    channel: string; // tvg-id
}

export async function fetchEPG(countryCode: string): Promise<Record<string, EPGProgram[]>> {
    if (!countryCode) return {};

    // Check cache
    const cached = epgCache.get(countryCode);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
        return cached.data;
    }

    // Handle 'uk' vs 'gb' - iptv-org use 'uk' for epg? or 'gb'?
    // iptv-org/epg/guides uses 'uk.xml.gz' usually but check country list.
    // Actually iptv-org uses ISO codes usually. 'gb' is UK. 'us' is USA.
    // Let's assume the country code passed matches the epg filename.
    // Common overrides:
    if (countryCode === 'gb') countryCode = 'uk';

    let url = `https://iptv-org.github.io/epg/guides/${countryCode}.xml.gz`;

    try {
        let response = await fetch(url);

        if (!response.ok) {
            // Fallback to mjh.nz PlutoTV US guide which is highly reliable for US channels
            if (countryCode === 'us') {
                url = 'https://i.mjh.nz/PlutoTV/us.xml.gz';
                response = await fetch(url);
            }
            
            if (!response.ok) {
                console.warn(`EPG not found for ${countryCode} at ${url}`);
                return {};
            }
        }

        const arrayBuffer = await response.arrayBuffer();
        // Decompress
        // Note: Node's zlib.gunzipSync expects Buffer
        const buffer = Buffer.from(arrayBuffer);

        // Check if it's actually gzipped by magic number or just try
        // Some endpoints might return uncompressed xml if header negotiation occurs?
        // iptv-org usually serves static files.

        let xmlData: string;
        try {
            const decompressed = unzipSync(buffer);
            xmlData = decompressed.toString('utf-8');
        } catch (e) {
            // Maybe it wasn't gzipped or already handled?
            xmlData = buffer.toString('utf-8');
        }

        const parser = new XMLParser({
            ignoreAttributes: false,
            attributeNamePrefix: "_"
        });

        const jsonObj = parser.parse(xmlData);

        if (!jsonObj.tv || !jsonObj.tv.programme) {
            return {};
        }

        const programmes = Array.isArray(jsonObj.tv.programme)
            ? jsonObj.tv.programme
            : [jsonObj.tv.programme];

        const epgMap: Record<string, EPGProgram[]> = {};

        programmes.forEach((prog: any) => {
            const channelId = prog._channel;
            if (!channelId) return;

            if (!epgMap[channelId]) {
                epgMap[channelId] = [];
            }

            const startIso = parseXMLTVDate(prog._start).toISOString();
            const stopIso = parseXMLTVDate(prog._stop).toISOString();

            const ratingValue = extractRating(prog.rating);

            epgMap[channelId].push({
                start: startIso,
                stop: stopIso,
                title: prog.title?.['#text'] || prog.title || 'No Title',
                desc: prog.desc?.['#text'] || prog.desc || '',
                channel: channelId,
                ...(ratingValue ? { rating: ratingValue } : {}),
            });
        });

        // Update cache
        epgCache.set(countryCode, { data: epgMap, timestamp: Date.now() });

        return epgMap;

    } catch (error) {
        console.error(`Error fetching EPG for ${countryCode}:`, error);
        return {};
    }
}

export function getCurrentProgram(epgData: Record<string, EPGProgram[]>, tvgId: string): EPGProgram | null {
    const programs = epgData[tvgId];
    if (!programs) return null;

    const now = new Date();
    // Parse XMLTV date format: YYYYMMDDHHMMSS +0000
    // Example: 20231027180000 +0000

    // Simplification: We iterate and check.
    // Optimization needed for large arrays, but per channel it's usually small (24h).

    return programs.find(p => {
        const start = new Date(p.start);
        const stop = new Date(p.stop);
        return now >= start && now < stop;
    }) || null;
}

function parseXMLTVDate(dateStr: string): Date {
    if (!dateStr) return new Date(0);

    // XMLTV dates look like "20080715003000 +0000" or "20080715003000-0600".
    // The spec says times without an explicit timezone offset are UTC.
    const isoString = `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}T${dateStr.substring(8, 10)}:${dateStr.substring(10, 12)}:${dateStr.substring(12, 14)}`;

    // If there's a timezone offset (space before it), append it to make the date timezone-aware.
    const spaceIdx = dateStr.indexOf(' ');
    if (spaceIdx !== -1 && spaceIdx + 1 < dateStr.length) {
        const offset = dateStr.substring(spaceIdx + 1).trim();
        if (offset.length >= 5) {
            const sign = offset[0] === '-' ? '-' : '+';
            const hh = offset.substring(1, 3);
            const mm = offset.substring(3, 5);
            return new Date(`${isoString}${sign}${hh}:${mm}`);
        }
    }

    // No timezone offset present: XMLTV specifies this means UTC.
    return new Date(`${isoString}Z`);
}

function extractRating(ratingObj: any): string | null {
    if (!ratingObj) return null;
    const values = Array.isArray(ratingObj.value) ? ratingObj.value : [ratingObj.value];
    for (const v of values) {
        if (v && typeof v === 'object' && v['#text']) return String(v['#text']);
        if (typeof v === 'string') return v;
    }
    return null;
}
