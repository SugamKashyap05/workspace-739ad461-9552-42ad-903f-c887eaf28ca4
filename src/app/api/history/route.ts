import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { historySchema } from '@/lib/validations';
import { isKnownWritableChannel, recordView, recomputeFromRows } from '@/lib/channel-stats-service';
import { isActiveIPTVSource } from '@/lib/iptv-sources/source-policy';

// Get watch history for a user
export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.user.id;
    const limit = parseInt(searchParams.get('limit') || '20');



    const history = await db.watchHistory.findMany({
      where: { userId },
      orderBy: { watchedAt: 'desc' },
      take: limit,
    });

    return NextResponse.json(history);
  } catch (error) {
    console.error('Error fetching watch history:', error);
    return NextResponse.json(
      { error: 'Failed to fetch watch history' },
      { status: 500 }
    );
  }
}

// Add watch history entry
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.user.id;
    const json = await req.json();

    // Validate request body
    const validation = historySchema.safeParse(json);
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid request data', details: validation.error.format() },
        { status: 400 }
      );
    }

    const { channelId, channelName, channelUrl, channelLogo, channelCountry, channelSource, lastPosition } = validation.data;
    const known = await isKnownWritableChannel({
      channelId,
      channelName,
      channelUrl,
      channelSource,
    });

    if (!known) {
      return NextResponse.json(
        { error: 'Unknown channel. History is only accepted for configured sources.' },
        { status: 400 }
      );
    }

    const { history } = await recordView({
      userId,
      channelId,
      channelName,
      channelUrl,
      channelLogo,
      channelCountry,
      channelSource,
      lastPosition,
    });

    return NextResponse.json(history);
  } catch (error) {
    console.error('Error adding watch history:', error);
    return NextResponse.json(
      { error: 'Failed to add watch history' },
      { status: 500 }
    );
  }
}

// Clear watch history
export async function DELETE(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.user.id;

    const affected = await db.watchHistory.findMany({
      where: { userId },
      select: {
        channelId: true,
        channelName: true,
        channelSource: true,
      },
    });

    await db.watchHistory.deleteMany({
      where: { userId },
    });

    const uniqueKeys = new Map<string, { channelId: string; channelName: string; channelSource: string }>();
    affected.forEach((item) => {
      uniqueKeys.set(`${item.channelId}:${item.channelSource}`, item);
    });

    for (const item of uniqueKeys.values()) {
      if (isActiveIPTVSource(item.channelSource)) {
        await recomputeFromRows({
          channelId: item.channelId,
          channelName: item.channelName,
          channelSource: item.channelSource,
        });
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error clearing watch history:', error);
    return NextResponse.json(
      { error: 'Failed to clear watch history' },
      { status: 500 }
    );
  }
}



