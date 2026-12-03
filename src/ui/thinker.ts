import type { CpuState, ThinkJob } from "../game/ai";
import code from "./think.worker.ts?thread";

// The main thread's side of the CPU's background thread. One thread serves every CPU in the battle.
// Where no thread can be started (an older browser, or a page that does not allow them), every job is
// turned down, and the CPU thinks on the main thread instead, a few milliseconds a frame.

interface Waiting {
  resolve(state: CpuState): void;
  reject(err: Error): void;
}

/** The thread: not yet started, running, or no good. */
let thread: Worker | null | undefined;
let ready = false;
const waiting = new Map<number, Waiting>();
let ids = 0;

/** Gives up on the thread: everything waiting on it is turned down, and so is everything after. */
function broken(why: string) {
  thread?.terminate();
  thread = null;
  for (const w of waiting.values()) w.reject(new Error(why));
  waiting.clear();
}

function start(): Worker | null {
  try {
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    const w = new Worker(url);
    // The thread has its code once it starts, or never will.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    w.onmessage = (e: MessageEvent<{ ready?: boolean; id?: number; state?: CpuState; error?: string }>) => {
      const { ready: up, id, state, error } = e.data;
      if (up) ready = true;
      if (id === undefined) return;
      const job = waiting.get(id);
      waiting.delete(id);
      if (!job) return;
      if (state) job.resolve(state);
      else job.reject(new Error(error ?? "no answer"));
    };
    w.onerror = () => broken("the thread failed");
    w.onmessageerror = () => broken("the thread could not read a job");
    // A thread the page blocks may never say anything at all. Started as a battle opens, this is
    // found out during the opening sweep, before any CPU has a turn to think about.
    setTimeout(() => {
      if (!ready) broken("the thread never started");
    }, 2500);
    return w;
  } catch {
    return null;
  }
}

/** Starts the background thread, if it has not been already, so it is ready by the time it is needed. */
export function warmUp() {
  if (thread === undefined) thread = start();
}

/** Thinks a job through on the background thread. Turned down if there is no thread to be had. */
export function thinkElsewhere(job: ThinkJob): Promise<CpuState> {
  warmUp();
  const t = thread;
  if (!t) return Promise.reject(new Error("no thread"));
  return new Promise((resolve, reject) => {
    const id = ++ids;
    waiting.set(id, { resolve, reject });
    try {
      t.postMessage({ id, job });
    } catch (err) {
      waiting.delete(id);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}
