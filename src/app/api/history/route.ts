import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { historySchema } from '@/lib/validations';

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

    const { channelId, channelName, channelUrl, channelLogo, channelCountry, channelSource } = validation.data;

    // Add to history (allowing duplicates for history log, or unique per channel if preferred)
    // Here we allow duplicates but we could also use upsert if we only want one entry per channel in recent history
    const history = await db.watchHistory.create({
      data: {
        userId,
        channelId,
        channelName,
        channelUrl,
        channelLogo,
        channelCountry,
        channelSource: channelSource || 'iptv-org',
      },
    });

    // Update channel stats
    await db.channelStats.upsert({
      where: {
        channelId_channelSource: {
          channelId,
          channelSource: channelSource || 'iptv-org',
        },
      },
      update: {
        viewCount: { increment: 1 },
        lastWatched: new Date(),
      },
      create: {
        channelId,
        channelName,
        channelSource: channelSource || 'iptv-org',
        viewCount: 1,
        lastWatched: new Date(),
      },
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

    await db.watchHistory.deleteMany({
      where: { userId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error clearing watch history:', error);
    return NextResponse.json(
      { error: 'Failed to clear watch history' },
      { status: 500 }
    );
  }
}



