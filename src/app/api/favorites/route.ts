import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { favoriteSchema } from '@/lib/validations';

// Get all favorites for a user
export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.user.id;



    const favorites = await db.favorite.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(favorites);
  } catch (error) {
    console.error('Error fetching favorites:', error);
    return NextResponse.json(
      { error: 'Failed to fetch favorites' },
      { status: 500 }
    );
  }
}

// Add a favorite
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.user.id;
    const json = await req.json();

    // Validate request body
    const validation = favoriteSchema.safeParse(json);
    if (!validation.success) {
      return NextResponse.json(
        { error: 'Invalid request data', details: validation.error.format() },
        { status: 400 }
      );
    }

    const { channelId, channelName, channelUrl, channelLogo, channelCountry, channelSource } = validation.data;

    const favorite = await db.favorite.upsert({
      where: {
        userId_channelId_channelSource: {
          userId,
          channelId,
          channelSource: channelSource || 'iptv-org',
        },
      },
      update: {
        channelName,
        channelUrl,
        channelLogo,
        channelCountry,
      },
      create: {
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
        favoriteCount: { increment: 1 },
      },
      create: {
        channelId,
        channelName,
        channelSource: channelSource || 'iptv-org',
        favoriteCount: 1,
      },
    });

    return NextResponse.json(favorite);
  } catch (error) {
    console.error('Error adding favorite:', error);
    return NextResponse.json(
      { error: 'Failed to add favorite' },
      { status: 500 }
    );
  }
}

// Remove a favorite
export async function DELETE(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.user.id;
    const channelId = searchParams.get('channelId');

    if (!channelId) {
      return NextResponse.json(
        { error: 'Channel ID required' },
        { status: 400 }
      );
    }

    await db.favorite.deleteMany({
      where: {
        userId,
        channelId,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error removing favorite:', error);
    return NextResponse.json(
      { error: 'Failed to remove favorite' },
      { status: 500 }
    );
  }
}



