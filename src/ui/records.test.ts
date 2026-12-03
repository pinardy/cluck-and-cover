import { describe, expect, it } from "vitest";
import { emptyRecords, fieldCode, newSeed, readFieldCode, record, type BattleReport } from "./records";

const report = (over: Partial<BattleReport> = {}): BattleReport => ({
  mode: "cpu", skill: "medium", mapId: "barnyard", winner: 0, people: [0],
  birds: [{ id: "pip", team: 0, fit: true, dealt: 120, outs: 2, best: 104 }, { id: "duke", team: 1, fit: false, dealt: 30, outs: 0, best: 30 }],
  feats: { hatTrick: false, splash: true, domino: false }, items: ["nest"],
  ...over,
});

describe("records", () => {
  it("counts a win, and earns what it should, once", () => {
    const { next, earned } = record(emptyRecords(), report());
    expect(next.wins).toBe(1);
    expect(next.birds.pip.won).toBe(1);
    expect(next.birds.duke).toBeUndefined();
    expect(earned.map((a) => a.id).sort()).toEqual(["century", "clean-sweep", "first-win", "splashdown"]);
    expect(record(next, report()).earned).toHaveLength(0);
  });

  it("does not count a loss as a win", () => {
    const { next, earned } = record(emptyRecords(), report({ winner: 1, feats: { hatTrick: false, splash: false, domino: false } }));
    expect(next.wins).toBe(0);
    expect(earned.map((a) => a.id)).toEqual(["century"]);
  });
});

describe("field codes", () => {
  it("go there and back", () => {
    for (let i = 0; i < 50; i++) {
      const seed = newSeed();
      const code = fieldCode("winter", seed);
      expect(code).toMatch(/^SNOW-[0-9A-Z]{5}$/);
      expect(readFieldCode(code)).toEqual({ mapId: "winter", seed });
      expect(readFieldCode(code.toLowerCase())).toEqual({ mapId: "winter", seed });
    }
  });

  it("refuse nonsense", () => {
    expect(readFieldCode("hello")).toBeNull();
    expect(readFieldCode("XXXX-12345")).toBeNull();
  });
});
