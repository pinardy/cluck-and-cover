import type { ReplayData } from "../game";

// A battle left part way through (the app closed, the phone rang): the screen it was on and
// every input so far, saved at the start of each turn, so it can be picked up exactly there.

interface Saved<S = unknown> {
  /** The screen the battle was on, as the app keeps it (without its own resume). */
  screen: S;
  runs: ReplayData["runs"];
  /** What to call it on the title screen. */
  label: string;
  /** Engine version: a battle saved by an older game is not offered. */
  v: number;
  at: string;
}

const KEY = "cluck-and-cover:resume";

export function loadSaved<S>(version: number): Saved<S> | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved<S> | null;
    return s && s.v === version && Array.isArray(s.runs) && s.screen ? s : null;
  } catch {
    return null;
  }
}

export function saveBattle(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* full or private: nothing to pick up later, that is all */
  }
}

export function forgetBattle() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing */
  }
}
