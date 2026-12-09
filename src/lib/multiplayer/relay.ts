/**
 * Watch-party signaling over a public MQTT broker.
 * The app's own /api/rtc cannot share a room across hosts, so peers meet here.
 * Presence is one retained message per peer. Signals are not retained.
 * This file does not import the WebRTC room (that would be a cycle).
 */

export type RelayPeer = { id: string; name: string };
export type RelaySignal = {
  id: number;
  from: string;
  kind: "offer" | "answer" | "ice";
  payload: unknown;
};

const BROKERS = ["wss://broker.hivemq.com:8884/mqtt", "wss://broker.emqx.io:8084/mqtt"];
const PRESENCE_MS = 25_000;
const HEARTBEAT_MS = 8_000;
const PING_MS = 25_000;
const CONNECT_MS = 6_000;

type PeerSlot = RelayPeer & { seen: number };

let session = 0;
let socket: WebSocket | null = null;
let ready = false;
let intentional = false;
let buffer = new Uint8Array(0);
let heart: ReturnType<typeof setInterval> | null = null;
let ping: ReturnType<typeof setInterval> | null = null;
let nextId = 1;
const peers = new Map<string, PeerSlot>();
const inbox: RelaySignal[] = [];
const current = { room: "", id: "", name: "" };

function safeRoom(room: string) {
  const clean = room.replace(/[^A-Za-z0-9]/g, "").slice(0, 24);
  if (clean.length < 3) throw new Error("That party code cannot be used.");
  return clean;
}

function safeId(id: string) {
  const clean = id.replace(/[^A-Za-z0-9]/g, "").slice(0, 32);
  if (!clean) throw new Error("This device has no party id.");
  return clean;
}

function base() {
  return `pieceview/p/${current.room}`;
}

function concat(parts: Uint8Array[]) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function mqttStr(value: string) {
  const bytes = new TextEncoder().encode(value);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function remaining(length: number) {
  const bytes: number[] = [];
  do {
    let byte = length % 128;
    length = Math.floor(length / 128);
    if (length > 0) byte |= 0x80;
    bytes.push(byte);
  } while (length > 0);
  return new Uint8Array(bytes);
}

function packet(header: number, body: Uint8Array) {
  const rem = remaining(body.length);
  const out = new Uint8Array(1 + rem.length + body.length);
  out[0] = header;
  out.set(rem, 1);
  out.set(body, 1 + rem.length);
  return out;
}

function connectPacket() {
  const flags = 0x02 | 0x04 | 0x20;
  const id = `pv${Math.random().toString(36).slice(2, 12)}`;
  return packet(
    0x10,
    concat([
      mqttStr("MQTT"),
      new Uint8Array([4, flags, 0x00, 60]),
      mqttStr(id),
      mqttStr(`${base()}/e/${current.id}`),
      mqttStr(""),
    ]),
  );
}

function subscribePacket() {
  return packet(0x82, concat([new Uint8Array([0x00, 0x01]), mqttStr(`${base()}/#`), new Uint8Array([0])]));
}

function publishPacket(topic: string, payload: string, retain: boolean) {
  const topicBytes = mqttStr(topic);
  const body = new TextEncoder().encode(payload);
  const framed = new Uint8Array(topicBytes.length + body.length);
  framed.set(topicBytes, 0);
  framed.set(body, topicBytes.length);
  return packet(retain ? 0x31 : 0x30, framed);
}

function send(bytes: Uint8Array) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(bytes);
}

function publishPresence(clear: boolean) {
  if (!current.id) return;
  const topic = `${base()}/e/${current.id}`;
  send(clear ? publishPacket(topic, "", true) : publishPacket(topic, JSON.stringify({ id: current.id, name: current.name, t: Date.now() }), true));
}

function stopTimers() {
  if (heart) clearInterval(heart);
  if (ping) clearInterval(ping);
  heart = null;
  ping = null;
}

function startTimers(gen: number) {
  stopTimers();
  heart = setInterval(() => {
    if (gen !== session) return;
    publishPresence(false);
    const now = Date.now();
    for (const [id, peer] of peers) {
      if (now - peer.seen > PRESENCE_MS) peers.delete(id);
    }
  }, HEARTBEAT_MS);
  ping = setInterval(() => {
    if (gen !== session) return;
    send(new Uint8Array([0xc0, 0x00]));
  }, PING_MS);
}

function readStr(body: Uint8Array, offset: number) {
  if (offset + 2 > body.length) return null;
  const len = (body[offset] << 8) | body[offset + 1];
  const end = offset + 2 + len;
  if (end > body.length) return null;
  return { text: new TextDecoder().decode(body.subarray(offset + 2, end)), next: end };
}

function takePacket(): { type: number; flags: number; body: Uint8Array } | null {
  if (buffer.length < 2) return null;
  let value = 0;
  let multiplier = 1;
  let bytes = 0;
  for (let i = 1; i < buffer.length && bytes < 4; i++) {
    const byte = buffer[i];
    value += (byte & 127) * multiplier;
    bytes += 1;
    multiplier *= 128;
    if ((byte & 128) === 0) {
      const total = 1 + bytes + value;
      if (buffer.length < total) return null;
      const body = buffer.slice(1 + bytes, total);
      const header = buffer[0];
      buffer = buffer.slice(total);
      return { type: header >> 4, flags: header & 0x0f, body };
    }
  }
  if (bytes >= 4) throw new Error("Bad room packet.");
  return null;
}

function onPublish(flags: number, body: Uint8Array) {
  const topic = readStr(body, 0);
  if (!topic) return;
  let offset = topic.next;
  const qos = (flags >> 1) & 0x03;
  if (qos > 0) offset += 2;
  if (offset > body.length) return;
  const payload = new TextDecoder().decode(body.subarray(offset));
  const root = base();
  if (topic.text.startsWith(`${root}/e/`)) {
    const id = topic.text.slice(root.length + 3);
    if (!id || id === current.id) return;
    if (!payload) {
      peers.delete(id);
      return;
    }
    try {
      const row = JSON.parse(payload) as { name?: string };
      peers.set(id, { id, name: String(row.name || "Guest").slice(0, 24), seen: Date.now() });
    } catch {
      peers.delete(id);
    }
    return;
  }
  if (topic.text !== `${root}/s`) return;
  let row: { from?: string; to?: string; kind?: string; payload?: unknown };
  try {
    row = JSON.parse(payload) as { from?: string; to?: string; kind?: string; payload?: unknown };
  } catch {
    return;
  }
  if (!row.from || row.from === current.id) return;
  if (row.to && row.to !== current.id) return;
  if (row.kind !== "offer" && row.kind !== "answer" && row.kind !== "ice") return;
  inbox.push({ id: nextId++, from: row.from, kind: row.kind, payload: row.payload });
  if (inbox.length > 120) inbox.splice(0, inbox.length - 80);
}

function append(chunk: Uint8Array, gen: number, onReady: () => void, onFail: (err: Error) => void, step: { value: "connack" | "suback" | "run" }) {
  const next = new Uint8Array(buffer.length + chunk.length);
  next.set(buffer, 0);
  next.set(chunk, buffer.length);
  buffer = next;
  try {
    for (;;) {
      const pkt = takePacket();
      if (!pkt) return;
      if (gen !== session) return;
      if (pkt.type === 2) {
        if (pkt.body[1] !== 0) {
          onFail(new Error("The watch room refused the connection."));
          return;
        }
        step.value = "suback";
        send(subscribePacket());
      } else if (pkt.type === 9) {
        const code = pkt.body[pkt.body.length - 1];
        if (code === 0x80) {
          onFail(new Error("The watch room could not be joined."));
          return;
        }
        step.value = "run";
        onReady();
      } else if (pkt.type === 3) {
        onPublish(pkt.flags, pkt.body);
      }
    }
  } catch (err) {
    buffer = new Uint8Array(0);
    onFail(err instanceof Error ? err : new Error("The watch room packet failed."));
  }
}

function bytesOf(data: unknown) {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return null;
}

function openSocket(url: string, gen: number) {
  return new Promise<void>((resolve, reject) => {
    if (gen !== session) {
      reject(new Error("The watch room closed."));
      return;
    }
    let settled = false;
    let live = false;
    const step = { value: "connack" as "connack" | "suback" | "run" };
    const ws = new WebSocket(url, ["mqtt"]);
    ws.binaryType = "arraybuffer";
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      live = false;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        /* already closing */
      }
      if (socket === ws) socket = null;
      reject(err);
    };
    const timer = setTimeout(() => fail(new Error("The watch room timed out.")), CONNECT_MS);
    ws.onopen = () => {
      if (gen !== session) {
        fail(new Error("The watch room closed."));
        return;
      }
      socket = ws;
      buffer = new Uint8Array(0);
      ws.send(connectPacket());
    };
    ws.onmessage = (event) => {
      if (gen !== session) return;
      const chunk = bytesOf(event.data);
      if (!chunk) return;
      append(
        chunk,
        gen,
        () => {
          if (settled || gen !== session) return;
          settled = true;
          live = true;
          ready = true;
          clearTimeout(timer);
          publishPresence(false);
          startTimers(gen);
          resolve();
        },
        fail,
        step,
      );
    };
    ws.onerror = () => fail(new Error("The watch room could not connect."));
    ws.onclose = () => {
      if (socket === ws) socket = null;
      if (!live) {
        if (!settled) fail(new Error("The watch room disconnected."));
        return;
      }
      live = false;
      ready = false;
      stopTimers();
      if (gen === session && !intentional) void reconnect(gen);
    };
  });
}

async function connectSequence(gen: number) {
  let last: unknown;
  for (const url of BROKERS) {
    if (gen !== session) throw new Error("The watch room closed.");
    try {
      await openSocket(url, gen);
      return;
    } catch (err) {
      last = err;
      if (gen !== session) throw err instanceof Error ? err : new Error("The watch room closed.");
    }
  }
  ready = false;
  throw last instanceof Error ? last : new Error("The watch room could not connect.");
}

async function reconnect(gen: number) {
  if (gen !== session || intentional) return;
  try {
    await connectSequence(gen);
  } catch {
    ready = false;
  }
}

export function relayReady() {
  return ready && socket?.readyState === WebSocket.OPEN;
}

export async function relayOpen(room: string, selfId: string, name: string) {
  const cleanRoom = safeRoom(room);
  const cleanId = safeId(selfId);
  if (relayReady() && current.room === cleanRoom && current.id === cleanId) return;
  if (current.room) relayClose(current.room, current.id);
  intentional = false;
  session += 1;
  const gen = session;
  current.room = cleanRoom;
  current.id = cleanId;
  current.name = name.slice(0, 24) || "Guest";
  peers.clear();
  inbox.splice(0, inbox.length);
  nextId = 1;
  ready = false;
  await connectSequence(gen);
  if (gen !== session) throw new Error("The watch room closed.");
}

export function relaySnapshot(cursor: number): { peers: RelayPeer[]; signals: RelaySignal[] } {
  if (!relayReady()) throw new Error("The watch room is not connected.");
  const now = Date.now();
  return {
    peers: [...peers.values()].filter((peer) => now - peer.seen < PRESENCE_MS).map((peer) => ({ id: peer.id, name: peer.name })),
    signals: inbox.filter((row) => row.id > cursor),
  };
}

export function relayPublishSignal(to: string, kind: string, payload: unknown) {
  if (!relayReady()) throw new Error("The watch room is not connected.");
  const body = JSON.stringify({ from: current.id, to, kind, payload });
  if (body.length > 60_000) throw new Error("That signal is too large for the room.");
  send(publishPacket(`${base()}/s`, body, false));
}

export function relayClose(room: string, selfId: string) {
  if (!current.room) return;
  if (safeRoom(room) !== current.room || safeId(selfId) !== current.id) return;
  intentional = true;
  publishPresence(true);
  ready = false;
  stopTimers();
  const ws = socket;
  socket = null;
  session += 1;
  current.room = "";
  current.id = "";
  current.name = "";
  peers.clear();
  buffer = new Uint8Array(0);
  setTimeout(() => {
    try {
      ws?.close();
    } catch {
      /* already closed */
    }
  }, 200);
}
