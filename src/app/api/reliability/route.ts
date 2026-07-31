import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { RELIABILITY_THRESHOLD } from '@/lib/reliability';
import { isKnownWritableChannel, recordBrokenReport } from '@/lib/channel-stats-service';
import { getClientIp, checkReliabilityRateLimit } from '@/lib/rate-limit';
import { reliabilityReportSchema } from '@/lib/validations';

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
      isReliable: stats.reliabilityScore >= RELIABILITY_THRESHOLD,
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
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const validation = reliabilityReportSchema.safeParse(await req.json());

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid request data', details: validation.error.format() },
        { status: 400 }
      );
    }

    const { channelId, channelName, channelUrl, channelSource, issue } = validation.data;
    const rateLimit = checkReliabilityRateLimit(getClientIp(req), channelId, channelSource);

    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many reliability reports. Please try again later.' },
        {
          status: 429,
          headers: { 'Retry-After': String(rateLimit.retryAfter) },
        }
      );
    }

    const known = await isKnownWritableChannel({
      channelId,
      channelName,
      channelUrl,
      channelSource,
    });

    if (!known) {
      return NextResponse.json(
        { error: 'Unknown channel. Reliability reports are only accepted for configured sources.' },
        { status: 400 }
      );
    }

    const { stats } = await recordBrokenReport({
        channelId,
        channelName,
        channelUrl,
        channelSource,
      issueType: issue,
      reporterType: 'USER_MANUAL',
      userId: session.user.id,
      description: 'Report from authenticated user',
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

