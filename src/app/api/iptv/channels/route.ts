import { NextRequest, NextResponse } from 'next/server';
import { fetchChannels } from '@/lib/iptv-sources';
import { ExtendedChannel, IPTVSource } from '@/lib/iptv-sources/types';
import { db } from '@/lib/db';
import { RELIABILITY_THRESHOLD } from '@/lib/reliability';
import { getLegacyAwareSourceName, isSelectableIPTVSource } from '@/lib/iptv-sources/source-policy';

async function attachChannelState(channels: ExtendedChannel[]): Promise<ExtendedChannel[]> {
  if (channels.length === 0) {
    return channels;
  }

  const channelIds = [...new Set(channels.map((channel) => channel.id))];
  const sources = [...new Set(channels.map((channel) => channel.source))];

  const stats = await db.channelStats.findMany({
    where: {
      channelId: {
        in: channelIds,
      },
      channelSource: {
        in: sources,
      },
    },
    select: {
      channelId: true,
      channelSource: true,
      reliabilityScore: true,
      brokenCount: true,
    },
  });
  const health = await db.channelHealth.findMany({
    where: {
      channelId: {
        in: channelIds,
      },
      channelSource: {
        in: sources,
      },
    },
    select: {
      channelId: true,
      channelSource: true,
      lastStatus: true,
      lastErrorType: true,
      isSoftDisabled: true,
      lastProbeAt: true,
    },
  });

  const statsMap = new Map(
    stats.map((stat) => [
      `${stat.channelId}:${stat.channelSource}`,
      {
        reliabilityScore: stat.reliabilityScore,
        brokenCount: stat.brokenCount,
      },
    ])
  );
  const healthMap = new Map(
    health.map((item) => [
      `${item.channelId}:${item.channelSource}`,
      {
        healthStatus: item.lastStatus,
        healthErrorType: item.lastErrorType,
        isSoftDisabled: item.isSoftDisabled,
        lastProbeAt: item.lastProbeAt,
      },
    ])
  );

  return channels.map((channel) => {
    const channelStats = statsMap.get(`${channel.id}:${channel.source}`);
    const channelHealth = healthMap.get(`${channel.id}:${channel.source}`);

    return {
      ...channel,
      ...(channelStats ? {
        reliabilityScore: channelStats.reliabilityScore,
        brokenReports: channelStats.brokenCount,
      } : {}),
      ...(channelHealth || {}),
    };
  });
}

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const source = (searchParams.get('source') || 'iptv-org') as IPTVSource;
    const country = searchParams.get('country') || undefined;
    const category = searchParams.get('category') || undefined;
    const limit = parseInt(searchParams.get('limit') || '1000');
    const skipBroken = searchParams.get('skipBroken') !== 'false'; // Default to skip broken channels

    if (!isSelectableIPTVSource(source)) {
      return NextResponse.json({ error: 'Unsupported IPTV source' }, { status: 400 });
    }

    // Fetch channels from selected source(s)
    const playlist = await fetchChannels(source, country, category);
    const channelsWithStats = await attachChannelState(playlist.channels);

    // Optionally filter out broken channels
    let filteredChannels = channelsWithStats;
    if (skipBroken) {
      filteredChannels = channelsWithStats.filter(ch => {
        const score = ch.reliabilityScore || 100;
        return score >= RELIABILITY_THRESHOLD && !ch.isSoftDisabled;
      });
    }

    // Limit channels if requested
    const limitedChannels = filteredChannels.slice(0, limit);

    return NextResponse.json({
      ...playlist,
      channels: limitedChannels,
      sourceName: source === 'all' ? 'All Sources' : getLegacyAwareSourceName(source),
    });
  } catch (error) {
    console.error('Error fetching IPTV channels:', error);
    return NextResponse.json(
      { error: 'Failed to load IPTV channels', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
