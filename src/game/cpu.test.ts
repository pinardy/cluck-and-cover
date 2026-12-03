import { describe, expect, it } from "vitest";
import { adaptAfter, Cpu, createMatch, DEFAULT_RULES, MAPS, PERSONALITIES, ROSTER, skillAt, step, type Match } from "./index";
import { type CpuState, type ThinkJob } from "./ai";

// The CPU: whole battles, personalities, newer tricks, the adaptive level, and thinking on another thread.

const battle = (mapId: string, seed: number, rules = {}) =>
  createMatch({ mapId, seed, teams: [["pip", "dot", "rusty"], ["duke", "goldie", "henrietta"]], rules: { ...DEFAULT_RULES, turnSeconds: 0, ...rules }, first: 1 });

function playOut(mapId: string, seed: number, maxTicks = 60 * 60 * 12): Match {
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


const stateOf = (cpu: Cpu) => (cpu as unknown as { state(): CpuState }).state();


describe("CPU personalities", () => {
  it("every personality plays a battle to the end", () => {
    for (const p of PERSONALITIES) {
      const m = createMatch({ mapId: "haystacks", seed: 5, teams: [["pip", "rusty"], ["goldie", "dot"]], rules: { ...DEFAULT_RULES }, first: 0 });
      const cpus = [new Cpu("hard", 1, p), new Cpu("medium", 2, "steady")];
      for (let i = 0; i < 60 * 60 * 25 && m.phase !== "over"; i++) step(m, cpus[m.birds[m.active].team].input(m));
      expect(m.phase, p).toBe("over");
    }
  }, 120000);
});

describe("the CPU's newer tricks", () => {
  it("puts spin on shots, and swings on twine when it has some and nothing to throw at", () => {
    let spun = 0;
    let swung = 0;
    for (const seed of [3, 8]) {
      const m = createMatch({ mapId: "rooftop", seed, teams: [["pip", "rusty"], ["dot", "duke"]], rules: { ...DEFAULT_RULES }, first: 0, items: [{ twine: 3 }, { twine: 3 }] });
      const cpus = [new Cpu("hard", 1), new Cpu("hard", 2)];
      for (let i = 0; i < 60 * 60 * 20 && m.phase !== "over"; i++) {
        step(m, cpus[m.birds[m.active].team].input(m));
        if (m.phase === "flight" && m.shots.some((s) => s.spin)) spun++;
        swung += m.events.filter((e) => e.type === "rope").length;
      }
    }
    expect(spun).toBeGreaterThan(0);
    expect(swung).toBeGreaterThan(0);
  }, 240000);

  it("plays golf: holes out on a few fields", () => {
    for (const mapId of ["cornfield", "haystacks", "orchard"]) {
      const m = createMatch({ mapId, seed: 5, teams: [["rusty"]], rules: { ...DEFAULT_RULES, golf: true, turnSeconds: 0, crateEvery: 0, suddenDeath: 9999, retreatSeconds: 0 }, first: 0 });
      const cpu = new Cpu("hard", 1);
      for (let i = 0; i < 60 * 60 * 10 && m.phase !== "over"; i++) step(m, cpu.input(m));
      expect(m.phase, mapId).toBe("over");
      expect(m.golf!.holed[0], mapId).toBe(true);
      expect(m.golf!.strokes[0], mapId).toBeLessThanOrEqual(m.golf!.par + 3);
    }
  }, 240000);

  it("golf for three: turns go round, and fewest throws wins", () => {
    const m = createMatch({ mapId: "cornfield", seed: 5, teams: [["rusty"], ["pip"], ["dot"]], rules: { ...DEFAULT_RULES, golf: true, turnSeconds: 0, crateEvery: 0, suddenDeath: 9999, retreatSeconds: 0 }, first: 0 });
    const cpus = [new Cpu("hard", 1), new Cpu("easy", 2), new Cpu("medium", 3)];
    const order: number[] = [];
    for (let i = 0; i < 60 * 60 * 25 && m.phase !== "over"; i++) {
      step(m, cpus[m.birds[m.active].team].input(m));
      for (const e of m.events) if (e.type === "turn") order.push(m.birds[e.bird].team);
    }
    expect(m.phase).toBe("over");
    // Round and round, skipping anyone already down.
    expect(order.slice(0, 2)).toEqual([1, 2]);
    for (let i = 1; i < order.length; i++) expect(order[i]).not.toBe(order[i - 1] === order[i] && m.golf!.holed.filter((h) => !h).length > 1 ? order[i] : -1);
    const g = m.golf!;
    if (m.winner !== null && m.winner >= 0) expect(g.strokes[m.winner]).toBe(Math.min(...g.strokes.filter((_, k) => g.holed[k])));
  }, 240000);
});

describe("the adaptive CPU", () => {
  it("climbs after wins, drops further after losses, and stays between easy and hard", () => {
    expect(adaptAfter(1, true)).toBe(1.15);
    expect(adaptAfter(1, false)).toBe(0.8);
    expect(adaptAfter(1, null)).toBe(1);
    expect(adaptAfter(1.95, true)).toBe(2);
    expect(adaptAfter(0.1, false)).toBe(0);
    expect([0, 0.4, 0.6, 1.4, 1.6, 2].map(skillAt)).toEqual(["easy", "easy", "medium", "medium", "hard", "hard"]);
  });

  it("plays a battle through at a level in between", () => {
    const m = createMatch({ mapId: "barnyard", seed: 4, teams: [["pip"], ["dot"]], rules: { ...DEFAULT_RULES, turnSeconds: 30 }, first: 0 });
    const cpus = [new Cpu(1.3, 1), new Cpu(0.4, 2)];
    for (let i = 0; i < 60 * 60 * 15 && m.phase !== "over"; i++) step(m, cpus[m.birds[m.active].team].input(m));
    expect(m.phase).toBe("over");
  }, 300_000);
});

// The CPU's thinking can be sent to a background thread: a structured copy of it and of the battle is
// thought through there, and the state after comes back. It must decide exactly as it would in place.
describe("thinking on another thread", () => {
  for (const [mapId, seed, rules] of [["barnyard", 3, {}], ["pond", 9, { swim: true }], ["rooftop", 21, { corn: true }], ["orchard", 5, { events: true }], ["haystacks", 14, {}]] as const) {
    it(`decides the same on ${mapId}`, () => {
      const m = battle(mapId, seed, rules);
      const here = new Cpu("hard", seed, "trickster");
      const there = new Cpu("hard", seed, "trickster");
      let sent: ThinkJob | null = null;
      there.helper = (job) => {
        sent = structuredClone(job);
        return new Promise(() => {});
      };
      // Ask both until they have something to think about; the copy sends its job away.
      for (let i = 0; i < 200 && !sent; i++) {
        here.input(m);
        there.input(m);
      }
      expect(sent).not.toBeNull();
      // In place: keep asking, without the battle moving on, until it has made up its mind.
      for (let i = 0; i < 5000 && here.thinking; i++) here.input(m);
      expect(here.thinking).toBe(false);
      const away = Cpu.think(sent!);
      const { turn: _t, ...mine } = stateOf(here);
      const { turn: _u, ...theirs } = away;
      expect(theirs).toEqual(JSON.parse(JSON.stringify(mine)));
    });
  }

  it("plays a whole battle through its helper, and carries on without one that fails", async () => {
    for (const failing of [false, true]) {
      const m = battle("barnyard", 8);
      const cpus = [0, 1].map((t) => {
        const c = new Cpu("medium", 40 + t, "steady");
        c.helper = failing ? () => Promise.reject(new Error("no thread")) : (job) => Promise.resolve(Cpu.think(structuredClone(job)));
        return c;
      });
      for (let i = 0; i < 60 * 60 * 15 && m.phase !== "over"; i++) {
        step(m, cpus[m.birds[m.active].team].input(m));
        // Let answers come back between ticks, as they would between frames.
        if (i % 4 === 0) await Promise.resolve();
      }
      expect(m.phase, failing ? "with a failing helper" : "with a helper").toBe("over");
    }
  }, 600_000);
});

describe("battles", () => {
  for (const map of MAPS) {
    it(`a CPU battle on ${map.id} reaches a result`, () => {
      const m = playOut(map.id, 11);
      expect(m.phase).toBe("over");
      expect(m.winner).not.toBeNull();
    }, 30_000);
  }

  it("is the same battle every time for the same seed", () => {
    const a = playOut("barnyard", 5, 60 * 60);
    const b = playOut("barnyard", 5, 60 * 60);
    expect(a.tick).toBe(b.tick);
    expect(a.birds.map((x) => [Math.round(x.x), Math.round(x.y), x.hp])).toEqual(b.birds.map((x) => [Math.round(x.x), Math.round(x.y), x.hp]));
  }, 30_000);
});
