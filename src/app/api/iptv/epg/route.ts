import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { fetchChannels } from '@/lib/iptv-sources';
import type { IPTVSource } from '@/lib/iptv-sources/types';
import { mapPlaylistChannelsToEpgIds } from '@/lib/epg/channel-matching';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const country = searchParams.get('country');
  const full = searchParams.get('full') === 'true';
  const requestedSource = searchParams.get('source');
  const sourceValues: IPTVSource[] = ['iptv-org', 'free-tv', 'legal-plus', 'all'];
  const source: IPTVSource = sourceValues.includes(requestedSource as IPTVSource)
    ? (requestedSource as IPTVSource)
    : 'iptv-org';
  const rangeStartParam = searchParams.get('from');
  const rangeEndParam = searchParams.get('to');

  if (!country) {
    return NextResponse.json({ error: 'Country required' }, { status: 400 });
  }

  try {
    // Use the same source as the channel list so tvgId mappings remain stable.
    const playlist = await fetchChannels(source, country);
    const playlistKeys = playlist.channels
      .map((channel) => channel.tvgId || channel.id)
      .filter((id): id is string => !!id);

    if (playlistKeys.length === 0) {
      return NextResponse.json({});
    }

    const epgChannels = await db.epgChannel.findMany({
      where: { provider: 'xmltv' },
      select: { externalId: true, displayName: true, normalizedName: true },
    });
    const playlistToEpg = mapPlaylistChannelsToEpgIds(playlist.channels, epgChannels);
    const directIds = playlistKeys.filter((key) => epgChannels.some((channel) => channel.externalId === key));
    const epgIds = [...new Set([
      ...directIds,
      ...Array.from(playlistToEpg.values()).flat(),
    ])];

    if (epgIds.length === 0) {
      return NextResponse.json({});
    }

    const now = new Date();

    if (full) {
      // Return programs overlapping the requested local-day range. If no range is
      // supplied, retain the default behavior of returning current and future data.
      const rangeStart = rangeStartParam ? new Date(rangeStartParam) : now;
      const rangeEnd = rangeEndParam ? new Date(rangeEndParam) : new Date(now.getTime() + 24 * 60 * 60 * 1000);
      if (Number.isNaN(rangeStart.getTime()) || Number.isNaN(rangeEnd.getTime()) || rangeStart >= rangeEnd) {
        return NextResponse.json({ error: 'Invalid EPG date range' }, { status: 400 });
      }

      const programs = await db.epgProgram.findMany({
        where: {
          channelId: { in: epgIds },
          start: { lt: rangeEnd },
          end: { gt: rangeStart },
        },
        orderBy: { start: 'asc' },
      });

      // Group by the playlist key expected by the frontend, not the XMLTV ID.
      const programsByEpgId = new Map<string, any[]>();
      programs.forEach((program) => {
        const existing = programsByEpgId.get(program.channelId) || [];
        existing.push(program);
        programsByEpgId.set(program.channelId, existing);
      });

      const epgMap: Record<string, any[]> = {};
      for (const playlistKey of playlistKeys) {
        const matchedEpgIds = playlistToEpg.get(playlistKey) || [playlistKey];
        const matchingPrograms = matchedEpgIds.flatMap((epgId) => programsByEpgId.get(epgId) || []);
        if (matchingPrograms.length > 0) {
          epgMap[playlistKey] = matchingPrograms.sort(
            (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
          );
        }
      }
      return NextResponse.json(epgMap);
    }

    // Return only "Now Playing" for these channels
    const currentPrograms = await db.epgProgram.findMany({
      where: {
        channelId: { in: epgIds },
        start: { lte: now },
        end: { gt: now },
      },
    });

    const currentByEpgId = new Map(currentPrograms.map((program) => [program.channelId, program]));
    const resultMap: Record<string, any> = {};
    for (const playlistKey of playlistKeys) {
      const matchedEpgIds = playlistToEpg.get(playlistKey) || [playlistKey];
      const matchingProgram = matchedEpgIds
        .map((epgId) => currentByEpgId.get(epgId))
        .find(Boolean);
      if (matchingProgram) resultMap[playlistKey] = matchingProgram;
    }

    return NextResponse.json(resultMap);
  } catch (error) {
    console.error('EPG API Error:', error);
    return NextResponse.json({ error: 'Failed to fetch EPG from database' }, { status: 500 });
  }
}
