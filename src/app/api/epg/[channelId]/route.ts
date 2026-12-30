import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { mapPlaylistChannelsToEpgIds } from '@/lib/epg/channel-matching';
import { fetchChannels } from '@/lib/iptv-sources';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ channelId: string }> },
) {
  try {
    const resolvedParams = await params;
    const channelId = resolvedParams.channelId;

    if (!channelId) {
      return new NextResponse('Channel ID is required', { status: 400 });
    }

    const url = new URL(request.url);
    const sourceParam = url.searchParams.get('source') || 'iptv-org';
    const country = url.searchParams.get('country') || 'us';
    const source = ['iptv-org', 'free-tv', 'legal-plus', 'all'].includes(sourceParam)
      ? sourceParam as 'iptv-org' | 'free-tv' | 'legal-plus' | 'all'
      : 'iptv-org';

    const playlist = await fetchChannels(source, country);
    const playlistChannel = playlist.channels.find(
      (channel) => channel.id === channelId || channel.tvgId === channelId,
    );
    const epgChannels = await db.epgChannel.findMany({
      where: { provider: 'xmltv' },
      select: { externalId: true, displayName: true, normalizedName: true },
    });
    const mapping = playlistChannel
      ? mapPlaylistChannelsToEpgIds([playlistChannel], epgChannels)
      : new Map<string, string[]>();
    const playlistKey = playlistChannel?.tvgId || playlistChannel?.id || channelId;
    const epgIds = mapping.get(playlistKey) || [channelId];
    const now = new Date();

    const programs = await db.epgProgram.findMany({
      where: {
        channelId: { in: epgIds },
        end: { gt: now },
      },
      orderBy: { start: 'asc' },
      take: 20,
    });

    return NextResponse.json(programs);
  } catch (error) {
    console.error('Error fetching EPG:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
