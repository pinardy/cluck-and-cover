import type { Check, Puzzle } from "../game";
import code from "./think.worker.ts?thread";

// The main thread's side of "Check it": a thread of its own for each check (the CPU's kind, which
// has the search in it too), ended when the check is done or called off.

export interface Checking {
  /** The answer, or turned down if no thread could be started or the search went wrong. */
  result: Promise<Check>;
  /** Calls the check off: the thread is stopped, and the answer never comes. */
  cancel(): void;
}

export function checkElsewhere(puzzle: Puzzle, puzzleCode: string, ms: number): Checking {
  let w: Worker | null = null;
  const result = new Promise<Check>((resolve, reject) => {
    try {
      const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
      w = new Worker(url);
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      w.onmessage = (e: MessageEvent<{ ready?: boolean; check?: Check; error?: string }>) => {
        if (e.data.ready) return;
        w?.terminate();
        if (e.data.check) resolve(e.data.check);
        else reject(new Error(e.data.error ?? "no answer"));
      };
      w.onerror = () => {
        w?.terminate();
        reject(new Error("the thread failed"));
      };
      w.postMessage({ check: { puzzle, code: puzzleCode, ms } });
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
  return { result, cancel: () => w?.terminate() };
}
