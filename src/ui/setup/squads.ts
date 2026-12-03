import { ROSTER, baseId } from "../../game";

// Making up squads: the CPU's picks, the player's feathers and hats, and who plays which squad in a team battle.

export type TeamPlay = "solo" | "together" | "against" | "all";

/** Team battles: who of the four squads is played by a person. */
export const TEAM_PLAY: { id: TeamPlay; label: string; people: number[] }[] = [
  { id: "solo", label: "You and a CPU partner", people: [0] },
  { id: "together", label: "Two of you, together", people: [0, 2] },
  { id: "against", label: "Two of you, against each other", people: [0, 1] },
  { id: "all", label: "Four people", people: [0, 1, 2, 3] },
];

/**
 * Puts each bird in the feathers its squad wants, and makes sure a bird on two squads never
 * looks the same on both: the later one wears the other feathers.
 */
export function dress(teams: string[][], feathers: string[], hats: Record<string, string> = {}): string[][] {
  const seen = new Set<string>();
  return teams.map((team, t) =>
    team.map((id) => {
      const base = baseId(id);
      let look = t === 0 && feathers.includes(base) ? `${base}*` : id;
      if (seen.has(look)) look = look.endsWith("*") ? base : `${base}*`;
      seen.add(look);
      // The player's own squad wears the hats they have chosen.
      return t === 0 && hats[base] ? `${look}^${hats[base]}` : look;
    }),
  );
}

/** Fills a squad up to size from birds not already in it. */
export function fill(squad: string[], size: number, avoid: string[] = [], pool = ROSTER.map((c) => c.id)): string[] {
  const out = squad.slice(0, size);
  const spare = pool.filter((id) => !out.includes(id));
  const fresh = spare.filter((id) => !avoid.includes(id)).sort(() => Math.random() - 0.5);
  const rest = spare.filter((id) => avoid.includes(id));
  for (const id of [...fresh, ...rest]) {
    if (out.length >= size) break;
    out.push(id);
  }
  return out;
}
