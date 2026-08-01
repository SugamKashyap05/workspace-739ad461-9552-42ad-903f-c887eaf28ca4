import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const watchlist = await db.watchlistItem.findMany({
      where: { userId: session.user.id },
      orderBy: { addedAt: 'desc' },
    });

    return NextResponse.json(watchlist);
  } catch (error) {
    console.error('Error fetching watchlist:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { channelId, channelName, channelUrl } = body;

    if (!channelId || !channelName) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Use upsert to avoid duplicates
    const item = await db.watchlistItem.upsert({
      where: {
        userId_channelId: {
          userId: session.user.id,
          channelId,
        },
      },
      update: {},
      create: {
        userId: session.user.id,
        channelId,
        channelName,
        channelUrl: channelUrl || '',
      },
    });

    return NextResponse.json({ success: true, item });
  } catch (error) {
    console.error('Error adding to watchlist:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
