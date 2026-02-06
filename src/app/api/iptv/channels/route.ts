import { NextRequest, NextResponse } from 'next/server';
import { fetchChannels, getSourceName } from '@/lib/iptv-sources';
import { IPTVSource } from '@/lib/iptv-sources/types';

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const source = (searchParams.get('source') || 'iptv-org') as IPTVSource;
    const country = searchParams.get('country') || undefined;
    const category = searchParams.get('category') || undefined;
    const limit = parseInt(searchParams.get('limit') || '1000');
    const skipBroken = searchParams.get('skipBroken') !== 'false'; // Default to skip broken channels

    // Fetch channels from selected source(s)
    const playlist = await fetchChannels(source, country, category);

    // Optionally filter out broken channels
    let filteredChannels = playlist.channels;
    if (skipBroken) {
      filteredChannels = playlist.channels.filter(ch => {
        const score = ch.reliabilityScore || 100;
        return score > 50; // Only show channels with > 50% reliability
      });
    }

    // Limit channels if requested
    const limitedChannels = filteredChannels.slice(0, limit);

    return NextResponse.json({
      ...playlist,
      channels: limitedChannels,
      sourceName: source === 'all' ? 'All Sources' : getSourceName(source),
    });
  } catch (error) {
    console.error('Error fetching IPTV channels:', error);
    return NextResponse.json(
      { error: 'Failed to load IPTV channels', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
