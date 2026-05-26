import type { IPTVSource } from './types';

export type ActiveIPTVSource = 'iptv-org' | 'free-tv' | 'legal-plus';
export type SelectorIPTVSource = ActiveIPTVSource | 'all';

export const ACTIVE_IPTV_SOURCES: ActiveIPTVSource[] = ['iptv-org', 'free-tv', 'legal-plus'];

export function isActiveIPTVSource(source: string | null | undefined): source is ActiveIPTVSource {
  return ACTIVE_IPTV_SOURCES.includes(source as ActiveIPTVSource);
}

export function isSelectableIPTVSource(source: string | null | undefined): source is SelectorIPTVSource {
  return source === 'all' || isActiveIPTVSource(source);
}

export function getLegacyAwareSourceName(source: IPTVSource | string): string {
  const names: Record<string, string> = {
    'iptv-org': 'IPTV-org',
    'free-tv': 'Free-TV/IPTV',
    'legal-plus': 'Legal Plus (Premium FTA)',
    all: 'All Sources',
    // Sealed legacy value: old DB rows may display this, but no new writes or runtime fetches should use it.
    'world-iptv': 'World-IPTV (Legacy)',
  };

  return names[source] || source;
}
