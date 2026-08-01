import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import fs from 'fs';
import path from 'path';
import { cancelRecording } from '@/lib/recorder/worker';

const RECORDINGS_DIR = path.join(process.cwd(), 'data', 'recordings');

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    const schedule = await db.recordingSchedule.findUnique({
      where: { id },
    });

    if (!schedule) {
      return NextResponse.json({ error: 'Schedule not found' }, { status: 404 });
    }

    if (schedule.userId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Attempt to kill any active FFmpeg process for this schedule
    try {
      await cancelRecording(id);
    } catch (cancelErr) {
      console.error(`[API] Error cancelling recording for schedule ${id}:`, cancelErr);
      // Proceed with cancelling the schedule in DB even if cancelRecording fails
    }

    // Clean up any partial RecordedMedia files for cancelled schedule
    const recordingMedia = await db.recordedMedia.findMany({
      where: {
        scheduleId: id,
        status: 'recording',
      },
    });

    for (const media of recordingMedia) {
      try {
        if (media.filePath && fs.existsSync(media.filePath)) {
          fs.unlinkSync(media.filePath);
        }
      } catch (fileErr) {
        console.error(`[API] Error deleting partial file for media ${media.id}:`, fileErr);
      }

      await db.recordedMedia.update({
        where: { id: media.id },
        data: { status: 'failed', error: 'Recording cancelled by user' },
      });
    }

    // Update status to cancelled regardless of whether a process was found
    await db.recordingSchedule.update({
      where: { id },
      data: { status: 'cancelled' },
    });

    return NextResponse.json({ success: true, message: 'Schedule cancelled' });
  } catch (error) {
    console.error('Error cancelling schedule:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
