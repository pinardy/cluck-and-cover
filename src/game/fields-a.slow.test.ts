import { describe, expect, it } from "vitest";
import { MAPS } from "./index";
import { playOut } from "./testkit";

// Slow: whole CPU battles, kept in files of their own so the test run can spread them out.
// `npm run test:quick` leaves every *.slow.test.ts out.

describe("battles on the first half of the fields", () => {
  for (const map of MAPS.slice(0, 6)) {
    it(`a CPU battle on ${map.id} reaches a result`, () => {
      const m = playOut(map.id, 11);
      expect(m.phase).toBe("over");
      expect(m.winner).not.toBeNull();
    }, 30_000);
  }
});
