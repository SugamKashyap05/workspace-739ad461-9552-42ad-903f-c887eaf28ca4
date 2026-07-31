import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ channelId: string }> }
) {
  try {
    const resolvedParams = await params;
    const channelId = resolvedParams.channelId;

    if (!channelId) {
      return new NextResponse('Channel ID is required', { status: 400 });
    }

    const now = new Date();

    const programs = await db.epgProgram.findMany({
      where: {
        channelId: channelId,
        end: { gt: now }
      },
      orderBy: {
        start: 'asc'
      },
      take: 20
    });

    return NextResponse.json(programs);
  } catch (error) {
    console.error('Error fetching EPG:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}
