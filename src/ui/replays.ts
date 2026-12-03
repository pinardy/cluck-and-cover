import { ENGINE_VERSION, ReplayPlayer, createMatch, step, type ReplayData } from "../game";

// The last few battles played on this device, kept so they can be watched again without a code.

interface Kept {
  /** When it ended, as an ISO date and time. */
  at: string;
  /** What kind of battle, in words. */
  kind: string;
  /** Squads' names, and who won (-1 for nobody). */
  who: string[];
  winner: number;
  data: ReplayData;
}

const KEY = "cluck-and-cover:replays";
const LIMIT = 8;

export function loadKept(): Kept[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Kept[];
    // A recording from an older version of the engine would not play back the same.
    return Array.isArray(list) ? list.filter((k) => k?.data?.v === ENGINE_VERSION) : [];
  } catch {
    return [];
  }
}

export function keep(entry: Kept) {
  try {
    const list = [entry, ...loadKept()].slice(0, LIMIT);
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked: the replay is simply not kept */
  }
}

/** Plays a recording through once, without drawing, to find where each turn starts and how long it is. */
export function timelineOf(data: ReplayData): { turns: number[]; total: number } {
  const m = createMatch(JSON.parse(JSON.stringify(data.setup)));
  const tape = new ReplayPlayer(data.runs);
  const turns = [0];
  let lastTurn = m.turnNo;
  while (!tape.done && m.phase !== "over") {
    step(m, tape.next());
    if (m.turnNo !== lastTurn) {
      lastTurn = m.turnNo;
      turns.push(m.tick);
    }
  }
  return { turns, total: m.tick };
}
