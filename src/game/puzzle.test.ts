import { describe, expect, it } from "vitest";
import { NO_INPUT, baseId, blankField, chickenById, createMatch, decodePuzzle, encodeField, encodePuzzle, puzzleChallenge, puzzleSetup, step } from "./index";

describe("puzzles", () => {
  it("survive the trip through a code, and set up a battle like a challenge", () => {
    const field = encodeField(blankField("orchard"));
    const p = { name: "Lob it", brief: "Over the hill.", field, bird: "tom", ammo: 2, throws: 3, wind: -0.4, at: 300, dummies: [900, 1100], dummyHp: 60, drums: [700] };
    const code = encodePuzzle(p);
    expect(code.startsWith("P1.")).toBe(true);
    expect(decodePuzzle(code)).toEqual(p);
    const c = puzzleChallenge(p, code);
    const m = createMatch(puzzleSetup(c, p));
    expect(m.birds.filter((b) => b.team === 1).map((b) => b.x)).toEqual([900, 1100]);
    expect(m.birds[0].def.id).toBe("tom");
    expect(m.birds[0].ammo).toBe(2);
    expect(m.drums.length).toBe(1);
    expect(m.wind).toBeCloseTo(-0.4);
    step(m, NO_INPUT);
  });

  it("refuses things that are not puzzle codes", () => {
    expect(() => decodePuzzle("hello")).toThrow();
    expect(() => decodePuzzle("P1.notbase64!!")).toThrow();
  });
});

describe("hats", () => {
  it("go on with ^ and come off for the records", () => {
    const def = chickenById("pip*^straw");
    expect(def.look.hat).toBe("straw");
    expect(def.colors.body).toBe(chickenById("pip*").colors.body);
    expect(baseId("pip*^straw")).toBe("pip");
    expect(baseId("tom^top")).toBe("tom");
  });
});
