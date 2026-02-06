import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// Get reliability data for a channel
export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const channelId = searchParams.get('channelId');
    const source = searchParams.get('source') || 'iptv-org';

    if (!channelId) {
      return NextResponse.json({ error: 'Channel ID required' }, { status: 400 });
    }

    const stats = await db.channelStats.findUnique({
      where: {
        channelId_channelSource: {
          channelId,
          channelSource: source,
        },
      },
    });

    if (!stats) {
      return NextResponse.json({
        channelId,
        source,
        reliabilityScore: 100,
        brokenCount: 0,
        lastBrokenReport: null,
        recentReports: [],
        isReliable: true,
      });
    }

    return NextResponse.json({
      channelId,
      source,
      reliabilityScore: stats.reliabilityScore,
      brokenCount: stats.brokenCount,
      lastBrokenReport: stats.lastBrokenReport,
      recentReports: [], // In the future, this could fetch from ChannelFeedback table
      isReliable: stats.reliabilityScore > 60,
    });
  } catch (error) {
    console.error('Error fetching reliability:', error);
    return NextResponse.json(
      { error: 'Failed to fetch reliability data' },
      { status: 500 }
    );
  }
}

// Update channel reliability (called from frontend on playback issues)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { channelId, channelName, channelUrl, channelSource, issue } = body;

    if (!channelId || !channelName || !channelUrl || !channelSource) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Logic for updating stats based on issue
    const stats = await db.channelStats.upsert({
      where: {
        channelId_channelSource: {
          channelId,
          channelSource,
        },
      },
      update: {
        brokenCount: issue === 'broken' ? { increment: 1 } : undefined,
        lastBrokenReport: issue === 'broken' ? new Date() : undefined,
        // Reliability score update logic could be more complex, but for now we'll just track counts
      },
      create: {
        channelId,
        channelName,
        channelSource,
        brokenCount: issue === 'broken' ? 1 : 0,
        lastBrokenReport: issue === 'broken' ? new Date() : null,
        reliabilityScore: issue === 'broken' ? 80 : 100,
      },
    });

    // Optionally create a formal feedback entry
    await db.channelFeedback.create({
      data: {
        userId: 'demo-user', // Current implementation uses dummy user
        channelId,
        channelName,
        channelUrl,
        channelSource,
        issueType: issue,
        description: 'Automatic report from player',
      }
    });

    return NextResponse.json({ success: true, stats });
  } catch (error) {
    console.error('Error updating reliability:', error);
    return NextResponse.json(
      { error: 'Failed to update reliability' },
      { status: 500 }
    );
  }
}

