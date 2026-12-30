/**
 * Server-side in-memory cache for fetched IPTV playlists.
 *
 * Prevents re-fetching and re-parsing the remote M3U on every request
 * (including page refreshes), which was the primary cause of slow Live TV loads.
 * Lives in the Next.js server process, so it persists across requests within
 * a single deployment but is reset on server restart.
 */
interface CachedPlaylist {
  data: Awaited<ReturnType<typeof import('@/lib/iptv-sources').fetchChannels>>;
  timestamp: number;
}

const TTL_MS = 10 * 60 * 1000; // 10 minutes
const cache = new Map<string, CachedPlaylist>();

function cacheKey(source: string, country?: string, category?: string): string {
  return `${source}|${country ?? 'all'}|${category ?? 'all'}`;
}

export function getCachedPlaylist(
  source: string,
  country?: string,
  category?: string
): CachedPlaylist | null {
  const entry = cache.get(cacheKey(source, country, category));
  if (!entry) return null;
  if (Date.now() - entry.timestamp > TTL_MS) {
    cache.delete(cacheKey(source, country, category));
    return null;
  }
  return entry;
}

export function setCachedPlaylist(
  source: string,
  data: CachedPlaylist['data'],
  country?: string,
  category?: string
): void {
  cache.set(cacheKey(source, country, category), { data, timestamp: Date.now() });
}

export function clearPlaylistCache(): void {
  cache.clear();
}
