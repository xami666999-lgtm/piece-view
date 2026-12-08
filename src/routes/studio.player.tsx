import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Shell } from "@/components/shell";
import { arabicFonts, latinFonts, usePiece } from "@/lib/store";

export const Route = createFileRoute("/studio/player")({
  component: PlayerStudio,
});

const SAMPLE = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";
const sampleLines = ["You came back.", "I said I would.", "أنت أحق لسفرك لوحدك"];

function PlayerStudio() {
  const style = usePiece((s) => s.subStyle);
  const setSubStyle = usePiece((s) => s.setSubStyle);
  const introSkip = usePiece((s) => s.introSkip);
  const setIntroSkip = usePiece((s) => s.setIntroSkip);
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewRef = useRef<HTMLVideoElement>(null);
  const [line, setLine] = useState(0);
  const [hover, setHover] = useState<{ time: number; x: number } | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setLine((n) => (n + 1) % sampleLines.length), 1800);
    return () => window.clearInterval(id);
  }, []);

  const text = sampleLines[line] || "";
  const arabic = /[\u0600-\u06FF]/.test(text);

  function scrub(clientX: number, bar: HTMLElement) {
    const video = videoRef.current;
    if (!video?.duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const time = ratio * video.duration;
    setHover({ time, x: ratio * 100 });
    if (previewRef.current) previewRef.current.currentTime = time;
  }

  return (
    <Shell>
      <main className="px-4 pt-6 pb-32 md:px-8">
        <p className="text-xs tracking-wide text-faint uppercase">Player studio</p>
        <h1 className="mt-2 text-2xl font-semibold text-fg">Try the player before you play</h1>
        <p className="mt-2 max-w-xl text-sm text-muted">The picture is Big Buck Bunny, a free Blender film, so the seek bar can show a real frame. Subtitle lines here are samples.</p>
        <div className="relative mt-5 aspect-video overflow-hidden rounded-3xl bg-bg">
          <video ref={videoRef} src={SAMPLE} muted playsInline autoPlay loop className="h-full w-full object-cover" />
          <video ref={previewRef} src={SAMPLE} muted playsInline preload="metadata" className={`pointer-events-none absolute bottom-4 w-36 rounded-xl border border-line ${hover ? "" : "hidden"}`} style={{ left: `clamp(0.5rem, calc(${hover?.x ?? 0}% - 4.5rem), calc(100% - 9.5rem))` }} />
          <p
            className="pointer-events-none absolute inset-x-8 text-center leading-snug"
            style={{
              bottom: `${style.position}%`,
              fontSize: `${style.size / 100}rem`,
              color: style.color,
              fontFamily: arabic ? style.arabicFont : style.font,
              opacity: style.brightness / 100,
              textShadow: style.outline ? "0 0 4px #000, 0 0 4px #000" : "none",
              background: style.background === "none" ? "transparent" : style.background,
            }}
          >
            {text}
          </p>
          {hover ? <span className="absolute top-3 right-3 rounded-full bg-bg px-2 py-1 text-xs text-fg">{Math.floor(hover.time / 60)}:{String(Math.floor(hover.time % 60)).padStart(2, "0")}</span> : null}
        </div>
        <div
          className="mx-auto mt-3 h-2 max-w-3xl cursor-pointer rounded-full bg-line"
          onPointerDown={(e) => scrub(e.clientX, e.currentTarget)}
          onPointerMove={(e) => { if (e.buttons) scrub(e.clientX, e.currentTarget); }}
          onPointerUp={() => {
            if (videoRef.current && hover) videoRef.current.currentTime = hover.time;
            setHover(null);
          }}
        >
          <div className="h-full rounded-full bg-fg" style={{ width: `${videoRef.current?.duration ? (videoRef.current.currentTime / videoRef.current.duration) * 100 : 0}%` }} />
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <Field label={`Size ${style.size}%`}>
            <input type="range" min={80} max={180} value={style.size} onChange={(e) => setSubStyle({ size: Number(e.target.value) })} />
          </Field>
          <Field label={`Position ${style.position}%`}>
            <input type="range" min={4} max={40} value={style.position} onChange={(e) => setSubStyle({ position: Number(e.target.value) })} />
          </Field>
          <Field label="Colour">
            <span className="flex gap-2">
              {["#f4f4f5", "#f5d76e", "#7ec8ff"].map((color) => (
                <button key={color} onClick={() => setSubStyle({ color })} className="h-8 w-8 rounded-full border border-line" style={{ background: color }} aria-label={color} />
              ))}
            </span>
          </Field>
          <Field label="Outline">
            <button onClick={() => setSubStyle({ outline: !style.outline })} className="text-sm text-fg">
              {style.outline ? "On" : "Off"}
            </button>
          </Field>
          <Field label="Background">
            <button onClick={() => setSubStyle({ background: style.background === "none" ? "#000000aa" : "none" })} className="text-sm text-fg">
              {style.background === "none" ? "None" : "Dark"}
            </button>
          </Field>
          <Field label={`Brightness ${style.brightness}%`}>
            <input type="range" min={40} max={100} value={style.brightness} onChange={(e) => setSubStyle({ brightness: Number(e.target.value) })} />
          </Field>
          <Field label="Latin font">
            <select value={style.font} onChange={(e) => setSubStyle({ font: e.target.value })} className="w-full bg-transparent text-fg">
              {latinFonts.map((font) => (
                <option key={font}>{font}</option>
              ))}
            </select>
          </Field>
          <Field label="Arabic font">
            <select value={style.arabicFont} onChange={(e) => setSubStyle({ arabicFont: e.target.value })} className="w-full bg-transparent text-fg">
              {arabicFonts.map((font) => (
                <option key={font}>{font}</option>
              ))}
            </select>
          </Field>
          <Field label={`Skip intro after ${introSkip}s`}>
            <input type="range" min={0} max={180} value={introSkip} onChange={(e) => setIntroSkip(Number(e.target.value))} />
          </Field>
          <Field label={`Delay ${style.delay}s`}>
            <input type="range" min={-5} max={5} step={0.5} value={style.delay} onChange={(e) => setSubStyle({ delay: Number(e.target.value) })} />
          </Field>
        </div>
      </main>
    </Shell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-muted">
      {label}
      <div className="mt-2">{children}</div>
    </label>
  );
}
