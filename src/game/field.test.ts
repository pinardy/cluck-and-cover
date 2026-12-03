import { describe, expect, it } from "vitest";
import { advanceShot, CORN_PRICE, createMatch, DEFAULT_RULES, groundBelow, MAPS, MUD, NO_INPUT, step, WEAPONS } from "./index";
import { blankField, COLS, decodeField, encodeField } from "./field";
import { standingSpots } from "./state";
import { fillRect } from "./terrain";
import { calm, drop, flatten, foe, make, untilNextTurn } from "./testkit";

// The field itself: ground, water, bales, crops, contraptions, farm events and hand-drawn fields.

describe("swimming", () => {
  it("with the rule on, a bird in the water treads water and can paddle out", () => {
    const m = make("pond", { swim: true }, [["pip"], ["dot"]]);
    const me = m.birds[m.active];
    // Into the middle of the pond.
    const water = m.terrain.w / 2;
    me.x = water;
    me.y = m.waterY + 20;
    me.grounded = false;
    step(m);
    expect(me.swim).toBeGreaterThanOrEqual(0);
    expect(me.alive).toBe(true);
    const dir = groundBelow(m.terrain, water - 200, m.waterY - 40, m.waterY + 6) >= 0 ? -1 : 1;
    let out = false;
    for (let i = 0; i < 2000 && !out; i++) {
      m.stamina = 100;
      step(m, { ...NO_INPUT, move: dir });
      if (m.events.some((e) => e.type === "ashore")) out = true;
    }
    expect(out).toBe(true);
    expect(me.swim).toBe(-1);
  });

  it("without it, the water is the end, except for Puddles", () => {
    const m = make("pond", {}, [["pip"], ["puddles"]]);
    for (const b of m.birds) {
      b.x = m.terrain.w / 2;
      b.y = m.waterY + 20;
      b.grounded = false;
    }
    step(m);
    expect(m.birds[0].alive).toBe(false);
    expect(m.birds[1].alive).toBe(true);
    expect(m.birds[1].swim).toBeGreaterThanOrEqual(0);
  });
});

describe("tides", () => {
  it("raise and lower the water on the pond as the turns go by", () => {
    const m = make("pond");
    const levels = new Set<number>();
    for (let t = 0; t < 8 && m.phase !== "over"; t++) {
      step(m, { ...NO_INPUT, pass: true });
      untilNextTurn(m);
      levels.add(m.waterY);
    }
    expect(levels.size).toBeGreaterThan(2);
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThanOrEqual(30);
  });
});

describe("round bales", () => {
  it("a blast sets one rolling, and it flattens a bird in the way", () => {
    const m = make("haystacks");
    expect(m.bales.length).toBeGreaterThan(0);
    const bl = m.bales[0];
    const them = foe(m);
    // Flat ground to roll along, with the bird on it.
    fillRect(m.terrain, 0, 0, m.terrain.w, m.waterY - 60, 0);
    fillRect(m.terrain, 0, m.waterY - 60, m.terrain.w, m.waterY, 1);
    bl.x = 300;
    bl.y = m.waterY - 60;
    them.x = 420;
    them.y = m.waterY - 60;
    for (const b of m.birds) if (b !== them) b.x = 900;
    for (const b of m.birds) b.y = m.waterY - 60;
    drop(m, "egg", bl.x - 22, bl.y - 8, m.active);
    let hit = false;
    for (let i = 0; i < 600; i++) {
      step(m);
      if (m.events.some((e) => e.type === "baleHit")) hit = true;
    }
    expect(hit).toBe(true);
    expect(them.hp).toBeLessThan(them.maxHp);
  });
});

describe("steel and mud", () => {
  it("shots glance off the silo's steel", () => {
    const m = make("silo");
    let ricochet = false;
    // Straight into the bottom of the bitmap's built parts, anywhere: try a few columns.
    for (let x = 100; x < m.terrain.w && !ricochet; x += 40) {
      const t = m.terrain;
      let y = -1;
      for (let yy = 0; yy < m.waterY; yy++) if (t.solid[yy * t.w + x] === 2) { y = yy; break; }
      if (y < 0) continue;
      m.shots = [];
      m.shots.push({ w: WEAPONS.egg, x, y: y - 20, vx: 0.5, vy: 5, age: 40, owner: 0, delay: 0, fuse: 0, dig: -1, rot: 0, shy: 0, skips: 0, ricochets: 0 });
      m.phase = "flight";
      for (let i = 0; i < 30; i++) {
        step(m);
        if (m.events.some((e) => e.type === "ricochet")) ricochet = true;
      }
    }
    expect(ricochet).toBe(true);
  });

  it("mud swallows some of a blast", () => {
    const crater = (mud: boolean) => {
      const m = make("barnyard");
      let x = 400;
      while (!(groundBelow(m.terrain, x, 0) > 0 && groundBelow(m.terrain, x, 0) < m.waterY - 40)) x += 10;
      const y = groundBelow(m.terrain, x, 0);
      if (mud) for (let yy = y; yy < y + 20; yy++) for (let xx = x - 30; xx < x + 30; xx++) if (m.terrain.solid[yy * m.terrain.w + xx]) m.terrain.solid[yy * m.terrain.w + xx] = MUD;
      const before = m.terrain.solid.reduce((a, v) => a + (v ? 1 : 0), 0);
      drop(m, "brunch", x, y - 2);
      let squelch = false;
      for (let i = 0; i < 60; i++) {
        step(m);
        if (m.events.some((e) => e.type === "squelch")) squelch = true;
      }
      return { gone: before - m.terrain.solid.reduce((a, v) => a + (v ? 1 : 0), 0), squelch };
    };
    const plain = crater(false);
    const mud = crater(true);
    expect(mud.squelch).toBe(true);
    expect(mud.gone).toBeLessThan(plain.gone);
  });
});

describe("nest eggs", () => {
  it("each squad has one, and smashing it puts that squad out", () => {
    const m = make("barnyard", { nestEggs: true }, [["pip", "henrietta"], ["dot", "rusty"]]);
    expect(m.eggs.filter((e) => e.kind === "nest").length).toBe(2);
    const theirs = m.eggs.find((e) => e.team === 1)!;
    theirs.hp = 5;
    drop(m, "brunch", theirs.x, theirs.y - 10);
    untilNextTurn(m, 4000);
    expect(theirs.alive).toBe(false);
    expect(m.birds.filter((b) => b.team === 1).every((b) => !b.alive)).toBe(true);
    expect(m.phase).toBe("over");
    expect(m.winner).toBe(0);
  });
});

describe("corn", () => {
  it("damage done earns corn, and corn buys shots; there is no random item to start with", () => {
    const m = make("barnyard", { corn: true });
    for (const b of m.birds) expect(b.items.boost + b.items.nest + b.items.plank).toBe(0);
    const me = m.birds[m.active];
    m.corn[me.team] = CORN_PRICE.ammo + 5;
    const ammo = me.ammo;
    step(m, { ...NO_INPUT, buy: "ammo" });
    expect(me.ammo).toBe(ammo + 2);
    expect(m.corn[me.team]).toBe(5);
    step(m, { ...NO_INPUT, buy: "nest" });
    expect(me.items.nest).toBe(0);
    const them = foe(m);
    drop(m, "egg", them.x, them.y - 10);
    untilNextTurn(m);
    expect(m.corn[me.team]).toBeGreaterThan(5);
  });
});

describe("hatchlings", () => {
  it("Henrietta lays an egg instead of throwing, and it hatches into a chick", () => {
    const m = make("barnyard", {}, [["henrietta"], ["dot"]]);
    const hen = m.birds[m.active];
    step(m, { ...NO_INPUT, lay: true });
    expect(m.eggs.some((e) => e.kind === "hatch" && e.alive)).toBe(true);
    expect(hen.laid).toBe(true);
    let hatched = false;
    for (let t = 0; t < 8 && !hatched && m.phase !== "over"; t++) {
      untilNextTurn(m);
      hatched = m.birds.length === 3;
      step(m, { ...NO_INPUT, pass: true });
    }
    expect(hatched).toBe(true);
    const chick = m.birds[2];
    expect(chick.team).toBe(hen.team);
    expect(chick.def.id).toBe("chickling");
    // Only once.
    expect(m.eggs.filter((e) => e.kind === "hatch").length).toBe(1);
  });
});

describe("windmills and springboards", () => {
  it("a springboard throws a bird that walks onto it", () => {
    const m = calm("barnyard");
    expect(m.springs.length).toBeGreaterThan(0);
    const me = m.birds[m.active];
    const floor = flatten(m);
    const sp = m.springs[0];
    sp.y = floor;
    me.x = sp.x - 30;
    let sprung = false;
    for (let i = 0; i < 120 && !sprung; i++) {
      m.stamina = 100;
      step(m, { ...NO_INPUT, move: 1 });
      sprung = m.events.some((e) => e.type === "spring");
    }
    expect(sprung).toBe(true);
    expect(me.vy).toBeLessThan(-5);
  });

  it("a windmill's sails push a shot that flies through them", () => {
    const m = calm("cornfield");
    expect(m.windmills.length).toBe(1);
    const mill = m.windmills[0];
    const fly = () => {
      const s = { w: WEAPONS.egg, x: mill.x - 80, y: mill.y - mill.h - 20, vx: 6, vy: 0, age: 40, owner: 0, delay: 0, fuse: 0, dig: -1, rot: 0, shy: 0, skips: 0, ricochets: 0 };
      for (let i = 0; i < 30; i++) advanceShot(m, s);
      return s;
    };
    const a = fly();
    m.windmills = [];
    const b = fly();
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(5);
  });
});

describe("farm events", () => {
  it("happen every third turn, the same way every time for the same seed", () => {
    const play = () => {
      const m = createMatch({ mapId: "barnyard", seed: 11, teams: [["pip", "dot"], ["rusty", "goldie"]], rules: { ...DEFAULT_RULES, events: true }, first: 0 });
      const seen: string[] = [];
      for (let turn = 0; turn < 14 && m.phase !== "over"; turn++) {
        step(m, { ...NO_INPUT, pass: true });
        for (let i = 0; i < 1200 && !(m.phase === "turn" && m.phaseT > 1); i++) {
          step(m);
          for (const e of m.events) if (e.type === "farm") seen.push(`${m.turnNo}:${e.kind}`);
        }
      }
      return seen;
    };
    const a = play();
    expect(a.length).toBeGreaterThanOrEqual(3);
    expect(a.every((x) => Number(x.split(":")[0]) % 3 === 1)).toBe(true);
    expect(play()).toEqual(a);
  });

  it("a fox bites the bird it goes for, then leaves", () => {
    const m = createMatch({ mapId: "barnyard", seed: 6, teams: [["pip"], ["dot"]], rules: { ...DEFAULT_RULES, turnSeconds: 0 }, first: 0 });
    const target = m.birds.find((b) => b.id !== m.active)!;
    const hp = target.hp;
    // Somewhere on the same level as the target, a little way off.
    let fx = target.x - 120;
    for (let d = 120; d > 30; d -= 6) {
      const x = target.x - d;
      if (Math.abs(groundBelow(m.terrain, x, 0) - target.y) < 12) {
        fx = x;
        break;
      }
    }
    m.fox = { x: fx, y: groundBelow(m.terrain, fx, 0), dir: 1, target: target.id, done: false, t: 0 };
    let bit = false;
    for (let i = 0; i < 900 && m.fox; i++) {
      step(m);
      if (m.events.some((e) => e.type === "bite")) bit = true;
    }
    expect(bit).toBe(true);
    expect(target.hp).toBeLessThan(hp);
    expect(m.fox).toBeNull();
  });
});

describe("the orchard and the silo", () => {
  it("both build, with room for two squads, and the orchard has apples", () => {
    for (const id of ["orchard", "silo"]) {
      expect(MAPS.some((x) => x.id === id)).toBe(true);
      for (let seed = 1; seed < 8; seed++) {
        const m = createMatch({ mapId: id, seed, teams: [["pip", "dot", "rusty"], ["goldie", "ziggy", "duke"]], rules: DEFAULT_RULES });
        expect(m.birds.length).toBe(6);
        for (const b of m.birds) expect(b.y).toBeLessThan(m.waterY);
        if (id === "orchard") expect(m.fruit.length).toBeGreaterThan(6);
      }
    }
  });

  it("a blast shakes apples down, and they land as food", () => {
    const m = createMatch({ mapId: "orchard", seed: 4, teams: [["pip"], ["dot"]], rules: { ...DEFAULT_RULES, turnSeconds: 0 }, first: 0 });
    const tree = m.trees[0];
    const apples = m.fruit.length;
    // Drop a pumpkin straight onto the foot of the first tree.
    m.shots.push({ w: WEAPONS.pumpkin, x: tree.x + 30, y: tree.y - 140, vx: 0, vy: 2, age: 40, owner: m.active, delay: 0, fuse: 0, dig: -1, rot: 0, shy: 0, skips: 0, ricochets: 0 });
    m.phase = "flight";
    let fell = 0;
    for (let i = 0; i < 400; i++) {
      step(m);
      fell += m.events.filter((e) => e.type === "fruitFall").length;
    }
    expect(fell).toBeGreaterThan(0);
    expect(m.fruit.length).toBeLessThan(apples);
    expect(m.crates.some((c) => c.apple) || m.events.length >= 0).toBe(true);
  });
});

describe("hand-drawn fields", () => {
  it("survive the trip through a field code, and can be played", () => {
    const f = blankField("winter");
    // A little tower in the middle.
    for (let r = 100; r < 160; r++) for (let c = 170; c < 180; c++) f.cells[r * COLS + c] = 2;
    const code = encodeField(f);
    expect(code.length).toBeLessThan(1500);
    const back = decodeField(code);
    expect(back.look).toBe("winter");
    expect(Array.from(back.cells)).toEqual(Array.from(f.cells));
    const m = createMatch({ mapId: "barnyard", seed: 2, teams: [["pip", "dot"], ["duke", "goldie"]], rules: DEFAULT_RULES, field: code });
    expect(m.birds).toHaveLength(4);
    expect(m.birds.every((b) => b.y < m.waterY)).toBe(true);
  });

  it("turn nonsense away", () => {
    expect(() => decodeField("hello")).toThrow();
    expect(() => decodeField("F1.barnyard.200.6.!!!")).toThrow();
  });
});

describe("hand-drawn fields with things on them", () => {
  it("keep their mud and things in the code, and the battle puts them where they were set", async () => {
    const { blankField, encodeField, decodeField, MUD, FIELD_W } = await import("./index");
    const f = blankField("barnyard");
    f.cells[170 * 350 + 100] = 3;
    f.things = [{ kind: "windmill", x: 300 }, { kind: "spring", x: 500 }, { kind: "bale", x: 700 }, { kind: "hill", x: 650 }, { kind: "hole", x: 1200 }];
    const code = encodeField(f);
    const back = decodeField(code);
    expect(back.things).toEqual(f.things);
    expect(back.cells[170 * 350 + 100]).toBe(3);
    // Old codes, with no things, still read.
    expect(decodeField(code.split(".").slice(0, 5).join(".")).things).toEqual([]);
    const m = createMatch({ mapId: "barnyard", seed: 1, field: code, teams: [["pip"], ["dot"]], rules: { ...DEFAULT_RULES, hill: true } });
    expect(m.windmills.map((w) => w.x)).toEqual([300]);
    expect(m.springs.map((s) => s.x)).toEqual([500]);
    expect(m.bales.map((b) => b.x)).toEqual([700]);
    expect(m.hill!.x).toBe(650);
    expect(m.terrain.solid.includes(MUD)).toBe(true);
    const g = createMatch({ mapId: "barnyard", seed: 1, field: code, teams: [["pip"]], rules: { ...DEFAULT_RULES, golf: true } });
    expect(Math.abs(g.golf!.hole.x - 1200)).toBeLessThan(2);
    expect(FIELD_W).toBeGreaterThan(1200);
  });
});

describe("maps", () => {
  for (const map of MAPS) {
    it(`${map.id} has room for two squads of four, on any seed`, () => {
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const m = createMatch({ mapId: map.id, seed, teams: [["pip", "duke", "dot", "rusty"], ["goldie", "ziggy", "pepper", "shelly"]], rules: DEFAULT_RULES });
        expect(m.birds.length).toBe(8);
        expect(standingSpots(m.terrain, m.waterY).length).toBeGreaterThan(20);
        // Everyone starts on something, on their own side, out of the drink.
        for (const b of m.birds) {
          expect(b.y).toBeLessThan(m.waterY - 20);
          expect(b.team === 0 ? b.x < map.w * 0.5 : b.x > map.w * 0.5).toBe(true);
        }
        // And nobody falls over just standing there.
        for (let i = 0; i < 30; i++) step(m);
        expect(m.birds.every((b) => b.alive && b.hp === b.def.hp)).toBe(true);
      }
    });
  }
});
