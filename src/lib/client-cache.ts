/**
 * Client-side cache for IPTV playlist data.
 *
 * Avoids re-fetching the channel list on re-mounts within the same session
 * (e.g. navigating away from Live TV and back). Entries expire after a TTL
 * so stale data isn't served indefinitely.
 */
interface CachedData<T> {
  data: T;
  timestamp: number;
}

const TTL_MS = 5 * 60 * 1000; // 5 minutes
const cache = new Map<string, CachedData<unknown>>();

export function getClientCache<T>(key: string): T | null {
  const entry = cache.get(key) as CachedData<T> | undefined;
  if (!entry) return null;
  if (Date.now() - entry.timestamp > TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

export function setClientCache<T>(key: string, data: T): void {
  cache.set(key, { data, timestamp: Date.now() });
}

export function clearClientCache(): void {
  cache.clear();
}
