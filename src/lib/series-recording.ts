import { db } from '@/lib/db';

/**
 * Finds upcoming episodes for all active series recordings
 * and ensures RecordingSchedule records exist for each.
 * Called periodically by the recorder worker.
 */
export async function ensureSeriesSchedules(): Promise<number> {
  const now = new Date();
  const activeSeries = await db.seriesRecording.findMany({
    where: { status: 'active' },
    include: { show: { include: { episodes: true } } },
  });

  let createdCount = 0;

  for (const series of activeSeries) {
    // Find episodes that start in the future (with 5 min buffer)
    const futureEpisodes = await db.epgProgram.findMany({
      where: {
        channelId: series.showId,
        start: { gt: now },
      },
      orderBy: { start: 'asc' },
      take: series.maxEpisodes > 0 ? series.maxEpisodes : undefined,
    });

    for (const episode of futureEpisodes) {
      // Check if a schedule already exists for this episode
      const existing = await db.recordingSchedule.findFirst({
        where: {
          userId: series.userId,
          programId: episode.id,
        },
      });

      if (!existing) {
        await db.recordingSchedule.create({
          data: {
            userId: series.userId,
            channelId: episode.channelId,
            channelUrl: '', // Will be filled by the worker from channel lookup
            programId: episode.id,
            title: episode.title,
            start: new Date(episode.start.getTime() - 2 * 60 * 1000),
            end: new Date(episode.end.getTime() + 5 * 60 * 1000),
            concurrencyPolicy: 'prioritize_recording',
          },
        });
        createdCount++;
      }
    }
  }

  return createdCount;
}

/**
 * Pauses or cancels a series recording.
 */
export async function updateSeriesRecordingStatus(
  seriesRecordingId: string,
  userId: string,
  status: 'active' | 'paused' | 'completed' | 'cancelled',
) {
  return db.seriesRecording.update({
    where: { id: seriesRecordingId },
    data: { status },
  });
}
