import { P2PRoom, type PeerInfo } from "@/lib/multiplayer";

export type PartySync = {
  kind: "sync";
  id: string;
  type: string;
  name: string;
  url: string;
  time: number;
  paused: boolean;
};

type Listener = (data: PartySync) => void;

let room: P2PRoom | null = null;
let code = "";
let peers: PeerInfo[] = [];
const listeners = new Set<Listener>();
const peerListeners = new Set<() => void>();

function selfId() {
  const key = "pv:party-id";
  const existing = sessionStorage.getItem(key);
  if (existing) return existing;
  const id = `p${Math.random().toString(36).slice(2, 10)}`;
  sessionStorage.setItem(key, id);
  return id;
}

export function partyCode() {
  return code;
}

export async function joinParty(next: string, name: string) {
  const clean = next.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);
  if (clean.length < 3) throw new Error("Use a code of at least 3 letters.");
  room?.close();
  code = clean;
  sessionStorage.setItem("pv:party", clean);
  room = new P2PRoom({
    room: `pv${clean}`,
    selfId: selfId(),
    name: name.slice(0, 24) || "Guest",
    onPeersChanged: (next) => {
      peers = next;
      for (const fn of peerListeners) fn();
    },
    onMessage: (_from, data) => {
      const msg = data as PartySync;
      if (!msg || msg.kind !== "sync") return;
      for (const fn of listeners) fn(msg);
    },
  });
  await room.join();
  return clean;
}

export async function setPartyVoice(on: boolean) {
  if (!room) throw new Error("Join a room first.");
  if (!on) {
    room.setVoice(null);
    return;
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  room.setVoice(stream);
}

export function leaveParty() {
  room?.setVoice(null);
  room?.close();
  room = null;
  code = "";
  peers = [];
  sessionStorage.removeItem("pv:party");
  for (const fn of peerListeners) fn();
}

export function partyPeers() {
  return peers;
}

/** Lowest id keeps the clock. Alone, this device is the host. */
export function partyIsHost() {
  if (!room || !code) return false;
  const mine = selfId();
  const ids = [mine, ...peers.map((peer) => peer.id)].filter(Boolean).sort();
  return ids[0] === mine;
}

export function sendParty(sync: PartySync) {
  room?.broadcast(sync);
}

export function onParty(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function onPartyPeers(fn: () => void) {
  peerListeners.add(fn);
  return () => {
    peerListeners.delete(fn);
  };
}
