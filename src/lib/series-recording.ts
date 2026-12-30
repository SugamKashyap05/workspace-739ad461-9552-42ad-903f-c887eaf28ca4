import { db } from '@/lib/db';
import { createSeriesSchedules } from '@/lib/recording-service';

/**
 * Resolves the channel URL for a given channelId by:
 * 1. Looking for an existing RecordingSchedule with the same channelId and non-empty channelUrl
 * 2. Falling back to ChannelAlternative where channelId matches
 * Returns the resolved URL or an empty string if not found.
 */
async function resolveChannelUrl(channelId: string): Promise<string> {
  const existingSchedule = await db.recordingSchedule.findFirst({
    where: {
      channelId,
      channelUrl: { not: '' },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (existingSchedule?.channelUrl) {
    return existingSchedule.channelUrl;
  }

  const alternative = await db.channelAlternative.findFirst({
    where: { channelId },
  });

  if (alternative?.channelUrl) {
    return alternative.channelUrl;
  }

  return '';
}

/**
 * Finds upcoming episodes for all active series recordings
 * and ensures RecordingSchedule records exist for each.
 * Called periodically by the recorder worker.
 */
export async function ensureSeriesSchedules(): Promise<number> {
  const activeSeries = await db.seriesRecording.findMany({
    where: { status: 'active' },
  });

  let createdCount = 0;

  for (const series of activeSeries) {
    const channelUrl = await resolveChannelUrl(series.channelId);

    const { schedules } = await createSeriesSchedules(
      series.userId,
      series.channelId,
      channelUrl,
      series.showId,
      series.maxEpisodes,
      'prioritize_recording',
    );

    createdCount += schedules.length;
  }

  return createdCount;
}

/**
 * Finds upcoming episodes for a specific active series recording
 * and ensures RecordingSchedule records exist for each.
 */
export async function ensureSeriesSchedulesForSeries(seriesId: string): Promise<number> {
  const series = await db.seriesRecording.findUnique({
    where: { id: seriesId },
  });

  if (!series || series.status !== 'active') {
    return 0;
  }

  const channelUrl = await resolveChannelUrl(series.channelId);

  const { schedules } = await createSeriesSchedules(
    series.userId,
    series.channelId,
    channelUrl,
    series.showId,
    series.maxEpisodes,
    'prioritize_recording',
  );

  return schedules.length;
}

/**
 * Pauses or cancels a series recording.
 */
export async function updateSeriesRecordingStatus(
  seriesRecordingId: string,
  userId: string,
  status: 'active' | 'paused' | 'completed' | 'cancelled',
) {
  const series = await db.seriesRecording.findUnique({
    where: { id: seriesRecordingId },
  });

  if (!series) {
    throw new Error('Series recording not found');
  }

  if (series.userId !== userId) {
    throw new Error('Forbidden');
  }

  return db.seriesRecording.update({
    where: { id: seriesRecordingId },
    data: { status },
  });
}
