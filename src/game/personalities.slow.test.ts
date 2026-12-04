import { describe, expect, it } from "vitest";
import { Cpu, DEFAULT_RULES, PERSONALITIES, createMatch, step } from "./index";

// Slow: whole CPU battles, kept in files of their own so the test run can spread them out.
// `npm run test:quick` leaves every *.slow.test.ts out.

describe("CPU personalities", () => {
  for (const p of PERSONALITIES) {
    it(`${p} plays a battle to the end`, () => {
      const m = createMatch({ mapId: "haystacks", seed: 5, teams: [["pip", "rusty"], ["goldie", "dot"]], rules: { ...DEFAULT_RULES }, first: 0 });
      const cpus = [new Cpu("hard", 1, p), new Cpu("medium", 2, "steady")];
      for (let i = 0; i < 60 * 60 * 25 && m.phase !== "over"; i++) step(m, cpus[m.birds[m.active].team].input(m));
      expect(m.phase, p).toBe("over");
    }, 60_000);
  }
});
