import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

// Get trending channels
export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const limit = parseInt(searchParams.get('limit') || '20');
    const timeWindow = searchParams.get('timeWindow') || '24h'; // '24h', '7d', '30d'

    // Calculate date based on time window
    const now = new Date();
    let startDate = new Date();

    switch (timeWindow) {
      case '24h':
        startDate.setHours(startDate.getHours() - 24);
        break;
      case '7d':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(startDate.getDate() - 30);
        break;
      default:
        startDate.setHours(startDate.getHours() - 24);
    }

    // Get trending channels based on view count and recency
    const trending = await db.channelStats.findMany({
      where: {
        updatedAt: {
          gte: startDate,
        },
      },
      orderBy: [
        { viewCount: 'desc' },
        { favoriteCount: 'desc' },
      ],
      take: limit,
    });

    return NextResponse.json(trending);
  } catch (error) {
    console.error('Error fetching trending channels:', error);
    return NextResponse.json(
      { error: 'Failed to fetch trending channels' },
      { status: 500 }
    );
  }
}
