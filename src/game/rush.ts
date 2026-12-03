import { FARM_STAGES, STAGES, stageSetup, type Stage } from "./campaign";
import { SPUR_STAGES } from "./modes";
import type { Setup } from "./state";
import type { ItemId } from "./types";

// Boss rush: the hardest fight of each part of the campaign, back to back, with one squad of three.
// Wounds and items carry over, the fallen stay fallen, and the rush ends with the first defeat.

/** The fights, in order: the yard's hardest two, Old Spur's pretenders, Old Spur himself, then the Gobbler. */
const RUSH_IDS = ["thin-ice", "farm-steel", "spur-pretenders", "the-top", "farm-gobbler"];

export const RUSH_STAGES: readonly Stage[] = RUSH_IDS.map((id) => [...STAGES, ...SPUR_STAGES, ...FARM_STAGES].find((s) => s.id === id)!);

/** Health back for every bird still standing, between fights. */
export const RUSH_HEAL = 0.3;

export interface RushRun {
  squad: string[];
  /** The fight being played, from 1. */
  fight: number;
  /** Each bird's health, out of its full health; 0 for a bird that is out. */
  health: number[];
  items: Partial<Record<ItemId, number>>[];
  seed: number;
}

export function newRush(squad: string[], seed: number): RushRun {
  return { squad, fight: 1, health: squad.map(() => 1), items: squad.map(() => ({})), seed };
}

export const rushStage = (run: RushRun): Stage => RUSH_STAGES[run.fight - 1];

/** The battle for this fight: the stage as the campaign has it, with the squad as the rush has left it. */
export function rushSetup(run: RushRun): Setup {
  const alive = run.squad.map((id, i) => ({ id, i })).filter((b) => run.health[b.i] > 0);
  const setup = stageSetup(rushStage(run), alive.map((b) => b.id), run.seed + run.fight * 7919);
  return {
    ...setup,
    hpLeft: setup.teams.map((team, t) => (t === 0 ? alive.map((b) => run.health[b.i]) : team.map(() => 1))),
    itemsEach: setup.teams.map((team, t) => (t === 0 ? alive.map((b) => run.items[b.i]) : team.map(() => ({})))),
    first: 0,
  };
}

/** After a fight won: who is left and how they are, a little rested, and on to the next. */
export function rushAfterWin(run: RushRun, birds: { fit: boolean; health?: number; items?: Partial<Record<ItemId, number>> }[]): RushRun {
  const alive = run.squad.map((_, i) => i).filter((i) => run.health[i] > 0);
  const health = run.health.map(() => 0);
  const items = run.items.map((x) => ({ ...x }));
  alive.forEach((i, k) => {
    const b = birds[k];
    health[i] = b && b.fit ? Math.min(1, (b.health ?? 0) + RUSH_HEAL) : 0;
    if (b?.items) items[i] = { ...b.items };
  });
  return { ...run, fight: run.fight + 1, health, items };
}
