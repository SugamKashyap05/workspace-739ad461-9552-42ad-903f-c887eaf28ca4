import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';
import { db } from '@/lib/db';
import { getStorageStats } from '@/lib/recorder/worker';

/**
 * Returns which schedules are currently recording.
 *
 * IMPORTANT: this reads from the database (schedule status = 'active'), not from
 * the recorder worker's in-memory Maps. The worker runs in the server.ts parent
 * process while this API route runs in the spawned Next.js child process, so the
 * process-local Maps are always empty here. The DB status is the shared source of
 * truth across both processes and is set to 'active' by the worker for the entire
 * download+remux duration, so the polling badge stays accurate.
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session || !session.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const activeSchedules = await db.recordingSchedule.findMany({
    where: { status: 'active' },
    select: { id: true, channelId: true },
  });

  const recordingScheduleIds = activeSchedules.map((s) => s.id);
  const recordingChannelIds = [...new Set(activeSchedules.map((s) => s.channelId))];

  const storageStats = await getStorageStats();

  return NextResponse.json({
    recordingChannelIds,
    recordingScheduleIds,
    storageStats,
  });
}
