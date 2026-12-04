import { describe, expect, it } from "vitest";
import { createMatch } from "./index";
import { CHALLENGES, challengeSetup } from "./challenges";
import { solve } from "./solve";

// Slow: every challenge is searched for a way through, so none of them is a trick.
// `npm run test:quick` leaves every *.slow.test.ts out.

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
      if (c.onlyAlt) expect(solve(createMatch(challengeSetup({ ...c, perks: [] })), c.throws)).toBeNull();
    }, 60_000);
  }
});
