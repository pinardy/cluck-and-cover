import { describe, expect, it } from "vitest";
import { champion, decide, newTourney, nextMatch } from "./Tourney";

describe("tournament brackets", () => {
  for (const n of [3, 4, 5, 6, 7, 8]) {
    it(`${n} players: everyone plays until there is one champion`, () => {
      const players = Array.from({ length: n }, (_, i) => ({ name: `P${i}`, squad: ["pip"] }));
      let t = newTourney(players, "barnyard");
      let matches = 0;
      for (let next = nextMatch(t); next; next = nextMatch(t)) {
        expect(next.a).not.toBe(next.b);
        // The lower number always wins, so player 0 should take it.
        t = decide(t, next.round, next.match, Math.min(next.a, next.b));
        matches++;
        expect(matches).toBeLessThan(10);
      }
      expect(matches).toBe(n - 1);
      expect(champion(t)).toBe(0);
    });
  }
});
