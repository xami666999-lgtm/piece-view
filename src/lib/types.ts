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
};

export type Episode = {
  id: string;
  title: string;
  season: number;
  episode: number;
  thumbnail?: string;
  overview?: string;
  released?: string;
};

export type Detail = Title & {
  videos: Episode[];
  cast: string[];
  country?: string;
  awards?: string;
  trailer?: string;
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
};

export type SubtitleHit = {
  lang: string;
  url: string;
  label: string;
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
};
