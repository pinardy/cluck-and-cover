import { DEFAULT_RULES, type Rules, type Skill } from "../game";
import type { Action } from "./controls";

// What the player chose last time, kept on the device.

export interface Prefs {
  sound: boolean;
  music: boolean;
  /** How good the CPU is, or "adaptive": better after each win against it, easier after each loss. */
  skill: Skill | "adaptive";
  /** Seconds per turn; 0 for no clock. */
  turnSeconds: number;
  /** Birds per squad. */
  size: number;
  squad: string[];
  /** A map id, or "random". */
  mapId: string;
  /** The tutorial has been opened at least once. Until then the title screen points new players at it. */
  tutored: boolean;
  /** The screen jolts when something goes off. */
  shake: boolean;
  /** Phones buzz briefly when a shot lands. */
  haptics: boolean;
  /** Bigger buttons along the bottom of the battle. */
  bigButtons: boolean;
  /** Throw on the left, walk on the right. */
  leftHanded: boolean;
  /** One-time tips already shown. */
  tips?: string[];
  /** King of the hill: points to win. */
  hillTarget?: number;
  /** The rules for quick battles and two-player games, beyond the turn clock. */
  rules: Pick<Rules, "health" | "windScale" | "crateEvery" | "suddenDeath" | "retreatSeconds" | "turnOrder" | "weather" | "events" | "fury" | "swim" | "tides" | "nestEggs" | "corn" | "lowGravity" | "giantBlasts" | "oneHit" | "endless">;
  /** Birds the player has put in their alternate feathers. */
  feathers: string[];
  /** Free-for-all: how many squads, and how many of them people play. */
  ffa: { squads: number; people: number };
  /** Team battles: who of the four squads is played by a person. */
  teamPlay: "solo" | "together" | "against" | "all";
  /** Two players take turns picking from one pool, instead of each picking a squad. */
  draft?: boolean;
  /** The hat each bird wears (by bird id), from those earned. */
  hats: Record<string, string>;
  /** Squads told apart by shapes as well as colours. */
  shapes: boolean;
  /** Less motion: no screen shake, softer flashes, no pulsing buttons. */
  calm: boolean;
  /** The aim guide: the first stretch of every throw's path. Always shown against an easy CPU. */
  aimGuide: boolean;
  /** How loud music and effects are, from 0 to 1. */
  musicVolume: number;
  sfxVolume: number;
  /** Keys and gamepad buttons the player has changed, by action (see controls.ts). */
  keys: Partial<Record<Action, string>>;
  pad: Partial<Record<Action, number>>;
  /** Every way to play open at once, rather than opening as battles are played. */
  unlockAll: boolean;
  /** Birds (by id) that take their second signature shot into battle, once earned. */
  alts: string[];
  /** Slingshot aiming: drag back from the bird and let go to throw. */
  slingshot: boolean;
  /** The minimap at the top of a battle. */
  minimap: boolean;
  /** Favourite squads, with a name each. */
  savedSquads: { name: string; birds: string[] }[];
  /** Larger text throughout, menus and battles both. */
  bigText: boolean;
  /** The name shown to the other player online. */
  name: string;
  /** Seen the campaign's opening. */
  campaignSeen: boolean;
}

const KEY = "cluck-and-cover:prefs";
const DEFAULTS: Prefs = { sound: true, music: true, skill: "medium", turnSeconds: 30, size: 3, squad: ["henrietta", "rusty", "pip"], mapId: "random", tutored: false, shake: true, haptics: true, bigButtons: false, leftHanded: false,
  rules: {
    health: DEFAULT_RULES.health, windScale: DEFAULT_RULES.windScale, crateEvery: DEFAULT_RULES.crateEvery,
    suddenDeath: DEFAULT_RULES.suddenDeath, retreatSeconds: DEFAULT_RULES.retreatSeconds, turnOrder: DEFAULT_RULES.turnOrder, weather: "clear", fury: true,
  },
  feathers: [],
  ffa: { squads: 3, people: 1 },
  teamPlay: "solo",
  hats: {},
  shapes: false,
  calm: typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches,
  aimGuide: false,
  musicVolume: 1,
  sfxVolume: 1,
  bigText: false,
  savedSquads: [],
  minimap: true,
  slingshot: false,
  alts: [],
  unlockAll: false,
  keys: {},
  pad: {},
  name: "",
  campaignSeen: false,
};

export function loadPrefs(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Prefs>;
    return { ...DEFAULTS, ...saved, rules: { ...DEFAULTS.rules, ...saved.rules }, ffa: { ...DEFAULTS.ffa, ...saved.ffa } };
  } catch {
    return { ...DEFAULTS };
  }
}

export function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* private browsing: the choices just last for this visit */
  }
}
