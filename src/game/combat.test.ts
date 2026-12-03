import { describe, expect, it } from "vitest";
import { advanceShot, createMatch, DEFAULT_RULES, groundBelow, NO_INPUT, step, trialShot, WEAPONS, type Match, type Rules } from "./index";
import { COMBO_BONUS, hurt, superOf } from "./core";
import { explode } from "./shots";
import { fillRect } from "./terrain";
import { calm, drop, flatten, foe, make, run, untilNextTurn } from "./testkit";

// How birds hurt each other: shots, blasts, fury, close range, and the extras that change a throw.

describe("fury", () => {
  it("fills from damage, and a full meter makes the next signature shot a super one", () => {
    const m = make("barnyard");
    const me = m.birds[m.active];
    const them = foe(m);
    drop(m, "egg", them.x, them.y - 10);
    untilNextTurn(m);
    expect(me.fury).toBeGreaterThan(0);
    expect(them.fury).toBeGreaterThan(me.fury);
    const s = superOf(WEAPONS.brunch);
    expect(s.damage).toBeGreaterThan(WEAPONS.brunch.damage);
    expect(s.count).toBe((WEAPONS.brunch.count ?? 0) + 1);
  });

  it("is off in challenges' rules", () => {
    const m = make("barnyard", { fury: false });
    const them = foe(m);
    drop(m, "egg", them.x, them.y - 10);
    untilNextTurn(m);
    expect(them.fury).toBe(0);
  });
});

describe("brace", () => {
  it("ends the turn, halves the damage and stops the shove", () => {
    const hit = (brace: boolean) => {
      const m = make("barnyard");
      const me = m.birds[m.active];
      if (brace) {
        step(m, { ...NO_INPUT, brace: true });
        expect(m.phase).not.toBe("turn");
        untilNextTurn(m);
      } else {
        step(m, { ...NO_INPUT, pass: true });
        untilNextTurn(m);
      }
      const x0 = me.x;
      const hp = me.hp;
      drop(m, "egg", me.x + 6, me.y - 10);
      untilNextTurn(m);
      return { lost: hp - me.hp, moved: Math.abs(me.x - x0) };
    };
    const plain = hit(false);
    const braced = hit(true);
    expect(braced.lost).toBeLessThan(plain.lost);
    expect(braced.lost).toBeGreaterThan(0);
    expect(braced.moved).toBeLessThan(1);
  });
});

describe("bowling", () => {
  it("a bird thrown into another knocks it over too", () => {
    const m = make("barnyard", {}, [["pip", "henrietta"], ["dot", "rusty"]]);
    const [a, b] = [m.birds[1], m.birds[3]];
    // Flat ground; a beside b, flying fast at it.
    const floor = m.waterY - 60;
    fillRect(m.terrain, 0, 0, m.terrain.w, floor, 0);
    fillRect(m.terrain, 0, floor, m.terrain.w, m.waterY, 1);
    for (const o of m.birds) {
      o.x = 1100;
      o.y = floor;
    }
    b.x = 600;
    b.y = floor;
    a.x = 575;
    a.y = floor - 10;
    a.vx = 6;
    a.vy = -1;
    a.grounded = false;
    a.hurt = 10;
    a.lastHit = 0;
    m.phase = "settle";
    let bowled = false;
    for (let i = 0; i < 40; i++) {
      step(m);
      if (m.events.some((e) => e.type === "bowl")) bowled = true;
    }
    expect(bowled).toBe(true);
    expect(b.hp).toBeLessThan(b.maxHp);
  });
});

describe("fuse", () => {
  it("sets how long a bouncing shot waits", () => {
    const m = make("barnyard", {}, [["dot"], ["pip"]]);
    const w = m.birds[m.active].def.signature;
    step(m, { ...NO_INPUT, weapon: 1, fuse: 5 });
    expect(m.fuse).toBe(5);
    for (let i = 0; i < 30; i++) step(m, { ...NO_INPUT, fire: true });
    step(m);
    if (WEAPONS[w].bounce) expect(m.shots[0].fuse).toBe(300);
  });
});

describe("spreading fire", () => {
  it("runs downwind over grass, and not in the rain", () => {
    const burn = (rules: Partial<Rules>) => {
      const m = make("cornfield", { fixedWind: 0.8, ...rules });
      const x = 500;
      const y = groundBelow(m.terrain, x, 0);
      m.fires.push({ x, y, turns: 4, owner: 0 });
      let spread = 0;
      for (let t = 0; t < 3; t++) {
        step(m, { ...NO_INPUT, pass: true });
        spread += untilNextTurn(m).filter((e) => e.type === "spread").length;
      }
      return spread;
    };
    expect(burn({})).toBeGreaterThan(0);
    expect(burn({ weather: "rain" })).toBe(0);
  });
});

const duel = (a = 300, b = 336): Match =>
  createMatch({ mapId: "training", seed: 1, teams: [["henrietta"], ["scarecrow"]], at: [[a], [b]], rules: { ...DEFAULT_RULES, turnSeconds: 0, crateEvery: 0 }, items: [{}, {}], first: 0 });

describe("close range", () => {
  it("a peck shoves the bird in front, hurts it, and is the turn's attack", () => {
    const m = duel();
    const dummy = m.birds[1];
    const x0 = dummy.x;
    step(m, { ...NO_INPUT, melee: "peck" });
    expect(m.fired).toBe(true);
    run(m, 200);
    expect(dummy.x - x0).toBeGreaterThan(15);
    expect(dummy.hp).toBe(dummy.maxHp - 10);
  });

  it("a peck at nobody does nothing", () => {
    const m = duel(300, 700);
    step(m, { ...NO_INPUT, melee: "peck" });
    expect(m.fired).toBe(false);
  });

  it("a kick digs sideways and costs legs, not the turn", () => {
    const m = duel(300, 900);
    const hen = m.birds[0];
    const legs = m.stamina;
    step(m, { ...NO_INPUT, melee: "kick" });
    expect(m.stamina).toBe(legs - 30);
    expect(m.fired).toBe(false);
    expect(m.terrain.solid[Math.round(hen.y + 1) * m.terrain.w + Math.round(hen.x + 24)]).toBe(0);
  });
});

describe("near misses", () => {
  it("shove the bird and fill a little of the thrower's fury, without hurting", () => {
    const m = make("barnyard", { crateEvery: 0 });
    const [me, foe] = m.birds;
    const w = WEAPONS.egg;
    const reach = w.blast * 1.3;
    // Just outside the blast's reach, on the far side of the foe from us.
    const cy = foe.y - 20;
    const x = foe.x - (foe.def.radius + reach * 1.2);
    const hp = foe.hp;
    const fury = me.fury;
    m.events = [];
    explode(m, x, cy, w, me.id);
    expect(foe.hp).toBe(hp);
    expect(foe.vx).toBeGreaterThan(0);
    expect(me.fury).toBeGreaterThan(fury);
    expect(m.events.some((e) => e.type === "close" && e.bird === foe.id)).toBe(true);
  });

  it("are not counted for our own birds, or well wide of anyone", () => {
    const m = make("barnyard", { crateEvery: 0 }, [["pip", "dot"], ["rusty"]]);
    const [me, mate] = m.birds.filter((b) => b.team === 0);
    m.events = [];
    explode(m, mate.x - (mate.def.radius + WEAPONS.egg.blast * 1.3 * 1.2), mate.y - 20, WEAPONS.egg, me.id);
    explode(m, 5, 5, WEAPONS.egg, me.id);
    expect(m.events.some((e) => e.type === "close")).toBe(false);
  });
});

describe("combos", () => {
  const setup = () => {
    const m = make("barnyard", { crateEvery: 0 }, [["pip", "dot"], ["rusty"]]);
    const [a, b] = m.birds.filter((x) => x.team === 0);
    const foe = m.birds.find((x) => x.team === 1)!;
    return { m, a, b, foe };
  };

  it("add a quarter to a teammate's follow-up within the round", () => {
    const { m, a, b, foe } = setup();
    m.turnNo = 5;
    hurt(m, foe, 20, a.id);
    const hp = foe.hp;
    m.turnNo = 7;
    m.events = [];
    hurt(m, foe, 20, b.id);
    expect(hp - foe.hp).toBe(20 + Math.round(20 * COMBO_BONUS));
    expect(m.events.filter((e) => e.type === "combo")).toHaveLength(1);
  });

  it("need a different bird, a later turn, and no more than a round between", () => {
    for (const [by, gap] of [["a", 2], ["b", 0], ["b", 3]] as const) {
      const { m, a, b, foe } = setup();
      m.turnNo = 5;
      hurt(m, foe, 20, a.id);
      const hp = foe.hp;
      m.turnNo = 5 + gap;
      hurt(m, foe, 20, (by === "a" ? a : b).id);
      expect(hp - foe.hp, `${by} after ${gap}`).toBe(20);
    }
  });
});

describe("twine", () => {
  it("hooks the ground above, swings, and lets go with jump", () => {
    const m = calm("barnyard", {}, [["pip"], ["dot"]]);
    const me = m.birds[m.active];
    const floor = flatten(m);
    // A roof to hook into.
    fillRect(m.terrain, me.x - 40, floor - 160, me.x + 220, floor - 140, 2);
    me.items.twine = 1;
    me.aim = 1.1;
    me.facing = 1;
    step(m, { ...NO_INPUT, use: "twine" });
    expect(me.rope).not.toBeNull();
    expect(me.items.twine).toBe(0);
    const x0 = me.x;
    for (let i = 0; i < 60; i++) step(m, { ...NO_INPUT, move: 1 });
    expect(Math.abs(me.x - x0)).toBeGreaterThan(5);
    step(m, { ...NO_INPUT, jump: true });
    expect(me.rope).toBeNull();
  });

  it("misses with nothing in reach, and keeps the twine", () => {
    const m = calm("barnyard");
    const me = m.birds[m.active];
    flatten(m);
    me.items.twine = 1;
    me.aim = Math.PI / 2;
    step(m, { ...NO_INPUT, use: "twine" });
    expect(me.rope).toBeNull();
    expect(me.items.twine).toBe(1);
  });
});

describe("spin", () => {
  it("topspin brings a lob down shorter than backspin", () => {
    const m = calm("barnyard");
    const me = m.birds[m.active];
    flatten(m);
    const reach = (spin: number) => {
      me.aim = 0.8;
      me.facing = 1;
      const s = trialShot(me, 0, 0.7, spin);
      for (let i = 0; i < 900; i++) if (advanceShot(m, s)) break;
      return s.x;
    };
    expect(reach(1)).toBeLessThan(reach(0));
    expect(reach(-1)).toBeGreaterThan(reach(0));
  });
});

describe("dizzy and soaked", () => {
  it("a big hit leaves a bird unable to walk on its next turn", () => {
    const m = calm("barnyard");
    const them = m.birds.find((b) => b.team === 1)!;
    m.shots.push({ w: WEAPONS.pumpkin, x: them.x, y: them.y - 50, vx: 0, vy: 3, age: 40, owner: m.active, delay: 0, fuse: 0, dig: -1, rot: 0, shy: 0, skips: 0, ricochets: 0 });
    m.phase = "flight";
    m.fired = true;
    untilNextTurn(m);
    if (!them.alive) return;
    expect(m.active).toBe(them.id);
    expect(m.stamina).toBe(0);
  });

  it("a soaked bird does not burn", () => {
    const m = calm("barnyard");
    const them = m.birds.find((b) => b.team === 1)!;
    them.soaked = 2;
    m.fires.push({ x: them.x, y: them.y, turns: 3, owner: 0 });
    const hp = them.hp;
    step(m, { ...NO_INPUT, pass: true });
    untilNextTurn(m);
    expect(them.hp).toBe(hp);
  });
});

describe("crop duster", () => {
  it("calls a plane that drops six bombs along the line", () => {
    const m = calm("barnyard");
    const me = m.birds[m.active];
    me.duster = 1;
    step(m, { ...NO_INPUT, weapon: 2 });
    expect(m.weapon).toBe(2);
    for (let i = 0; i < 40; i++) step(m, { ...NO_INPUT, fire: true });
    step(m);
    expect(m.plane).not.toBeNull();
    expect(me.duster).toBe(0);
    const seen = untilNextTurn(m, 4000);
    expect(seen.filter((e) => e.type === "bombs").length).toBe(6);
    expect(m.plane).toBeNull();
  });
});

describe("the skipping stone", () => {
  it("skips off the water when thrown low and fast, and an egg does not", () => {
    const m = createMatch({ mapId: "pond", seed: 2, teams: [["puddles"], ["pip"]], rules: { ...DEFAULT_RULES, fixedWind: 0 }, first: 0 });
    // Nothing but water.
    m.terrain.solid.fill(0);
    const x0 = 100;
    const fly = (w: typeof WEAPONS.skim) => {
      const s = { w, x: x0, y: m.waterY - 12, vx: 9, vy: 1.5, age: 40, owner: 0, delay: 0, fuse: 0, dig: -1, rot: 0, shy: 0, skips: 0, ricochets: 0 };
      let skips = 0;
      for (let i = 0; i < 600; i++) {
        const hit = advanceShot(m, s, (_, y) => y === m.waterY && skips++);
        if (hit) return { skips, at: hit.at };
      }
      return { skips, at: "flying" };
    };
    expect(fly(WEAPONS.skim).skips).toBeGreaterThan(0);
    expect(fly(WEAPONS.egg)).toMatchObject({ skips: 0, at: "splash" });
  });
});
