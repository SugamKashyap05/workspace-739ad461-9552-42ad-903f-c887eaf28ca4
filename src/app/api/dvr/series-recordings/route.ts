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

    const seriesRecordings = await db.seriesRecording.findMany({
      where: { userId: session.user.id },
      include: {
        show: {
          select: {
            id: true,
            name: true,
            genre: true,
            logo: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const seriesWithStats = await Promise.all(
      seriesRecordings.map(async (series) => {
        const relatedPrograms = await db.epgProgram.findMany({
          where: {
            showId: series.showId,
            channelId: series.channelId,
          },
          select: { id: true },
        });

        const programIds = relatedPrograms.map((p) => p.id);

        const scheduleStats = programIds.length > 0
          ? await db.recordingSchedule.groupBy({
              by: ['status'],
              where: {
                userId: session.user!.id,
                programId: { in: programIds },
              },
              _count: { status: true },
            })
          : [];

        const upcomingCount = scheduleStats.find((s) => s.status === 'pending')?._count.status || 0;
        const activeCount = scheduleStats.find((s) => s.status === 'active')?._count.status || 0;
        const completedCount = scheduleStats.find((s) => s.status === 'completed')?._count.status || 0;

        return {
          id: series.id,
          showId: series.showId,
          channelId: series.channelId,
          status: series.status,
          maxEpisodes: series.maxEpisodes,
          quality: series.quality,
          createdAt: series.createdAt,
          show: series.show,
          upcomingCount,
          activeCount,
          completedCount,
        };
      }),
    );

    return NextResponse.json({ seriesRecordings: seriesWithStats });
  } catch (error) {
    console.error('Error fetching series recordings:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
