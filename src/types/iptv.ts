export interface IPTVChannel {
  id: string;
  name: string;
  url: string;
  logo?: string;
  category?: string;
  language?: string;
  country?: string;
  tvgId?: string; // ID for EPG mapping
}

export interface IPTVPlaylist {
  channels: IPTVChannel[];
  categories: string[];
  countries: string[];
}

export interface EPGProgram {
  start: string;
  stop: string;
  title: string;
  desc?: string;
  channel: string;
  rating?: string;
}
