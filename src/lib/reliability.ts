export const RELIABILITY_THRESHOLD = 60;
export const HEALTH_SOFT_DISABLE_FAILURES = 3;
export const HEALTH_PROBE_INTERVAL_MINUTES = 10;

export function calculateReliabilityScore(
  viewCount: number,
  brokenCount: number,
  favoriteCount: number
): number {
  let score = 100;

  const brokenPenalty = Math.min(brokenCount * 20, 80);
  score -= brokenPenalty;

  const viewBonus = Math.min(Math.floor(viewCount / 10), 10);
  score += viewBonus;

  const favoriteBonus = Math.min(favoriteCount * 2, 10);
  score += favoriteBonus;

  return Math.max(0, Math.min(100, score));
}
