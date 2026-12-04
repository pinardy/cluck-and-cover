import type { Prefs } from "./settings";

// The keys and gamepad buttons for each thing a player does in a battle, as the player has set them.
// Some keys always work on top of whatever is chosen (the arrows, Escape), so nobody can lock themselves out.

export type Action =
  | "left" | "right" | "up" | "down" | "fire" | "jump"
  | "peck" | "kick" | "brace" | "lay" | "shot" | "spin"
  | "boost" | "nest" | "plank" | "twine" | "shovel" | "decoy" | "recentre" | "fit" | "pause";

interface ActionDef {
  id: Action;
  label: string;
  key: string;
  /** Its gamepad button by standard-layout number, if it has one. */
  pad?: number;
}

export const ACTIONS: ActionDef[] = [
  { id: "left", label: "Walk left", key: "KeyA" },
  { id: "right", label: "Walk right", key: "KeyD" },
  { id: "up", label: "Aim higher", key: "KeyW" },
  { id: "down", label: "Aim lower", key: "KeyS" },
  { id: "fire", label: "Throw (hold)", key: "Space", pad: 2 },
  { id: "jump", label: "Jump", key: "Enter", pad: 0 },
  { id: "peck", label: "Peck", key: "KeyE", pad: 1 },
  { id: "kick", label: "Kick", key: "KeyR", pad: 3 },
  { id: "brace", label: "Brace", key: "KeyG" },
  { id: "lay", label: "Lay an egg", key: "KeyL" },
  { id: "shot", label: "Change shot", key: "KeyQ", pad: 4 },
  { id: "spin", label: "Spin", key: "KeyZ" },
  { id: "boost", label: "Wing boost", key: "Digit3" },
  { id: "nest", label: "Nest", key: "Digit4" },
  { id: "plank", label: "Plank", key: "Digit5" },
  { id: "twine", label: "Twine", key: "Digit6" },
  { id: "shovel", label: "Shovel", key: "Digit7" },
  { id: "decoy", label: "Scarecrow", key: "Digit8" },
  { id: "recentre", label: "Back to the bird", key: "KeyC" },
  { id: "fit", label: "Whole field", key: "KeyV", pad: 8 },
  { id: "pause", label: "Pause", key: "KeyP", pad: 9 },
];

/** Keys that always do their thing, whatever has been chosen. */
const ALWAYS: Record<string, Action> = {
  ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", Escape: "pause", Tab: "shot", ShiftLeft: "jump",
};

export const keyFor = (prefs: Prefs | undefined, a: Action): string => prefs?.keys?.[a] ?? ACTIONS.find((x) => x.id === a)!.key;
export const padFor = (prefs: Prefs | undefined, a: Action): number | undefined => prefs?.pad?.[a] ?? ACTIONS.find((x) => x.id === a)!.pad;

/** From a key to what it does, for this player. */
export function keyMap(prefs: Prefs | undefined): Record<string, Action> {
  const map: Record<string, Action> = { ...ALWAYS };
  for (const a of ACTIONS) map[keyFor(prefs, a.id)] = a.id;
  return map;
}

/** From a gamepad button to what it does, for this player. */
export function padMap(prefs: Prefs | undefined): Record<number, Action> {
  const map: Record<number, Action> = {};
  for (const a of ACTIONS) {
    const b = padFor(prefs, a.id);
    if (b !== undefined) map[b] = a.id;
  }
  return map;
}

/** A key, as it is written on it. */
export function keyName(code: string): string {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return `Num ${code.slice(6)}`;
  if (code.startsWith("Arrow")) return { ArrowLeft: "◀", ArrowRight: "▶", ArrowUp: "▲", ArrowDown: "▼" }[code] ?? code;
  return ({ Space: "Space", Enter: "Enter", ShiftLeft: "Shift", ShiftRight: "Shift", Tab: "Tab", Backquote: "`", Minus: "-", Equal: "=", Comma: ",", Period: ".", Slash: "/", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Backspace: "⌫" } as Record<string, string>)[code] ?? code;
}

/** A gamepad button, as most pads label it. */
const PAD_NAMES = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L stick", "R stick", "▲", "▼", "◀", "▶"];
export const padName = (b: number | undefined) => (b === undefined ? "—" : (PAD_NAMES[b] ?? `Button ${b}`));

/** The label for an action on screen: its pad button with a pad in hand, otherwise its key. */
export const hint = (prefs: Prefs | undefined, a: Action, pad: boolean) => (pad ? padName(padFor(prefs, a)) : keyName(keyFor(prefs, a)));
