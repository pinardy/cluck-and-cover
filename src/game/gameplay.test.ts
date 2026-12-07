import { describe, expect, it } from "vitest";
import { Cpu, NO_INPUT, ROSTER, WEAPONS, step, type GameEvent } from "./index";
import { buildTurns, building } from "./core";
import { farmEvent, moveHawk } from "./farmyard";
import { withPerks, PERKS } from "./perks";
import { explode } from "./shots";
import { trapValue } from "./ai";
import { HONEY, MUD, fillRect } from "./terrain";
import { DRUM_H } from "./core";
import { calm, drop, flatten, foe, make, run, throwAt, untilNextTurn } from "./testkit";

// The newer parts of the game: Clover's honey and frost, Scramble's swaps, the shovel and the
// scarecrow, digging in first, the hawk and the mud, and the perks that go with them.

describe("Clover", () => {
  it("is on the roster with honey, and frost as her second shot", () => {
    const clover = ROSTER.find((c) => c.id === "clover")!;
    expect(clover.signature).toBe("honey");
    expect(withPerks(clover, ["alt"]).signature).toBe("frost");
  });

  it("honey sticks a bird: on its next turn it walks half as far and cannot jump", () => {
    const m = calm("barnyard", {}, [["clover"], ["pip"]]);
    flatten(m);
    const them = foe(m);
    drop(m, "honey", them.x, them.y - 10);
    const seen = untilNextTurn(m);
    expect(seen.some((e) => e.type === "stuck" && e.bird === them.id)).toBe(true);
    expect(m.active).toBe(them.id);
    expect(them.sticky).toBe(2);
    expect(m.stamina).toBe(Math.round(them.def.stamina / 2));
    const y = them.y;
    step(m, { ...NO_INPUT, jump: true });
    run(m, 10);
    expect(them.grounded).toBe(true);
    expect(them.y).toBe(y);
    // Unstuck once its turn is over.
    step(m, { ...NO_INPUT, pass: true });
    untilNextTurn(m);
    expect(them.sticky).toBe(0);
  });

  it("a cold snap freezes a bird for its next turn and puts out fires near it", () => {
    const m = calm("barnyard", {}, [["clover"], ["pip"]]);
    flatten(m);
    const them = foe(m);
    m.fires.push({ x: them.x + 10, y: them.y, turns: 3, owner: -1 });
    drop(m, "frost", them.x, them.y - 10);
    untilNextTurn(m);
    expect(m.fires.length).toBe(0);
    expect(m.active).toBe(them.id);
    expect(m.stamina).toBe(0);
    expect(them.frozen).toBe(false);
  });

  it("a nest keeps the honey off, and a clear head shrugs it off", () => {
    const m = calm("barnyard", {}, [["clover"], ["pip"]]);
    flatten(m);
    const them = foe(m);
    them.shield = true;
    explode(m, them.x, them.y - 10, WEAPONS.honey, m.active);
    expect(them.sticky).toBe(0);
    const n = calm("barnyard", {}, [["clover"], ["pip"]], 4, { perks: [[[]], [["clear"]]] });
    flatten(n);
    const other = foe(n);
    explode(n, other.x, other.y - 10, WEAPONS.frost, n.active);
    expect(other.dizzy).toBe(0);
    explode(n, other.x, other.y - 10, WEAPONS.honey, n.active);
    expect(other.sticky).toBe(0);
  });
});

describe("Scramble", () => {
  it("a switcheroo swaps the thrower with the bird it lands by", () => {
    const m = calm("barnyard", {}, [["scramble"], ["dot"]]);
    flatten(m);
    const me = m.birds[m.active];
    const them = foe(m);
    const [mx, tx] = [me.x, them.x];
    drop(m, "swap", them.x + 4, them.y - 10);
    const seen = untilNextTurn(m);
    expect(seen.some((e) => e.type === "swap" && e.a === me.id && e.b === them.id)).toBe(true);
    expect(Math.abs(me.x - tx)).toBeLessThan(2);
    expect(Math.abs(them.x - mx)).toBeLessThan(2);
    expect(me.grounded && them.grounded).toBe(true);
  });

  it("with nobody near, Scramble goes to where it landed", () => {
    const m = calm("barnyard", {}, [["scramble"], ["dot"]]);
    const floor = flatten(m);
    const me = m.birds[m.active];
    const x = me.x < m.terrain.w / 2 ? me.x + 200 : me.x - 200;
    drop(m, "swap", x, floor - 4);
    untilNextTurn(m);
    expect(Math.abs(me.x - x)).toBeLessThan(6);
    expect(me.y).toBeGreaterThan(floor - 30);
  });

  it("a braced bird stays put", () => {
    const m = calm("barnyard", {}, [["scramble"], ["dot"]]);
    flatten(m);
    const me = m.birds[m.active];
    const them = foe(m);
    them.braced = true;
    const tx = them.x;
    drop(m, "swap", them.x + 4, them.y - 10);
    untilNextTurn(m);
    expect(them.x).toBe(tx);
    // With nobody it may swap with, Scramble went there itself.
    expect(Math.abs(me.x - tx)).toBeLessThan(30);
  });

  it("a mix-up swaps the two birds nearest where it lands", () => {
    const m = calm("barnyard", {}, [["scramble"], ["dot", "pip"]]);
    flatten(m);
    const me = m.birds[m.active];
    const [a, b] = m.birds.filter((o) => o.team !== me.team);
    b.x = a.x + 40;
    const [ax, bx] = [a.x, b.x];
    const mx = me.x;
    drop(m, "mixup", a.x + 20, a.y - 10);
    untilNextTurn(m);
    expect(Math.abs(a.x - bx)).toBeLessThan(2);
    expect(Math.abs(b.x - ax)).toBeLessThan(2);
    expect(me.x).toBe(mx);
  });
});

describe("shovel", () => {
  it("digs a foxhole and the bird drops into it, without ending the turn", () => {
    const m = calm("barnyard", {}, [["pip"], ["dot"]], 4, { items: [{ shovel: 1 }, {}] });
    const floor = flatten(m);
    const me = m.birds[m.active];
    step(m, { ...NO_INPUT, use: "shovel" });
    run(m, 60);
    expect(me.items.shovel).toBe(0);
    expect(me.grounded).toBe(true);
    expect(me.y).toBeGreaterThan(floor + 20);
    expect(m.phase).toBe("turn");
  });
});

describe("scarecrow", () => {
  it("goes up ahead of the bird, stops a shot, and falls apart after enough", () => {
    const m = calm("barnyard", {}, [["pip"], ["dot"]], 4, { items: [{ decoy: 1 }, {}] });
    flatten(m);
    const me = m.birds[m.active];
    step(m, { ...NO_INPUT, use: "decoy" });
    expect(m.decoys.length).toBe(1);
    const d = m.decoys[0];
    expect(Math.sign(d.x - me.x)).toBe(me.facing);
    // A shot flying through where it stands goes off on it.
    m.shots.push({ w: WEAPONS.egg, x: d.x + me.facing * 80, y: d.y - 20, vx: -me.facing * 6, vy: 0, age: 40, owner: m.active, delay: 0, fuse: 0, dig: -1, rot: 0, shy: 0, skips: 0, ricochets: 0 });
    m.phase = "flight";
    m.fired = true;
    let boom = -1;
    for (let i = 0; i < 40 && boom < 0; i++) {
      step(m);
      const e = m.events.find((e) => e.type === "boom");
      if (e && e.type === "boom") boom = e.x;
    }
    expect(Math.abs(boom - d.x)).toBeLessThan(20);
    explode(m, d.x, d.y - 20, WEAPONS.boot, -1);
    expect(m.decoys.length).toBe(0);
  });

  it("draws the CPU's fire when the real bird is out of reach", () => {
    const m = calm("barnyard", {}, [["pip"], ["dot"]]);
    flatten(m);
    const me = m.birds[m.active];
    const them = foe(m);
    // The bird right at the far end, and its scarecrow out in the open within an easy throw.
    me.x = 60;
    them.x = m.terrain.w - 60;
    const dx = me.x + 260;
    m.decoys.push({ x: dx, y: me.y, vy: 0, hp: 40, team: them.team });
    const cpu = new Cpu("hard", 3);
    let fired = false;
    for (let i = 0; i < 4000 && !fired; i++) {
      step(m, cpu.input(m));
      fired = m.fired;
    }
    let boom = -1;
    for (let i = 0; i < 600 && boom < 0; i++) {
      step(m, cpu.input(m));
      const e = m.events.find((e) => e.type === "boom");
      if (e && e.type === "boom") boom = e.x;
    }
    expect(Math.abs(boom - dx)).toBeLessThan(80);
  });
});

describe("digging in first", () => {
  it("makes every throw a mound for two rounds, and gives everyone a plank and a shovel", () => {
    const m = calm("barnyard", { digIn: true }, [["pip"], ["dot"]]);
    expect(buildTurns(m)).toBe(4);
    expect(m.birds.every((b) => b.items.shovel >= 1 && b.items.plank >= 1)).toBe(true);
    const me = m.birds[m.active];
    const hp = m.birds.map((b) => b.hp);
    // Asking for the signature shot does nothing while building.
    step(m, { ...NO_INPUT, weapon: 1 });
    expect(m.weapon).toBe(0);
    const ammo = me.ammo;
    const seen: string[] = [];
    throwAt(m, 0.9, 40);
    for (const e of untilNextTurn(m)) seen.push(e.type);
    expect(seen).toContain("fill");
    expect(me.ammo).toBe(ammo);
    expect(m.birds.map((b) => b.hp)).toEqual(hp);
    // After four building turns, the fighting starts.
    while (building(m)) {
      step(m, { ...NO_INPUT, pass: true });
      untilNextTurn(m);
    }
    expect(m.turnNo).toBe(5);
    step(m, { ...NO_INPUT, weapon: 1 });
    expect(m.weapon).toBe(1);
  });

  it("puts the rising water and the crates back by the building turns", () => {
    const m = make("barnyard", { digIn: true, crateEvery: 1 });
    for (let i = 0; i < 4; i++) {
      expect(m.crates.length).toBe(0);
      step(m, { ...NO_INPUT, pass: true });
      untilNextTurn(m);
    }
  });

  it("the CPU builds a mound between itself and the other side", () => {
    const m = calm("barnyard", { digIn: true }, [["pip"], ["dot"]]);
    flatten(m);
    const me = m.birds[m.active];
    const them = foe(m);
    const cpu = new Cpu("hard", 5);
    let fill: { x: number } | null = null;
    for (let i = 0; i < 6000 && !fill; i++) {
      step(m, cpu.input(m));
      const e = m.events.find((e) => e.type === "fill");
      if (e && e.type === "fill") fill = e;
    }
    expect(fill).not.toBeNull();
    expect(Math.sign(fill!.x - me.x)).toBe(Math.sign(them.x - me.x));
    expect(Math.abs(fill!.x - me.x)).toBeLessThan(160);
  });
});

describe("farm events", () => {
  it("a hawk carries a bird off and lets it go somewhere else", () => {
    const m = calm("barnyard", {}, [["pip"], ["dot"]]);
    const up = m.birds[m.active];
    const them = foe(m);
    const x0 = them.x;
    m.hawk = { x: them.x - 300, y: them.y - 200, dir: 1, target: them.id, carry: false, dropX: 0, done: false, t: 0 };
    let grabbed = false;
    for (let i = 0; i < 2000 && m.hawk; i++) {
      step(m);
      if (m.events.some((e) => e.type === "grab")) grabbed = true;
    }
    expect(grabbed).toBe(true);
    expect(m.hawk).toBeNull();
    expect(Math.abs(them.x - x0)).toBeGreaterThan(100);
    expect(up.alive).toBe(true);
  });

  it("a blast near the hawk makes it drop what it has", () => {
    const m = calm("barnyard", {}, [["pip"], ["dot"]]);
    const them = foe(m);
    m.hawk = { x: them.x, y: them.y - 34, dir: 1, target: them.id, carry: false, dropX: 0, done: false, t: 0 };
    moveHawk(m);
    expect(m.hawk!.carry).toBe(true);
    explode(m, m.hawk!.x, m.hawk!.y - 20, WEAPONS.egg, -1);
    expect(m.hawk!.done).toBe(true);
    expect(m.hawk!.carry).toBe(false);
  });

  it("every kind of farm event can happen, mud included", () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed < 60 && kinds.size < 6; seed++) {
      const m = calm("barnyard", { events: true }, [["pip"], ["dot"]], seed);
      m.rng = seed * 7919;
      farmEvent(m, m.birds[m.active]);
      for (const e of m.events) if (e.type === "farm") kinds.add(e.kind);
      if (m.events.some((e) => e.type === "farm" && e.kind === "mud")) {
        const muddy = m.events.find((e) => e.type === "muddy");
        expect(muddy && muddy.type === "muddy" && muddy.at.length).toBeGreaterThan(0);
        if (muddy && muddy.type === "muddy") expect(m.terrain.solid[muddy.at[1] * m.terrain.w + muddy.at[0]]).toBe(MUD);
      }
    }
    expect([...kinds].sort()).toEqual(["bounty", "fox", "gust", "hawk", "mud", "storm"]);
  });
});

describe("new perks", () => {
  it("digger and scarecrow maker hand out their items; fireproof stays out of the fire", () => {
    const m = calm("barnyard", {}, [["pip"], ["dot"]], 4, { items: [{}, {}], perks: [[["digger", "scarecrow", "fireproof"]], [[]]] });
    const me = m.birds[m.active];
    expect(me.items.shovel).toBe(1);
    expect(me.items.decoy).toBe(1);
    m.fires.push({ x: me.x, y: me.y, turns: 3, owner: -1 });
    const hp = me.hp;
    step(m, { ...NO_INPUT, pass: true });
    untilNextTurn(m);
    expect(me.hp).toBe(hp);
    expect(Object.keys(PERKS)).toEqual(expect.arrayContaining(["digger", "scarecrow", "fireproof", "clear"]));
  });
});

describe("the CPU and what is underfoot", () => {
  const cpuTurn = (m: ReturnType<typeof calm>) => {
    const cpu = new Cpu("hard", 3);
    for (let i = 0; i < 4000 && !m.fired; i++) step(m, cpu.input(m));
  };
  const field = () => {
    const m = calm("barnyard", {}, [["pip"], ["dot"]]);
    const floor = flatten(m);
    m.springs = [];
    const me = m.birds[m.active];
    me.x = 400;
    foe(m).x = 1000;
    return { m, floor, me };
  };

  it("walks out of a fire rather than throw from it", () => {
    const { m, floor, me } = field();
    m.fires = [{ x: 400, y: floor, turns: 3, owner: 1 }];
    cpuTurn(m);
    expect(Math.abs(me.x - 400)).toBeGreaterThan(24);
  });

  it("steps back from an edge over the water", () => {
    const { m, me } = field();
    fillRect(m.terrain, 0, 0, 384, m.waterY + 40, 0);
    cpuTurn(m);
    expect(me.x).toBeGreaterThan(420);
    expect(me.alive).toBe(true);
  });

  it("does not walk onto a mine to get off honey", () => {
    const { m, floor, me } = field();
    me.x = 300;
    foe(m).x = 1300;
    // Off the honey to the right is where it would stop (about 385): right on the mine, but that it sees it.
    fillRect(m.terrain, 260, floor, 340, floor + 10, HONEY);
    m.mines = [{ x: 400, y: floor, vy: 0, arm: 0, trip: -1, owner: 1 }];
    cpuTurn(m);
    expect(m.mines).toHaveLength(1);
    expect(m.mines[0].trip).toBe(-1);
    expect(me.hp).toBe(me.maxHp);
  });
});

describe("the CPU setting traps", () => {
  const field = () => {
    const m = calm("barnyard", {}, [["shelly"], ["dot"]]);
    const floor = flatten(m);
    const [me, them] = m.birds;
    me.x = 300;
    them.x = 900;
    return { m, floor, me, them };
  };

  it("counts a mine lying on the other side's way to it as worth something, the more the nearer them", () => {
    const { m, floor, me } = field();
    const near = trapValue(m, me, 830, floor);
    const far = trapValue(m, me, 780, floor);
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
  });

  it("but not one behind them, out of a turn's legs, or up where they will not walk, and one by its own bird counts against", () => {
    const { m, floor, me, them } = field();
    expect(trapValue(m, me, 1000, floor)).toBe(0);
    expect(trapValue(m, me, them.x - them.def.stamina - 20, floor)).toBe(0);
    expect(trapValue(m, me, 830, floor - 120)).toBe(0);
    expect(trapValue(m, me, 320, floor)).toBeLessThan(0);
  });
});

describe("the beehive meadow", () => {
  it("has honey patches and beehives, wherever it is built", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const m = calm("meadow", {}, undefined, seed);
      expect(m.drums.filter((d) => d.hive).length).toBeGreaterThanOrEqual(2);
      expect(m.terrain.solid.includes(HONEY)).toBe(true);
    }
  });

  it("a blast on a hive lets the bees out: they sting the nearest bird, and the thrower gets the credit", () => {
    const m = calm("meadow", {}, [["pip"], ["dot"]]);
    const floor = flatten(m);
    const me = m.birds[m.active];
    const them = foe(m);
    me.x = 200;
    them.x = 900;
    m.drums = [{ x: 820, y: floor, vy: 0, fuse: -1, by: -1, hive: true }];
    const hp = them.hp;
    drop(m, "egg", 820, floor - DRUM_H / 2);
    const seen = untilNextTurn(m);
    expect(seen.some((e) => e.type === "swarm")).toBe(true);
    expect(seen.some((e) => e.type === "sting" && e.bird === them.id)).toBe(true);
    expect(them.hp).toBeLessThan(hp);
    expect(me.stats.dealt).toBeGreaterThan(0);
    expect(m.drums.length).toBe(0);
    expect(m.swarms.length).toBe(0);
  });

  it("with nobody near, the bees just leave", () => {
    const m = calm("meadow", {}, [["pip"], ["dot"]]);
    const floor = flatten(m);
    m.birds[0].x = 100;
    m.birds[1].x = 1500;
    m.drums = [{ x: 800, y: floor, vy: 0, fuse: -1, by: -1, hive: true }];
    const hp = m.birds.map((b) => b.hp);
    drop(m, "egg", 800, floor - DRUM_H / 2);
    const seen = untilNextTurn(m);
    expect(seen.some((e) => e.type === "swarm")).toBe(true);
    expect(seen.some((e) => e.type === "sting")).toBe(false);
    expect(m.birds.map((b) => b.hp)).toEqual(hp);
  });

  it("honey ground takes three times the legs, and only lets a bird hop", () => {
    const m = calm("meadow", {}, [["pip"], ["dot"]]);
    const floor = flatten(m);
    const me = m.birds[m.active];
    me.x = 400;
    const walk = (material: number) => {
      fillRect(m.terrain, 0, floor, m.terrain.w, floor + 12, material);
      me.x = 400;
      m.stamina = me.def.stamina;
      run(m, 20, { ...NO_INPUT, move: 1 });
      // Legs used for each unit walked.
      return (me.def.stamina - m.stamina) / (me.x - 400);
    };
    expect(walk(HONEY)).toBeCloseTo(walk(1) * 3, 1);
    // A jump off honey goes barely half as high.
    const high = (material: number) => {
      fillRect(m.terrain, 0, floor, m.terrain.w, floor + 12, material);
      me.x = 400;
      me.y = floor;
      me.vx = 0;
      me.grounded = true;
      m.stamina = me.def.stamina;
      let top = floor;
      step(m, { ...NO_INPUT, jump: true });
      for (let i = 0; i < 80; i++) {
        step(m);
        top = Math.min(top, me.y);
      }
      return floor - top;
    };
    const onGrass = high(1);
    expect(high(HONEY)).toBeLessThan(onGrass * 0.5);
  });

  const cpuTurn = (m: ReturnType<typeof calm>) => {
    const cpu = new Cpu("hard", 3);
    for (let i = 0; i < 4000 && !m.fired; i++) step(m, cpu.input(m));
  };

  it("the CPU walks off honey rather than throw from it", () => {
    const m = calm("meadow", {}, [["pip"], ["dot"]]);
    const floor = flatten(m);
    const me = m.birds[m.active];
    me.x = 400;
    foe(m).x = 1000;
    m.drums = [];
    fillRect(m.terrain, 360, floor, 440, floor + 10, HONEY);
    cpuTurn(m);
    expect(Math.abs(me.x - 400)).toBeGreaterThan(40);
  });

  it("the CPU does not stay the nearest bird to a hive", () => {
    const m = calm("meadow", {}, [["pip"], ["dot"]]);
    const floor = flatten(m);
    const me = m.birds[m.active];
    me.x = 400;
    foe(m).x = 1000;
    m.drums = [{ x: 440, y: floor, vy: 0, fuse: -1, by: -1, hive: true }];
    cpuTurn(m);
    expect(Math.abs(me.x - 440)).toBeGreaterThan(110);
  });

  it("the CPU does not let the bees out next to itself", () => {
    const m = calm("meadow", {}, [["pip"], ["dot"]]);
    const floor = flatten(m);
    const me = m.birds[m.active];
    const them = foe(m);
    me.x = 300;
    them.x = 1100;
    // A hive right at the CPU's feet, and one beside the other side.
    m.drums = [{ x: 340, y: floor, vy: 0, fuse: -1, by: -1, hive: true }, { x: 1060, y: floor, vy: 0, fuse: -1, by: -1, hive: true }];
    const cpu = new Cpu("hard", 3);
    for (let i = 0; i < 4000 && !m.fired; i++) step(m, cpu.input(m));
    const seen: GameEvent[] = [];
    const turn = m.turnNo;
    for (let i = 0; i < 3000 && m.turnNo === turn; i++) {
      step(m, cpu.input(m));
      seen.push(...m.events);
    }
    const stung = seen.filter((e) => e.type === "sting").map((e) => (e as { bird: number }).bird);
    expect(stung).not.toContain(me.id);
    expect(m.drums.some((d) => d.x === 340)).toBe(true);
  });
});

describe("the straw bully", () => {
  const bullied = (gap: number) => {
    const m = calm("barnyard", {}, [["clover"], ["bully"]]);
    const floor = flatten(m);
    const [me, bully] = m.birds;
    me.x = 400;
    bully.x = 400 + gap;
    bully.y = me.y = floor;
    return { m, me, bully };
  };

  it("walks at the nearest bird on its turn and pecks it, whatever the input says", () => {
    const { m, me, bully } = bullied(120);
    step(m, { ...NO_INPUT, pass: true });
    const seen = [...untilNextTurn(m), ...untilNextTurn(m)];
    expect(seen.some((e) => e.type === "peck" && e.bird === bully.id && e.target === me.id)).toBe(true);
    expect(me.hp).toBeLessThan(me.maxHp);
  });

  it("frozen, it cannot take a step and gives its turn up; stuck in honey, it only gets half as far", () => {
    const frozen = bullied(120);
    frozen.bully.dizzy = 1;
    frozen.bully.frozen = true;
    step(frozen.m, { ...NO_INPUT, pass: true });
    const x = frozen.bully.x;
    expect([...untilNextTurn(frozen.m), ...untilNextTurn(frozen.m)].some((e) => e.type === "peck")).toBe(false);
    expect(frozen.bully.x).toBe(x);
    expect(frozen.m.birds[frozen.m.active].id).toBe(frozen.me.id);

    const stuck = bullied(160);
    stuck.bully.sticky = 1;
    step(stuck.m, { ...NO_INPUT, pass: true });
    expect([...untilNextTurn(stuck.m), ...untilNextTurn(stuck.m)].some((e) => e.type === "peck")).toBe(false);
    expect(stuck.bully.x).toBeLessThan(400 + 160);
    expect(stuck.bully.x).toBeGreaterThan(400 + 160 - stuck.bully.def.stamina / 2 - 4);
  });

  it("hops out of a crater it cannot walk out of, when its bird is a way off", () => {
    const { m, me, bully } = bullied(200);
    // Sides too steep to walk up, but too low to be a wall in its face.
    fillRect(m.terrain, bully.x - 24, bully.y, bully.x + 24, bully.y + 5, 0);
    bully.y += 5;
    step(m, { ...NO_INPUT, pass: true });
    const seen = [...untilNextTurn(m), ...untilNextTurn(m)];
    expect(seen.some((e) => e.type === "peck" && e.bird === bully.id && e.target === me.id)).toBe(true);
  });

  it("is never dizzy from a hard hit", () => {
    const { m, bully } = bullied(300);
    drop(m, "egg", bully.x, bully.y - 12);
    untilNextTurn(m);
    expect(bully.dizzy).toBe(0);
    expect(bully.hp).toBeLessThan(bully.maxHp - 30);
  });
});

describe("the straw lobber", () => {
  const lobbed = (gap: number, wind = 0) => {
    const m = calm("barnyard", { fixedWind: wind }, [["clover"], ["lobber"]]);
    const floor = flatten(m);
    const [me, lobber] = m.birds;
    me.x = 700;
    lobber.x = 700 + gap;
    m.wind = wind;
    return { m, me, lobber, floor };
  };

  it("stays where it is and lobs an egg into the nearest bird, whichever side and whatever the wind", () => {
    for (const gap of [-450, 250, 600]) for (const wind of [-1, 0, 1]) {
      const { m, me, lobber } = lobbed(gap, wind);
      const x = lobber.x;
      step(m, { ...NO_INPUT, pass: true });
      const seen = [...untilNextTurn(m), ...untilNextTurn(m)];
      expect(seen.some((e) => e.type === "fire" && e.bird === lobber.id), `gap ${gap}, wind ${wind}`).toBe(true);
      expect(me.hp, `gap ${gap}, wind ${wind}`).toBeLessThan(me.maxHp - 25);
      expect(lobber.x).toBe(x);
    }
  });

  it("reckons in the open: a roof over the bird catches the egg", () => {
    const { m, me, floor } = lobbed(400);
    fillRect(m.terrain, 640, floor - 90, 760, floor - 70, 1);
    step(m, { ...NO_INPUT, pass: true });
    untilNextTurn(m);
    untilNextTurn(m);
    expect(me.hp).toBe(me.maxHp);
  });
});

describe("whole battles", () => {
  it("CPU battles with the new birds, digging in, farm events and fog all finish", () => {
    for (const [seed, weather] of [[11, "clear"], [12, "fog"]] as const) {
      const m = make("haystacks", { digIn: true, events: true, weather, suddenDeath: 10, turnSeconds: 20 }, [["clover", "scramble"], ["scramble*", "clover*"]], seed, {
        items: [{ decoy: 1, shovel: 1 }, { decoy: 1, shovel: 1 }],
      });
      const cpus = [new Cpu("medium", seed), new Cpu("hard", seed + 1)];
      for (let i = 0; i < 60 * 60 * 30 && m.phase !== "over"; i++) step(m, cpus[m.birds[m.active].team].input(m));
      expect(m.phase).toBe("over");
    }
  }, 120_000);
});
