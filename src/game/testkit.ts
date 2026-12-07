import { expect, it } from "vitest";
import { Cpu, DEFAULT_RULES, FARM_STAGES, NO_INPUT, ROSTER, WEAPONS, createMatch, stageSetup, step, type GameEvent, type Match, type Rules, type Setup, type Stage } from "./index";
import { fillRect } from "./terrain";
import { CHALLENGES, challengeSetup, type Challenge } from "./challenges";
import { solve } from "./solve";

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

/** A whole CPU battle: three birds a side, picked by the seed, a hard CPU against a medium one. */
export function playOut(mapId: string, seed: number, maxTicks = 60 * 60 * 12): Match {
  const ids = ROSTER.map((c) => c.id);
  const m = createMatch({
    mapId, seed,
    teams: [[ids[seed % 9], ids[(seed + 3) % 9], ids[(seed + 6) % 9]], [ids[(seed + 1) % 9], ids[(seed + 4) % 9], ids[(seed + 7) % 9]]],
    rules: DEFAULT_RULES,
  });
  const cpus = [new Cpu("hard", seed + 1), new Cpu("medium", seed + 2)];
  for (let i = 0; i < maxTicks && m.phase !== "over"; i++) step(m, cpus[m.birds[m.active].team].input(m));
  return m;
}

/**
 * Each stage builds, plays to the end, and its par can be met: a hard CPU playing `squad` wins it
 * within par. If it cannot, few people will, and the stage's third star is out of reach. It goes
 * first with the seed in `known` that has done it before (most stages are won on the first or second
 * go; the hardest only now and then), and then with seeds 1 and 2.
 */
export function parChecks(stages: readonly Stage[], squad: string[], known: Record<string, number> = {}) {
  for (const stage of stages) {
    it(`${stage.id} builds, and a hard CPU on the player's side wins it within par (${stage.par} turns)`, () => {
      const tries: string[] = [];
      for (const seed of [...new Set([known[stage.id] ?? 1, 1, 2])]) {
        const setup = stageSetup(stage, squad, 5);
        const m = createMatch(setup);
        if (stage.partners) expect(m.side).toEqual([0, 0, 1]);
        const cpus = setup.teams.map((_, t) => (t === 0 ? new Cpu("hard", seed * 7) : new Cpu(stage.skill, seed * 11 + t)));
        for (let i = 0; i < 60 * 60 * 30 && m.phase !== "over"; i++) step(m, cpus[m.birds[m.active].team].input(m));
        expect(m.phase, stage.id).toBe("over");
        const won = m.winner !== null && m.side[m.winner] === 0;
        if (won && m.turnNo <= stage.par) return;
        tries.push(`seed ${seed}: ${won ? "won" : "lost"} in ${m.turnNo} turns`);
      }
      expect.fail(`${stage.id}: par ${stage.par}, but ${tries.join("; ")}`);
    }, 180_000);
  }
}

/** Chapter two's stages from `from` up to `to` (or the end), checked as `parChecks` does. */
export const stageBattles = (from: number, to?: number) => parChecks(FARM_STAGES.slice(from, to), ["pip", "rusty", "dot"]);

/** The challenges whose searches take longest, proved in a file of their own so the CI shards come out even. */
export const LONG_SEARCHES = ["musical-chairs", "minefield", "pincer"];

/**
 * For each challenge picked that is about the bird's own shot: a search finds no way through
 * without it (or, for one about its second shot, without that; for one about walking, without
 * walking anywhere first). That each can be won at all is
 * shown in showme.test.ts, by playing its stored way through, which is far quicker than searching.
 */
export function challengeProofs(picked: (c: Challenge) => boolean) {
  for (const c of CHALLENGES.filter((c) => (c.needsShot || c.onlyAlt || c.needsWalk) && picked(c))) {
    it(`"${c.name}" cannot be done without ${c.needsWalk ? "a walk first" : c.onlyAlt ? "the bird's second shot" : "the bird's own shot"}`, () => {
      const m = createMatch(challengeSetup(c));
      expect(m.birds.filter((b) => b.team === 1)).toHaveLength(c.dummies.length);
      expect(m.birds[m.active].team).toBe(0);
      if (c.needsShot) expect(solve(createMatch(challengeSetup({ ...c, ammo: 0 })), c.throws)).toBeNull();
      if (c.onlyAlt) expect(solve(createMatch(challengeSetup({ ...c, perks: [] })), c.throws)).toBeNull();
      if (c.needsWalk) expect(solve(createMatch(challengeSetup(c)), c.throws)).toBeNull();
    }, 120_000);
  }
}
