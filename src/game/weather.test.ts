import { describe, expect, it } from "vitest";
import { Cpu, createMatch, DEFAULT_RULES, FOG_SIGHT, NO_INPUT, SNOW, step, visibleTo, WEAPONS } from "./index";
import { explode } from "./shots";
import { make, run } from "./testkit";

// Weather: rain, fog and snow.

describe("weather", () => {
  it("rain puts fires out at the start of a turn", () => {
    const m = createMatch({ mapId: "training", seed: 1, teams: [["pepper"], ["scarecrow"]], at: [[250], [930]], rules: { ...DEFAULT_RULES, turnSeconds: 0, crateEvery: 0, weather: "rain" }, items: [{}, {}], first: 0 });
    m.fires.push({ x: 600, y: 640, turns: 3, owner: 0 });
    step(m, { ...NO_INPUT, pass: true });
    run(m, 300);
    expect(m.fires).toHaveLength(0);
  });
});

describe("fog", () => {
  it("hides a bird far from the other side, until a blast near it gives it away", () => {
    const m = make("barnyard", { weather: "fog" }, [["pip"], ["dot"]]);
    const [a, b] = [m.birds.find((x) => x.team === 0)!, m.birds.find((x) => x.team === 1)!];
    b.x = a.x + FOG_SIGHT * 3;
    m.active = a.id;
    expect(visibleTo(m, a, 1)).toBe(true); // whoever is up can always be seen
    expect(visibleTo(m, b, 0)).toBe(false);
    explode(m, b.x, b.y - 10, WEAPONS.egg, a.id);
    expect(visibleTo(m, b, 0)).toBe(true);
    // Given away for about a round, then lost in the fog again.
    m.turnNo += m.teams + 1;
    expect(visibleTo(m, b, 0)).toBe(false);
    // Close enough, it can always be seen.
    b.x = a.x + FOG_SIGHT / 2;
    expect(visibleTo(m, b, 0)).toBe(true);
  });

  it("is only fog: on a clear day everyone can be seen", () => {
    const m = make("barnyard", {}, [["pip"], ["dot"]]);
    const b = m.birds.find((x) => x.team === 1)!;
    b.x += 5000;
    expect(visibleTo(m, b, 0)).toBe(true);
  });

  it("still lets the CPU play a battle through", () => {
    const m = make("barnyard", { weather: "fog", turnSeconds: 30 }, [["pip", "dot"], ["rusty", "goldie"]], 11);
    const cpus = [new Cpu("medium", 1), new Cpu("medium", 2)];
    for (let i = 0; i < 60 * 60 * 20 && m.phase !== "over"; i++) step(m, cpus[m.birds[m.active].team].input(m));
    expect(m.phase).toBe("over");
  }, 300_000);
});

describe("snow", () => {
  it("settles a pixel on top of the ground every turn, and lifts birds clear of it", () => {
    const m = make("barnyard", { weather: "snow" }, [["pip"], ["dot"]]);
    const t = m.terrain;
    const before = t.solid.reduce((n, v) => n + (v === SNOW ? 1 : 0), 0);
    const turn = m.turnNo;
    for (let i = 0; i < 2000 && m.turnNo === turn; i++) step(m, { ...NO_INPUT, pass: true });
    const after = t.solid.reduce((n, v) => n + (v === SNOW ? 1 : 0), 0);
    expect(after - before).toBeGreaterThan(t.w * 0.5);
    for (const b of m.birds) {
      const ix = Math.round(b.x);
      const iy = Math.round(b.y);
      expect(t.solid[iy * t.w + ix], `${b.def.name} is not inside the snow`).toBe(0);
    }
  });
});
