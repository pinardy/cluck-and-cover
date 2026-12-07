import { Cpu, type ThinkJob } from "../game/ai";
import { checkPuzzle } from "../game/check";
import type { Puzzle } from "../game/puzzle";

// A background thread for the CPU's thinking, so the battle never stutters while it makes up its
// mind. The field editor's "Check it" starts one of its own, for its search, as the code is all here.

const post = (message: unknown) => (self as unknown as Worker).postMessage(message);

type Message = { id: number; job: ThinkJob } | { check: { puzzle: Puzzle; code: string; ms: number } };

self.onmessage = (e: MessageEvent<Message>) => {
  if ("check" in e.data) {
    const { puzzle, code, ms } = e.data.check;
    const until = Date.now() + ms;
    try {
      post({ check: checkPuzzle(puzzle, code, () => Date.now() > until) });
    } catch (err) {
      post({ error: String(err) });
    }
    return;
  }
  const { id, job } = e.data;
  try {
    post({ id, state: Cpu.think(job) });
  } catch (err) {
    post({ id, error: String(err) });
  }
};

// Here and working.
post({ ready: true });
