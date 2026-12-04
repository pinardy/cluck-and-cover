import { describe, expect, it } from "vitest";
import { Cpu, DEFAULT_RULES, NO_INPUT, createMatch, step } from "./index";
import { allies } from "./core";
import { fit, run } from "./testkit";

// Slow: whole CPU battles, kept in files of their own so the test run can spread them out.
// `npm run test:quick` leaves every *.slow.test.ts out.

describe("team battles", () => {
  it("puts partners side by side, and they win together", () => {
    const teams = [["pip", "dot"], ["rusty", "goldie"], ["ziggy", "duke"], ["pepper", "shelly"]];
    const m = createMatch({ mapId: "barnyard", seed: 8, teams, rules: { ...DEFAULT_RULES, sides: [0, 1, 0, 1] }, first: 0 });
    expect(allies(m, 0, 2)).toBe(true);
    expect(allies(m, 0, 1)).toBe(false);
    // Side 0 (squads 0 and 2) starts on the left half, side 1 on the right.
    const mid = m.terrain.w / 2;
    for (const b of m.birds) expect(m.side[b.team] === 0 ? b.x < mid : b.x > mid).toBe(true);
    const cpus = teams.map((_, t) => new Cpu("hard", 20 + t));
    for (let i = 0; i < 60 * 60 * 30 && m.phase !== "over"; i++) step(m, cpus[m.birds[m.active].team].input(m));
    expect(m.phase).toBe("over");
    const sidesLeft = new Set(fit(m).map((b) => m.side[b.team]));
    expect(sidesLeft.size).toBeLessThanOrEqual(1);
    if (m.winner !== null && m.winner >= 0) expect(sidesLeft.has(m.side[m.winner])).toBe(true);
  }, 60000);

  it("goes on while one squad of a side still stands, even with its partner gone", () => {
    const m = createMatch({ mapId: "barnyard", seed: 3, teams: [["pip"], ["dot"], ["rusty"]], rules: { ...DEFAULT_RULES, sides: [0, 1, 1] }, first: 0 });
    m.birds.find((b) => b.team === 1)!.hp = 0;
    step(m, { ...NO_INPUT, pass: true });
    run(m, 200);
    expect(m.phase).not.toBe("over");
  });
});

describe("free-for-all", () => {
  for (const n of [3, 4]) {
    it(`${n} squads take turns in order and the battle ends with one standing`, () => {
      const pool = ["pip", "dot", "rusty", "goldie", "ziggy", "duke", "pepper", "shelly"];
      const teams = Array.from({ length: n }, (_, t) => [pool[t * 2], pool[t * 2 + 1]]);
      const m = createMatch({ mapId: "barnyard", seed: 4, teams, rules: DEFAULT_RULES, first: 0 });
      expect(m.teams).toBe(n);
      // Each squad starts in its own stretch, left to right.
      for (let t = 1; t < n; t++) {
        const prev = Math.max(...m.birds.filter((b) => b.team === t - 1).map((b) => b.x));
        const here = Math.min(...m.birds.filter((b) => b.team === t).map((b) => b.x));
        expect(here).toBeGreaterThan(prev);
      }
      const seen: number[] = [m.birds[m.active].team];
      const cpus = teams.map((_, t) => new Cpu("hard", 10 + t));
      for (let i = 0; i < 60 * 60 * 20 && m.phase !== "over"; i++) {
        step(m, cpus[m.birds[m.active].team].input(m));
        for (const e of m.events) if (e.type === "turn" && seen.length < n) seen.push(m.birds[e.bird].team);
      }
      expect(seen.slice(0, n)).toEqual(Array.from({ length: n }, (_, t) => t));
      expect(m.phase).toBe("over");
      const standing = new Set(m.birds.filter((b) => b.alive && b.hp > 0).map((b) => b.team));
      expect(standing.size).toBeLessThanOrEqual(1);
    }, 120_000);
  }
});
