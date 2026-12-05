import type { Dispatch, SetStateAction } from "react";
import type { ChickenDef, ItemId, ReplayData, RoadRun, RushRun, Setup as MatchSetup, Skill, SurvivalRun } from "../game";
import type { Player } from "./Battle";
import type { Ladder } from "./Campaign";
import type { Company, Course } from "./Golf";
import type { Kept, OnlineStart } from "./Online";
import type { BattleReport, Records } from "./records";
import type { Prefs } from "./settings";
import type { SetupMode } from "./Setup";

// What the app's shell and its screens share: where the player is, and what every screen may ask of the shell.

type Runs = ReplayData["runs"];

/** Where the player is. Plain data, so a battle left part way can be saved and picked up again. */
export type Screen =
  | { at: "title" }
  | { at: "setup"; mode: SetupMode; field?: string; fromEditor?: { name: string; code: string } }
  | { at: "battle"; n: number; setup: MatchSetup; players: Player[]; skill: Skill; level?: number; mode: SetupMode; resume?: Runs }
  | { at: "golf" }
  | { at: "golf-battle"; n: number; bird: string; mapId: string; seed: number; course?: Course; field?: string; company?: Company; resume?: Runs }
  | { at: "golf-card"; course: Course; bird: string }
  | { at: "road" }
  | { at: "road-battle"; n: number; run: RoadRun; setup: MatchSetup; resume?: Runs }
  | { at: "road-perk"; run: RoadRun }
  | { at: "rush" }
  | { at: "rush-battle"; n: number; run: RushRun; setup: MatchSetup; resume?: Runs }
  | { at: "flock" }
  | { at: "tutorial"; n: number; advanced?: boolean }
  | { at: "campaign"; ladder: Ladder }
  | { at: "stage"; n: number; index: number; ladder: Ladder; setup: MatchSetup; resume?: Runs }
  | { at: "ending"; spur: boolean; farm?: boolean }
  | { at: "challenges" }
  | { at: "challenge"; n: number; id: string }
  | { at: "records" }
  | { at: "daily" }
  | { at: "daily-battle"; n: number; date: string }
  | { at: "survival" }
  | { at: "wave"; n: number; run: SurvivalRun; setup: MatchSetup; resume?: Runs }
  | { at: "interlude"; run: SurvivalRun; crate: ItemId[] }
  | { at: "online"; kept: Kept | null; invited?: string }
  | { at: "online-battle"; n: number; start: OnlineStart }
  | { at: "editor"; start: { name: string; code: string } | null; puzzle?: string }
  | { at: "puzzle"; n: number; code: string }
  | { at: "practice" }
  | { at: "practice-battle"; n: number; bird: string; mapId: string }
  | { at: "tourney" }
  | { at: "tourney-battle"; n: number; round: number; match: number; a: number; b: number; setup: MatchSetup }
  /** `back`: where closing it goes, if not the title screen. */
  | { at: "replay"; n: number; data: ReplayData; back?: Screen };

type At<K extends Screen["at"]> = Extract<Screen, { at: K }>;

/** Screens whose battle can be picked up again after the app is closed. */
export type Resumable = At<"battle" | "golf-battle" | "road-battle" | "rush-battle" | "stage" | "wave">;

/** Screens that are a battle: no menu music, no gamepad menu steering. */
export const isBattle = (s: Screen) => "n" in s;

let counter = 0;
/** A number for each new battle: a battle screen with a new one starts afresh. */
export const nextN = () => ++counter;

export interface Shell {
  prefs: Prefs;
  setPrefs(prefs: Prefs): void;
  records: Records;
  setRecords: Dispatch<SetStateAction<Records>>;
  /** Birds beyond the roster the player has earned: Old Spur, once beaten. */
  extra: ChickenDef[];
  go(screen: Screen): void;
  home(): void;
  /** Writes a finished battle into the records, and announces what it earned. */
  report(rep: BattleReport): void;
  /** Squads with the first in the feathers and hats the player has chosen. */
  dress(teams: string[][]): string[][];
  /** The perks one of the player's birds has earned. */
  ownPerks(id: string): string[];
  /** What every battle is handed. */
  battle: { prefs: Prefs; onPrefs(prefs: Prefs): void; onExit(): void };
  /** What a battle that can be picked up later is handed as well. */
  keeping(screen: Resumable, label: string): { resume?: Runs; onSave(runs: Runs | null): void };
}

/** What each screen that belongs to one way of playing is handed. */
export interface Route<K extends Screen["at"]> {
  shell: Shell;
  screen: At<K>;
}
