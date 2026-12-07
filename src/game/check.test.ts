import { describe, expect, it } from "vitest";
import { blankField, checkPuzzle, createMatch, encodeField, encodePuzzle, puzzleChallenge, puzzleSetup, showMe, step } from "./index";
import { Player } from "./replay";

describe("checking a puzzle", () => {
  const field = encodeField(blankField("barnyard"));
  const puzzle = { name: "Easy does it", brief: "", field, bird: "henrietta", ammo: 0, throws: 3, wind: 0, at: 400, dummies: [700], dummyHp: 30, drums: [] };

  it("finds a way through in as few throws as it can, and Show me plays it to a win", () => {
    const code = encodePuzzle(puzzle);
    const { way, stopped } = checkPuzzle(puzzle, code, () => false);
    expect(stopped).toBe(false);
    expect(way).toHaveLength(1);
    const c = { ...puzzleChallenge(puzzle, code), way: way! };
    const data = showMe(c, puzzleSetup(c, puzzle))!;
    const m = createMatch(data.setup);
    const tape = new Player(data.runs);
    while (!tape.done) step(m, tape.next());
    expect(m.phase).toBe("over");
    expect(m.winner).toBe(0);
  });

  it("gives up when told to, and says so", () => {
    const hard = { ...puzzle, dummies: [700, 900, 1100], dummyHp: 200, throws: 2 };
    expect(checkPuzzle(hard, encodePuzzle(hard), () => true)).toEqual({ way: null, stopped: true });
  });
});
