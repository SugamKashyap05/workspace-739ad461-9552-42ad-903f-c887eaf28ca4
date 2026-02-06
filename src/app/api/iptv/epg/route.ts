import { NextRequest, NextResponse } from 'next/server';
import { fetchEPG, getCurrentProgram } from '@/lib/epg';

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams;
    const country = searchParams.get('country');

    if (!country) {
        return NextResponse.json({ error: 'Country required' }, { status: 400 });
    }

    try {
        const epgData = await fetchEPG(country);

        // Transform full EPG (24h) into just "Now Playing" for all channels in that EPG
        const currentPrograms: Record<string, any> = {};

        Object.keys(epgData).forEach(channelId => {
            const current = getCurrentProgram(epgData, channelId);
            if (current) {
                currentPrograms[channelId] = current;
            }
        });

        return NextResponse.json(currentPrograms);
    } catch (error) {
        console.error('EPG API Error:', error);
        return NextResponse.json({ error: 'Failed to fetch EPG' }, { status: 500 });
    }
}
