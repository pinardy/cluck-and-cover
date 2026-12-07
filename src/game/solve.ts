import { advanceShot, trialShot } from "./shots";
import { step } from "./step";
import { NO_INPUT, type Input, type Match } from "./types";
import { CHARGE_TICKS } from "./weapons";

// Proves a challenge can be won: tries throws from where the bird stands until one (or a run
// of them) puts every dummy out. Used by the tests, not by the game.

export interface Throw {
  facing: 1 | -1;
  aim: number;
  /** Ticks to hold fire for; the power is that over CHARGE_TICKS. */
  hold: number;
  weapon: 0 | 1;
  /** Ticks to walk for first: to the right if more than 0, to the left if less. */
  walk?: number;
}

/** Ticks to wait, after a walk, for the bird to come to rest. */
const REST = 120;

/**
 * Walks the bird whose turn it is for `ticks` (to the left if less than 0), then waits for it to
 * stand still on the ground, each tick through `press`. The solver walks this way, and so does
 * Show me, so a way found is a way shown.
 */
export function walkFor(m: Match, ticks: number, press: (i: Input) => void) {
  const me = m.birds[m.active];
  const move: 1 | -1 = ticks > 0 ? 1 : -1;
  for (let i = 0; i < Math.abs(ticks) && m.phase === "turn"; i++) press({ ...NO_INPUT, move });
  for (let i = 0; i < REST && m.phase === "turn" && !(me.grounded && me.vx === 0); i++) press(NO_INPUT);
}

/** How far apart, in ticks, the walks tried are. */
const STRIDE = 16;

/** The walks worth trying from here: each way, every STRIDE ticks, while each still gets somewhere new. */
function walks(m: Match): number[] {
  const out: number[] = [];
  for (const dir of [1, -1]) {
    let last = m.birds[m.active].x;
    for (let ticks = STRIDE; ticks <= 60 * 8; ticks += STRIDE) {
      const w = cloneMatch(m);
      walkFor(w, dir * ticks, (i) => step(w, i));
      const b = w.birds[m.active];
      if (w.phase !== "turn" || w.active !== m.active || !b.alive || Math.abs(b.x - last) < 6) break;
      last = b.x;
      out.push(dir * ticks);
    }
  }
  return out;
}

/** A copy of a match to play on. `ground`, if given, is a buffer the size of the field to copy the ground into rather than a new one. */
export function cloneMatch(m: Match, ground?: Uint8Array): Match {
  const solid = ground ? (ground.set(m.terrain.solid), ground) : m.terrain.solid.slice();
  return {
    ...m,
    rules: { ...m.rules },
    terrain: { ...m.terrain, solid },
    birds: m.birds.map((b) => ({ ...b, items: { ...b.items }, stats: { ...b.stats }, rope: b.rope ? { ...b.rope } : null })),
    windmills: m.windmills.map((w) => ({ ...w })),
    springs: m.springs.map((q) => ({ ...q })),
    plane: m.plane ? { ...m.plane, drops: [...m.plane.drops] } : null,
    score: [...m.score],
    golf: m.golf ? { ...m.golf, strokes: [...m.golf.strokes], holed: [...m.golf.holed], ball: m.golf.ball.map((b) => (b ? { ...b } : null)) } : null,
    shots: m.shots.map((s) => ({ ...s })),
    mines: m.mines.map((k) => ({ ...k })),
    crates: m.crates.map((c) => ({ ...c })),
    drums: m.drums.map((d) => ({ ...d })),
    fires: m.fires.map((f) => ({ ...f })),
    fox: m.fox ? { ...m.fox } : null,
    hawk: m.hawk ? { ...m.hawk } : null,
    decoys: m.decoys.map((d) => ({ ...d })),
    swarms: m.swarms.map((s) => ({ ...s })),
    fruit: m.fruit.map((f) => ({ ...f })),
    bales: m.bales.map((b) => ({ ...b })),
    eggs: m.eggs.map((e) => ({ ...e })),
    corn: [...m.corn],
    spotted: [...m.spotted],
    lastOf: [...m.lastOf] as [number, number],
    events: [],
  };
}

/** Plays a throw by the player's bird, and everything after it until the player is up again or the battle is over. */
function playThrow(m0: Match, th: Throw, ground?: Uint8Array): Match {
  const m = cloneMatch(m0, ground);
  const me = m.birds[m.active];
  if (th.walk) {
    walkFor(m, th.walk, (i) => step(m, i));
    if (m.phase !== "turn") return m;
  }
  me.facing = th.facing;
  me.aim = th.aim;
  if (th.weapon === 1 && me.ammo <= 0) return m;
  step(m, { ...NO_INPUT, weapon: th.weapon });
  for (let i = 0; i <= th.hold; i++) step(m, { ...NO_INPUT, fire: true });
  step(m, NO_INPUT);
  for (let i = 0; i < 60 * 30 && m.phase !== "over"; i++) {
    const up = m.birds[m.active];
    if (m.phase === "turn" && up.team === me.team && i > 5) break;
    step(m, m.phase === "turn" && up.team !== me.team ? { ...NO_INPUT, pass: true } : NO_INPUT);
  }
  return m;
}

const foesOut = (m: Match, team: number) => m.birds.filter((b) => b.team !== team && !b.alive).length;
const foeDamage = (m: Match, team: number) => m.birds.filter((b) => b.team !== team).reduce((s, b) => s + (b.maxHp - Math.max(0, b.hp)), 0);
const score = (m: Match, team: number) => foesOut(m, team) * 1000 + foeDamage(m, team);

/** Every throw worth simulating in full: those whose first shot lands somewhere near a target. */
function candidates(m: Match): Throw[] {
  const me = m.birds[m.active];
  const targets = [...m.birds.filter((b) => b.alive && b.team !== me.team).map((b) => ({ x: b.x, y: b.y - 14 })), ...m.drums.map((d) => ({ x: d.x, y: d.y - 12 }))];
  const out: Throw[] = [];
  const weapons: (0 | 1)[] = me.ammo > 0 ? [0, 1] : [0];
  for (const weapon of weapons) {
    for (const facing of [1, -1] as const) {
      for (let aim = -0.4; aim <= 1.56; aim += 0.02) {
        for (let hold = 6; hold <= CHARGE_TICKS; hold += 2) {
          const ghost = { ...me, facing, aim };
          const s = trialShot(ghost, weapon, hold / CHARGE_TICKS);
          let hit = null;
          for (let i = 0; i < 900 && !hit; i++) hit = advanceShot(m, s);
          if (!hit) continue;
          if (targets.some((t) => Math.hypot(t.x - hit!.x, t.y - hit!.y) < 150)) out.push({ facing, aim, hold, weapon });
        }
      }
    }
  }
  return out;
}

export interface SolveOptions {
  /** How many of the best throws to follow up at each step. */
  beam?: number;
  /** Also try walking somewhere first: much slower. */
  walk?: boolean;
  /** Gives up, with null, once this is true. Asked between throws tried. */
  stop?: () => boolean;
}

/** Thrown when a search is stopped part way. */
class Stopped extends Error {}

/**
 * A run of up to `throws` throws that puts every foe out, or null. Tries the best `beam` at each step,
 * and the best signature throws to different places. With `walk`, each throw can be walked up to first.
 */
export function solve(m: Match, throws: number, opts: SolveOptions = {}): Throw[] | null {
  try {
    return search(m, throws, { beam: 4, walk: false, stop: () => false, ...opts });
  } catch (e) {
    if (e instanceof Stopped) return null;
    throw e;
  }
}

function search(m: Match, throws: number, opts: Required<SolveOptions>): Throw[] | null {
  const { beam } = opts;
  const team = m.birds[m.active].team;
  const total = m.birds.filter((b) => b.team !== team).length;
  // Only the scores are kept: a whole battle for every throw tried would be a lot of ground to hold on to.
  const tried: { th: Throw; score: number; place: string; goes: boolean }[] = [];
  // So every throw tried is played on the same spare ground, not a new copy of the field each.
  const spare = new Uint8Array(m.terrain.solid.length);
  const from = [0, ...(opts.walk ? walks(m) : [])];
  for (const walk of from) {
    let here = m;
    if (walk) {
      here = cloneMatch(m);
      walkFor(here, walk, (i) => step(here, i));
    }
    for (const th0 of candidates(here)) {
      if (opts.stop()) throw new Stopped();
      const th = walk ? { ...th0, walk } : th0;
      const after = playThrow(m, th, spare);
      if (foesOut(after, team) === total) return [th];
      const b = after.birds[m.active];
      const up = after.birds[after.active];
      tried.push({ th, score: score(after, team), place: `${Math.round(b.x / 24)},${Math.round(b.y / 24)}`, goes: after.phase !== "over" && !!up && up.team === team });
    }
  }
  if (throws <= 1) return null;
  // Only throws that leave the player another one: a fine hit that loses the bird leads nowhere.
  const going = tried.filter((r) => r.goes).sort((a, b) => b.score - a.score);
  // The best few, and the best signature throws, or throws walked up to, that leave the thrower in
  // different places: a shot that sets the next one up (a swap, say) scores nothing on its own.
  const looks = going.slice(0, beam);
  const places = new Set<string>();
  for (const r of going) {
    if ((r.th.weapon !== 1 && !r.th.walk) || places.size >= beam || places.has(r.place)) continue;
    places.add(r.place);
    if (!looks.includes(r)) looks.push(r);
  }
  for (const r of looks) {
    const rest = search(playThrow(m, r.th), throws - 1, opts);
    if (rest) return [r.th, ...rest];
  }
  return null;
}
