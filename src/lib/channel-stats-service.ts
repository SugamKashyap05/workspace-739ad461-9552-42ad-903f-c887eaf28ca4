import { ChannelStats, Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { calculateReliabilityScore } from '@/lib/reliability';
import { fetchChannels } from '@/lib/iptv-sources';
import { ActiveIPTVSource } from '@/lib/iptv-sources/source-policy';

type Tx = Prisma.TransactionClient;

export type ReporterType = 'USER_MANUAL' | 'SYSTEM_AUTO';
export type IssueType = 'broken' | 'low_quality' | 'wrong_content' | 'other';

export interface ChannelKey {
  channelId: string;
  channelSource: ActiveIPTVSource;
}

export interface ChannelEventInput extends ChannelKey {
  channelName: string;
  channelUrl?: string;
  channelLogo?: string | null;
  channelCountry?: string | null;
  lastPosition?: number | null;
}

export interface UserChannelEventInput extends ChannelEventInput {
  userId: string;
}

export interface BrokenReportInput extends ChannelEventInput {
  reporterType: ReporterType;
  userId?: string | null;
  issueType: IssueType;
  description?: string;
}

export async function isKnownWritableChannel(input: ChannelEventInput): Promise<boolean> {
  const existing = await Promise.all([
    db.channelStats.findUnique({
      where: {
        channelId_channelSource: {
          channelId: input.channelId,
          channelSource: input.channelSource,
        },
      },
      select: { id: true },
    }),
    db.favorite.findFirst({
      where: { channelId: input.channelId, channelSource: input.channelSource },
      select: { id: true },
    }),
    db.watchHistory.findFirst({
      where: { channelId: input.channelId, channelSource: input.channelSource },
      select: { id: true },
    }),
    db.channelFeedback.findFirst({
      where: { channelId: input.channelId, channelSource: input.channelSource },
      select: { id: true },
    }),
  ]);

  if (existing.some(Boolean)) {
    return true;
  }

  try {
    const playlist = await fetchChannels(input.channelSource);
    return playlist.channels.some((channel) => {
      if (channel.id !== input.channelId) {
        return false;
      }

      return !input.channelUrl || channel.url === input.channelUrl;
    });
  } catch (error) {
    console.warn('Known-channel validation failed:', error);
    return false;
  }
}

export async function recordView(input: UserChannelEventInput) {
  return db.$transaction(async (tx) => {
    const history = await tx.watchHistory.create({
      data: {
        userId: input.userId,
        channelId: input.channelId,
        channelName: input.channelName,
        channelUrl: input.channelUrl || '',
        channelLogo: input.channelLogo,
        channelCountry: input.channelCountry,
        channelSource: input.channelSource,
        lastPosition: input.lastPosition ?? null,
      },
    });

    const stats = await recomputeFromRows(input, tx);
    return { history, stats };
  });
}

export async function recordFavoriteChange(
  input: UserChannelEventInput & { action: 'add' | 'remove' }
) {
  return db.$transaction(async (tx) => {
    let favorite: Prisma.FavoriteGetPayload<Record<string, never>> | null = null;

    if (input.action === 'add') {
      favorite = await tx.favorite.upsert({
        where: {
          userId_channelId_channelSource: {
            userId: input.userId,
            channelId: input.channelId,
            channelSource: input.channelSource,
          },
        },
        update: {
          channelName: input.channelName,
          channelUrl: input.channelUrl || '',
          channelLogo: input.channelLogo,
          channelCountry: input.channelCountry,
        },
        create: {
          userId: input.userId,
          channelId: input.channelId,
          channelName: input.channelName,
          channelUrl: input.channelUrl || '',
          channelLogo: input.channelLogo,
          channelCountry: input.channelCountry,
          channelSource: input.channelSource,
        },
      });
    } else {
      await tx.favorite.deleteMany({
        where: {
          userId: input.userId,
          channelId: input.channelId,
          channelSource: input.channelSource,
        },
      });
    }

    const stats = await recomputeFromRows(input, tx);
    return { favorite, stats };
  });
}

export async function recordBrokenReport(input: BrokenReportInput) {
  return db.$transaction(async (tx) => {
    const feedback = await tx.channelFeedback.create({
      data: {
        userId: input.userId || null,
        reporterType: input.reporterType,
        channelId: input.channelId,
        channelName: input.channelName,
        channelUrl: input.channelUrl || '',
        channelSource: input.channelSource,
        issueType: input.issueType,
        description: input.description,
      },
    });

    const stats = await recomputeFromRows(input, tx);
    return { feedback, stats };
  });
}

export async function recomputeFromRows(input: ChannelEventInput, tx: Tx = db): Promise<ChannelStats> {
  // This cache is write-through and recomputed from source rows. Under SQLite/local scale the
  // read-committed race window is acceptable; production can tighten this with stronger locking
  // or a periodic reconciliation job if mutation throughput grows.
  const key = {
    channelId: input.channelId,
    channelSource: input.channelSource,
  };

  const [viewCount, favoriteCount, brokenCount, lastWatched, lastBrokenReport] = await Promise.all([
    tx.watchHistory.count({ where: key }),
    tx.favorite.count({ where: key }),
    tx.channelFeedback.count({ where: { ...key, issueType: 'broken' } }),
    tx.watchHistory.findFirst({
      where: key,
      orderBy: { watchedAt: 'desc' },
      select: { watchedAt: true },
    }),
    tx.channelFeedback.findFirst({
      where: { ...key, issueType: 'broken' },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    }),
  ]);

  return tx.channelStats.upsert({
    where: {
      channelId_channelSource: key,
    },
    update: {
      channelName: input.channelName,
      viewCount,
      favoriteCount,
      brokenCount,
      lastWatched: lastWatched?.watchedAt ?? null,
      lastBrokenReport: lastBrokenReport?.createdAt ?? null,
      reliabilityScore: calculateReliabilityScore(viewCount, brokenCount, favoriteCount),
    },
    create: {
      channelId: input.channelId,
      channelName: input.channelName,
      channelSource: input.channelSource,
      viewCount,
      favoriteCount,
      brokenCount,
      lastWatched: lastWatched?.watchedAt ?? null,
      lastBrokenReport: lastBrokenReport?.createdAt ?? null,
      reliabilityScore: calculateReliabilityScore(viewCount, brokenCount, favoriteCount),
    },
  });
}
