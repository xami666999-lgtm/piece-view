import { Link } from "@tanstack/react-router";
import { useState, type ReactNode, type WheelEvent } from "react";
import type { Title } from "@/lib/types";
import { kindLabel, usePiece } from "@/lib/store";

export function airState(item: Pick<Title, "type" | "status" | "year">) {
  if (item.type === "movie") return "RELEASED";
  const status = (item.status || "").toLowerCase();
  if (status.includes("end")) return "ENDED";
  if (/continu|return|ongoing|airing/.test(status)) return "ONGOING";
  if (item.year && /\d{4}\s*[–-]\s*$/.test(item.year)) return "ONGOING";
  if (item.year && /\d{4}\s*[–-]\s*\d{4}/.test(item.year)) return "ENDED";
  return "";
}

export function TitleMark({ name, logo, className = "" }: { name: string; logo?: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (logo && !broken) {
    return (
      <img
        src={logo}
        alt={name}
        onError={() => setBroken(true)}
        className={`max-h-32 w-auto max-w-[min(100%,36rem)] object-contain object-left md:max-h-40 ${className}`}
      />
    );
  }
  return <h1 className={`text-3xl font-semibold text-white md:text-5xl ${className}`}>{name}</h1>;
}

export function ImdbMark({ rating }: { rating?: string }) {
  if (!rating) return null;
  return (
    <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
      <span className="tabular-nums">{rating}</span>
      <span className="rounded-[3px] bg-[#f5c518] px-1 py-px text-[11px] leading-none font-black tracking-wide text-black">IMDb</span>
    </span>
  );
}

export function PosterLink({ item, onPreview }: { item: Title; onPreview?: (item: Title) => void }) {
  const titlesAsText = usePiece((s) => s.titlesAsText);
  const watchedMode = usePiece((s) => s.watchedMode);
  const done = usePiece((s) => s.progress.some((p) => p.id === item.id && p.duration > 60 && p.position / p.duration > 0.9));
  const [broken, setBroken] = useState(false);
  if (watchedMode === "hide" && done) return null;
  return (
    <Link
      to="/title/$type/$id"
      params={{ type: item.type, id: item.id }}
      className={`block w-fit shrink-0 ${watchedMode === "dim" && done ? "opacity-40" : ""}`}
      aria-label={item.name}
      onMouseEnter={() => onPreview?.(item)}
      onFocus={() => onPreview?.(item)}
      onClick={() => {
        try {
          sessionStorage.setItem("pv:card", JSON.stringify(item));
        } catch {
          /* ignore quota */
        }
      }}
    >
      <span className="poster relative block bg-[#111]">
        {item.poster && !broken ? (
          <img src={item.poster} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} />
        ) : (
          <span className="flex h-full items-end p-2 text-xs text-white">{item.name}</span>
        )}
        <span className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black via-black/80 to-transparent px-2 pt-7 pb-1.5 text-[11px] font-medium text-white">
          <span className="min-w-0 truncate">{[item.year, item.genres?.[0]].filter(Boolean).join(" · ") || kindLabel(item.type)}</span>
          {item.imdbRating ? <span className="ml-auto shrink-0 tabular-nums">{item.imdbRating}</span> : null}
        </span>
      </span>
      {titlesAsText ? <span className="mt-1 block max-w-36 truncate text-xs text-white">{item.name}</span> : null}
    </Link>
  );
}

function scrollRow(event: WheelEvent<HTMLDivElement>) {
  const row = event.currentTarget;
  if (row.scrollWidth <= row.clientWidth) return;
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
  row.scrollLeft += event.deltaY;
  event.preventDefault();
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
      {title ? (
        <div className="flex items-center justify-between px-4 md:px-8">
          <h2 className="text-base font-semibold text-white">{title}</h2>
        </div>
      ) : null}
      <div className="no-scrollbar mt-2 flex gap-2.5 overflow-x-auto px-4 pb-1 md:px-8" onWheel={scrollRow}>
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
  season,
  episodeTitle,
  episodesAfter,
  active,
  onRemove,
}: {
  name: string;
  poster?: string;
  background?: string;
  position: number;
  duration: number;
  type: Title["type"];
  id: string;
  episode?: number;
  season?: number;
  episodeTitle?: string;
  episodesAfter?: number;
  active?: boolean;
  onRemove?: () => void;
}) {
  const [art, setArt] = useState(background || poster || "");
  const left = Math.max(0, Math.round((duration - position) / 60));
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  const label = left >= 60 ? `${Math.floor(left / 60)}h ${left % 60}m left` : `${left}m left`;
  const code = season && episode ? `S${season} E${episode}` : "";
  return (
    <Link to="/title/$type/$id" params={{ type, id }} className={`land block text-left ${active ? "is-on" : ""}`}>
      {art ? <img src={art} alt="" className="h-full w-full object-cover" onError={() => setArt("")} /> : <span className="flex h-full items-end p-3 text-sm text-white">{name}</span>}
      {onRemove ? (
        <button
          type="button"
          aria-label={`Remove ${name}`}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onRemove();
          }}
          className="absolute top-2 left-2 grid h-6 w-6 place-items-center rounded-full bg-black/70 text-xs text-white"
        >
          ×
        </button>
      ) : null}
      <span className="absolute top-2 right-2 rounded-full bg-black/75 px-2 py-1 text-[11px] font-medium text-white">
        {duration > 0 ? label : kindLabel(type)}
        {typeof episodesAfter === "number" ? ` · ${episodesAfter} episodes left` : ""}
      </span>
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/70 to-transparent px-3 pt-10 pb-3">
        {code ? <span className="block text-[11px] text-zinc-300">{code}</span> : null}
        <span className="line-clamp-1 text-sm font-semibold text-white">{name}</span>
        {episodeTitle ? <span className="line-clamp-1 text-[11px] text-zinc-400">{episodeTitle}</span> : null}
      </span>
      <span className="absolute inset-x-0 bottom-0 h-0.5 bg-white/20">
        <span className="block h-full bg-accent" style={{ width: `${pct}%` }} />
      </span>
    </Link>
  );
}

export function HeroSlide({
  item,
  active,
  children,
}: {
  item: Title;
  active: boolean;
  children?: ReactNode;
}) {
  const titlesAsText = usePiece((s) => s.titlesAsText);
  const [art, setArt] = useState(item.background || item.poster || "");
  if (!active) return null;
  return (
    <div className="absolute inset-0">
      {art ? (
        <img src={art} alt="" className="h-full w-full object-cover object-center" onError={() => setArt("")} />
      ) : (
        <div className="h-full w-full bg-[#111]" />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-black via-black/55 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/10 to-black/25" />
      <div className="absolute inset-x-0 bottom-0 px-5 pb-10 md:px-12 md:pb-14">
        <div className="max-w-xl text-left">
          {titlesAsText ? (
            <h1 className="text-3xl font-semibold text-white md:text-5xl">{item.name}</h1>
          ) : (
            <TitleMark name={item.name} logo={item.logo} />
          )}
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-200">
            <ImdbMark rating={item.imdbRating} />
            <span>{[item.year, kindLabel(item.type), item.runtime, item.genres?.slice(0, 2).join(", ")].filter(Boolean).join(" · ")}</span>
          </p>
          {item.description ? <p className="mt-3 line-clamp-2 max-w-lg text-sm leading-snug text-zinc-200">{item.description}</p> : null}
          {children}
        </div>
      </div>
    </div>
  );
}
