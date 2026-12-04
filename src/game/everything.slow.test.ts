import { describe, expect, it } from "vitest";
import { Cpu, DEFAULT_RULES, createMatch, step } from "./index";

// Slow: whole CPU battles, kept in files of their own so the test run can spread them out.
// `npm run test:quick` leaves every *.slow.test.ts out.

describe("everything at once", () => {
  it("CPU battles with every new rule on still finish, on every field with something new", () => {
    for (const mapId of ["pond", "haystacks", "silo", "barnyard"]) {
      const m = createMatch({
        mapId, seed: 9, teams: [["henrietta", "puddles", "pip"], ["rusty", "goldie", "pepper"]],
        rules: { ...DEFAULT_RULES, swim: true, tides: true, nestEggs: true, corn: true, events: true }, first: 0,
      });
      const cpus = [new Cpu("hard", 3), new Cpu("medium", 4)];
      let i = 0;
      for (; i < 60 * 60 * 30 && m.phase !== "over"; i++) step(m, cpus[m.birds[m.active].team].input(m));
      expect(m.phase, mapId).toBe("over");
    }
  }, 120000);
});
