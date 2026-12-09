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
      if (sessionStorage.getItem("pv:boot-123")) return;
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
        sessionStorage.setItem("pv:boot-123", "1");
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

/** Original cinematic logo hit: a short double thud, not a copied audio logo. */
function playSting() {
  const ctx = new AudioContext();
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.72, now);
  master.connect(ctx.destination);

  function thud(at: number, freq: number, body: number) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq * 0.62), at + 0.42);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(body, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 1.15);
    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + 1.2);
  }

  function knock(at: number) {
    const count = Math.floor(ctx.sampleRate * 0.09);
    const buffer = ctx.createBuffer(1, count, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < count; i += 1) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / count, 2);
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 180;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.55, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.09);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    noise.start(at);
    noise.stop(at + 0.1);
  }

  knock(now);
  thud(now, 52, 0.95);
  knock(now + 0.16);
  thud(now + 0.16, 78, 0.55);
  const bloom = ctx.createOscillator();
  bloom.type = "triangle";
  bloom.frequency.setValueAtTime(156, now + 0.08);
  const bloomGain = ctx.createGain();
  bloomGain.gain.setValueAtTime(0.0001, now);
  bloomGain.gain.exponentialRampToValueAtTime(0.08, now + 0.2);
  bloomGain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
  bloom.connect(bloomGain);
  bloomGain.connect(master);
  bloom.start(now + 0.05);
  bloom.stop(now + 1.35);
  return {
    pause() {
      void ctx.close();
    },
  };
}
