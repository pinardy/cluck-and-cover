import type { Records } from "./records";

// Hats: one for each of several achievements. Wear them in any battle your squad plays.

interface Hat {
  id: string;
  name: string;
  /** The achievement that earns it. */
  from: string;
}

export const HATS: readonly Hat[] = [
  { id: "straw", name: "Straw hat", from: "first-win" },
  { id: "party", name: "Party hat", from: "hat-trick" },
  { id: "bobble", name: "Bobble hat", from: "splashdown" },
  { id: "flower", name: "Flower", from: "daily" },
  { id: "bandana", name: "Bandana", from: "peck-off" },
  { id: "chef", name: "Chef’s hat", from: "handy" },
  { id: "bucket", name: "Bucket", from: "survivor" },
  { id: "top", name: "Top hat", from: "gold-stars" },
  { id: "golf", name: "Golf cap", from: "under-par" },
  { id: "laurel", name: "Laurel crown", from: "king-hill" },
  { id: "viking", name: "Horned helm", from: "giant-slayer" },
  { id: "explorer", name: "Explorer’s hat", from: "road-end" },
  { id: "headband", name: "Star headband", from: "veteran" },
];

/** Hats the player has earned. */
export const hatsEarned = (r: Records) => HATS.filter((h) => r.unlocked[h.from]);
