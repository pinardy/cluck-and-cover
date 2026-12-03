import { DEFAULT_RULES, NO_INPUT, WEAPONS, createMatch, step, type GameEvent, type Match, type Rules, type Setup } from "./index";
import { fillRect } from "./terrain";

// What the engine's tests share: a small battle with no clock and no wind, and ways to run it on.

export const make = (mapId: string, rules: Partial<Rules> = {}, teams = [["pip"], ["dot"]], seed = 4, extra: Partial<Setup> = {}) =>
  createMatch({ mapId, seed, teams, rules: { ...DEFAULT_RULES, turnSeconds: 0, fixedWind: 0, ...rules }, first: 0, ...extra });

/** The same, with no crates dropping in. */
export const calm = (mapId: string, rules: Partial<Rules> = {}, teams?: string[][], seed?: number, extra: Partial<Setup> = {}) =>
  make(mapId, { crateEvery: 0, ...rules }, teams, seed, extra);

export const run = (m: Match, ticks: number, input = NO_INPUT) => {
  for (let i = 0; i < ticks; i++) step(m, input);
};

/** Runs until the next turn starts (or the battle ends), collecting events. */
export function untilNextTurn(m: Match, limit = 3000): GameEvent[] {
  const seen: GameEvent[] = [];
  const turn = m.turnNo;
  for (let i = 0; i < limit && m.turnNo === turn && m.phase !== "over"; i++) {
    step(m);
    seen.push(...m.events);
  }
  return seen;
}

/** Drops a shot straight down onto (x, y). */
export function drop(m: Match, w: keyof typeof WEAPONS, x: number, y: number, owner = m.active) {
  m.shots.push({ w: WEAPONS[w], x, y: y - 30, vx: 0, vy: 3, age: 40, owner, delay: 0, fuse: 0, dig: -1, rot: 0, shy: 0, skips: 0, ricochets: 0 });
  m.phase = "flight";
  m.fired = true;
}

/** The first bird on another squad from the one that is up. */
export const foe = (m: Match) => m.birds.find((b) => b.team !== m.birds[m.active].team)!;

/** The birds still standing. */
export const fit = (m: Match) => m.birds.filter((b) => b.alive && b.hp > 0);

/** Flat ground across the whole field at `floor`, everyone standing on it. */
export function flatten(m: Match, floor = m.waterY - 80) {
  fillRect(m.terrain, 0, 0, m.terrain.w, floor, 0);
  fillRect(m.terrain, 0, floor, m.terrain.w, m.waterY, 1);
  for (const b of m.birds) {
    b.y = floor;
    b.grounded = true;
  }
  return floor;
}

/** Aims, holds the throw for `ticks`, and lets go. */
export const throwAt = (m: Match, aim: number, ticks: number, input = {}) => {
  m.birds[m.active].aim = aim;
  step(m, { ...NO_INPUT, ...input });
  for (let i = 0; i < ticks; i++) step(m, { ...NO_INPUT, fire: true });
  step(m);
};
