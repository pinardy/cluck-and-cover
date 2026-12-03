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
    expect(onward(t, m)).toBe("graduate");
    expect(m.rules.weather).not.toBe("fog");
  });
});
