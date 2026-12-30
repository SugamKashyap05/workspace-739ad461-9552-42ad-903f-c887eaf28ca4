import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { ensureSeriesSchedulesForSeries, updateSeriesRecordingStatus } from '@/lib/series-recording';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json();
    const { status, maxEpisodes } = body;

    if (!status || !['active', 'paused', 'cancelled', 'completed'].includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const series = await db.seriesRecording.findUnique({
      where: { id },
    });

    if (!series) {
      return NextResponse.json({ error: 'Series recording not found' }, { status: 404 });
    }

    if (series.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const updateData: Record<string, unknown> = { status };
    if (typeof maxEpisodes === 'number' && maxEpisodes >= 0) {
      updateData.maxEpisodes = maxEpisodes;
    }

    const updated = await updateSeriesRecordingStatus(id, session.user.id, status as 'active' | 'paused' | 'completed' | 'cancelled');

    if (status === 'active') {
      await ensureSeriesSchedulesForSeries(id);
    }

    return NextResponse.json({ success: true, seriesRecording: updated });
  } catch (error) {
    console.error('Error updating series recording:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    const series = await db.seriesRecording.findUnique({
      where: { id },
    });

    if (!series) {
      return NextResponse.json({ error: 'Series recording not found' }, { status: 404 });
    }

    if (series.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const relatedPrograms = await db.epgProgram.findMany({
      where: {
        showId: series.showId,
        channelId: series.channelId,
      },
      select: { id: true },
    });

    const programIds = relatedPrograms.map((p) => p.id);

    if (programIds.length > 0) {
      await db.recordingSchedule.updateMany({
        where: {
          userId: session.user.id,
          programId: { in: programIds },
          status: { in: ['pending', 'active'] },
        },
        data: { status: 'cancelled' },
      });
    }

    await db.seriesRecording.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: 'Series recording cancelled' });
  } catch (error) {
    console.error('Error deleting series recording:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
