export type Kind = "movie" | "series" | "anime";

export type Title = {
  id: string;
  type: Kind;
  name: string;
  poster?: string;
  background?: string;
  logo?: string;
  description?: string;
  genres?: string[];
  imdbRating?: string;
  year?: string;
  runtime?: string;
  episodes?: number;
  status?: string;
  certification?: string;
  /** Stremio resource used to ask addons for a stream. Movie pages can still be `tv` or `channel`. */
  streamType?: string;
  /** YouTube id for a trailer. Catalog art stays up if this is missing. */
  trailer?: string;
  /** IMDb id stream addons understand, when the catalog id is different. */
  playId?: string;
  /** Addon base that published this card, so the title page can ask it for episodes. */
  from?: string;
};

export type Episode = {
  id: string;
  title: string;
  season: number;
  episode: number;
  thumbnail?: string;
  overview?: string;
  released?: string;
  rating?: string;
};

export type CastMember = {
  name: string;
  photo?: string;
};

export type TrailerClip = {
  id: string;
  name: string;
};

export type Detail = Title & {
  videos: Episode[];
  cast: string[];
  people: CastMember[];
  trailers: TrailerClip[];
  director?: string;
  country?: string;
  awards?: string;
  released?: string;
  trailer?: string;
  guide?: string;
};

export type PersonCredit = {
  id?: string;
  type: Kind;
  name: string;
  year?: string;
  poster?: string;
};

export type PersonProfile = {
  name: string;
  photo?: string;
  roles: string;
  bio: string;
  born?: string;
  place?: string;
  credits: PersonCredit[];
};

export type HomeData = {
  popularMovies: Title[];
  popularSeries: Title[];
  topMovies: Title[];
  topSeries: Title[];
  anime: Title[];
};

export type StreamHit = {
  addon: string;
  name: string;
  title: string;
  url: string;
  infoHash?: string;
  fileIdx?: number;
  headers?: Record<string, string>;
  intro?: { start: number; end: number };
  chapters?: { start: number; title: string }[];
};

export type AddonHealth = {
  name: string;
  ms: number;
  status: "ok" | "slow" | "down";
};

export type StreamPack = {
  streams: StreamHit[];
  health: AddonHealth[];
};

export type SubtitleHit = {
  lang: string;
  url: string;
  label: string;
  sdh?: boolean;
};

export type BoardItem = {
  id: string;
  name: string;
  poster?: string;
  description?: string;
  when?: string;
  addon: string;
  catalog: string;
  playType: string;
  playId: string;
};

export type Board = {
  addon: string;
  catalog: string;
  items: BoardItem[];
};

export type CalendarItem = {
  id: string;
  type: Kind;
  name: string;
  poster?: string;
  when: string;
  detail: string;
};

export type Channel = {
  id: string;
  name: string;
  poster?: string;
  description?: string;
};

export type AddonInfo = {
  id: string;
  name: string;
  base: string;
  manifestUrl: string;
  resources: string[];
  logo?: string;
  configure?: string;
};

export type SportFixture = {
  id: string;
  title: string;
  sport: string;
  tournament: string;
  tournamentLogo?: string;
  startsAt: string;
  kickoff: string;
  status: string;
  home: string;
  homeLogo?: string;
  away: string;
  awayLogo?: string;
};
