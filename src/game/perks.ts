import type { ChickenDef, ItemId } from "./types";
import { ALT_SIGNATURE } from "./weapons";

// Perks: small, lasting edges a bird earns by levelling up (in "Your flock"), or a squad picks
// up along the long road. A battle carries them in its setup, so a replay plays the same.

export type PerkId = "legs" | "arm" | "tough" | "ammo" | "nest" | "boost" | "twine" | "steady" | "heavy" | "thick" | "digger" | "scarecrow" | "fireproof" | "clear";

interface PerkDef {
  id: PerkId;
  name: string;
  blurb: string;
}

export const PERKS: Record<PerkId, PerkDef> = {
  legs: { id: "legs", name: "Long legs", blurb: "Walks half as far again each turn." },
  arm: { id: "arm", name: "Strong arm", blurb: "Throws further and faster." },
  tough: { id: "tough", name: "Tough old bird", blurb: "25 more health." },
  ammo: { id: "ammo", name: "Deep pockets", blurb: "One more signature shot." },
  nest: { id: "nest", name: "Nest builder", blurb: "Starts every battle with a nest." },
  boost: { id: "boost", name: "Strong wings", blurb: "Starts every battle with a wing boost." },
  twine: { id: "twine", name: "Climber", blurb: "Starts every battle with a length of twine." },
  steady: { id: "steady", name: "Short fuse", blurb: "Starts every battle with its fury two-thirds full." },
  heavy: { id: "heavy", name: "Heavyweight", blurb: "Blasts shove it barely half as far." },
  thick: { id: "thick", name: "Thick nest", blurb: "Its nest stops all of a blast’s shove, not half." },
  digger: { id: "digger", name: "Digger", blurb: "Starts every battle with a shovel." },
  scarecrow: { id: "scarecrow", name: "Scarecrow maker", blurb: "Starts every battle with a scarecrow." },
  fireproof: { id: "fireproof", name: "Fireproof", blurb: "Fire never burns it." },
  clear: { id: "clear", name: "Clear head", blurb: "Never dizzy, stuck in honey or frozen." },
};

export const PERK_IDS = Object.keys(PERKS) as PerkId[];

/** A bird's own numbers with its perks applied. Its id stays the same, so it looks the same. */
export function withPerks(def: ChickenDef, perks: readonly string[] = []): ChickenDef {
  if (!perks.length) return def;
  const d: ChickenDef = { ...def };
  for (const p of perks) {
    if (p === "legs") d.stamina = Math.round(d.stamina * 1.5);
    else if (p === "arm") d.arm = d.arm * 1.08;
    else if (p === "tough") d.hp += 25;
    else if (p === "ammo") d.ammo += 1;
    else if (p === "heavy") d.heavy = (d.heavy ?? 1) * 0.55;
    else if (p === "thick") d.thickNest = true;
    else if (p === "fireproof") d.fireproof = true;
    else if (p === "clear") d.clearHead = true;
    else if (p === "trail") d.trail = true;
    // Its second signature shot, in place of the first.
    else if (p === "alt") d.signature = ALT_SIGNATURE[d.id.replace(/\^.*$/, "").replace(/\*$/, "")] ?? d.signature;
  }
  return d;
}

/** Items the perks hand out at the start of a battle. */
export function perkItems(perks: readonly string[] = []): Partial<Record<ItemId, number>> {
  const out: Partial<Record<ItemId, number>> = {};
  for (const p of perks) {
    if (p === "nest" || p === "boost" || p === "twine") out[p] = (out[p] ?? 0) + 1;
    else if (p === "digger") out.shovel = (out.shovel ?? 0) + 1;
    else if (p === "scarecrow") out.decoy = (out.decoy ?? 0) + 1;
  }
  return out;
}

/** Fury a bird starts with. */
export const perkFury = (perks: readonly string[] = []) => (perks.includes("steady") ? 65 : 0);
