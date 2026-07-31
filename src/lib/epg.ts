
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

            epgMap[channelId].push({
                start: startIso,
                stop: stopIso,
                title: prog.title?.['#text'] || prog.title || 'No Title',
                desc: prog.desc?.['#text'] || prog.desc || '',
                channel: channelId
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
    // Basic parser for "20080715003000 -0600"
    if (!dateStr) return new Date(0);

    const year = parseInt(dateStr.substring(0, 4));
    const month = parseInt(dateStr.substring(4, 6)) - 1;
    const day = parseInt(dateStr.substring(6, 8));
    const hour = parseInt(dateStr.substring(8, 10));
    const minute = parseInt(dateStr.substring(10, 12));
    const second = parseInt(dateStr.substring(12, 14));

    // Timezone: +0000 or -0500
    // If we assume UTC if missing or handle it
    // Using Date.UTC and offsets is complex.
    // Simple approach: construct string "YYYY-MM-DDTHH:mm:ss.000Z" and adjust?

    // Regex for timezone
    const tzSign = dateStr.includes('-') ? -1 : 1;
    // ... Actually implementing full robust parser is tricky. 
    // Most iptv-org EPGs use +0000.

    // Let's assume UTC for now or basic offset handling.
    // Ideally use a library but avoiding heavy deps.

    // Let's just assume local parsing if we can't do full ISO.
    // Actually, usually it's easier to just format it to ISO string.

    const isoString = `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}T${dateStr.substring(8, 10)}:${dateStr.substring(10, 12)}:${dateStr.substring(12, 14)}`;

    // If explicit timezone:
    const split = dateStr.split(' ');
    if (split.length > 1) {
        // split[1] is "+0000"
        const offset = split[1];
        const offsetHours = parseInt(offset.substring(1, 3));
        const offsetMins = parseInt(offset.substring(3, 5));
        const totalOffsetMins = (offsetHours * 60 + offsetMins) * (offset.startsWith('-') ? 1 : -1);
        // Invert sign because "Start" + offset = UTC? No.
        // XMLTV time "200:30 -0500" means 00:30 in -0500 timezone.

        // We can just append the offset to ISO string if supported
        // YYYY-MM-DDTHH:mm:ss-05:00
        const isoWithTz = `${isoString}${offset.substring(0, 3)}:${offset.substring(3, 5)}`;
        return new Date(isoWithTz);
    }

    return new Date(isoString); // defaults to local
}
