import type { Setup } from "./state";
import { NO_INPUT, type Input, type ItemId } from "./types";

// A battle is its setup plus the input given on every tick: the engine does the rest the same
// way every time. Inputs are kept compactly, and runs of the same input as one entry.

/** Bumped whenever the engine changes how a battle plays, so an old replay is refused rather than played wrong. */
export const ENGINE_VERSION = 10;

/** One input, with only what is set. */
interface Packed {
  m?: -1 | 1;
  j?: 1;
  t?: -1 | 1;
  f?: 1;
  w?: 0 | 1 | 2;
  s?: -1 | 0 | 1;
  q?: "stomp" | "foxes";
  p?: 1;
  u?: ItemId;
  k?: "peck" | "kick";
  a?: [number, 1 | -1];
  x?: number;
  b?: 1;
  z?: number;
  y?: ItemId | "ammo";
  l?: 1;
  r?: number;
}

export function pack(i: Input): Packed {
  const o: Packed = {};
  if (i.move) o.m = i.move;
  if (i.jump) o.j = 1;
  if (i.tilt) o.t = i.tilt;
  if (i.fire) o.f = 1;
  if (i.weapon !== undefined) o.w = i.weapon;
  if (i.pass) o.p = 1;
  if (i.use) o.u = i.use;
  if (i.melee) o.k = i.melee;
  if (i.aimAt) o.a = [i.aimAt.elevation, i.aimAt.facing];
  if (i.place !== undefined) o.x = i.place;
  if (i.brace) o.b = 1;
  if (i.fuse !== undefined) o.z = i.fuse;
  if (i.buy) o.y = i.buy;
  if (i.lay) o.l = 1;
  if (i.spin !== undefined) o.s = i.spin;
  if (i.special) o.q = i.special;
  if (i.throwAt !== undefined) o.r = i.throwAt;
  return o;
}

export function unpack(o: Packed): Input {
  const i: Input = { ...NO_INPUT };
  if (o.m) i.move = o.m;
  if (o.j) i.jump = true;
  if (o.t) i.tilt = o.t;
  if (o.f) i.fire = true;
  if (o.w !== undefined) i.weapon = o.w;
  if (o.p) i.pass = true;
  if (o.u) i.use = o.u;
  if (o.k) i.melee = o.k;
  if (o.a) i.aimAt = { elevation: o.a[0], facing: o.a[1] };
  if (o.x !== undefined) i.place = o.x;
  if (o.b) i.brace = true;
  if (o.z !== undefined) i.fuse = o.z;
  if (o.y) i.buy = o.y;
  if (o.l) i.lay = true;
  if (o.s !== undefined) i.spin = o.s;
  if (o.q) i.special = o.q;
  if (o.r !== undefined) i.throwAt = o.r;
  return i;
}

/** Keeps every tick's input, in runs. */
export class Recorder {
  /** [how many ticks, the input] */
  readonly runs: [number, Packed][] = [];
  private last = "";
  ticks = 0;

  add(i: Input) {
    const p = pack(i);
    const key = JSON.stringify(p);
    if (key === this.last && this.runs.length) this.runs[this.runs.length - 1][0]++;
    else {
      this.runs.push([1, p]);
      this.last = key;
    }
    this.ticks++;
  }
}

/** Walks a recording tick by tick. */
export class Player {
  private run = 0;
  private used = 0;
  tick = 0;
  constructor(private runs: [number, Packed][]) {}
  get done(): boolean {
    return this.run >= this.runs.length;
  }
  next(): Input {
    if (this.done) return NO_INPUT;
    const [count, p] = this.runs[this.run];
    if (++this.used >= count) {
      this.run++;
      this.used = 0;
    }
    this.tick++;
    return unpack(p);
  }
}

export interface ReplayData {
  v: number;
  setup: Setup;
  runs: [number, Packed][];
  /** Who played each squad, for the labels: "you", "cpu", a name. */
  who: string[];
}
