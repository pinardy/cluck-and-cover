import { describe, expect, it } from "vitest";
import { WEAPONS, createMatch } from "../game";
import { explode } from "../game/shots";
import { ADVANCED, Tutor, advancedSetup } from "./tutorial";

/** A tutor set to one of the advanced lessons, on the lessons' own battle. */
function at(id: string) {
  const m = createMatch(advancedSetup());
  const t = new Tutor(m, ADVANCED);
  const inner = t as unknown as { index: number; begin(m: unknown): void };
  inner.index = ADVANCED.findIndex((l) => l.id === id);
  inner.begin(m);
  return { m, t };
}
/** Ticks the tutor on until it has moved to the next lesson (or gives up). */
const onward = (t: Tutor, m: ReturnType<typeof createMatch>) => {
  const was = t.lesson.id;
  for (let i = 0; i < 60 && t.lesson.id === was; i++) t.update(m, []);
  return t.lesson.id;
};

describe("the new advanced lessons", () => {
  it("near misses: a close one passes", () => {
    const { m, t } = at("near");
    t.update(m, [{ type: "close", bird: 1, by: 0 }]);
    expect(onward(t, m)).toBe("sling");
  });

  it("looking closer passes once a bird's card has been opened", () => {
    const { m, t } = at("inspect");
    t.update(m, []);
    expect(t.coaching.passed).toBe(false);
    t.notice("inspect");
    t.update(m, []);
    expect(onward(t, m)).toBe("fog");
  });

  it("fog comes in for its lesson, passes when a blast shows the scarecrow up, and clears after", () => {
    const { m, t } = at("fog");
    expect(m.rules.weather).toBe("fog");
    const dummy = m.birds[1];
    explode(m, dummy.x, dummy.y - 10, WEAPONS.egg, 0);
    m.phase = "flight";
    t.update(m, []);
    expect(t.coaching.passed).toBe(true);
    expect(onward(t, m)).toBe("shovel");
    expect(m.rules.weather).not.toBe("fog");
  });

  it("the shovel and scarecrow lessons stock the item and pass when it is used", () => {
    for (const [id, next] of [["shovel", "decoy"], ["decoy", "honey"]] as const) {
      const { m, t } = at(id);
      m.birds[0].items[id] = 0;
      t.update(m, []);
      expect(m.birds[0].items[id]).toBe(1);
      const e = id === "shovel" ? { type: "shovel" as const, bird: 0, x: 0, y: 0 } : { type: "decoy" as const, x: 0, y: 0, team: 0 };
      t.update(m, [e]);
      expect(onward(t, m)).toBe(next);
    }
  });

  it("honey and frost are lent to Henrietta, pass on a splat, and her own shot comes back after", () => {
    const { m, t } = at("honey");
    const me = m.birds[0];
    const dummy = m.birds[1];
    expect(me.def.signature).toBe("honey");
    explode(m, dummy.x, dummy.y - 10, WEAPONS.honey, me.id);
    t.update(m, m.events.splice(0));
    expect(onward(t, m)).toBe("frost");
    expect(me.def.signature).toBe("frost");
    explode(m, dummy.x, dummy.y - 10, WEAPONS.frost, me.id);
    t.update(m, m.events.splice(0));
    expect(onward(t, m)).toBe("swap");
    expect(me.def.signature).toBe("swap");
    t.update(m, [{ type: "swap", a: me.id, b: dummy.id, x: dummy.x, y: dummy.y }]);
    expect(onward(t, m)).toBe("graduate");
    expect(me.def.signature).toBe("brunch");
  });
});
