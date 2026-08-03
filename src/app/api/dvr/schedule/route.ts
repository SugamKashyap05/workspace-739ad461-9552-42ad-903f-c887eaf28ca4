import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';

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

    if (!channelId || !channelUrl || !title || !start || !end) {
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
      // Create a SeriesRecording record
      const seriesRecording = await db.seriesRecording.create({
        data: {
          userId: session.user.id,
          showId,
          channelId,
          status: 'active',
          maxEpisodes: body.maxEpisodes ?? 0,
          quality: body.quality ?? 'auto',
        },
      });

      // Create individual RecordingSchedule records for future episodes
      const now = new Date();
      const futureEpisodes = await db.epgProgram.findMany({
        where: {
          channelId,
          start: { gte: now },
        },
        orderBy: { start: 'asc' },
      });

      const schedules = await Promise.all(
        futureEpisodes.map((ep) =>
          db.recordingSchedule.create({
            data: {
              userId: session.user.id,
              channelId,
              channelUrl,
              programId: ep.id,
              title: ep.title,
              start: new Date(ep.start.getTime() - 2 * 60 * 1000),
              end: new Date(ep.end.getTime() + 5 * 60 * 1000),
              concurrencyPolicy: concurrencyPolicy || 'prioritize_recording',
            },
          })
        )
      );

      return NextResponse.json({
        success: true,
        seriesRecording,
        schedules,
        message: `Series recording set up for ${futureEpisodes.length} upcoming episodes.`,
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

    return NextResponse.json({ schedules });
  } catch (error) {
    console.error('Error fetching recording schedules:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
