import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { createSeriesSchedules } from '@/lib/recording-service';

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      channelId,
      channelUrl,
      programId,
      title,
      start,
      end,
      concurrencyPolicy,
      recordSeries,
      showId,
    } = body;

    if (!channelId || !channelUrl || !title || (!start && !recordSeries) || (!end && !recordSeries)) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Validate programId if provided — must exist in EpgProgram
    let resolvedProgramId = programId || null;
    if (programId) {
      const programExists = await db.epgProgram.findUnique({
        where: { id: programId },
        select: { id: true },
      });
      if (!programExists) {
        resolvedProgramId = null;
      }
    }

    // Apply padding: start 2 mins early, end 5 mins late
    const startDate = new Date(start);
    startDate.setMinutes(startDate.getMinutes() - 2);

    const endDate = new Date(end);
    endDate.setMinutes(endDate.getMinutes() + 5);

    if (recordSeries && showId) {
      const { seriesRecording, schedules } = await createSeriesSchedules(
        session.user.id,
        channelId,
        channelUrl,
        showId,
        body.maxEpisodes ?? 0,
        concurrencyPolicy || 'prioritize_recording',
      );

      return NextResponse.json({
        success: true,
        seriesRecording,
        schedules,
        message: `Series recording set up for ${schedules.length} upcoming episodes.`,
      });
    }

    const schedule = await db.recordingSchedule.create({
      data: {
        userId: session.user.id,
        channelId,
        channelUrl,
        programId: resolvedProgramId,
        title,
        start: startDate,
        end: endDate,
        concurrencyPolicy: concurrencyPolicy || 'prioritize_recording',
      },
    });

    return NextResponse.json({ success: true, schedule });
  } catch (error) {
    console.error('Error creating recording schedule:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const schedules = await db.recordingSchedule.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: 'desc' },
      include: { recordedMedia: true },
    });

    // Serialize BigInt fields (like fileSize) to numbers for JSON compatibility
    const serializedSchedules = schedules.map(schedule => ({
      ...schedule,
      recordedMedia: schedule.recordedMedia.map(media => ({
        ...media,
        fileSize: media.fileSize ? Number(media.fileSize) : null,
      })),
    }));

    return NextResponse.json({ schedules: serializedSchedules });
  } catch (error) {
    console.error('Error fetching recording schedules:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
