import { chickenById } from "./roster";
import { challengeSetup, type Challenge } from "./challenges";
import { ENGINE_VERSION, Recorder, type ReplayData } from "./replay";
import { createMatch, type Setup } from "./state";
import { walkFor } from "./solve";
import { step } from "./step";
import { NO_INPUT, type Input } from "./types";

// "Show me": a challenge's way through, played as the player would, with the same buttons, and
// kept as a replay to watch.

/** Ticks to let a turn play out before giving up on it. */
const PATIENCE = 60 * 40;

/** The challenge's way through, as a replay, or null if it has none. A puzzle passes its own setup, with its field. */
export function showMe(c: Challenge, setup: Setup = challengeSetup(c)): ReplayData | null {
  if (!c.way) return null;
  const m = createMatch(setup);
  const team = m.birds[m.active].team;
  const rec = new Recorder();
  const press = (i: Input) => {
    rec.add(i);
    step(m, i);
  };
  // What the dummies' side presses: nothing but pass (a straw bully or lobber goes its own way anyway).
  const others = () => press(m.phase === "turn" && m.birds[m.active].team !== team ? { ...NO_INPUT, pass: true } : NO_INPUT);
  for (const [facing, aim, hold, weapon, walk] of c.way) {
    for (let i = 0; i < PATIENCE && m.phase !== "over" && !(m.phase === "turn" && m.birds[m.active].team === team); i++) others();
    if (m.phase === "over") break;
    if (walk) walkFor(m, walk, press);
    press({ ...NO_INPUT, weapon, aimAt: { elevation: aim, facing } });
    for (let i = 0; i <= hold; i++) press({ ...NO_INPUT, fire: true });
    press(NO_INPUT);
  }
  for (let i = 0; i < PATIENCE && m.phase !== "over"; i++) others();
  const foe = chickenById(c.foe ?? "dummy");
  return { v: ENGINE_VERSION, setup, runs: rec.runs, who: ["The way through", foe.script ? foe.name : "Scarecrow"] };
}
