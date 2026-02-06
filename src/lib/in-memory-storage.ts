/**
 * In-memory storage for sandbox environment
 * This handles the read-only database limitation gracefully
 * All favorites, history, and reliability data is stored in memory
 */

interface InMemoryFavorite {
  userId: string;
  id: string;
  channelId: string;
  channelName: string;
  channelUrl: string;
  channelLogo?: string;
  channelCountry?: string;
  channelSource: string;
  createdAt: Date;
}

interface InMemoryHistory {
  userId: string;
  id: string;
  channelId: string;
  channelName: string;
  channelUrl: string;
  channelLogo?: string;
  channelCountry?: string;
  channelSource: string;
  watchedAt: Date;
}

interface InChannelStats {
  channelId: string;
  channelName: string;
  channelSource: string;
  viewCount: number;
  favoriteCount: number;
  brokenCount: number;
  reliabilityScore: number;
  lastBrokenReport: Date | null;
}

class InMemoryStorage {
  private favorites: Map<string, InMemoryFavorite> = new Map();
  private history: Map<string, InMemoryHistory> = new Map();
  private channelStats: Map<string, InChannelStats> = new Map();

  // Favorites
  addFavorite(fav: Omit<InMemoryFavorite, 'id' | 'createdAt'>): InMemoryFavorite {
    // Create a complete favorite entry with id and createdAt
    const favoriteEntry: InMemoryFavorite = {
      ...fav,
      id: `${fav.userId}_${fav.channelId}_${fav.channelSource}_${Date.now()}`,
      createdAt: new Date(),
    };

    const key = favoriteEntry.id;
    this.favorites.set(key, favoriteEntry);

    return favoriteEntry;
  }

  removeFavorite(userId: string, channelId: string) {
    // Find and delete the favorite entry for this user and channel
    const keysToDelete = Array.from(this.favorites.keys()).filter(
      key => key.startsWith(`${userId}_${channelId}`)
    );
    keysToDelete.forEach(key => this.favorites.delete(key));
  }

  getFavorites(userId: string): InMemoryFavorite[] {
    return Array.from(this.favorites.values())
      .filter(fav => fav.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  // History
  addToHistory(hist: Omit<InMemoryHistory, 'id' | 'watchedAt'>): InMemoryHistory {
    // Create a complete history entry with id and watchedAt
    const historyEntry: InMemoryHistory = {
      ...hist,
      id: `${hist.userId}_${hist.channelId}_${hist.channelSource}_${Date.now()}`,
      watchedAt: new Date(),
    };

    // Use a composite key with userId to avoid collisions between users
    const key = historyEntry.id;
    this.history.set(key, historyEntry);

    return historyEntry;
  }

  getHistory(userId: string): InMemoryHistory[] {
    const historyArray = Array.from(this.history.values())
      .filter(hist => hist.userId === userId)
      .sort((a, b) => b.watchedAt.getTime() - a.watchedAt.getTime());

    // Remove duplicates, keeping most recent
    const seen = new Set<string>();
    return historyArray.filter(item => {
      const key = `${item.channelId}_${item.channelSource}`;
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    }).slice(0, 20);
  }

  clearHistory(userId: string) {
    const keysToDelete = Array.from(this.history.keys()).filter(
      key => key.startsWith(`${userId}_`)
    );
    keysToDelete.forEach(key => this.history.delete(key));
  }

  // Channel Stats
  updateChannelStats(channelId: string, channelName: string, channelSource: string, action: 'view' | 'favorite' | 'broken') {
    const key = `${channelId}_${channelSource}`;
    let stats = this.channelStats.get(key);

    if (!stats) {
      stats = {
        channelId,
        channelName,
        channelSource,
        viewCount: 0,
        favoriteCount: 0,
        brokenCount: 0,
        reliabilityScore: 100,
        lastBrokenReport: null,
      };
    }

    switch (action) {
      case 'view':
        stats.viewCount += 1;
        break;
      case 'favorite':
        stats.favoriteCount += 1;
        this.updateReliabilityScore(stats);
        break;
      case 'broken':
        stats.brokenCount += 1;
        stats.lastBrokenReport = new Date();
        this.updateReliabilityScore(stats);
        break;
    }

    this.channelStats.set(key, stats);
  }

  private updateReliabilityScore(stats: InChannelStats) {
    // Base score
    let score = 100;

    // Penalize for broken reports (-20 per report, max -80)
    const brokenPenalty = Math.min(stats.brokenCount * 20, 80);
    score -= brokenPenalty;

    // Bonus for views (+1 per 10 views, max +10)
    const viewBonus = Math.min(Math.floor(stats.viewCount / 10), 10);
    score += viewBonus;

    // Bonus for favorites (+2 per favorite, max +10)
    const favoriteBonus = Math.min(stats.favoriteCount * 2, 10);
    score += favoriteBonus;

    // Ensure score is within bounds
    stats.reliabilityScore = Math.max(0, Math.min(100, score));
  }

  getChannelStats(channelId: string, channelSource: string): InChannelStats | undefined {
    const key = `${channelId}_${channelSource}`;
    return this.channelStats.get(key);
  }

  // Feedback storage (in-memory)
  private feedback: Map<string, any[]> = new Map();

  addFeedback(feedback: any) {
    const key = `${feedback.channelId}_${feedback.channelSource}`;
    const existing = this.feedback.get(key) || [];
    existing.push(feedback);
    this.feedback.set(key, existing);
  }

  getFeedback(channelId: string, channelSource: string): any[] {
    const key = `${channelId}_${channelSource}`;
    return this.feedback.get(key) || [];
  }

  // Clear all data (for testing)
  clearAll() {
    this.favorites.clear();
    this.history.clear();
    this.channelStats.clear();
    this.feedback.clear();
  }
}

// Singleton instance
export const storage = new InMemoryStorage();
