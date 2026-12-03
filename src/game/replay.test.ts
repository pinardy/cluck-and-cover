import { describe, expect, it } from "vitest";
import { Cpu, createMatch, DEFAULT_RULES, step } from "./index";
import { Player, Recorder } from "./replay";

// Recordings and picking a battle back up.

describe("replays", () => {
  it("play a whole battle back exactly from its inputs", () => {
    const setup = { mapId: "cornfield", seed: 77, teams: [["pip", "duke", "pepper"], ["goldie", "ziggy", "shelly"]], rules: { ...DEFAULT_RULES, weather: "rain" as const } };
    const m = createMatch(setup);
    const cpus = [new Cpu("hard", 1), new Cpu("medium", 2)];
    const rec = new Recorder();
    for (let i = 0; i < 60 * 60 * 15 && m.phase !== "over"; i++) {
      const input = cpus[m.birds[m.active].team].input(m);
      rec.add(input);
      step(m, input);
    }
    expect(m.phase).toBe("over");
    // Much shorter than one entry a tick.
    expect(rec.runs.length).toBeLessThan(rec.ticks / 4);
    const again = createMatch(JSON.parse(JSON.stringify(setup)));
    const play = new Player(JSON.parse(JSON.stringify(rec.runs)));
    while (!play.done) step(again, play.next());
    expect(again.tick).toBe(m.tick);
    expect(again.winner).toBe(m.winner);
    expect(again.birds.map((b) => [Math.round(b.x * 100), Math.round(b.y * 100), b.hp])).toEqual(m.birds.map((b) => [Math.round(b.x * 100), Math.round(b.y * 100), b.hp]));
  }, 120_000);
});

describe("picking a battle back up", () => {
  it("playing the saved inputs through again lands on exactly the same battle", async () => {
    const { Recorder, ReplayPlayer } = await import("./index");
    const setup = { mapId: "cornfield", seed: 77, teams: [["pip", "rusty"], ["goldie", "dot"]], rules: { ...DEFAULT_RULES }, first: 0 };
    const a = createMatch(setup);
    const cpus = [new Cpu("hard", 1), new Cpu("hard", 2)];
    const rec = new Recorder();
    for (let i = 0; i < 4000 && a.phase !== "over"; i++) {
      const inp = cpus[a.birds[a.active].team].input(a);
      rec.add(inp);
      step(a, inp);
    }
    const b = createMatch(setup);
    const tape = new ReplayPlayer(JSON.parse(JSON.stringify(rec.runs)));
    while (!tape.done) step(b, tape.next());
    expect(b.tick).toBe(a.tick);
    expect(b.birds.map((x) => [Math.round(x.x), Math.round(x.y), x.hp])).toEqual(a.birds.map((x) => [Math.round(x.x), Math.round(x.y), x.hp]));
    expect(b.terrain.solid).toEqual(a.terrain.solid);
  }, 60000);
});
