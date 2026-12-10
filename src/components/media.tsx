import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode, type WheelEvent } from "react";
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

export function PosterLink({ item, plain = false, wide = false, onPreview }: { item: Title; onPreview?: (item: Title) => void; plain?: boolean; wide?: boolean }) {
  const watchedMode = usePiece((s) => s.watchedMode);
  const done = usePiece((s) => s.progress.some((p) => p.id === item.id && p.duration > 60 && p.position / p.duration > 0.9));
  const [broken, setBroken] = useState(false);
  if (watchedMode === "hide" && done) return null;

  return (
    <div
      className={plain ? "tile w-full min-w-0" : wide ? "w-[20rem] shrink-0" : "w-[11rem] shrink-0"}
      onMouseEnter={() => onPreview?.(item)}
      onFocus={() => onPreview?.(item)}
    >
      <Link
        to="/title/$type/$id"
        params={{ type: item.type, id: item.id }}
        className="block"
        aria-label={item.name}
        onClick={() => {
          try {
            sessionStorage.setItem("pv:card", JSON.stringify(item));
          } catch {
            /* ignore quota */
          }
        }}
      >
        <span className="poster relative block overflow-hidden bg-[#111]" style={{ width: "100%", aspectRatio: wide ? "16 / 9" : "2 / 3" }}>
          {item.poster && !broken ? (
            <img src={item.poster} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="block h-full w-full object-cover" onError={() => setBroken(true)} />
          ) : (
            <span className="flex h-full items-end p-2 text-xs text-white">{item.name}</span>
          )}
          {done ? <span className="absolute top-1.5 right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-black/75 px-1 text-[11px] text-white">✓</span> : null}
        </span>
        <span className="mt-1.5 block max-w-full truncate text-[13px] font-medium leading-4 text-white">{item.name}</span>
        <span className="mt-0.5 block max-w-full truncate text-[12px] leading-4 text-zinc-500">
          {plain
            ? item.year ? String(item.year).slice(0, 4) : "\u00a0"
            : [item.year ? String(item.year).slice(0, 4) : "", item.genres?.[0]].filter(Boolean).join(" · ") || "\u00a0"}
        </span>
      </Link>
    </div>
  );
}

function scrollRow(event: WheelEvent<HTMLDivElement>) {
  const row = event.currentTarget;
  if (row.scrollWidth <= row.clientWidth) return;
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
  if (!event.shiftKey) return;
  row.scrollLeft += event.deltaY;
}

export function Row({
  id,
  title,
  items,
  onPreview,
  onHide,
}: {
  id?: string;
  title?: string;
  items: Title[];
  onPreview?: (item: Title) => void;
  onHide?: () => void;
}) {
  const wide = usePiece((s) => s.extra.rowLook) === "wide";
  if (!items.length) return null;
  return (
    <section id={id} className="mt-7">
      {title ? (
        <div className="flex items-center justify-between px-4 md:px-8">
          <h2 className="text-[1.25rem] font-semibold tracking-tight text-white">{title}</h2>
          {onHide ? (
            <button type="button" onClick={onHide} className="text-xs text-zinc-500 hover:text-white">
              Hide
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="row-scroll no-scrollbar mt-2.5 flex items-start gap-3 overflow-x-auto px-4 pt-1 pb-4 md:px-8" onWheel={scrollRow}>
        {items.map((item) => (
          <PosterLink key={`${item.type}-${item.id}`} item={item} onPreview={onPreview} wide={wide} />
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
  episodeId,
  streamUrl,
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
  episodeId?: string;
  streamUrl?: string;
  active?: boolean;
  onRemove?: () => void;
}) {
  const navigate = useNavigate();
  const [art, setArt] = useState(background || poster || "");
  const left = Math.max(0, Math.round((duration - position) / 60));
  const hours = Math.floor(Math.max(0, duration - position) / 3600);
  const mins = left % 60;
  const pct = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;
  const show = type !== "movie";
  const badge = show ? "Next Up" : hours > 0 ? `${hours}h ${mins}m left` : `${left}m left`;
  const meta = [itemGenre(genres), year ? String(year).slice(0, 4) : "", imdbRating].filter(Boolean).join(" · ");
  return (
    <div className="w-[19rem] shrink-0 md:w-[22rem]">
      <Link
        to="/title/$type/$id"
        params={{ type, id }}
        onClick={(event) => {
          try {
            const resume = { season: season || 0, episode: episode || 0, position, episodeId: episodeId || "" };
            sessionStorage.setItem("pv:resume", JSON.stringify(resume));
            const url = (streamUrl || "").trim();
            if (/^https?:\/\//i.test(url) || url.startsWith("blob:")) {
              event.preventDefault();
              sessionStorage.setItem(
                "pv:play",
                JSON.stringify({
                  url,
                  type,
                  id,
                  name,
                  poster,
                  background,
                  season,
                  episode,
                  episodeTitle,
                  episodeId,
                  resume: position,
                }),
              );
              void navigate({ to: "/watch/$type/$id", params: { type, id } });
              return;
            }
            sessionStorage.setItem("pv:autoplay", `${type}:${id}`);
          } catch {
            /* the title page still opens */
          }
        }}
        className="block overflow-hidden rounded-[4px] bg-[#141414]"
      >
        <span className="relative block overflow-hidden" style={{ aspectRatio: "16 / 9" }}>
          {art ? <img src={art} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" onError={() => setArt("")} /> : <span className="flex h-full items-end p-3 text-sm text-white">{name}</span>}
          <span className="absolute top-2 right-2 z-[1] rounded bg-black/80 px-2 py-0.5 text-[12px] font-medium text-white">{badge}</span>
          {onRemove ? (
            <button
              type="button"
              aria-label={`Remove ${name}`}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onRemove();
              }}
              className="absolute top-2 left-2 z-[1] grid h-6 w-6 place-items-center rounded bg-black/70 text-xs text-white"
            >
              ×
            </button>
          ) : null}
          <span className="absolute inset-x-0 bottom-0 z-[1] bg-gradient-to-t from-black via-black/70 to-transparent px-3 pt-8 pb-2">
            {show ? (
              <>
                <p className="text-[12px] leading-4 text-zinc-300">{season && episode ? `S${season} E${episode}` : "Continue"}</p>
                <p className="truncate text-[15px] font-semibold leading-5 text-white">{name}</p>
              </>
            ) : (
              <span className="flex items-end justify-between gap-3">
                <span className="truncate text-[15px] font-semibold text-white">{name}</span>
                {meta ? <span className="shrink-0 truncate text-[12px] text-zinc-300">{meta}</span> : null}
              </span>
            )}
          </span>
          <span className="absolute inset-x-0 bottom-0 z-[2] h-[3px] bg-white/25">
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
  const kenBurns = usePiece((s) => s.extra.kenBurns);
  const wideSrc = item.background || (item.id.startsWith("tt") ? `https://images.metahub.space/background/medium/${item.id}/img` : "");
  const [wide, setWide] = useState(wideSrc);
  const [art, setArt] = useState(item.poster || "");
  useEffect(() => {
    setWide(wideSrc);
    setArt(item.poster || "");
  }, [item.id, item.background, item.poster, item.logo, item.name, wideSrc]);
  if (!active) return null;
  const backdrop = wide || "";
  return (
    <div className="absolute inset-0 bg-[#111]">
      {backdrop ? (
        <img
          key={backdrop}
          src={backdrop}
          alt=""
          referrerPolicy="no-referrer"
          fetchPriority="high"
          decoding="async"
          className={`absolute inset-0 h-full w-full object-cover object-center ${kenBurns ? "pv-ken" : ""}`}
          onLoad={(event) => {
            if (event.currentTarget.naturalWidth > 0 && event.currentTarget.naturalWidth < 80) setWide("");
          }}
          onError={() => setWide("")}
        />
      ) : null}
      {art && !backdrop ? (
        <img
          src={art}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-y-0 right-[6%] h-full w-[min(42vw,26rem)] object-contain object-right drop-shadow-2xl"
          onError={() => setArt("")}
        />
      ) : null}
      <div className="absolute inset-0 bg-gradient-to-r from-black via-black/75 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/10 to-black/25" />
      <div className="absolute inset-x-0 top-[26%] z-[2] px-5 md:top-[30%] md:px-14">
        <div className="max-w-xl text-left">
          {kicker ? <p className="mb-2 text-xs font-semibold tracking-[0.16em] text-white/70">{kicker}</p> : null}
          {titlesAsText ? (
            <h1 className="text-4xl font-semibold tracking-tight text-white md:text-6xl">{item.name}</h1>
          ) : (
            <TitleMark name={item.name} logo={item.logo} />
          )}
          <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-white/90">
            {item.year ? <span>{String(item.year).slice(0, 4)}</span> : null}
            {item.year ? <span className="text-white/40">·</span> : null}
            <ImdbMark rating={item.imdbRating} />
            {item.genres?.length ? <span className="text-white/40">·</span> : null}
            {item.genres?.length ? <span>{item.genres.slice(0, 3).join(", ")}</span> : null}
          </p>
          {item.description ? <p className="mt-3 line-clamp-3 max-w-lg text-sm leading-relaxed text-white/80">{item.description}</p> : null}
          {children}
        </div>
      </div>
    </div>
  );
}
