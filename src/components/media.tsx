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

export function PosterLink({ item, onPreview, plain = false }: { item: Title; onPreview?: (item: Title) => void; plain?: boolean }) {
  const watchedMode = usePiece((s) => s.watchedMode);
  const done = usePiece((s) => s.progress.some((p) => p.id === item.id && p.duration > 60 && p.position / p.duration > 0.9));
  const saved = usePiece((s) => s.library.some((row) => row.id === item.id && row.type === item.type));
  const toggleLibrary = usePiece((s) => s.toggleLibrary);
  const [broken, setBroken] = useState(false);
  const [box, setBox] = useState<DOMRect | null>(null);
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
    }, 160);
    onPreview?.(item);
  }

  function armClose() {
    if (openTimer.current) window.clearTimeout(openTimer.current);
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setBox(null);
    }, 160);
  }

  return (
    <div className={`${plain ? "tile w-full min-w-0" : "w-fit shrink-0"} ${watchedMode === "dim" && done ? "opacity-40" : ""}`} onMouseEnter={(event) => { if (!plain) armOpen(event.currentTarget); }} onMouseLeave={() => { if (!plain) armClose(); }} onFocus={() => { if (!plain) onPreview?.(item); }}>
      <Link
        to="/title/$type/$id"
        params={{ type: item.type, id: item.id }}
        className="block"
        aria-label={item.name}
        onClick={remember}
      >
        <span className="poster relative block bg-[#111]">
          {item.poster && !broken ? (
            <img src={item.poster} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" onError={() => setBroken(true)} />
          ) : (
            <span className="flex h-full items-end p-2 text-xs text-white">{item.name}</span>
          )}
        </span>
        <span className="mt-1.5 block truncate text-[13px] font-medium leading-tight text-white">{item.name}</span>
        <span className="mt-0.5 block truncate text-[12px] leading-tight text-zinc-500">
          {plain
            ? item.year ? String(item.year).slice(0, 4) : "\u00a0"
            : [item.year ? String(item.year).slice(0, 4) : "", item.genres?.[0], item.imdbRating].filter(Boolean).join(" · ") || "\u00a0"}
        </span>
      </Link>
      {box && !plain && hoverStill(ticket.current) && typeof document !== "undefined"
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
                {item.background || item.poster ? (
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
    <section id={id} className="mt-8 [content-visibility:auto]">
      {title ? (
        <div className="flex items-center justify-between px-4 md:px-8">
          <h2 className="text-[1.15rem] font-semibold tracking-tight text-white">{title}</h2>
        </div>
      ) : null}
      <div className="no-scrollbar mt-2 flex items-start gap-3 overflow-x-auto px-4 pt-1 pb-4 md:px-8" onWheel={scrollRow}>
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
  genres,
  year,
  imdbRating,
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
  genres?: string[];
  year?: string;
  imdbRating?: string;
  episodesAfter?: number;
  active?: boolean;
  onRemove?: () => void;
}) {
  const [art, setArt] = useState(background || poster || "");
  const left = Math.max(0, Math.round((duration - position) / 60));
  const hours = Math.floor(Math.max(0, duration - position) / 3600);
  const mins = left % 60;
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  const show = type !== "movie";
  const badge = show ? "Next Up" : hours > 0 ? `${hours}h ${mins}m left` : `${left}m left`;
  const meta = [itemGenre(genres), year ? String(year).slice(0, 4) : "", imdbRating].filter(Boolean).join(" · ");
  return (
    <div className="w-[18.5rem] shrink-0 md:w-[22rem]">
      <Link to="/title/$type/$id" params={{ type, id }} className={`relative block overflow-hidden rounded-[4px] bg-[#141414] ${active ? "outline outline-2 outline-[#a050f8]" : ""}`}>
        <span className="relative block aspect-video">
          {art ? <img src={art} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={() => setArt("")} /> : <span className="flex h-full items-end p-3 text-sm text-white">{name}</span>}
          <span className="absolute top-2 right-2 rounded bg-black/80 px-2 py-0.5 text-[12px] font-medium text-white">{badge}</span>
          {onRemove ? (
            <button
              type="button"
              aria-label={`Remove ${name}`}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onRemove();
              }}
              className="absolute top-2 left-2 grid h-6 w-6 place-items-center rounded bg-black/70 text-xs text-white opacity-0 transition-opacity hover:opacity-100 focus:opacity-100"
            >
              ×
            </button>
          ) : null}
          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent px-3 pt-10 pb-2.5">
            {show ? (
              <>
                <p className="text-[12px] leading-tight text-zinc-300">{season && episode ? `S${season} E${episode}` : "Next"}</p>
                <p className="truncate text-[15px] font-semibold leading-tight text-white">{name}</p>
                {episodeTitle ? <p className="truncate text-[12px] text-zinc-300">{episodeTitle}</p> : null}
              </>
            ) : (
              <span className="flex items-end justify-between gap-3">
                <span className="truncate text-[15px] font-semibold text-white">{name}</span>
                {meta ? <span className="shrink-0 text-[12px] text-zinc-300">{meta}</span> : null}
              </span>
            )}
          </span>
          <span className="absolute inset-x-0 bottom-0 h-[3px] bg-white/20">
            <span className="block h-full bg-white" style={{ width: `${pct}%` }} />
          </span>
        </span>
      </Link>
    </div>
  );
}

function itemGenre(genres?: string[]) {
  return genres?.[0] || "";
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
  const wideSrc = item.background || (item.id.startsWith("tt") ? `https://images.metahub.space/background/medium/${item.id}/img` : "");
  const [wide, setWide] = useState(wideSrc);
  const [art, setArt] = useState(item.poster || "");
  if (!active) return null;
  const backdrop = wide && wide !== art ? wide : "";
  return (
    <div className="absolute inset-0 bg-[#111]">
      {art ? (
        <img src={art} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full scale-105 object-cover blur-[2px]" onError={() => setArt("")} />
      ) : null}
      {backdrop ? (
        <img
          src={backdrop}
          alt=""
          referrerPolicy="no-referrer"
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-[center_20%]"
          onError={() => setWide("")}
        />
      ) : null}
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/35 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/25" />
      <div className="absolute inset-x-0 top-0 z-[2] px-5 pt-6 md:px-12 md:pt-8">
        <div className="max-w-xl text-left">
          {kicker ? <p className="mb-2 text-xs font-semibold tracking-[0.16em] text-[#a050f8]">{kicker}</p> : null}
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
