interface Bucket {
  count: number;
  resetAt: number;
  distinctChannels?: Set<string>;
}

const buckets = new Map<string, Bucket>();

export interface RateLimitResult {
  allowed: boolean;
  retryAfter: number;
}

function nowMs() {
  return Date.now();
}

function pruneExpired(now: number) {
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

export function checkReliabilityRateLimit(
  ip: string,
  channelId: string,
  channelSource: string
): RateLimitResult {
  // In-memory limits reset on process restart and do not coordinate across instances.
  // This is acceptable for local/single-instance v1; production should use Redis or another shared store.
  const now = nowMs();
  pruneExpired(now);

  const channelWindowMs = 5 * 60 * 1000;
  const globalWindowMs = 60 * 60 * 1000;
  const channelKey = `reliability:${ip}:${channelId}:${channelSource}`;
  const globalKey = `reliability-distinct:${ip}`;

  const channelBucket = buckets.get(channelKey) ?? { count: 0, resetAt: now + channelWindowMs };
  if (channelBucket.resetAt <= now) {
    channelBucket.count = 0;
    channelBucket.resetAt = now + channelWindowMs;
  }

  if (channelBucket.count >= 5) {
    return { allowed: false, retryAfter: Math.ceil((channelBucket.resetAt - now) / 1000) };
  }

  const globalBucket = buckets.get(globalKey) ?? {
    count: 0,
    resetAt: now + globalWindowMs,
    distinctChannels: new Set<string>(),
  };

  if (globalBucket.resetAt <= now) {
    globalBucket.count = 0;
    globalBucket.resetAt = now + globalWindowMs;
    globalBucket.distinctChannels = new Set<string>();
  }

  globalBucket.distinctChannels ??= new Set<string>();
  globalBucket.distinctChannels.add(`${channelId}:${channelSource}`);

  if (globalBucket.distinctChannels.size > 10) {
    return { allowed: false, retryAfter: Math.ceil((globalBucket.resetAt - now) / 1000) };
  }

  channelBucket.count += 1;
  buckets.set(channelKey, channelBucket);
  buckets.set(globalKey, globalBucket);

  return { allowed: true, retryAfter: 0 };
}

export function getClientIp(req: Request): string {
  // Trust x-real-ip as a single-value header set by the reverse proxy (Caddy).
  // Do NOT trust x-forwarded-for from raw client requests — it can be spoofed.
  // Caddy unconditionally overwrites X-Real-IP with the actual peer address.
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp;

  // Fallback: use the direct remote address
  // In Node.js/Next.js standalone, request.socket.remoteAddress may be available
  try {
    // @ts-expect-error — accessing internal request socket
    const remoteAddr = req.socket?.remoteAddress;
    if (remoteAddr) return remoteAddr;
  } catch {
    // ignore
  }

  return 'local';
}
