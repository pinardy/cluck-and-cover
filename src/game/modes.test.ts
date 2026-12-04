import { describe, expect, it } from "vitest";
import { blankField as blank2, Cpu, createMatch, createMatch as cm2, DEFAULT_RULES, DEFAULT_RULES as DR2, encodeField as enc2, fieldRoom, newRoad, newRush, NO_INPUT, roadSetup, roundQueue, RUSH_STAGES, rushAfterWin, rushSetup, step } from "./index";
import { STAGES, stageSetup, starsFor } from "./campaign";
import { CHALLENGES, challengeSetup } from "./challenges";
import { dailyFor, newRun, roadOffers, SPUR_STAGES, waveSetup } from "./modes";
import { baseId } from "./roster";
import { solve } from "./solve";
import { GOLF_BALL } from "./weapons";
import { calm, flatten, throwAt, untilNextTurn } from "./testkit";

// The ways to play: campaign, challenges, the daily field, runs, golf, the hill and the raid.

describe("challenges", () => {
  for (const c of CHALLENGES) {
    it(`"${c.name}" can be won in ${c.throws} throw${c.throws > 1 ? "s" : ""}`, () => {
      const m = createMatch(challengeSetup(c));
      expect(m.birds.filter((b) => b.team === 1)).toHaveLength(c.dummies.length);
      expect(m.birds[m.active].team).toBe(0);
      const way = solve(m, c.throws);
      expect(way).not.toBeNull();
      expect(way!.length).toBeLessThanOrEqual(c.throws);
      // And one that is about the bird's own shot cannot be done with plain eggs.
      if (c.needsShot) expect(solve(createMatch(challengeSetup({ ...c, ammo: 0 })), c.throws)).toBeNull();
    }, 60_000);
  }
});

describe("campaign", () => {
  it("builds every stage, with no bird on both sides", () => {
    for (const s of STAGES) {
      const setup = stageSetup(s, ["henrietta", "rusty", "pip"], 7);
      const m = createMatch(setup);
      expect(m.birds).toHaveLength(3 + s.foes.length);
      const ours = setup.teams[0];
      expect(setup.teams[1].some((id) => ours.includes(id))).toBe(false);
    }
  });

  it("ends with Old Spur", () => {
    expect(STAGES[STAGES.length - 1].foes).toContain("oldspur");
  });

  it("gives stars for how well it went", () => {
    const s = STAGES[0];
    expect(starsFor(s, 1, 10)).toBe(1);
    expect(starsFor(s, 0, s.par + 1)).toBe(2);
    expect(starsFor(s, 0, s.par)).toBe(3);
  });
});

describe("daily field", () => {
  it("is the same all day, and different the next", () => {
    const a = dailyFor("2026-12-02");
    expect(dailyFor("2026-12-02")).toEqual(a);
    expect(dailyFor("2026-12-03").setup.seed).not.toBe(a.setup.seed);
    const m = createMatch(a.setup);
    expect(m.birds).toHaveLength(6);
  });
});

describe("survival", () => {
  it("carries wounds over and leaves the fallen out", () => {
    const run = { ...newRun(["pip", "dot", "duke"], 3), wave: 4, health: [0.5, 0, 1] };
    const setup = waveSetup(run);
    expect(setup.teams[0]).toEqual(["pip", "duke"]);
    const m = createMatch(setup);
    const pip = m.birds.find((b) => b.team === 0 && b.def.id === "pip")!;
    expect(pip.hp).toBe(Math.round(pip.maxHp * 0.5));
    expect(m.birds.filter((b) => b.team === 1).length).toBe(3);
  });
});

describe("Old Spur's ladder", () => {
  it("builds every stage with Old Spur in the squad and no bird twice in one colour", () => {
    for (const s of SPUR_STAGES) {
      const setup = stageSetup(s, ["spur", "rusty", "goldie"], 3);
      const all = setup.teams.flat();
      expect(new Set(all).size).toBe(all.length);
      expect(createMatch(setup).teams).toBe(setup.teams.length);
      void baseId;
    }
  });
});

describe("field room", () => {
  it("finds room on the starting hill, and none on an empty field", () => {
    const f = blank2("barnyard");
    const room = fieldRoom(enc2(f));
    expect(room.left).toBeGreaterThanOrEqual(4);
    expect(room.right).toBeGreaterThanOrEqual(4);
    const empty = { ...f, cells: new Uint8Array(f.cells.length) };
    expect(fieldRoom(enc2(empty))).toMatchObject({ left: 0, right: 0, spots: [] });
  });
});

describe("round queue", () => {
  it("names the next bird of each squad in turn, round the table", () => {
    const m = cm2({ mapId: "barnyard", seed: 5, teams: [["pip", "dot"], ["duke", "goldie"], ["rusty", "shelly"]], rules: { ...DR2 }, first: 0 });
    const q = roundQueue(m, 6).map((id) => m.birds[id].team);
    expect(q).toEqual([0, 1, 2, 0, 1, 2]);
    const ids = roundQueue(m, 6);
    expect(new Set(ids.slice(0, 3)).size).toBe(3);
    expect(ids[3]).not.toBe(ids[0]);
  });
});

describe("practice", () => {
  it("never runs out of signature shots, and the same bird goes again", () => {
    const m = createMatch({ mapId: "barnyard", seed: 5, teams: [["tom"], ["dummy"]], rules: { ...DEFAULT_RULES, practice: true, turnSeconds: 0 }, first: 0 });
    const me = m.active;
    const ammo = m.birds[me].ammo;
    for (let shot = 0; shot < 3; shot++) {
      step(m, { ...NO_INPUT, weapon: 1 });
      for (let i = 0; i < 40; i++) step(m, { ...NO_INPUT, fire: true });
      for (let i = 0; i < 1500 && !(m.phase === "turn" && m.phaseT > 2); i++) step(m);
      expect(m.active).toBe(me);
    }
    expect(m.birds[me].ammo).toBe(ammo);
  });

  it("puts the dummy where it is told", () => {
    const m = createMatch({ mapId: "barnyard", seed: 5, teams: [["tom"], ["dummy"]], rules: { ...DEFAULT_RULES, practice: true, turnSeconds: 0 }, first: 0 });
    step(m, { ...NO_INPUT, place: 900 });
    expect(m.birds.find((b) => b.team === 1)!.x).toBe(900);
  });
});

describe("egg golf", () => {
  it("one bird, a hole at the far end; holing it ends the round", () => {
    const m = calm("barnyard", { golf: true, suddenDeath: 9999, retreatSeconds: 0 }, [["pip"]]);
    expect(m.golf).not.toBeNull();
    expect(m.birds.length).toBe(1);
    const g = m.golf!;
    expect(g.hole.x).toBeGreaterThan(m.terrain.w * 0.6);
    expect(g.par).toBeGreaterThanOrEqual(3);
    // A throw that goes nowhere much: the bird walks to where it stopped.
    const me = m.birds[0];
    const x0 = me.x;
    throwAt(m, 0.7, 40);
    untilNextTurn(m);
    expect(g.strokes[0]).toBe(1);
    expect(m.phase).toBe("turn");
    expect(me.x).not.toBe(x0);
    // Drop it straight in.
    m.shots.push({ w: GOLF_BALL, x: g.hole.x, y: g.hole.y - 40, vx: 0, vy: 1, age: 40, owner: 0, delay: 0, fuse: 900, dig: -1, rot: 0, shy: 0, skips: 0, ricochets: 0 });
    m.phase = "flight";
    m.fired = true;
    untilNextTurn(m);
    expect(g.holed[0]).toBe(true);
    expect(m.phase).toBe("over");
    expect(m.winner).toBe(0);
  });
});

describe("egg golf, settling", () => {
  it("every throw is over within a few seconds, wherever the egg ends up", () => {
    for (const mapId of ["barnyard", "cornfield", "pond", "haystacks", "silo", "winter"]) {
      for (let seed = 1; seed < 4; seed++) {
        for (const [aim, hold] of [[0.3, 20], [0.6, 40], [0.9, 60], [1.4, 50]]) {
          const m = calm(mapId, { golf: true, suddenDeath: 9999, retreatSeconds: 0 }, [["rusty"]], seed);
          m.birds[0].aim = aim;
          step(m);
          for (let i = 0; i < hold; i++) step(m, { ...NO_INPUT, fire: true });
          const t0 = m.turnNo;
          let i = 0;
          for (; i < 3000 && m.turnNo === t0 && m.phase !== "over"; i++) step(m);
          expect(i, `${mapId}/${seed}/${aim}`).toBeLessThan(60 * 12);
        }
      }
    }
  }, 60000);
});

describe("king of the hill", () => {
  it("a squad alone on the hilltop scores, and wins at the target", () => {
    const m = calm("barnyard", { hill: true, hillTarget: 2 });
    const h = m.hill!;
    expect(h).not.toBeNull();
    const mine = m.birds.find((b) => b.team === 0)!;
    mine.x = h.x;
    mine.y = h.y;
    mine.grounded = true;
    for (let t = 0; t < 6 && m.phase !== "over"; t++) {
      step(m, { ...NO_INPUT, pass: true });
      untilNextTurn(m);
      mine.x = h.x;
      mine.y = h.y;
    }
    expect(m.phase).toBe("over");
    expect(m.winner).toBe(0);
    expect(m.score[0]).toBe(2);
  });
});

describe("boss raid", () => {
  it("the Gobbler stomps everyone near and whistles up foxes", () => {
    const m = calm("barnyard", { sides: [0, 1] }, [["gobbler"], ["pip", "dot"]]);
    const boss = m.birds.find((b) => b.def.id === "gobbler")!;
    expect(boss.def.scale).toBeGreaterThan(1);
    m.active = boss.id;
    const floor = flatten(m);
    const near = m.birds.find((b) => b.team === 1)!;
    near.x = boss.x + 80;
    near.y = floor;
    step(m, { ...NO_INPUT, special: "stomp" });
    expect(near.hp).toBeLessThan(near.maxHp);
    expect(near.grounded).toBe(false);
  });

  it("a CPU raid with a partner on each side plays to the end", () => {
    const m = createMatch({
      mapId: "barnyard", seed: 12, teams: [["pip", "rusty", "dot"], ["goldie", "duke", "shelly"], ["gobbler"]],
      rules: { ...DEFAULT_RULES, sides: [0, 0, 1] }, first: 0,
    });
    const cpus = [new Cpu("hard", 1, "reckless"), new Cpu("medium", 2, "careful"), new Cpu("hard", 3)];
    let stomps = 0;
    for (let i = 0; i < 60 * 60 * 30 && m.phase !== "over"; i++) {
      step(m, cpus[m.birds[m.active].team].input(m));
      stomps += m.events.filter((e) => e.type === "stomp" || e.type === "foxes").length;
    }
    expect(m.phase).toBe("over");
    expect(stomps).toBeGreaterThan(0);
  }, 120000);
});

describe("the long road", () => {
  it("sets out stages with perks carried, and offers three perks after a win", () => {
    const run = newRoad(["pip", "rusty", "dot"], 77);
    const s1 = roadSetup(run);
    expect(s1.teams[0]).toEqual(["pip", "rusty", "dot"]);
    const later = roadSetup({ ...run, stage: 5, perks: ["tough", "legs"], health: [1, 0, 0.5] });
    expect(later.teams[0]).toEqual(["pip", "dot"]);
    expect(later.perks![0][0]).toEqual(["tough", "legs"]);
    expect(later.perks![1][0].length).toBe(1);
    const offers = roadOffers({ ...run, perks: ["heavy"] });
    expect(offers.length).toBe(3);
    expect(offers).not.toContain("heavy");
    expect(roadOffers(run)).toEqual(roadOffers(run));
    const m = createMatch(later);
    expect(m.birds.filter((b) => b.team === 0).every((b) => b.maxHp > 0)).toBe(true);
  });
});

describe("chapter two", () => {
  it("every stage builds, and a CPU on each side plays it to the end", async () => {
    const { FARM_STAGES, stageSetup } = await import("./index");
    for (const stage of FARM_STAGES) {
      const setup = stageSetup(stage, ["pip", "rusty", "dot"], 5);
      const m = createMatch(setup);
      if (stage.partners) expect(m.side).toEqual([0, 0, 1]);
      const cpus = setup.teams.map((_, t) => new Cpu("medium", t + 1));
      for (let i = 0; i < 60 * 60 * 30 && m.phase !== "over"; i++) step(m, cpus[m.birds[m.active].team].input(m));
      expect(m.phase, stage.id).toBe("over");
    }
  }, 180000);
});

describe("boss rush", () => {
  it("is the five hardest fights, ending with Old Spur and the Gobbler", () => {
    expect(RUSH_STAGES.map((s) => s.id)).toEqual(["thin-ice", "farm-steel", "spur-pretenders", "the-top", "farm-gobbler"]);
    expect(RUSH_STAGES.every(Boolean)).toBe(true);
  });

  it("carries wounds and items over, rests the standing a little, and leaves the fallen out", () => {
    const run = newRush(["pip", "dot", "rusty"], 5);
    const next = rushAfterWin(run, [
      { fit: true, health: 0.5, items: { nest: 1 } },
      { fit: false, health: 0 },
      { fit: true, health: 0.9 },
    ]);
    expect(next.fight).toBe(2);
    expect(next.health).toEqual([0.8, 0, 1]);
    expect(next.items[0]).toEqual({ nest: 1 });
    const setup = rushSetup(next);
    expect(setup.teams[0]).toEqual(["pip", "rusty"]);
    expect(setup.hpLeft![0]).toEqual([0.8, 1]);
    const m = createMatch(setup);
    const pip = m.birds.find((b) => b.team === 0 && b.def.id === "pip")!;
    expect(pip.hp).toBe(Math.round(pip.maxHp * 0.8));
  });

  it("sets up every fight, the Gobbler's with a partner squad on our side", () => {
    let run = newRush(["henrietta", "goldie", "puddles"], 9);
    for (let f = 1; f <= RUSH_STAGES.length; f++) {
      const setup = rushSetup(run);
      const m = createMatch(setup);
      expect(m.birds.filter((b) => b.team === 0)).toHaveLength(3);
      if (RUSH_STAGES[f - 1].partners) expect(setup.rules.sides).toEqual([0, 0, 1]);
      run = rushAfterWin(run, [{ fit: true, health: 1 }, { fit: true, health: 1 }, { fit: true, health: 1 }]);
    }
  });
});
