import {
  ContentKind,
  FreeCatalogFilters,
  FreeCatalogSource,
  FreeContentItem,
  PlaybackMode,
  RegionCode,
} from '@/lib/free-catalog/types';

const FREE_CATALOG_SOURCES: FreeCatalogSource[] = [
  {
    id: 'mx-player',
    name: 'Amazon MX Player',
    website: 'https://www.mxplayer.in/',
    contentTypes: ['movie', 'web_series', 'tv_series'],
    regions: ['IN'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: false,
    notes: 'India-first catalog with free movies, originals, and TV shows.',
  },
  {
    id: 'zee5-free5',
    name: 'ZEE5 FREE5',
    website: 'https://www.zee5.com/free5',
    contentTypes: ['movie', 'web_series', 'tv_series'],
    regions: ['IN'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: false,
    notes: 'Free section on ZEE5 with ad-supported Indian movies and series.',
  },
  {
    id: 'iqiyi',
    name: 'iQIYI',
    website: 'https://www.iq.com/',
    contentTypes: ['anime', 'movie', 'web_series', 'tv_series'],
    regions: ['GLOBAL', 'IN'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: false,
    notes: 'Mixed free and VIP Asian content. Availability varies by title and region.',
  },
  {
    id: 'viki',
    name: 'Viki',
    website: 'https://www.viki.com/',
    contentTypes: ['web_series', 'tv_series'],
    regions: ['GLOBAL', 'IN'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: false,
    notes: 'Free ad-supported access for many dramas, with some Viki Pass restrictions.',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    website: 'https://www.youtube.com/',
    contentTypes: ['movie', 'web_series', 'tv_series'],
    regions: ['GLOBAL'],
    playbackMode: 'embed',
    embeddingAllowed: true,
    searchable: true,
    requiresAccount: false,
    notes: 'Use only official or rights-cleared uploads for embeds. This app avoids scraping playback URLs.',
  },
  {
    id: 'tubi',
    name: 'Tubi',
    website: 'https://tubitv.com/',
    contentTypes: ['anime', 'movie', 'tv_series'],
    regions: ['US', 'CA'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: false,
    notes: 'Free ad-supported movies, shows, and some anime. Region limited.',
  },
  {
    id: 'pluto-tv',
    name: 'Pluto TV',
    website: 'https://www.pluto.tv/',
    contentTypes: ['movie', 'tv_series'],
    regions: ['US', 'CA', 'GLOBAL'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: false,
    notes: 'FAST service with live channels and on-demand sections. Regional library differs.',
  },
  {
    id: 'plex',
    name: 'Plex',
    website: 'https://watch.plex.tv/',
    contentTypes: ['movie', 'tv_series'],
    regions: ['GLOBAL'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: false,
    notes: 'Free movies, shows, and live TV discovery with broad global reach.',
  },
  {
    id: 'xumo-play',
    name: 'Xumo Play',
    website: 'https://www.xumo.com/',
    contentTypes: ['movie', 'tv_series'],
    regions: ['US'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: false,
    notes: 'US-focused free movies, TV, and FAST channels.',
  },
  {
    id: 'roku-channel',
    name: 'The Roku Channel',
    website: 'https://www.roku.com/whats-on/the-roku-channel',
    contentTypes: ['movie', 'tv_series'],
    regions: ['US'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: false,
    notes: 'Free Roku movies and shows. Best availability in the United States.',
  },
  {
    id: 'sling-freestream',
    name: 'Sling Freestream',
    website: 'https://www.sling.com/freestream',
    contentTypes: ['movie', 'tv_series'],
    regions: ['US'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: false,
    notes: 'US free live and on-demand catalog with movies and series.',
  },
  {
    id: 'samsung-tv-plus',
    name: 'Samsung TV Plus',
    website: 'https://www.samsungtvplus.com/',
    contentTypes: ['movie', 'tv_series'],
    regions: ['US', 'GLOBAL'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: false,
    requiresAccount: false,
    notes: 'Official free catalog with stronger support on Samsung devices and supported web surfaces.',
  },
  {
    id: 'the-cw',
    name: 'The CW',
    website: 'https://www.cwtv.com/',
    contentTypes: ['tv_series'],
    regions: ['US'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: false,
    notes: 'Free episodes and series library, mainly for US viewers.',
  },
  {
    id: 'pbs',
    name: 'PBS',
    website: 'https://www.pbs.org/',
    contentTypes: ['tv_series'],
    regions: ['US'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: false,
    notes: 'Public media streaming with free episodes and regional livestream access.',
  },
  {
    id: 'fandango-at-home-free',
    name: 'Fandango at Home Free',
    website: 'https://athome.fandango.com/',
    contentTypes: ['movie', 'tv_series'],
    regions: ['US'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: false,
    notes: 'US ad-supported catalog of free movies and TV titles.',
  },
  {
    id: 'retrocrush',
    name: 'RetroCrush',
    website: 'https://www.retrocrush.tv/',
    contentTypes: ['anime'],
    regions: ['US', 'CA'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: false,
    notes: 'Classic anime service with free ad-supported viewing in supported regions.',
  },
  {
    id: 'kanopy',
    name: 'Kanopy',
    website: 'https://www.kanopy.com/',
    contentTypes: ['movie', 'tv_series'],
    regions: ['GLOBAL'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: true,
    notes: 'Requires a participating library or university account.',
  },
  {
    id: 'hoopla',
    name: 'hoopla',
    website: 'https://www.hoopladigital.com/',
    contentTypes: ['movie', 'tv_series'],
    regions: ['GLOBAL'],
    playbackMode: 'link_out',
    embeddingAllowed: false,
    searchable: true,
    requiresAccount: true,
    notes: 'Library-card access. Availability depends on your local library system.',
  },
];

const FREE_CONTENT_ITEMS: FreeContentItem[] = [
  {
    id: 'mx-player-free-bollywood-movies',
    title: 'Free Bollywood Movies',
    kind: 'movie',
    genres: ['Drama', 'Action', 'Comedy'],
    languages: ['Hindi'],
    country: 'India',
    description: 'Curated entry point for ad-supported Hindi movie watching on Amazon MX Player.',
    sourceId: 'mx-player',
    sourceName: 'Amazon MX Player',
    sourceUrl: 'https://www.mxplayer.in/',
    playUrl: 'https://www.mxplayer.in/movies',
    playbackMode: 'link_out',
    regionAvailability: ['IN'],
    isFree: true,
    isAdSupported: true,
    notes: 'India-focused catalog.',
    featured: true,
  },
  {
    id: 'mx-player-original-web-series',
    title: 'MX Original Web Series',
    kind: 'web_series',
    genres: ['Thriller', 'Drama'],
    languages: ['Hindi', 'Tamil', 'Telugu'],
    country: 'India',
    description: 'Free entry into MX originals and web-series style programming.',
    sourceId: 'mx-player',
    sourceName: 'Amazon MX Player',
    sourceUrl: 'https://www.mxplayer.in/',
    playUrl: 'https://www.mxplayer.in/originals',
    playbackMode: 'link_out',
    regionAvailability: ['IN'],
    isFree: true,
    isAdSupported: true,
    featured: true,
  },
  {
    id: 'zee5-free5-movies',
    title: 'ZEE5 Free Movies',
    kind: 'movie',
    genres: ['Drama', 'Romance', 'Comedy'],
    languages: ['Hindi', 'Marathi', 'Bengali'],
    country: 'India',
    description: 'ZEE5 FREE5 hub for ad-supported Indian films.',
    sourceId: 'zee5-free5',
    sourceName: 'ZEE5 FREE5',
    sourceUrl: 'https://www.zee5.com/free5',
    playUrl: 'https://www.zee5.com/free5',
    playbackMode: 'link_out',
    regionAvailability: ['IN'],
    isFree: true,
    isAdSupported: true,
    featured: true,
  },
  {
    id: 'zee5-free-shows',
    title: 'ZEE5 Free TV & Web Shows',
    kind: 'tv_series',
    genres: ['Family', 'Drama'],
    languages: ['Hindi', 'Tamil', 'Telugu'],
    country: 'India',
    description: 'Free Indian TV shows and serial-style catalog on ZEE5 FREE5.',
    sourceId: 'zee5-free5',
    sourceName: 'ZEE5 FREE5',
    sourceUrl: 'https://www.zee5.com/free5',
    playUrl: 'https://www.zee5.com/free5',
    playbackMode: 'link_out',
    regionAvailability: ['IN'],
    isFree: true,
    isAdSupported: true,
  },
  {
    id: 'iqiyi-free-asian-dramas',
    title: 'Free Asian Dramas',
    kind: 'tv_series',
    genres: ['Drama', 'Romance'],
    languages: ['Korean', 'Chinese', 'Thai'],
    country: 'Global',
    description: 'A free discovery entry for Asian dramas on iQIYI, with regional variation.',
    sourceId: 'iqiyi',
    sourceName: 'iQIYI',
    sourceUrl: 'https://www.iq.com/',
    playUrl: 'https://www.iq.com/',
    playbackMode: 'link_out',
    regionAvailability: ['GLOBAL', 'IN'],
    isFree: true,
    isAdSupported: true,
    featured: true,
  },
  {
    id: 'iqiyi-anime-selection',
    title: 'iQIYI Anime Selection',
    kind: 'anime',
    genres: ['Anime', 'Fantasy', 'Action'],
    languages: ['Japanese', 'English'],
    country: 'Global',
    description: 'Free anime discovery entry for the iQIYI anime section.',
    sourceId: 'iqiyi',
    sourceName: 'iQIYI',
    sourceUrl: 'https://www.iq.com/',
    playUrl: 'https://www.iq.com/anime',
    playbackMode: 'link_out',
    regionAvailability: ['GLOBAL', 'IN'],
    isFree: true,
    isAdSupported: true,
  },
  {
    id: 'viki-kdrama-essentials',
    title: 'Viki K-Drama Essentials',
    kind: 'tv_series',
    genres: ['Drama', 'Romance'],
    languages: ['Korean', 'English'],
    country: 'Global',
    description: 'Free and ad-supported drama discovery on Viki, subject to title-level restrictions.',
    sourceId: 'viki',
    sourceName: 'Viki',
    sourceUrl: 'https://www.viki.com/',
    playUrl: 'https://www.viki.com/',
    playbackMode: 'link_out',
    regionAvailability: ['GLOBAL', 'IN'],
    isFree: true,
    isAdSupported: true,
    featured: true,
  },
  {
    id: 'viki-variety-and-series',
    title: 'Viki Variety & Romance Picks',
    kind: 'web_series',
    genres: ['Romance', 'Reality'],
    languages: ['Korean', 'Chinese'],
    country: 'Global',
    description: 'A Viki entry point focused on web-style and episodic series discovery.',
    sourceId: 'viki',
    sourceName: 'Viki',
    sourceUrl: 'https://www.viki.com/',
    playUrl: 'https://www.viki.com/',
    playbackMode: 'link_out',
    regionAvailability: ['GLOBAL', 'IN'],
    isFree: true,
    isAdSupported: true,
  },
  {
    id: 'youtube-big-buck-bunny',
    title: 'Big Buck Bunny',
    kind: 'movie',
    genres: ['Animation', 'Comedy'],
    languages: ['English'],
    country: 'Global',
    description: 'An openly shareable short film used here to demonstrate the app’s safe in-app embed path.',
    sourceId: 'youtube',
    sourceName: 'YouTube',
    sourceUrl: 'https://www.youtube.com/',
    playUrl: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
    playbackMode: 'embed',
    regionAvailability: ['GLOBAL'],
    isFree: true,
    isAdSupported: false,
    youtubeVideoId: 'aqz-KE-bpKQ',
    embedUrl: 'https://www.youtube.com/embed/aqz-KE-bpKQ',
    notes: 'Embed-safe demo item. Use official or rights-cleared uploads for any future additions.',
    featured: true,
  },
  {
    id: 'tubi-free-movies',
    title: 'Tubi Free Movies',
    kind: 'movie',
    genres: ['Action', 'Thriller', 'Comedy'],
    languages: ['English'],
    country: 'United States',
    description: 'Official free movie catalog on Tubi.',
    sourceId: 'tubi',
    sourceName: 'Tubi',
    sourceUrl: 'https://tubitv.com/',
    playUrl: 'https://tubitv.com/movies',
    playbackMode: 'link_out',
    regionAvailability: ['US', 'CA'],
    isFree: true,
    isAdSupported: true,
  },
  {
    id: 'tubi-anime-hub',
    title: 'Tubi Anime Hub',
    kind: 'anime',
    genres: ['Anime', 'Action'],
    languages: ['Japanese', 'English'],
    country: 'United States',
    description: 'Free anime browsing on Tubi in supported regions.',
    sourceId: 'tubi',
    sourceName: 'Tubi',
    sourceUrl: 'https://tubitv.com/',
    playUrl: 'https://tubitv.com/category/anime',
    playbackMode: 'link_out',
    regionAvailability: ['US', 'CA'],
    isFree: true,
    isAdSupported: true,
  },
  {
    id: 'pluto-movie-picks',
    title: 'Pluto Movie Picks',
    kind: 'movie',
    genres: ['Action', 'Drama'],
    languages: ['English'],
    country: 'Global',
    description: 'Pluto TV on-demand and FAST movie discovery entry point.',
    sourceId: 'pluto-tv',
    sourceName: 'Pluto TV',
    sourceUrl: 'https://www.pluto.tv/',
    playUrl: 'https://www.pluto.tv/on-demand/movies',
    playbackMode: 'link_out',
    regionAvailability: ['US', 'CA', 'GLOBAL'],
    isFree: true,
    isAdSupported: true,
  },
  {
    id: 'plex-free-movies-and-shows',
    title: 'Plex Free Movies & Shows',
    kind: 'tv_series',
    genres: ['Drama', 'Comedy', 'Documentary'],
    languages: ['English'],
    country: 'Global',
    description: 'Broad free catalog across movies and episodic TV on Plex.',
    sourceId: 'plex',
    sourceName: 'Plex',
    sourceUrl: 'https://watch.plex.tv/',
    playUrl: 'https://watch.plex.tv/en',
    playbackMode: 'link_out',
    regionAvailability: ['GLOBAL'],
    isFree: true,
    isAdSupported: true,
    featured: true,
  },
  {
    id: 'xumo-series',
    title: 'Xumo Free Series',
    kind: 'tv_series',
    genres: ['Comedy', 'Lifestyle'],
    languages: ['English'],
    country: 'United States',
    description: 'US-focused free TV and FAST catalog on Xumo Play.',
    sourceId: 'xumo-play',
    sourceName: 'Xumo Play',
    sourceUrl: 'https://www.xumo.com/',
    playUrl: 'https://www.xumo.com/',
    playbackMode: 'link_out',
    regionAvailability: ['US'],
    isFree: true,
    isAdSupported: true,
  },
  {
    id: 'roku-free-movies',
    title: 'Roku Free Movies',
    kind: 'movie',
    genres: ['Drama', 'Comedy'],
    languages: ['English'],
    country: 'United States',
    description: 'Ad-supported free movie discovery on The Roku Channel.',
    sourceId: 'roku-channel',
    sourceName: 'The Roku Channel',
    sourceUrl: 'https://www.roku.com/whats-on/the-roku-channel',
    playUrl: 'https://www.roku.com/whats-on/the-roku-channel',
    playbackMode: 'link_out',
    regionAvailability: ['US'],
    isFree: true,
    isAdSupported: true,
  },
  {
    id: 'sling-freestream-shows',
    title: 'Sling Freestream Shows',
    kind: 'tv_series',
    genres: ['Reality', 'Lifestyle', 'Comedy'],
    languages: ['English'],
    country: 'United States',
    description: 'Sling’s free discovery surface for on-demand series and channels.',
    sourceId: 'sling-freestream',
    sourceName: 'Sling Freestream',
    sourceUrl: 'https://www.sling.com/freestream',
    playUrl: 'https://www.sling.com/freestream',
    playbackMode: 'link_out',
    regionAvailability: ['US'],
    isFree: true,
    isAdSupported: true,
  },
  {
    id: 'samsung-tv-plus-movies',
    title: 'Samsung TV Plus Movies',
    kind: 'movie',
    genres: ['Action', 'Drama'],
    languages: ['English'],
    country: 'Global',
    description: 'Official free movie and channel discovery on Samsung TV Plus.',
    sourceId: 'samsung-tv-plus',
    sourceName: 'Samsung TV Plus',
    sourceUrl: 'https://www.samsungtvplus.com/',
    playUrl: 'https://www.samsungtvplus.com/',
    playbackMode: 'link_out',
    regionAvailability: ['US', 'GLOBAL'],
    isFree: true,
    isAdSupported: true,
  },
  {
    id: 'cw-free-episodes',
    title: 'The CW Free Episodes',
    kind: 'tv_series',
    genres: ['Drama', 'Sci-Fi'],
    languages: ['English'],
    country: 'United States',
    description: 'Free full episodes and back catalog discovery from The CW.',
    sourceId: 'the-cw',
    sourceName: 'The CW',
    sourceUrl: 'https://www.cwtv.com/',
    playUrl: 'https://www.cwtv.com/',
    playbackMode: 'link_out',
    regionAvailability: ['US'],
    isFree: true,
    isAdSupported: true,
  },
  {
    id: 'pbs-drama-and-docs',
    title: 'PBS Drama & Documentaries',
    kind: 'tv_series',
    genres: ['Documentary', 'Drama'],
    languages: ['English'],
    country: 'United States',
    description: 'Free PBS episodes, documentaries, and selected series.',
    sourceId: 'pbs',
    sourceName: 'PBS',
    sourceUrl: 'https://www.pbs.org/',
    playUrl: 'https://www.pbs.org/video/',
    playbackMode: 'link_out',
    regionAvailability: ['US'],
    isFree: true,
    isAdSupported: false,
  },
  {
    id: 'fandango-free-movies',
    title: 'Fandango at Home Free Movies',
    kind: 'movie',
    genres: ['Drama', 'Comedy', 'Action'],
    languages: ['English'],
    country: 'United States',
    description: 'Free movie section from Fandango at Home.',
    sourceId: 'fandango-at-home-free',
    sourceName: 'Fandango at Home Free',
    sourceUrl: 'https://athome.fandango.com/',
    playUrl: 'https://athome.fandango.com/content/browse/movieslist',
    playbackMode: 'link_out',
    regionAvailability: ['US'],
    isFree: true,
    isAdSupported: true,
  },
  {
    id: 'retrocrush-classic-anime',
    title: 'RetroCrush Classic Anime',
    kind: 'anime',
    genres: ['Anime', 'Action', 'Sci-Fi'],
    languages: ['Japanese', 'English'],
    country: 'United States',
    description: 'Classic anime catalog with free ad-supported viewing in supported regions.',
    sourceId: 'retrocrush',
    sourceName: 'RetroCrush',
    sourceUrl: 'https://www.retrocrush.tv/',
    playUrl: 'https://www.retrocrush.tv/',
    playbackMode: 'link_out',
    regionAvailability: ['US', 'CA'],
    isFree: true,
    isAdSupported: true,
    featured: true,
  },
  {
    id: 'kanopy-library-cinema',
    title: 'Kanopy Library Cinema',
    kind: 'movie',
    genres: ['Drama', 'Documentary', 'Indie'],
    languages: ['English'],
    country: 'Global',
    description: 'Library-backed discovery for critically acclaimed films and documentaries.',
    sourceId: 'kanopy',
    sourceName: 'Kanopy',
    sourceUrl: 'https://www.kanopy.com/',
    playUrl: 'https://www.kanopy.com/',
    playbackMode: 'link_out',
    regionAvailability: ['GLOBAL'],
    isFree: true,
    isAdSupported: false,
    requiresAccount: true,
    notes: 'Requires a participating library or university account.',
  },
  {
    id: 'hoopla-library-streaming',
    title: 'hoopla Movies & TV',
    kind: 'tv_series',
    genres: ['Drama', 'Comedy', 'Family'],
    languages: ['English'],
    country: 'Global',
    description: 'Library-card streaming for free movies and TV, depending on local library support.',
    sourceId: 'hoopla',
    sourceName: 'hoopla',
    sourceUrl: 'https://www.hoopladigital.com/',
    playUrl: 'https://www.hoopladigital.com/',
    playbackMode: 'link_out',
    regionAvailability: ['GLOBAL'],
    isFree: true,
    isAdSupported: false,
    requiresAccount: true,
    notes: 'Requires a participating public library account.',
  },
];

interface CatalogFilterOptions {
  genres: string[];
  languages: string[];
  playbackModes: PlaybackMode[];
  regions: RegionCode[];
  sources: Array<{ id: string; name: string }>;
  kinds: ContentKind[];
}

function matchesRegion(regionAvailability: RegionCode[], region?: RegionCode | 'all') {
  if (!region || region === 'all') {
    return true;
  }

  return regionAvailability.includes(region) || regionAvailability.includes('GLOBAL');
}

function searchText(item: FreeContentItem) {
  return [
    item.title,
    item.description,
    item.sourceName,
    item.country,
    item.kind,
    item.languages.join(' '),
    item.genres.join(' '),
  ]
    .join(' ')
    .toLowerCase();
}

function regionWeight(item: FreeContentItem, region?: RegionCode | 'all') {
  if (!region || region === 'all') {
    return item.featured ? 0 : 1;
  }

  if (item.regionAvailability.includes(region)) {
    return 0;
  }

  if (item.regionAvailability.includes('GLOBAL')) {
    return 1;
  }

  return 2;
}

function byTitle(a: FreeContentItem, b: FreeContentItem) {
  return a.title.localeCompare(b.title);
}

export function getFreeCatalogSources() {
  return FREE_CATALOG_SOURCES;
}

export function getFreeCatalogItems(filters: FreeCatalogFilters = {}) {
  const {
    kind = 'all',
    source = 'all',
    region = 'all',
    language = 'all',
    genre = 'all',
    playbackMode = 'all',
    q = '',
  } = filters;

  const normalizedQuery = q.trim().toLowerCase();

  return FREE_CONTENT_ITEMS
    .filter((item) => {
      if (kind !== 'all' && item.kind !== kind) {
        return false;
      }

      if (source !== 'all' && item.sourceId !== source) {
        return false;
      }

      if (!matchesRegion(item.regionAvailability, region)) {
        return false;
      }

      if (language !== 'all' && !item.languages.some((entry) => entry.toLowerCase() === language.toLowerCase())) {
        return false;
      }

      if (genre !== 'all' && !item.genres.some((entry) => entry.toLowerCase() === genre.toLowerCase())) {
        return false;
      }

      if (playbackMode !== 'all' && item.playbackMode !== playbackMode) {
        return false;
      }

      if (normalizedQuery && !searchText(item).includes(normalizedQuery)) {
        return false;
      }

      return true;
    })
    .sort((a, b) => {
      const weightDiff = regionWeight(a, region) - regionWeight(b, region);
      if (weightDiff !== 0) {
        return weightDiff;
      }

      if (a.featured !== b.featured) {
        return a.featured ? -1 : 1;
      }

      return byTitle(a, b);
    });
}

export function getCatalogFilterOptions(items: FreeContentItem[] = FREE_CONTENT_ITEMS): CatalogFilterOptions {
  const genres = [...new Set(items.flatMap((item) => item.genres))].sort();
  const languages = [...new Set(items.flatMap((item) => item.languages))].sort();
  const playbackModes = [...new Set(items.map((item) => item.playbackMode))].sort() as PlaybackMode[];
  const regions = [...new Set(items.flatMap((item) => item.regionAvailability))].sort() as RegionCode[];
  const kinds = [...new Set(items.map((item) => item.kind))].sort() as ContentKind[];
  const sources = FREE_CATALOG_SOURCES
    .map((source) => ({ id: source.id, name: source.name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    genres,
    languages,
    playbackModes,
    regions,
    sources,
    kinds,
  };
}

export function getCatalogSourceById(sourceId: string) {
  return FREE_CATALOG_SOURCES.find((source) => source.id === sourceId) ?? null;
}
