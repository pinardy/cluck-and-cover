import type { Challenge } from "./challenges";
import { challengeSetup } from "./challenges";
import { decodeField, fieldMap, isFieldCode } from "./field";
import { chickenById } from "./roster";
import type { Setup } from "./state";

// Puzzles made in the field editor: a hand-drawn field, one bird, some straw dummies and feed
// drums, and a number of throws. They travel as a code, like fields and replays, and play
// exactly like the built-in challenges.

export interface Puzzle {
  name: string;
  /** What to do, in the maker's words. */
  brief: string;
  /** The field, as a field code. */
  field: string;
  bird: string;
  ammo: number;
  throws: number;
  /** Wind, fixed for the whole puzzle: -1 to 1. */
  wind: number;
  at: number;
  dummies: number[];
  dummyHp: number;
  drums: number[];
  /** Straw bullies that come and peck, or straw lobbers that throw back, rather than dummies that stand there. Left out of the code when not. */
  foe?: "bully" | "lobber";
}

const PREFIX = "P1.";

const toB64 = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64 = (b64: string) => {
  const bin = atob(b64.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

export function encodePuzzle(p: Puzzle): string {
  const short = { n: p.name, r: p.brief, f: p.field, b: p.bird, a: p.ammo, t: p.throws, w: p.wind, at: p.at, d: p.dummies, h: p.dummyHp, dr: p.drums, ...(p.foe ? { fo: p.foe } : {}) };
  return PREFIX + toB64(JSON.stringify(short));
}

/** Reads a puzzle code. Throws if it is not one, or is broken. */
export function decodePuzzle(code: string): Puzzle {
  const text = code.trim();
  if (!text.startsWith(PREFIX)) throw new Error("not a puzzle code");
  const o = JSON.parse(fromB64(text.slice(PREFIX.length)));
  const p: Puzzle = {
    name: String(o.n ?? "A puzzle").slice(0, 40), brief: String(o.r ?? "").slice(0, 200), field: String(o.f), bird: String(o.b),
    ammo: clampInt(o.a, 0, 5), throws: clampInt(o.t, 1, 9), wind: Math.max(-1, Math.min(1, Number(o.w) || 0)),
    at: clampInt(o.at, 0, 1400), dummies: (Array.isArray(o.d) ? o.d : []).slice(0, 6).map((x: unknown) => clampInt(x, 0, 1400)),
    dummyHp: clampInt(o.h, 10, 300), drums: (Array.isArray(o.dr) ? o.dr : []).slice(0, 6).map((x: unknown) => clampInt(x, 0, 1400)),
  };
  if (o.fo === "bully" || o.fo === "lobber") p.foe = o.fo;
  if (!isFieldCode(p.field)) throw new Error("puzzle without a field");
  decodeField(p.field);
  if (!p.dummies.length) throw new Error("puzzle without dummies");
  return p;
}

function clampInt(v: unknown, lo: number, hi: number) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo;
}

/** What a puzzle's dummies are called, one and many, and what they are up to. */
const FOES = {
  dummy: ["dummy", "dummies", ""],
  bully: ["bully", "bullies", " before they peck you off"],
  lobber: ["lobber", "lobbers", " before they egg you out"],
} as const;

/** The puzzle as a challenge, for the battle screen to run. */
export function puzzleChallenge(p: Puzzle, code: string): Challenge {
  return {
    id: `puzzle-${hash(code)}`,
    name: p.name,
    brief: p.brief || `Put ${p.dummies.length === 1 ? `the ${FOES[p.foe ?? "dummy"][0]}` : `all ${p.dummies.length} ${FOES[p.foe ?? "dummy"][1]}`} down or in the water${FOES[p.foe ?? "dummy"][2]}. ${p.throws} throw${p.throws === 1 ? "" : "s"}.`,
    hint: `${chickenById(p.bird).name}'s shots, ${p.throws} throw${p.throws === 1 ? "" : "s"}, and the wind does not change. Try a different angle, or a different shot.`,
    bird: p.bird, ammo: p.ammo, throws: p.throws, wind: p.wind, at: p.at, dummies: p.dummies, dummyHp: p.dummyHp, drums: p.drums, foe: p.foe,
    map: fieldMap(decodeField(p.field)),
  };
}

export function puzzleSetup(c: Challenge, p: Puzzle): Setup {
  return { ...challengeSetup(c), field: p.field };
}

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
