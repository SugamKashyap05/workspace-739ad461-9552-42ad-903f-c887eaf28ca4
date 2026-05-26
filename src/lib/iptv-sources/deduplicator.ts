import { ExtendedChannel, AggregatedPlaylist, SourcePlaylist } from './types';

interface ChannelSignature {
  key: string;
  channels: ExtendedChannel[];
}

/**
 * Deduplicate channels from multiple sources
 * Priority: iptv-org > free-tv > legal-plus.
 * world-iptv is a sealed legacy value only and should not be used for new runtime data.
 */
export function deduplicateChannels(
  playlists: ExtendedChannel[]
): ExtendedChannel[] {
  // Create signature-based map for deduplication
  const signatures = new Map<string, ChannelSignature>();

  playlists.forEach(channel => {
    // Create multiple signatures for flexible matching
    const signaturesList = createSignatures(channel);

    signaturesList.forEach(sig => {
      const existing = signatures.get(sig);
      if (existing) {
        existing.channels.push(channel);
      } else {
        signatures.set(sig, {
          key: sig,
          channels: [channel],
        });
      }
    });
  });

  // Select best channel from each signature group
  const deduplicated: ExtendedChannel[] = [];
  const processedIds = new Set<string>();

  signatures.forEach((group) => {
    // Sort by source priority
      const priorityOrder: Record<string, number> = {
        'iptv-org': 1,
        'free-tv': 2,
        'legal-plus': 3,
        'world-iptv': 99,
      };

    group.channels.sort((a, b) => {
      const priorityA = priorityOrder[a.source] || 4;
      const priorityB = priorityOrder[b.source] || 4;
      return priorityA - priorityB;
    });

    // Select the highest priority channel
    const primary = group.channels[0];

    // Important: A channel might belong to multiple signature groups.
    // Ensure we only add it once to the final list.
    if (!processedIds.has(primary.id)) {
      // Add metadata about alternatives
      if (group.channels.length > 1) {
        primary.alternatives = group.channels
          .slice(1)
          .filter(alt => alt.id !== primary.id);
      }

      deduplicated.push(primary);
      processedIds.add(primary.id);
    }
  });

  return deduplicated;
}

/**
 * Create multiple signatures for flexible channel matching
 */
function createSignatures(channel: ExtendedChannel): string[] {
  const signatures: string[] = [];

  // Signature 1: Name + Country (strictest)
  if (channel.name && channel.country) {
    signatures.push(`${channel.name.toLowerCase().trim()}-${channel.country}`);
  }

  // Signature 2: Name + Category
  if (channel.name && channel.category) {
    signatures.push(`${channel.name.toLowerCase().trim()}-${channel.category}`);
  }

  // Signature 3: Tvg-id (if available)
  if (channel.tvgId) {
    signatures.push(`tvg-${channel.tvgId}`);
  }

  // Signature 4: Name only (loosest - use with caution)
  if (channel.name) {
    signatures.push(`name-${channel.name.toLowerCase().trim()}`);
  }

  return signatures;
}

/**
 * Aggregate playlists from multiple sources
 */
export function aggregatePlaylists(
  sourcePlaylists: Record<string, SourcePlaylist>
): AggregatedPlaylist {
  const allChannels: ExtendedChannel[] = [];
  const sources = {} as AggregatedPlaylist['sources'];

  // Collect all channels
  Object.entries(sourcePlaylists).forEach(([source, playlist]) => {
    if (playlist.channels) {
      allChannels.push(...playlist.channels);
      sources[source as keyof AggregatedPlaylist['sources']] = {
        url: playlist.sourceUrl,
        count: playlist.channels.length,
        lastUpdated: playlist.lastUpdated,
      };
    }
  });

  // Deduplicate
  const deduplicated = deduplicateChannels(allChannels);

  // Extract aggregate metadata
  const categories = [...new Set(
    deduplicated.map(ch => ch.category).filter((c): c is string => !!c)
  )].sort();

  const countries = [...new Set(
    deduplicated.map(ch => ch.country).filter((c): c is string => !!c)
  )].sort();

  const languages = [...new Set(
    deduplicated.map(ch => ch.language).filter((l): l is string => !!l)
  )].sort();

  return {
    channels: deduplicated,
    sources,
    totalChannels: allChannels.length,
    deduplicatedCount: deduplicated.length,
    categories,
    countries,
    languages,
  };
}

/**
 * Find alternative channels for a given channel
 */
export function findAlternatives(
  channel: ExtendedChannel,
  allChannels: ExtendedChannel[]
): ExtendedChannel[] {
  if (!channel.alternatives) {
    // Search for alternatives in all channels
    const alternatives = allChannels.filter(ch => {
      return ch.id !== channel.id && ch.source !== channel.source &&
        ch.name.toLowerCase() === channel.name.toLowerCase() &&
        (ch.country === channel.country || ch.category === channel.category);
    });

    return alternatives;
  }

  return channel.alternatives || [];
}
