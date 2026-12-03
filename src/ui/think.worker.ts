import { Cpu, type ThinkJob } from "../game/ai";

// A background thread for the CPU's thinking, so the battle never stutters while it makes up its mind.

const post = (message: unknown) => (self as unknown as Worker).postMessage(message);

self.onmessage = (e: MessageEvent<{ id: number; job: ThinkJob }>) => {
  const { id, job } = e.data;
  try {
    post({ id, state: Cpu.think(job) });
  } catch (err) {
    post({ id, error: String(err) });
  }
};

// Here and working.
post({ ready: true });
