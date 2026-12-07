import { puzzleChallenge, puzzleSetup, type Puzzle } from "./puzzle";
import { solve } from "./solve";
import { createMatch } from "./state";
import type { Way } from "./challenges";

// "Check it": looks for a way through a puzzle made in the field editor, as the tests do for the
// challenges, but against the clock. Run on a background thread; see ui/check.worker.ts.

export interface Check {
  /** The way through found, in as few throws as the search could manage, or null. */
  way: Way | null;
  /** Whether the search ran out of time before it could say. */
  stopped: boolean;
}

/**
 * Searches for a way through: in one throw, then two, and so on up to the puzzle's own number, from
 * where the bird stands; then the same again with a walk allowed before each throw. Gives up once
 * `stop` says so.
 */
export function checkPuzzle(p: Puzzle, code: string, stop: () => boolean): Check {
  const setup = puzzleSetup(puzzleChallenge(p, code), p);
  for (const walk of [false, true]) {
    for (let throws = 1; throws <= p.throws; throws++) {
      const found = solve(createMatch(setup), throws, { walk, stop });
      if (found) return { way: found.map((t) => [t.facing, t.aim, t.hold, t.weapon, ...(t.walk ? [t.walk] : [])] as Way[number]), stopped: false };
      if (stop()) return { way: null, stopped: true };
    }
  }
  return { way: null, stopped: false };
}
