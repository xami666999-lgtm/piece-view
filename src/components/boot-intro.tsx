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
  const audioRef = useRef<{ pause: () => void } | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (disabled) return;
    try {
      if (sessionStorage.getItem("pv:boot-122")) return;
    } catch {
      return;
    }
    setPhase("play");
    const audio = playSting();
    audioRef.current = audio;
    const fade = window.setTimeout(() => setPhase("out"), 2000);
    let done = 0;
    function finish() {
      try {
        sessionStorage.setItem("pv:boot-122", "1");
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
    done = window.setTimeout(finish, 2500);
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

/** Original short hit. Not a copy of anyone else's audio logo. */
function playSting() {
  const ctx = new AudioContext();
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.85, now);
  master.connect(ctx.destination);
  const sub = ctx.createOscillator();
  sub.type = "sine";
  sub.frequency.setValueAtTime(98, now);
  sub.frequency.exponentialRampToValueAtTime(38, now + 0.55);
  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(0.0001, now);
  subGain.gain.exponentialRampToValueAtTime(0.9, now + 0.02);
  subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
  sub.connect(subGain);
  subGain.connect(master);
  sub.start(now);
  sub.stop(now + 1.6);
  const tone = ctx.createOscillator();
  tone.type = "triangle";
  tone.frequency.setValueAtTime(174, now + 0.05);
  tone.frequency.exponentialRampToValueAtTime(220, now + 0.35);
  const toneGain = ctx.createGain();
  toneGain.gain.setValueAtTime(0.0001, now);
  toneGain.gain.exponentialRampToValueAtTime(0.22, now + 0.16);
  toneGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
  tone.connect(toneGain);
  toneGain.connect(master);
  tone.start(now + 0.04);
  tone.stop(now + 1.3);
  const count = Math.floor(ctx.sampleRate * 0.28);
  const buffer = ctx.createBuffer(1, count, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < count; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / count);
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(280, now);
  filter.frequency.exponentialRampToValueAtTime(1400, now + 0.22);
  noise.connect(filter);
  filter.connect(master);
  noise.start(now);
  return {
    pause() {
      void ctx.close();
    },
  };
}
