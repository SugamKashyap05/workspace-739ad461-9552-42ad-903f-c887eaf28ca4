export type F1Region = 'IN' | 'US' | 'GLOBAL' | 'UK' | 'AU' | 'CA' | 'FREE';
export type F1SourceType = 'live' | 'timing' | 'highlights' | 'directory';

export interface F1Source {
  id: string;
  name: string;
  region: F1Region;
  regionLabel: string;
  type: F1SourceType;
  access: 'subscription' | 'free' | 'mixed';
  url: string;
  officialUrl: string;
  description: string;
  coverage: string[];
  notes: string;
  recommended?: boolean;
}

export const f1Sources: F1Source[] = [
  {
    id: 'fancode-india',
    name: 'FanCode',
    region: 'IN',
    regionLabel: 'India',
    type: 'live',
    access: 'subscription',
    url: 'https://www.fancode.com/',
    officialUrl: 'https://corp.formula1.com/fancode-to-exclusively-broadcast-formula-1-in-india-in-multi-year-agreement-extension/',
    description: 'India home for live Formula 1 coverage through 2028, with F1 TV Pro and Premium sold via FanCode.',
    coverage: ['Practice', 'Qualifying', 'Sprints', 'Grand Prix', 'F1 TV plans'],
    notes: 'Best default for viewers in India and nearby FanCode-supported markets.',
    recommended: true,
  },
  {
    id: 'f1-tv-pro',
    name: 'F1 TV Pro',
    region: 'GLOBAL',
    regionLabel: 'Selected countries',
    type: 'live',
    access: 'subscription',
    url: 'https://www.formula1.com/en/page/what-is-f1-tv-pro',
    officialUrl: 'https://www.formula1.com/en/page/what-is-f1-tv-pro',
    description: 'Official Formula 1 streaming product with live sessions, replays, onboard cameras, team radio, and timing where available.',
    coverage: ['Live sessions', 'Replays', 'Onboards', 'Team radio', 'Archive'],
    notes: 'Availability depends on your country and local rights.',
    recommended: true,
  },
  {
    id: 'f1-live-timing',
    name: 'F1 Live Timing',
    region: 'GLOBAL',
    regionLabel: 'Global',
    type: 'timing',
    access: 'mixed',
    url: 'https://www.formula1.com/en/f1-live',
    officialUrl: 'https://www.formula1.com/en/page/what-is-f1-tv-pro',
    description: 'Official timing companion for following lap times, tyre data, weather, gaps, and race strategy.',
    coverage: ['Live timing', 'Telemetry', 'Driver tracker', 'Tyre data'],
    notes: 'Useful alongside any video source. Some features require an F1 TV plan.',
    recommended: true,
  },
  {
    id: 'apple-tv-us',
    name: 'Apple TV',
    region: 'US',
    regionLabel: 'United States',
    type: 'live',
    access: 'subscription',
    url: 'https://tv.apple.com/us/info/watch-f1',
    officialUrl: 'https://www.apple.com/newsroom/2026/03/formula-1-begins-this-weekend-exclusively-on-apple-tv-in-the-us/',
    description: 'U.S. home for Formula 1 in 2026, with live coverage of race weekends in the Apple TV app.',
    coverage: ['Practice', 'Qualifying', 'Sprints', 'Grand Prix'],
    notes: 'U.S.-only rights; use the official Apple TV app or web player.',
  },
  {
    id: 'official-broadcasters',
    name: 'F1 Broadcaster Directory',
    region: 'GLOBAL',
    regionLabel: 'Global',
    type: 'directory',
    access: 'mixed',
    url: 'https://www.formula1.com/en/information/f1-broadcasters.1eqG3L8AlJATj7icjBtrfN',
    officialUrl: 'https://www.formula1.com/en/information/f1-broadcasters.1eqG3L8AlJATj7icjBtrfN',
    description: 'Official country-by-country broadcaster list for checking the legal F1 provider in any region.',
    coverage: ['Country lookup', 'TV broadcasters', 'Streaming partners'],
    notes: 'Best fallback when a user is outside India, the U.S., or an F1 TV Pro country.',
    recommended: true,
  },
  {
    id: 'formula1-youtube',
    name: 'Formula 1 YouTube',
    region: 'FREE',
    regionLabel: 'Free highlights',
    type: 'highlights',
    access: 'free',
    url: 'https://www.youtube.com/@Formula1',
    officialUrl: 'https://www.youtube.com/@Formula1',
    description: 'Official F1 highlights, interviews, race edits, explainers, and paddock clips.',
    coverage: ['Highlights', 'Interviews', 'Race edits', 'Explainers'],
    notes: 'Great for free official content, but not live race coverage in most regions.',
  },
  {
    id: 'sky-sports-f1',
    name: 'Sky Sports F1',
    region: 'UK',
    regionLabel: 'UK and Ireland',
    type: 'live',
    access: 'subscription',
    url: 'https://www.sky.com/watch/sports/f1',
    officialUrl: 'https://www.formula1.com/en/information/f1-broadcasters.1eqG3L8AlJATj7icjBtrfN',
    description: 'Primary live F1 broadcaster for the UK and Ireland.',
    coverage: ['Practice', 'Qualifying', 'Sprints', 'Grand Prix', 'Analysis'],
    notes: 'Use official Sky apps or TV packages; highlights may also vary by local free-to-air agreements.',
  },
  {
    id: 'kayo-australia',
    name: 'Kayo / Foxtel',
    region: 'AU',
    regionLabel: 'Australia',
    type: 'live',
    access: 'subscription',
    url: 'https://kayosports.com.au/',
    officialUrl: 'https://www.formula1.com/en/information/f1-broadcasters.1eqG3L8AlJATj7icjBtrfN',
    description: 'Australian F1 streaming and broadcast path via Fox Sports/Foxtel/Kayo rights.',
    coverage: ['Practice', 'Qualifying', 'Sprints', 'Grand Prix'],
    notes: 'Check current package availability on Kayo or Foxtel.',
  },
  {
    id: 'tsn-canada',
    name: 'TSN / RDS',
    region: 'CA',
    regionLabel: 'Canada',
    type: 'live',
    access: 'subscription',
    url: 'https://www.tsn.ca/f1',
    officialUrl: 'https://www.formula1.com/en/information/f1-broadcasters.1eqG3L8AlJATj7icjBtrfN',
    description: 'Canadian F1 coverage through TSN and RDS.',
    coverage: ['Practice', 'Qualifying', 'Sprints', 'Grand Prix'],
    notes: 'English and French coverage may differ by provider package.',
  },
];

export const f1RegionLabels: Record<F1Region | 'ALL', string> = {
  ALL: 'All regions',
  IN: 'India',
  US: 'United States',
  GLOBAL: 'Global',
  UK: 'UK and Ireland',
  AU: 'Australia',
  CA: 'Canada',
  FREE: 'Free official content',
};

export const f1TypeLabels: Record<F1SourceType | 'all', string> = {
  all: 'All source types',
  live: 'Live coverage',
  timing: 'Timing companion',
  highlights: 'Highlights',
  directory: 'Broadcaster directory',
};
