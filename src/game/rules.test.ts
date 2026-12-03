import { describe, expect, it } from "vitest";
import { advanceShot, chickenById, Cpu, createMatch, DEFAULT_RULES, groundBelow, mapById, NO_INPUT, step, trialShot, WEAPONS, type GameEvent, type Rules } from "./index";
import { allies } from "./core";
import { calm, fit, flatten, make, run, throwAt, untilNextTurn } from "./testkit";

// Rules that shape a whole battle: teams, free-for-all, mutators, perks and the end-game.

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

describe("mutators", () => {
  it("low gravity throws further, giant blasts dig bigger holes, one hit knocks out, endless keeps shots", () => {
    const reach = (rules: Partial<Rules>) => {
      const m = calm("barnyard", rules);
      flatten(m);
      const me = m.birds[m.active];
      me.aim = 0.7;
      me.facing = 1;
      const s = trialShot(me, 0, 0.6);
      for (let i = 0; i < 900; i++) if (advanceShot(m, s)) break;
      return s.x;
    };
    expect(reach({ lowGravity: true })).toBeGreaterThan(reach({}));

    const crater = (rules: Partial<Rules>) => {
      const m = calm("barnyard", rules);
      const floor = flatten(m);
      const before = m.terrain.solid.reduce((a, v) => a + (v ? 1 : 0), 0);
      m.shots.push({ w: WEAPONS.egg, x: 300, y: floor - 20, vx: 0, vy: 3, age: 40, owner: 0, delay: 0, fuse: 0, dig: -1, rot: 0, shy: 0, skips: 0, ricochets: 0 });
      m.phase = "flight";
      for (let i = 0; i < 30; i++) step(m);
      return before - m.terrain.solid.reduce((a, v) => a + (v ? 1 : 0), 0);
    };
    expect(crater({ giantBlasts: true })).toBeGreaterThan(crater({}) * 2);

    const m = calm("barnyard", { oneHit: true });
    const them = m.birds.find((b) => b.team === 1)!;
    m.shots.push({ w: WEAPONS.cheep, x: them.x + 14, y: them.y - 40, vx: 0, vy: 3, age: 40, owner: m.active, delay: 0, fuse: 0, dig: -1, rot: 0, shy: 0, skips: 0, ricochets: 0 });
    m.phase = "flight";
    m.fired = true;
    untilNextTurn(m);
    expect(them.alive).toBe(false);

    const e = calm("barnyard", { endless: true });
    const me = e.birds[e.active];
    const ammo = me.ammo;
    throwAt(e, 0.8, 30, { weapon: 1 });
    expect(me.ammo).toBe(ammo);
  });
});

describe("perks", () => {
  it("change a bird's numbers and kit", () => {
    const m = calm("barnyard", { corn: true }, [["pip"], ["dot"]], 4, { perks: [[["tough", "legs", "nest", "ammo", "steady"]], [[]]] });
    const pip = m.birds.find((b) => b.def.id === "pip")!;
    const dot = m.birds.find((b) => b.def.id === "dot")!;
    expect(pip.maxHp).toBe(92 + 25);
    expect(pip.items.nest).toBe(1);
    expect(pip.ammo).toBe(4);
    expect(pip.fury).toBe(65);
    expect(pip.def.stamina).toBeGreaterThan(dot.def.stamina);
  });
});

describe("feathers", () => {
  it("a starred id is the same bird in other colours", () => {
    const a = chickenById("rusty");
    const b = chickenById("rusty*");
    expect(b.signature).toBe(a.signature);
    expect(b.hp).toBe(a.hp);
    expect(b.colors.body).not.toBe(a.colors.body);
  });
});

describe("the end-game", () => {
  it("once the water rises, says so once, blows harder and drops more crates", () => {
    const m = make("barnyard", { suddenDeath: 3, crateEvery: 3, fixedWind: undefined });
    const most = mapById("barnyard").windMax;
    const seen: GameEvent[] = [];
    let strongest = 0;
    for (let i = 0; i < 24 && m.phase !== "over"; i++) {
      // Pass every turn: nobody throws, so the battle goes on.
      m.birds.forEach((b) => (b.hp = b.maxHp));
      const turn = m.turnNo;
      for (let k = 0; k < 3000 && m.turnNo === turn && (m.phase as string) !== "over"; k++) {
        step(m, { ...NO_INPUT, pass: true });
        seen.push(...m.events);
      }
      if (m.turnNo > 3) strongest = Math.max(strongest, Math.abs(m.wind));
    }
    expect(seen.filter((e) => e.type === "rise" && e.first)).toHaveLength(1);
    expect(strongest).toBeGreaterThan(most);
    const drops = seen.filter((e) => e.type === "crate").length;
    expect(drops).toBeGreaterThanOrEqual(4);
  });
});

describe("everything at once", () => {
  it("CPU battles with every new rule on still finish, on every field with something new", () => {
    for (const mapId of ["pond", "haystacks", "silo", "barnyard"]) {
      const m = createMatch({
        mapId, seed: 9, teams: [["henrietta", "puddles", "pip"], ["rusty", "goldie", "pepper"]],
        rules: { ...DEFAULT_RULES, swim: true, tides: true, nestEggs: true, corn: true, events: true }, first: 0,
      });
      const cpus = [new Cpu("hard", 3), new Cpu("medium", 4)];
      let i = 0;
      for (; i < 60 * 60 * 30 && m.phase !== "over"; i++) step(m, cpus[m.birds[m.active].team].input(m));
      expect(m.phase, mapId).toBe("over");
    }
  }, 120000);
});

describe("everything new at once", () => {
  it("a CPU battle with every mutator, on fields with windmills and springboards, still finishes", () => {
    for (const mapId of ["cornfield", "barnyard", "rooftop"]) {
      const m = createMatch({
        mapId, seed: 3, teams: [["pip", "henrietta"], ["rusty", "dot"]],
        rules: { ...DEFAULT_RULES, lowGravity: true, giantBlasts: true, endless: true, hill: true, crateEvery: 2 }, first: 0,
      });
      const cpus = [new Cpu("medium", 1, "trickster"), new Cpu("medium", 2, "reckless")];
      for (let i = 0; i < 60 * 60 * 30 && m.phase !== "over"; i++) step(m, cpus[m.birds[m.active].team].input(m));
      expect(m.phase, mapId).toBe("over");
      expect(groundBelow(m.terrain, 10, 0)).toBeDefined();
    }
  }, 120000);
});
