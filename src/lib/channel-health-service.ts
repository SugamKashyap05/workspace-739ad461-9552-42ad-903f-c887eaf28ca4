import { ChannelHealth } from '@prisma/client';
import { db } from '@/lib/db';
import { fetchChannels } from '@/lib/iptv-sources';
import { ACTIVE_IPTV_SOURCES, ActiveIPTVSource } from '@/lib/iptv-sources/source-policy';
import {
  HEALTH_PROBE_INTERVAL_MINUTES,
  HEALTH_SOFT_DISABLE_FAILURES,
} from '@/lib/reliability';

export type StreamFailureCategory =
  | 'dead_source'
  | 'cors_likely'
  | 'geo_or_auth_likely'
  | 'media_or_codec'
  | 'drm_protected'
  | 'invalid_manifest'
  | 'timeout'
  | 'redirect_loop'
  | 'unknown';

interface ProbeResult {
  lastStatus: 'healthy' | 'failed' | 'unverified';
  lastErrorType: StreamFailureCategory | null;
  httpStatus: number | null;
  checkedUrl: string;
  resolvedUrl: string;
  countsAsFailure: boolean;
}

interface FetchManifestResult {
  body: string;
  status: number;
  resolvedUrl: string;
}

const MAX_REDIRECTS = 5;
const FETCH_TIMEOUT_MS = 10_000;
const PROBE_LOCK_KEY = 'channel-health-probe';
const PROBE_LOCK_STALE_MS = HEALTH_PROBE_INTERVAL_MINUTES * 60 * 1000;

function isLikelyHtml(body: string, contentType: string | null) {
  return contentType?.includes('text/html') || /^\s*<!doctype html/i.test(body) || /^\s*<html/i.test(body);
}

function resolveManifestLine(line: string, baseUrl: string) {
  return new URL(line.trim(), baseUrl).toString();
}

function parseManifest(body: string, manifestUrl: string) {
  const lines = body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const variants: string[] = [];
  const segments: string[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.startsWith('#EXT-X-STREAM-INF')) {
      const nextLine = lines[index + 1];
      if (nextLine && !nextLine.startsWith('#')) {
        variants.push(resolveManifestLine(nextLine, manifestUrl));
      }
    } else if (!line.startsWith('#')) {
      segments.push(resolveManifestLine(line, manifestUrl));
    }
  }

  return { variants, segments };
}

async function fetchManifest(url: string, redirects = 0): Promise<FetchManifestResult> {
  if (redirects > MAX_REDIRECTS) {
    throw Object.assign(new Error('Redirect limit exceeded'), { probeType: 'redirect_loop' });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        Accept: 'application/vnd.apple.mpegurl, application/x-mpegURL, text/plain, */*',
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw Object.assign(new Error('Redirect without location'), { probeType: 'redirect_loop' });
      }

      return fetchManifest(new URL(location, url).toString(), redirects + 1);
    }

    const body = await response.text();

    if (response.status === 401 || response.status === 403) {
      throw Object.assign(new Error('Geo or auth restricted'), {
        probeType: 'geo_or_auth_likely',
        status: response.status,
        resolvedUrl: response.url || url,
      });
    }

    if (response.status === 404) {
      throw Object.assign(new Error('Manifest not found'), {
        probeType: 'dead_source',
        status: response.status,
        resolvedUrl: response.url || url,
      });
    }

    if (!response.ok || isLikelyHtml(body, response.headers.get('content-type'))) {
      throw Object.assign(new Error('Invalid manifest response'), {
        probeType: 'invalid_manifest',
        status: response.status,
        resolvedUrl: response.url || url,
      });
    }

    return {
      body,
      status: response.status,
      resolvedUrl: response.url || url,
    };
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      throw Object.assign(new Error('Probe timed out'), { probeType: 'timeout' });
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function probeStreamManifest(url: string): Promise<ProbeResult> {
  try {
    const master = await fetchManifest(url);
    const masterShape = parseManifest(master.body, master.resolvedUrl);

    if (masterShape.variants.length > 0) {
      const variant = await fetchManifest(masterShape.variants[0]);
      const variantShape = parseManifest(variant.body, variant.resolvedUrl);
      if (variantShape.segments.length === 0) {
        throw Object.assign(new Error('Variant has no segments'), {
          probeType: 'invalid_manifest',
          status: variant.status,
          resolvedUrl: variant.resolvedUrl,
        });
      }

      return {
        lastStatus: 'healthy',
        lastErrorType: null,
        httpStatus: variant.status,
        checkedUrl: url,
        resolvedUrl: variant.resolvedUrl,
        countsAsFailure: false,
      };
    }

    if (masterShape.segments.length === 0) {
      throw Object.assign(new Error('Manifest has no variants or segments'), {
        probeType: 'invalid_manifest',
        status: master.status,
        resolvedUrl: master.resolvedUrl,
      });
    }

    return {
      lastStatus: 'healthy',
      lastErrorType: null,
      httpStatus: master.status,
      checkedUrl: url,
      resolvedUrl: master.resolvedUrl,
      countsAsFailure: false,
    };
  } catch (error) {
    const details = error as Error & {
      probeType?: StreamFailureCategory;
      status?: number;
      resolvedUrl?: string;
    };
    const category = details.probeType || 'unknown';
    const isGeoOrAuth = category === 'geo_or_auth_likely';

    return {
      lastStatus: isGeoOrAuth ? 'unverified' : 'failed',
      lastErrorType: category,
      httpStatus: details.status ?? null,
      checkedUrl: url,
      resolvedUrl: details.resolvedUrl || url,
      countsAsFailure: !isGeoOrAuth,
    };
  }
}

async function acquireProbeLock(owner: string) {
  const now = new Date();
  const staleBefore = new Date(now.getTime() - PROBE_LOCK_STALE_MS);

  try {
    await db.systemLock.create({
      data: {
        key: PROBE_LOCK_KEY,
        lockedAt: now,
        owner,
      },
    });
    return true;
  } catch {
    const lock = await db.systemLock.findUnique({ where: { key: PROBE_LOCK_KEY } });
    if (!lock || lock.lockedAt > staleBefore) {
      return false;
    }

    await db.systemLock.update({
      where: { key: PROBE_LOCK_KEY },
      data: {
        lockedAt: now,
        owner,
      },
    });
    return true;
  }
}

async function releaseProbeLock(owner: string) {
  await db.systemLock.deleteMany({
    where: {
      key: PROBE_LOCK_KEY,
      owner,
    },
  });
}

async function updateChannelHealth(
  channel: { id: string; name: string; url: string; source: ActiveIPTVSource },
  result: ProbeResult
): Promise<ChannelHealth> {
  const existing = await db.channelHealth.findUnique({
    where: {
      channelId_channelSource: {
        channelId: channel.id,
        channelSource: channel.source,
      },
    },
  });
  const consecutiveFailures = result.countsAsFailure
    ? (existing?.consecutiveFailures ?? 0) + 1
    : 0;

  return db.channelHealth.upsert({
    where: {
      channelId_channelSource: {
        channelId: channel.id,
        channelSource: channel.source,
      },
    },
    update: {
      channelName: channel.name,
      lastProbeAt: new Date(),
      lastStatus: result.lastStatus,
      lastErrorType: result.lastErrorType,
      httpStatus: result.httpStatus,
      consecutiveFailures,
      isSoftDisabled: consecutiveFailures >= HEALTH_SOFT_DISABLE_FAILURES,
      checkedUrl: result.checkedUrl,
      resolvedUrl: result.resolvedUrl,
    },
    create: {
      channelId: channel.id,
      channelName: channel.name,
      channelSource: channel.source,
      lastProbeAt: new Date(),
      lastStatus: result.lastStatus,
      lastErrorType: result.lastErrorType,
      httpStatus: result.httpStatus,
      consecutiveFailures,
      isSoftDisabled: consecutiveFailures >= HEALTH_SOFT_DISABLE_FAILURES,
      checkedUrl: result.checkedUrl,
      resolvedUrl: result.resolvedUrl,
    },
  });
}

export async function runChannelHealthProbe(limit = 200) {
  const owner = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const locked = await acquireProbeLock(owner);

  if (!locked) {
    return { skipped: true, reason: 'probe already running', checked: 0, healthy: 0, failed: 0, unverified: 0 };
  }

  const summary = { skipped: false, checked: 0, healthy: 0, failed: 0, unverified: 0 };

  try {
    // This probe fetches manifest/playlist data only, at a low cadence, to verify availability.
    // It does not cache or redistribute media segments.
    for (const source of ACTIVE_IPTV_SOURCES) {
      if (summary.checked >= limit) break;
      const playlist = await fetchChannels(source);
      for (const channel of playlist.channels) {
        if (summary.checked >= limit) break;
        if (!channel.url.includes('.m3u8')) continue;

        const result = await probeStreamManifest(channel.url);
        await updateChannelHealth(
          {
            id: channel.id,
            name: channel.name,
            url: channel.url,
            source: channel.source as ActiveIPTVSource,
          },
          result
        );

        summary.checked += 1;
        if (result.lastStatus === 'healthy') summary.healthy += 1;
        if (result.lastStatus === 'failed') summary.failed += 1;
        if (result.lastStatus === 'unverified') summary.unverified += 1;
      }
    }

    return summary;
  } finally {
    await releaseProbeLock(owner);
  }
}
