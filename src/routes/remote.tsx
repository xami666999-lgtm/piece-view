import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";

export const Route = createFileRoute("/remote")({
  component: RemotePage,
});

type RemoteState = { name: string; paused: boolean; time: number; duration: number };

function RemotePage() {
  const [state, setState] = useState<RemoteState | null>(null);

  useEffect(() => {
    const channel = new BroadcastChannel("piece-view");
    channel.onmessage = (event) => {
      const msg = event.data as RemoteState & { kind?: string };
      if (msg?.kind === "state") setState(msg);
    };
    return () => channel.close();
  }, []);

  function send(cmd: string, time?: number) {
    const channel = new BroadcastChannel("piece-view");
    channel.postMessage({ cmd, time });
    channel.close();
  }

  return (
    <Shell>
      <main className="mx-auto max-w-lg px-4 pt-8 pb-32">
        <h1 className="text-2xl font-semibold text-fg">Remote</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Open a film in another window of this app, on this phone or on the wide layout. This screen then pauses,
          seeks, and skips the intro there. It cannot find an LG or Android TV.
        </p>
        <div className="mt-5 rounded-3xl border border-line bg-surface p-4">
          <p className="text-sm text-fg">{state?.name || "Nothing is playing in another window."}</p>
          <p className="mt-1 text-xs text-faint">
            {state ? `${state.paused ? "Paused" : "Playing"} · ${clock(state.time)} / ${clock(state.duration)}` : "Waiting"}
          </p>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={() => send("toggle")} className="h-11 flex-1 rounded-full bg-chip-on text-sm font-semibold text-chip-on-fg">
              Play / pause
            </button>
            <button type="button" onClick={() => send("skip")} className="h-11 rounded-full bg-chip px-4 text-sm text-fg">
              Skip intro
            </button>
          </div>
          <input
            type="range"
            className="mt-4 w-full"
            min={0}
            max={state?.duration || 0}
            value={state?.time || 0}
            onChange={(e) => send("seek", Number(e.target.value))}
          />
        </div>
        <Link to="/settings" className="mt-4 inline-block text-sm text-muted">
          Settings
        </Link>
      </main>
    </Shell>
  );
}

function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
