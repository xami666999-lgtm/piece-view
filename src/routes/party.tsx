import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { joinParty, leaveParty, onPartyPeers, partyCode, partyPeers, setPartyVoice } from "@/lib/party";
import { usePiece } from "@/lib/store";

export const Route = createFileRoute("/party")({
  component: PartyPage,
});

function PartyPage() {
  const profile = usePiece((s) => s.profile);
  const [code, setCode] = useState(partyCode() || "view");
  const [joined, setJoined] = useState(partyCode());
  const [peers, setPeers] = useState(partyPeers());
  const [voice, setVoice] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => onPartyPeers(() => setPeers(partyPeers())), []);

  useEffect(() => {
    const saved = sessionStorage.getItem("pv:party");
    if (!saved || partyCode()) return;
    void joinParty(saved, profile?.name || "Guest")
      .then((next) => {
        setJoined(next);
        setCode(next);
        setPeers(partyPeers());
      })
      .catch(() => undefined);
  }, [profile?.name]);

  async function join() {
    setNote("");
    try {
      const next = await joinParty(code, profile?.name || "Guest");
      setJoined(next);
      setPeers(partyPeers());
      setNote("Joined. Open a title and press Play. Leave this page open in the background if the connection drops.");
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Could not join.");
    }
  }

  return (
    <Shell>
      <main className="mx-auto max-w-lg px-4 pt-8 pb-32">
        <Link to="/settings" className="text-sm text-muted">
          Settings
        </Link>
        <h1 className="mt-3 text-3xl font-semibold text-fg">Watch party</h1>
        <p className="mt-2 text-sm text-muted">{note || "Share the code with one other person. Both press Join, then play a title. The person who joined first leads playback. This is not the same-device remote."}</p>
        <label className="mt-5 block text-sm text-muted">
          Room code
          <input value={code} onChange={(e) => setCode(e.target.value)} className="mt-2 h-12 w-full rounded-2xl border border-line bg-surface px-4 text-fg outline-none" />
        </label>
        <div className="mt-4 flex gap-2">
          <button onClick={() => void join()} className="h-11 flex-1 rounded-full bg-chip-on text-sm font-semibold text-chip-on-fg">
            Join
          </button>
          <button
            onClick={() => {
              leaveParty();
              setJoined("");
              setPeers([]);
            }}
            className="h-11 rounded-full bg-chip px-4 text-sm text-fg"
          >
            Leave
          </button>
        </div>
        {joined ? (
          <button
            type="button"
            className="mt-4 h-11 rounded-full bg-chip px-4 text-sm text-fg"
            onClick={() => {
              void setPartyVoice(!voice)
                .then(() => {
                  setVoice((on) => !on);
                  setNote(voice ? "Microphone off." : "Microphone on for this room.");
                })
                .catch((err: unknown) => setNote(err instanceof Error ? err.message : "The microphone did not start."));
            }}
          >
            {voice ? "Mute voice" : "Share microphone"}
          </button>
        ) : null}
        <ul className="mt-3 text-sm text-muted">
          {peers.length ? peers.map((peer) => (
            <li key={peer.id}>
              {peer.name || "Guest"} · {peer.connectionState}
              {peer.connectionState === "failed" ? " — this network blocked the direct connection" : ""}
            </li>
          )) : <li>No one else yet.</li>}
        </ul>
      </main>
    </Shell>
  );
}
