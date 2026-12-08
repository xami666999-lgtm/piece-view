import { Link } from "@tanstack/react-router";
import type { Title } from "@/lib/types";
import { kindLabel, usePiece } from "@/lib/store";

export function PosterLink({ item, onPreview }: { item: Title; onPreview?: (item: Title) => void }) {
  const titlesAsText = usePiece((s) => s.titlesAsText);
  const watchedMode = usePiece((s) => s.watchedMode);
  const done = usePiece((s) => s.progress.some((p) => p.id === item.id && p.duration > 60 && p.position / p.duration > 0.9));
  if (watchedMode === "hide" && done) return null;
  return (
    <Link
      to="/title/$type/$id"
      params={{ type: item.type, id: item.id }}
      className={`block w-fit shrink-0 ${watchedMode === "dim" && done ? "opacity-40" : ""}`}
      aria-label={item.name}
      onMouseEnter={() => onPreview?.(item)}
      onFocus={() => onPreview?.(item)}
    >
      <span className="poster relative block">
        {item.poster ? (
          <img src={item.poster} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full items-end p-2 text-xs text-fg">{item.name}</span>
        )}
        {item.imdbRating ? (
          <span className="absolute right-1.5 bottom-1.5 hidden rounded bg-bg/80 px-1.5 py-0.5 text-[10px] font-semibold text-fg md:inline">
            {item.imdbRating}
          </span>
        ) : null}
      </span>
      <span className="mt-1 hidden w-[inherit] max-w-full truncate text-[11px] text-muted md:block">
        {[item.year, item.genres?.[0]].filter(Boolean).join(" · ")}
      </span>
      {titlesAsText ? <span className="mt-1 block max-w-36 truncate text-xs text-fg">{item.name}</span> : null}
    </Link>
  );
}

export function Row({
  id,
  title,
  items,
  onPreview,
}: {
  id?: string;
  title?: string;
  items: Title[];
  onPreview?: (item: Title) => void;
}) {
  if (!items.length) return null;
  return (
    <section id={id} className="mt-7">
      {title ? <h2 className="px-4 text-lg font-semibold text-fg md:px-8">{title}</h2> : null}
      <div className="no-scrollbar mt-3 flex gap-3 overflow-x-auto px-4 pb-1 md:px-8">
        {items.map((item) => (
          <PosterLink key={`${item.type}-${item.id}`} item={item} onPreview={onPreview} />
        ))}
      </div>
    </section>
  );
}

export function ContinueCard({
  name,
  poster,
  background,
  position,
  duration,
  type,
  id,
  episode,
  episodesTotal,
}: {
  name: string;
  poster?: string;
  background?: string;
  position: number;
  duration: number;
  type: Title["type"];
  id: string;
  episode?: number;
  episodesTotal?: number;
}) {
  const left = Math.max(0, Math.round((duration - position) / 60));
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  const label = left >= 60 ? `${Math.floor(left / 60)}h ${left % 60}min left` : `${left}min left`;
  const epsLeft = episodesTotal && episode ? Math.max(0, episodesTotal - episode) : null;
  return (
    <Link
      to="/title/$type/$id"
      params={{ type, id }}
      className="land block text-left"
    >
      <img src={background || poster || ""} alt="" className="h-full w-full object-cover" />
      <span className="absolute top-2 right-2 rounded-full bg-bg px-2 py-1 text-xs font-medium text-fg">
        {duration > 0 ? label : kindLabel(type)}
        {epsLeft != null ? ` · ${epsLeft} eps left` : ""}
      </span>
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-bg to-transparent px-3 pt-10 pb-3">
        <span className="line-clamp-1 text-sm font-semibold text-fg">{name}</span>
      </span>
      <span className="absolute inset-x-0 bottom-0 h-1 bg-line">
        <span className="block h-full bg-fg" style={{ width: `${pct}%` }} />
      </span>
    </Link>
  );
}

export function HeroSlide({
  item,
  active,
  align = "left",
}: {
  item: Title;
  active: boolean;
  align?: "left" | "center";
}) {
  const titlesAsText = usePiece((s) => s.titlesAsText);
  if (!active) return null;
  return (
    <div className="absolute inset-0">
      {item.background || item.poster ? (
        <img src={item.background || item.poster} alt="" className="h-full w-full object-cover object-top" />
      ) : null}
      <div className="hero-fade absolute inset-0" />
      <div className={`absolute inset-x-0 bottom-0 px-5 pb-8 md:px-16 md:pb-16 ${align === "left" ? "text-center md:text-left" : "text-center"}`}>
        <div className={`max-w-xl ${align === "left" ? "mx-auto md:mx-0" : "mx-auto"}`}>
          {item.logo && !titlesAsText ? (
            <img src={item.logo} alt={item.name} className={`max-h-28 w-auto object-contain ${align === "left" ? "mx-auto md:mx-0" : "mx-auto"}`} />
          ) : (
            <h1 className="font-display text-5xl leading-none tracking-tight text-fg uppercase md:text-7xl">
              {item.name}
            </h1>
          )}
          <p className={`mt-3 flex flex-wrap items-center gap-2 text-sm text-fg ${align === "left" ? "justify-center md:justify-start" : "justify-center"}`}>
            <span>{kindLabel(item.type)}</span>
            {item.year ? <span>{item.year}</span> : null}
            {item.runtime ? <span>{item.runtime}</span> : null}
            {item.imdbRating ? (
              <span className="rounded bg-badge px-1.5 py-0.5 text-[11px] font-bold text-chip-on-fg">IMDb {item.imdbRating}</span>
            ) : null}
            {item.genres?.slice(0, 3).map((genre) => (
              <span key={genre}>{genre}</span>
            ))}
          </p>
          {item.description ? (
            <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">{item.description}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
