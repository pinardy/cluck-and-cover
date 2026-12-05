import { describe, expect, it } from "vitest";
import { CHALLENGES } from "./challenges";
import { Player } from "./replay";
import { showMe } from "./showme";
import { createMatch } from "./state";
import { step } from "./step";

describe("show me", () => {
  for (const c of CHALLENGES) {
    it(`"${c.name}": the way through, played back, wins in ${c.throws} throw${c.throws > 1 ? "s" : ""} or fewer`, () => {
      expect(c.way, "every challenge has a way through to show").toBeDefined();
      expect(c.way!.length).toBeLessThanOrEqual(c.throws);
      const data = showMe(c)!;
      const m = createMatch(data.setup);
      const tape = new Player(data.runs);
      // A volley fires several shots in one throw: count the turns the player threw in.
      const threwIn = new Set<number>();
      while (!tape.done) {
        step(m, tape.next());
        if (m.events.some((e) => e.type === "fire" && m.birds[e.bird]?.team === 0)) threwIn.add(m.turnNo);
      }
      expect(m.phase).toBe("over");
      expect(m.birds.filter((b) => b.team === 1).every((b) => !b.alive)).toBe(true);
      expect(m.birds.filter((b) => b.team === 0).every((b) => b.alive)).toBe(true);
      expect(threwIn.size).toBe(c.way!.length);
    });
  }
});
