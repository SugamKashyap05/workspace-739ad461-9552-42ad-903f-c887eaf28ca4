import { db } from './db';

export interface RecommendationItem {
  type: 'channel' | 'program';
  channelId?: string;
  title?: string;
  channelName?: string;
  channelUrl?: string;
  logo?: string;
  startTime?: string;
}

export async function getRecommendations(userId: string): Promise<RecommendationItem[]> {
  // 1. Fetch user's watch history and favorites in parallel
  const [watchHistory, favorites] = await Promise.all([
    db.watchHistory.findMany({
      where: { userId },
      orderBy: { watchedAt: 'desc' },
    }),
    db.favorite.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  // 2. Analyze watch history to find top categories (based on channel name prefixes/keywords)
  const categoryCounts = new Map<string, number>();
  const watchedChannelIds = new Set<string>();

  for (const entry of watchHistory) {
    watchedChannelIds.add(entry.channelId);
    const category = extractCategory(entry.channelName);
    if (category) {
      categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
    }
  }

  // 3. Sort categories by frequency and take top 3
  const topCategories = [...categoryCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([category]) => category);

  // 4. Get favorite channel IDs
  const favoriteChannelIds = new Set(favorites.map((f) => f.channelId));

  // 5. Gather recommendation items
  const recommendations = new Map<string, RecommendationItem>();

  // 5a. Trending channels from favorite categories
  if (topCategories.length > 0) {
    const categoryChannels = await db.channelStats.findMany({
      where: {
        reliabilityScore: { gte: 60 },
        OR: topCategories.map((cat) => ({
          channelName: { contains: cat, mode: 'insensitive' as const },
        })),
      },
      orderBy: { reliabilityScore: 'desc' },
      take: 10,
    });

    for (const ch of categoryChannels) {
      const key = `channel:${ch.channelId}`;
      if (!recommendations.has(key)) {
        recommendations.set(key, {
          type: 'channel',
          channelId: ch.channelId,
          channelName: ch.channelName,
          channelUrl: undefined,
          logo: undefined,
        });
      }
    }
  }

  // 5b. EPG programs from favorite channels (current day)
  if (favoriteChannelIds.size > 0) {
    const now = new Date();
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

    const favoritePrograms = await db.epgProgram.findMany({
      where: {
        channelId: { in: [...favoriteChannelIds] },
        start: { gte: dayStart },
        end: { lte: dayEnd },
      },
      orderBy: { start: 'asc' },
      take: 10,
    });

    for (const prog of favoritePrograms) {
      const key = `program:${prog.id}`;
      if (!recommendations.has(key)) {
        recommendations.set(key, {
          type: 'program',
          channelId: prog.channelId,
          title: prog.title,
          startTime: prog.start.toISOString(),
        });
      }
    }
  }

  // 6. If user has no history/favorites, fall back to trending channels from channelStats
  if (recommendations.size === 0) {
    const trending = await db.channelStats.findMany({
      where: {
        reliabilityScore: { gte: 60 },
      },
      orderBy: { viewCount: 'desc' },
      take: 10,
    });

    for (const ch of trending) {
      const key = `channel:${ch.channelId}`;
      if (!recommendations.has(key)) {
        recommendations.set(key, {
          type: 'channel',
          channelId: ch.channelId,
          channelName: ch.channelName,
          channelUrl: undefined,
          logo: undefined,
        });
      }
    }
  }

  // 7. Deduplicate and limit to 10
  const result = [...recommendations.values()].slice(0, 10);
  return result;
}

function extractCategory(channelName: string): string | null {
  const name = channelName.toLowerCase();

  const patterns: Array<{ regex: RegExp; category: string }> = [
    { regex: /news|cnn|bbc|fox|sky news|al jazeera|reuters|npr|abc news|cbs news/i, category: 'News' },
    { regex: /sports|espn|sky sports|fox sports|sport1|bein sports|nba|nfl|mlb|nhl/i, category: 'Sports' },
    { regex: /movie|film|cinema|filmstruck|amc|ifc/i, category: 'Movies' },
    { regex: /cartoon|kids|children|nick|disney|pbs kids|cbeebies/i, category: 'Kids' },
    { regex: /music|mtv|vh1|cmt|hot tv|music tv/i, category: 'Music' },
    { regex: /documentary|discovery|nat geo|national geographic|history channel|bbc earth/i, category: 'Documentary' },
    { regex: /comedy|funny|laugh|laughter/i, category: 'Comedy' },
    { regex: /drama|dramax/i, category: 'Drama' },
    { regex: /religious|faith|gospel|tbn|daystar/i, category: 'Religious' },
    { regex: /educational|science|learn|tech/i, category: 'Educational' },
    { regex: /weather|meteorology/i, category: 'Weather' },
    { regex: /politics|cspan|gov/i, category: 'Politics' },
  ];

  for (const { regex, category } of patterns) {
    if (regex.test(name)) {
      return category;
    }
  }

  return null;
}