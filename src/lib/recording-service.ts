import { db } from '@/lib/db';

/**
 * Creates a SeriesRecording record and per-episode RecordingSchedule records
 * for upcoming EPG episodes on the given channel/show.
 *
 * Skips episodes that already have a RecordingSchedule for this user.
 * Returns the created SeriesRecording and the array of newly created RecordingSchedule records.
 */
export async function createSeriesSchedules(
  userId: string,
  channelId: string,
  channelUrl: string,
  showId: string,
  maxEpisodes: number,
  concurrencyPolicy: string,
) {
  // Create or find the SeriesRecording record (idempotent via upsert)
  const seriesRecording = await db.seriesRecording.upsert({
    where: { userId_showId: { userId, showId } },
    create: {
      userId,
      showId,
      channelId,
      status: 'active',
      maxEpisodes,
      quality: 'auto',
    },
    update: {},
  });

  // Find future EPG episodes for this channel
  const now = new Date();
  const futureEpisodes = await db.epgProgram.findMany({
    where: {
      channelId,
      showId,
      start: { gte: now },
    },
    orderBy: { start: 'asc' },
    take: maxEpisodes > 0 ? maxEpisodes : 20,
  });

  // Create per-episode RecordingSchedule records with padding,
  // skipping any that already exist for this user + program.
  // Using Promise.all for batch creation, filtering out nulls (pre-existing).
  const created = await Promise.all(
    futureEpisodes.map(async (ep) => {
      const existing = await db.recordingSchedule.findFirst({
        where: {
          userId,
          programId: ep.id,
        },
      });
      if (existing) return null;

      return db.recordingSchedule.create({
        data: {
          userId,
          channelId,
          channelUrl,
          programId: ep.id,
          title: ep.title,
          start: new Date(ep.start.getTime() - 2 * 60 * 1000),
          end: new Date(ep.end.getTime() + 5 * 60 * 1000),
          concurrencyPolicy,
        },
      });
    }),
  );

  const schedules = created.filter(
    (s): s is NonNullable<(typeof created)[number]> => s !== null,
  );

  return { seriesRecording, schedules };
}
