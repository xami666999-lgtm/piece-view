import { useEffect, useRef, useState } from "react";

const LEFT = [
  ["P", 0.42],
  ["I", 0.55],
  ["E", 0.68],
  ["C", 0.81],
  ["E", 0.94],
] as const;

const RIGHT = [
  ["V", 1.18],
  ["I", 1.31],
  ["E", 1.44],
  ["W", 1.57],
] as const;

export function BootIntro({ disabled }: { disabled?: boolean }) {
  const [phase, setPhase] = useState<"off" | "play" | "out">("off");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (disabled) return;
    try {
      if (sessionStorage.getItem("pv:boot")) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        sessionStorage.setItem("pv:boot", "1");
        return;
      }
    } catch {
      return;
    }
    setPhase("play");
    const audio = new Audio("/intro.wav");
    audio.volume = 0.92;
    audioRef.current = audio;
    void audio.play().catch(() => undefined);
    const fade = window.setTimeout(() => setPhase("out"), 6200);
    let done = 0;
    function finish() {
      try {
        sessionStorage.setItem("pv:boot", "1");
      } catch {
        /* private mode */
      }
      audio.pause();
      window.clearTimeout(fade);
      window.clearTimeout(done);
      window.removeEventListener("keydown", onKey);
      setPhase("off");
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        finish();
      }
    }
    done = window.setTimeout(finish, 6800);
    window.addEventListener("keydown", onKey);
    stopRef.current = finish;
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(done);
      window.removeEventListener("keydown", onKey);
      audio.pause();
    };
  }, [disabled]);

  if (phase === "off") return null;
  return (
    <button
      type="button"
      className={`boot ${phase === "out" ? "is-out" : ""}`}
      aria-label="Piece View intro. Activate to skip."
      onClick={() => stopRef.current?.()}
    >
      <span className="boot-glow" />
      <span className="boot-streaks" aria-hidden="true" />
      <span className="boot-lockup">
        <img src="/boot-mark.png" alt="" className="boot-mark" />
        <span className="boot-word">
          {LEFT.map(([letter, at]) => (
            <span key={`l-${letter}-${at}`} className="boot-letter" style={{ animationDelay: `${at}s` }}>
              {letter}
            </span>
          ))}
          <span className="boot-gap" />
          {RIGHT.map(([letter, at]) => (
            <span key={`r-${letter}-${at}`} className="boot-letter" style={{ animationDelay: `${at}s` }}>
              {letter}
            </span>
          ))}
        </span>
      </span>
      <span className="boot-skip">Esc to skip</span>
    </button>
  );
}
