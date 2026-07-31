import { NextRequest, NextResponse } from 'next/server';

const STREAM_CACHE_TTL = 60_000; // 60 seconds

type SourceName = 'iptv-org' | 'free-tv' | 'legal-plus';

interface StreamCacheEntry {
  content: Buffer;
  contentType: string;
  fetchedAt: number;
}

// In-memory stream manifest cache (shared across requests in the same process)
const streamCache = new Map<string, StreamCacheEntry>();

function getSourceHeaders(source: SourceName): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  };

  switch (source) {
    case 'iptv-org':
      headers['Referer'] = 'https://iptv-org.github.io/';
      break;
    case 'free-tv':
      headers['Referer'] = 'https://github.com/Free-TV/IPTV';
      break;
    case 'legal-plus':
      headers['Referer'] = 'https://pluto.tv/';
      break;
    default:
      headers['Referer'] = 'https://iptv-org.github.io/';
      break;
  }

  return headers;
}

function isPrivateIpAddress(host: string): boolean {
  // Reject loopback, link-local, and private RFC1918 ranges
  const privateRanges = [
    /^127\./,
    /^10\./,
    /^172\.(1[6-9]|2\d|3[01])\./,
    /^192\.168\./,
    /^169\.254\./, // link-local
    /^0\./, // current network (class A)
  ];
  return privateRanges.some((re) => re.test(host));
}

function isValidStreamUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    // Block SSRF — reject private/internal IP addresses
    if (isPrivateIpAddress(parsed.hostname)) return false;
    // Block localhost variants
    if (parsed.hostname === 'localhost' || parsed.hostname === 'metadata.google.internal') return false;
    return true;
  } catch {
    return false;
  }
}

async function fetchManifest(url: string, source: SourceName): Promise<{ content: Buffer; contentType: string }> {
  const cacheKey = `${source}:${url}`;
  const cached = streamCache.get(cacheKey);

  if (cached && Date.now() - cached.fetchedAt < STREAM_CACHE_TTL) {
    return { content: cached.content, contentType: cached.contentType };
  }

  const headers = getSourceHeaders(source);

  const response = await fetch(url, { headers });

  if (!response.ok) {
    throw new Error(`Stream fetch failed: ${response.status} ${response.statusText}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const contentType = response.headers.get('content-type') || 'application/vnd.apple.mpegurl';

  const entry: StreamCacheEntry = {
    content: buffer,
    contentType,
    fetchedAt: Date.now(),
  };
  streamCache.set(cacheKey, entry);

  // Prune old entries periodically (lazy cleanup)
  if (streamCache.size > 500) {
    const now = Date.now();
    for (const [key, val] of streamCache) {
      if (now - val.fetchedAt > STREAM_CACHE_TTL * 2) {
        streamCache.delete(key);
      }
    }
  }

  return { content: buffer, contentType };
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ channelId: string }> },
) {
  const searchParams = req.nextUrl.searchParams;
  const streamUrl = searchParams.get('url');
  const source = (searchParams.get('source') || 'iptv-org') as SourceName;

  if (!streamUrl || !isValidStreamUrl(streamUrl)) {
    return NextResponse.json(
      { error: 'Valid stream URL is required via ?url= parameter' },
      { status: 400 },
    );
  }

  // Ensure the URL points to an M3U8 manifest or compatible stream
  const urlLower = streamUrl.toLowerCase();
  if (!urlLower.endsWith('.m3u8') && !urlLower.includes('.m3u8?') && !urlLower.endsWith('.m3u') && !urlLower.includes('.m3u?')) {
    // Allow generic manifest URLs that don't have an extension but are clearly HLS
    if (!urlLower.includes('m3u8') && !urlLower.includes('m3u')) {
      return NextResponse.json(
        { error: 'Only M3U8/M3U stream URLs are supported' },
        { status: 400 },
      );
    }
  }

  const resolvedParams = await params;

  try {
    const { content, contentType } = await fetchManifest(streamUrl, source);

    return new NextResponse(content, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=60',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': '*',
      },
    });
  } catch (error) {
    console.error(`[Stream Proxy] Error fetching stream for channel ${resolvedParams.channelId}:`, error);
    return NextResponse.json(
      { error: 'Failed to fetch stream manifest', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 502 },
    );
  }
}
