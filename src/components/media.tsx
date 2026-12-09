import { Link } from "@tanstack/react-router";
import { Play, Plus } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type WheelEvent } from "react";
import { createPortal } from "react-dom";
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

let hoverTicket = 0;
const hoverListeners = new Set<() => void>();

function claimHover() {
  hoverTicket += 1;
  const mine = hoverTicket;
  for (const fn of hoverListeners) fn();
  return mine;
}

function hoverStill(mine: number) {
  return mine > 0 && hoverTicket === mine;
}

function watchHover(fn: () => void) {
  hoverListeners.add(fn);
  return () => {
    hoverListeners.delete(fn);
  };
}

export function PosterLink({ item, onPreview }: { item: Title; onPreview?: (item: Title) => void }) {
  const watchedMode = usePiece((s) => s.watchedMode);
  const done = usePiece((s) => s.progress.some((p) => p.id === item.id && p.duration > 60 && p.position / p.duration > 0.9));
  const saved = usePiece((s) => s.library.some((row) => row.id === item.id && row.type === item.type));
  const toggleLibrary = usePiece((s) => s.toggleLibrary);
  const [broken, setBroken] = useState(false);
  const [box, setBox] = useState<DOMRect | null>(null);
  const [showTrailer, setShowTrailer] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const openTimer = useRef<number | null>(null);
  const ticket = useRef(0);
  const [, redraw] = useState(0);
  useEffect(() => watchHover(() => redraw((n) => n + 1)), []);
  if (watchedMode === "hide" && done) return null;

  function remember() {
    try {
      sessionStorage.setItem("pv:card", JSON.stringify(item));
    } catch {
      /* ignore quota */
    }
  }

  function armOpen(target: HTMLElement) {
    if (openTimer.current) window.clearTimeout(openTimer.current);
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    const rect = target.getBoundingClientRect();
    openTimer.current = window.setTimeout(() => {
      ticket.current = claimHover();
      setBox(rect);
      setShowTrailer(false);
      if (item.trailer) window.setTimeout(() => setShowTrailer(true), 700);
    }, 420);
    onPreview?.(item);
  }

  function armClose() {
    if (openTimer.current) window.clearTimeout(openTimer.current);
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setBox(null);
      setShowTrailer(false);
    }, 160);
  }

  return (
    <div className={`w-fit shrink-0 ${watchedMode === "dim" && done ? "opacity-40" : ""}`} onMouseEnter={(event) => armOpen(event.currentTarget)} onMouseLeave={armClose} onFocus={() => onPreview?.(item)}>
      <Link
        to="/title/$type/$id"
        params={{ type: item.type, id: item.id }}
        className="block"
        aria-label={item.name}
        onClick={remember}
      >
        <span className="poster relative block bg-[#111]">
          {item.poster && !broken ? (
            <img src={item.poster} alt="" className="h-full w-full object-cover" onError={() => setBroken(true)} />
          ) : (
            <span className="flex h-full items-end p-2 text-xs text-white">{item.name}</span>
          )}
        </span>
        <span className="mt-1 block max-w-[8.6rem] truncate text-xs text-zinc-200">{item.name}</span>
        {[item.year, item.genres?.[0], item.imdbRating].filter(Boolean).length ? (
          <span className="block max-w-[8.6rem] truncate text-[11px] text-zinc-500">
            {[item.year, item.genres?.[0], item.imdbRating].filter(Boolean).join(" | ")}
          </span>
        ) : null}
      </Link>
      {box && hoverStill(ticket.current) && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed z-50 w-[22rem] overflow-hidden rounded-xl bg-[#181818] text-white shadow-2xl"
              style={{
                top: Math.min(window.innerHeight - 280, Math.max(72, box.top - 36)),
                left: Math.min(window.innerWidth - 364, Math.max(12, box.left - 28)),
              }}
              onMouseEnter={() => {
                if (closeTimer.current) window.clearTimeout(closeTimer.current);
              }}
              onMouseLeave={armClose}
            >
              <div className="relative aspect-video bg-black">
                {showTrailer && item.trailer && !item.trailer.startsWith("http") ? (
                  <iframe title="" src={`https://www.youtube-nocookie.com/embed/${item.trailer}?autoplay=1&mute=1&controls=0&rel=0`} className="h-full w-full" allow="autoplay" />
                ) : item.background || item.poster ? (
                  <img src={item.background && item.background !== item.poster ? item.background : item.poster} alt="" className="h-full w-full object-cover" />
                ) : null}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#181818] to-transparent px-3 pt-8 pb-2">
                  <p className="truncate text-sm font-semibold">{item.name}</p>
                </div>
              </div>
              <div className="px-3 pt-2 pb-3">
                <div className="flex items-center gap-2">
                  <Link
                    to="/title/$type/$id"
                    params={{ type: item.type, id: item.id }}
                    aria-label={`Play ${item.name}`}
                    onClick={() => {
                      remember();
                      sessionStorage.setItem("pv:autoplay", `${item.type}:${item.id}`);
                    }}
                    className="grid h-9 w-9 place-items-center rounded-full bg-white text-black"
                  >
                    <Play size={16} fill="currentColor" />
                  </Link>
                  <button
                    type="button"
                    aria-label={saved ? "Remove from list" : "Add to list"}
                    onClick={() => toggleLibrary(item)}
                    className="grid h-9 w-9 place-items-center rounded-full border border-white/30 text-white"
                  >
                    <Plus size={16} className={saved ? "rotate-45" : ""} />
                  </button>
                  <span className="ml-auto text-xs text-zinc-300">{item.imdbRating ? `${item.imdbRating} IMDb` : kindLabel(item.type)}</span>
                </div>
                <p className="mt-2 truncate text-xs font-semibold tracking-wide text-zinc-300">
                  {item.type === "movie" ? "MOVIE" : item.type === "anime" ? "ANIME" : "TV SERIES"}
                  {item.episodes ? ` · ${item.episodes} Episodes` : ""}
                </p>
                {item.genres?.length ? <p className="mt-1 truncate text-xs text-zinc-400">{item.genres.slice(0, 3).join(" · ")}</p> : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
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
  const code = season && episode ? `S${season} E${episode}` : "";
  const caption = [code, episodeTitle].filter(Boolean).join(" · ");
  return (
    <div className="w-[19rem] shrink-0 md:w-[24rem]">
      <Link to="/title/$type/$id" params={{ type, id }} className={`relative block aspect-video overflow-hidden rounded-xl bg-[#1a1a1a] ${active ? "outline outline-2 outline-[#e50914]" : ""}`}>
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
            className="absolute top-2 right-2 grid h-7 w-7 place-items-center rounded-full bg-black/70 text-sm text-white"
          >
            ×
          </button>
        ) : null}
        {duration > 1 ? <span className="absolute top-2 left-2 rounded-md bg-black/80 px-2 py-1 text-[12px] font-semibold text-white">{left}m left</span> : null}
        <span className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
          <span className="block h-full bg-[#e50914]" style={{ width: `${pct}%` }} />
        </span>
      </Link>
      <p className="mt-2 truncate text-sm font-semibold text-white">{name}</p>
      {caption ? <p className="truncate text-xs text-zinc-400">{caption}</p> : null}
    </div>
  );
}

export function HeroSlide({
  item,
  active,
  kicker,
  children,
}: {
  item: Title;
  active: boolean;
  kicker?: string;
  children?: ReactNode;
}) {
  const titlesAsText = usePiece((s) => s.titlesAsText);
  const banner = item.background && item.background !== item.poster ? item.background : "";
  const [wide, setWide] = useState(banner);
  const [art, setArt] = useState(item.poster || "");
  if (!active) return null;
  return (
    <div className="absolute inset-0">
      {wide ? (
        <img src={wide} alt="" className="h-full w-full object-cover object-[center_20%]" onError={() => setWide("")} />
      ) : art ? (
        <>
          <img src={art} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl" />
          <img src={art} alt="" className="relative z-[1] mx-auto h-full max-w-[16rem] object-contain py-6" onError={() => setArt("")} />
        </>
      ) : (
        <div className="h-full w-full bg-[#111]" />
      )}
      <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/35 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-transparent to-black" />
      <div className="absolute inset-x-0 top-0 z-[2] px-5 pt-6 md:px-12 md:pt-8">
        <div className="max-w-xl text-left">
          {kicker ? <p className="mb-2 text-xs font-semibold tracking-[0.16em] text-[#e50914]">{kicker}</p> : null}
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
