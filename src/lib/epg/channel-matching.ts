import { normalizeChannelName, similarity } from '@/lib/string-utils';

type PlaylistChannel = {
  id: string;
  tvgId?: string;
  name: string;
};

type EpgChannelRecord = {
  externalId: string;
  displayName: string;
  normalizedName: string;
};

function getBestNameMatch(
  channelName: string,
  candidates: EpgChannelRecord[],
): EpgChannelRecord | null {
  const normalizedName = normalizeChannelName(channelName);
  if (!normalizedName) return null;

  const exact = candidates.find(
    (candidate) => (candidate.normalizedName || normalizeChannelName(candidate.displayName)) === normalizedName,
  );
  if (exact) return exact;

  let best: { record: EpgChannelRecord; score: number } | null = null;
  for (const candidate of candidates) {
    const candidateName = candidate.normalizedName || normalizeChannelName(candidate.displayName);
    if (!candidateName) continue;

    const contains = candidateName.includes(normalizedName) || normalizedName.includes(candidateName);
    const score = contains ? 0.9 : similarity(normalizedName, candidateName);
    if (score >= 0.82 && (!best || score > best.score)) {
      best = { record: candidate, score };
    }
  }

  return best?.record || null;
}

/**
 * Returns XMLTV channel IDs for each playlist tvgId/id. Direct identifier
 * matches win; name matching is used only when providers use different IDs.
 */
export function mapPlaylistChannelsToEpgIds(
  playlistChannels: PlaylistChannel[],
  epgChannels: EpgChannelRecord[],
): Map<string, string[]> {
  const byExternalId = new Map(epgChannels.map((channel) => [channel.externalId, channel]));
  const result = new Map<string, string[]>();

  for (const channel of playlistChannels) {
    const playlistKey = channel.tvgId || channel.id;
    const direct = [channel.tvgId, channel.id]
      .filter((value): value is string => Boolean(value))
      .map((value) => byExternalId.get(value))
      .filter((value): value is EpgChannelRecord => Boolean(value));

    const matched = direct.length > 0 ? direct : (() => {
      const best = getBestNameMatch(channel.name, epgChannels);
      return best ? [best] : [];
    })();

    if (matched.length > 0) {
      result.set(playlistKey, matched.map((match) => match.externalId));
    }
  }

  return result;
}
