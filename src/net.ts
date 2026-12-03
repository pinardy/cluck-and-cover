import { squeeze, unsqueeze } from "./codec";
import type { Setup } from "./game";

// Peer-to-peer link for online play, as in Pecking Order: there is no server. The two players
// swap a pair of invite codes by any messenger they like, and the browsers then talk directly.
//
// The game is turn-based and the engine plays the same way on both devices, so all that has
// to travel is the input for each tick, from whichever player owns the bird whose turn it is.

export type NetMessage =
  /** The input for tick t, packed (see game/replay.ts). */
  | { k: "in"; t: number; i: unknown }
  /** A fingerprint of the battle at tick t, to notice if the two devices ever disagree. */
  | { k: "sum"; t: number; h: number }
  /** A guest's squad and name, and which seat they are in. */
  | { k: "squad"; ids: string[]; name: string; seat?: number }
  /** The host telling a guest which seat (squad number) is theirs, and how many seats there are. */
  | { k: "seat"; me: number; count: number }
  /** The host's lobby settings, for the guests to see: field name, rules in words, draft on or off, teams. */
  | { k: "lobby"; field: string; rules: string; draft: boolean; teams: boolean; count: number; names: string[] }
  /** Draft: a bird taken by the player in this seat. */
  | { k: "pick"; seat: number; id: string }
  /** The host's battle: both start it at once. */
  | { k: "start"; setup: Setup; names: string[]; v: number }
  /** Hello, with a name. `ask` asks for one back (the other side may have said hello before this side was listening). */
  | { k: "hi"; name: string; ask: boolean }
  | { k: "bye" }
  /** A quick message from the fixed list, and who said it. */
  | { k: "emote"; e: string; from?: number }
  | { k: "p"; n: number }
  | { k: "q"; n: number };

// A public STUN server lets two players behind home routers find each other. On one network it is not needed.
const CONFIG: RTCConfiguration = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };

async function decode(code: string, type: "offer" | "answer"): Promise<RTCSessionDescriptionInit> {
  const sdp = await unsqueeze(code.split("#join=").pop() ?? "");
  if (!sdp.startsWith("v=0")) throw new Error("not an invite code");
  return { type, sdp };
}

/** What the battle and the lobby need of a connection: one other device, or the host's several. */
export interface Wire {
  readonly open: boolean;
  send(m: NetMessage): void;
  /** Listen for messages; `from` is the sender's seat where it is known (on the host, with three or four). */
  subscribe(fn: (m: NetMessage, from?: number) => void): () => void;
  close(): void;
  ping(): Promise<number>;
  /** The connection has gone; `who` is the seat that left, where it is known. */
  onClose: (who?: number) => void;
  onShaky: (shaky: boolean) => void;
}

export class NetLink implements Wire {
  private pc: RTCPeerConnection;
  private channel: RTCDataChannel | null = null;
  private listeners = new Set<(m: NetMessage) => void>();
  private pongs = new Map<number, () => void>();
  private pings = 0;
  onOpen: () => void = () => {};
  onClose: () => void = () => {};
  onShaky: (shaky: boolean) => void = () => {};

  constructor(config: RTCConfiguration = CONFIG) {
    this.pc = new RTCPeerConnection(config);
    this.pc.oniceconnectionstatechange = () => {
      const s = this.pc.iceConnectionState;
      if (s === "disconnected") this.onShaky(true);
      else if (s === "connected" || s === "completed") this.onShaky(false);
      else if (s === "failed") this.onClose();
    };
  }

  get open(): boolean {
    return this.channel?.readyState === "open";
  }

  private wire(ch: RTCDataChannel) {
    this.channel = ch;
    ch.onopen = () => this.onOpen();
    ch.onclose = () => this.onClose();
    ch.onmessage = (e) => {
      let m: NetMessage;
      try {
        m = JSON.parse(e.data) as NetMessage;
      } catch {
        return;
      }
      if (m.k === "p") this.send({ k: "q", n: m.n });
      else if (m.k === "q") this.pongs.get(m.n)?.();
      else this.listeners.forEach((fn) => fn(m));
    };
  }

  /** The finished local description, once the browser has gathered its routes (or three seconds have passed). */
  private async code(): Promise<string> {
    if (this.pc.iceGatheringState !== "complete") {
      await new Promise<void>((done) => {
        const timer = setTimeout(done, 3000);
        this.pc.addEventListener("icegatheringstatechange", () => {
          if (this.pc.iceGatheringState === "complete") {
            clearTimeout(timer);
            done();
          }
        });
      });
    }
    return squeeze(this.pc.localDescription?.sdp ?? "");
  }

  /** Host, step 1: make an invite code to send to the other player. */
  async host(): Promise<string> {
    this.wire(this.pc.createDataChannel("battle", { ordered: true }));
    await this.pc.setLocalDescription(await this.pc.createOffer());
    return this.code();
  }

  /** Guest: take the host's invite and make a reply code to send back. */
  async join(invite: string): Promise<string> {
    this.pc.ondatachannel = (e) => this.wire(e.channel);
    await this.pc.setRemoteDescription(await decode(invite, "offer"));
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    return this.code();
  }

  /** Host, step 2: paste the guest's reply. The link opens shortly after. */
  async accept(reply: string): Promise<void> {
    await this.pc.setRemoteDescription(await decode(reply, "answer"));
  }

  send(m: NetMessage) {
    if (this.channel?.readyState === "open") this.channel.send(JSON.stringify(m));
  }

  /** Round trip to the other player and back, in milliseconds. Infinity if no answer comes. */
  ping(): Promise<number> {
    const n = ++this.pings;
    const sent = performance.now();
    return new Promise((done) => {
      const timer = setTimeout(() => {
        this.pongs.delete(n);
        done(Infinity);
      }, 2000);
      this.pongs.set(n, () => {
        clearTimeout(timer);
        this.pongs.delete(n);
        done(performance.now() - sent);
      });
      this.send({ k: "p", n });
    });
  }

  /** Listen for messages. Returns a function that stops listening. */
  subscribe(fn: (m: NetMessage) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  close() {
    this.send({ k: "bye" });
    this.onClose = () => {};
    this.onShaky = () => {};
    this.channel?.close();
    this.pc.close();
  }
}

/** A cheap fingerprint of where everybody is and how they are, to compare between the two devices. */
export function fingerprint(birds: { x: number; y: number; hp: number }[], tick: number): number {
  let h = tick | 0;
  for (const b of birds) h = (Math.imul(h, 31) + Math.round(b.x * 10) * 7 + Math.round(b.y * 10) * 13 + b.hp) | 0;
  return h;
}

/**
 * The host's side of a game for three or four: a link to each guest. Whatever one guest sends
 * that the others need (their inputs, fingerprints, emotes, draft picks) is passed on to the
 * rest, so every device sees the same stream, as with two.
 */
export class NetHub implements Wire {
  private listeners = new Set<(m: NetMessage, from?: number) => void>();
  onClose: (who?: number) => void = () => {};
  onShaky: (shaky: boolean) => void = () => {};

  private offs: (() => void)[] = [];

  /** links[i] is the guest in seat i + 1. */
  constructor(readonly links: NetLink[]) {
    links.forEach((link, i) => {
      this.offs.push(link.subscribe((m) => {
        if (m.k === "in" || m.k === "sum" || m.k === "emote" || m.k === "pick") {
          links.forEach((other, j) => j !== i && other.send(m));
        }
        this.listeners.forEach((fn) => fn(m, i + 1));
      }));
      link.onClose = () => this.onClose(i + 1);
      link.onShaky = (shaky) => this.onShaky(shaky);
    });
  }

  get open(): boolean {
    return this.links.every((l) => l.open);
  }

  send(m: NetMessage) {
    for (const l of this.links) l.send(m);
  }

  subscribe(fn: (m: NetMessage, from?: number) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Stops listening to the links (when a newer hub takes over), without closing them. */
  detach() {
    for (const off of this.offs) off();
    this.offs = [];
  }

  /** Sends to one guest only. */
  sendTo(seat: number, m: NetMessage) {
    this.links[seat - 1]?.send(m);
  }

  async ping(): Promise<number> {
    const all = await Promise.all(this.links.map((l) => l.ping()));
    return Math.max(...all);
  }

  close() {
    for (const l of this.links) l.close();
  }
}
