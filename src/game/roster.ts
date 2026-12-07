import type { Breed, ChickenDef } from "./types";
import { BARN, CARROT, CREAM, CREAM_DEEP, INK, LEAF, STRAW, STRAW_DEEP } from "../palette";

// The birds are the Pecking Order roster: the same names, feathers and tempers. Here each
// brings one signature shot to the battle, and its breed decides how it gets about.

interface BreedStats {
  hp: number;
  walk: number;
  stamina: number;
  jump: number;
  arm: number;
  radius: number;
}

/** Hens flutter (a second jump in mid-air), roosters throw furthest, chicks are small and quick. */
const BREEDS: Record<Breed, BreedStats> = {
  rooster: { hp: 115, walk: 1, stamina: 150, jump: 5.2, arm: 1.06, radius: 14 },
  hen: { hp: 100, walk: 0.95, stamina: 170, jump: 4.9, arm: 1, radius: 14 },
  chick: { hp: 80, walk: 1.35, stamina: 240, jump: 5.6, arm: 0.96, radius: 9.5 },
};

export const BREED_TRAIT: Record<Breed, string> = {
  rooster: "Rooster: the strongest throwing arm.",
  hen: "Hen: flutters, for a second jump in mid-air.",
  chick: "Chick: small, quick, and walks furthest.",
};

type Spec = Omit<ChickenDef, keyof BreedStats> & Partial<BreedStats>;
const build = (s: Spec): ChickenDef => ({ ...BREEDS[s.breed], ...s });

export const ROSTER: readonly ChickenDef[] = [
  build({
    id: "henrietta", name: "Henrietta", breed: "hen", tagline: "Head of the henhouse",
    style: "All-rounder. Three eggs cover a lot of ground.",
    colors: { body: CREAM, belly: CREAM_DEEP, wing: "#f0e2c2", comb: BARN, beak: STRAW, leg: STRAW, tail: CREAM_DEEP, eye: INK },
    look: { comb: 1, wattle: 1, tail: "tuft" },
    hp: 108, lays: true,
    signature: "brunch", ammo: 4,
  }),
  build({
    id: "rusty", name: "Rusty", breed: "rooster", tagline: "First up, last down",
    style: "Crows birds clean off ledges. The wind cannot touch it.",
    hp: 105,
    colors: { body: "#dd8d50", belly: "#bd6d38", wing: "#c47540", comb: BARN, beak: STRAW, leg: STRAW, tail: LEAF, eye: INK },
    look: { comb: 1.7, wattle: 1.5, tail: "plume" },
    signature: "crow", ammo: 3,
  }),
  build({
    id: "pip", name: "Pip", breed: "chick", tagline: "Small, loud, everywhere",
    style: "Hard to hit, and peppers one spot with five quick shots.",
    hp: 92,
    colors: { body: "#f8d976", belly: STRAW, wing: "#ecbd48", comb: "#ecbd48", beak: CARROT, leg: CARROT, tail: STRAW, eye: INK },
    look: { comb: 0, wattle: 0, tail: "none" },
    signature: "cheep", ammo: 3,
  }),
  build({
    id: "dot", name: "Dot", breed: "hen", tagline: "Speckled and unbothered",
    style: "Builds with dirt: walls, bridges, and the odd burial.",
    hp: 112,
    colors: { body: "#d6d0c8", belly: "#b9b2a9", wing: "#aaa39a", comb: "#cf5d4f", beak: STRAW, leg: STRAW, tail: "#aaa39a", eye: INK },
    look: { comb: 0.8, wattle: 0.8, tail: "tuft", spots: "#8d867e" },
    signature: "clod", ammo: 4,
  }),
  build({
    id: "shelly", name: "Shelly", breed: "chick", tagline: "Half hatched, fully dangerous",
    style: "Leaves shell mines where the other side has to walk.",
    hp: 104,
    colors: { body: "#fbe9a6", belly: "#f3d67a", wing: "#efcc6c", comb: "#efcc6c", beak: CARROT, leg: CARROT, tail: "#f3d67a", eye: INK },
    look: { comb: 0, wattle: 0, tail: "none", shell: true },
    signature: "mine", ammo: 3,
  }),
  build({
    id: "duke", name: "Duke", breed: "rooster", tagline: "Heavyweight of the hayloft",
    style: "Slow, tough, and throws a cannonball.",
    hp: 100, walk: 0.8, stamina: 120,
    colors: { body: "#4b5670", belly: "#374058", wing: "#3a445e", comb: BARN, beak: STRAW, leg: STRAW_DEEP, tail: STRAW, eye: CREAM },
    look: { comb: 2, wattle: 1.8, tail: "plume" },
    signature: "boot", ammo: 2,
  }),
  build({
    id: "goldie", name: "Goldie", breed: "hen", tagline: "Big, buff and unhurried",
    style: "Bounces golden eggs round corners and down holes.",
    hp: 130,
    colors: { body: "#e9b65a", belly: "#cf9840", wing: "#d9a44a", comb: BARN, beak: CARROT, leg: STRAW_DEEP, tail: "#cf9840", eye: INK },
    look: { comb: 1.1, wattle: 1.1, tail: "tuft" },
    signature: "golden", ammo: 3,
  }),
  build({
    id: "ziggy", name: "Ziggy", breed: "rooster", tagline: "Loud comb, louder mouth",
    style: "Darts that burrow through cover. Fragile for a rooster.",
    hp: 104, arm: 1.1,
    colors: { body: "#f4efe6", belly: "#d9d2c5", wing: "#cfc8ba", comb: LEAF, beak: STRAW, leg: STRAW, tail: BARN, eye: INK },
    look: { comb: 2.6, wattle: 1.2, tail: "plume" },
    signature: "quill", ammo: 3,
  }),
  build({
    id: "pepper", name: "Pepper", breed: "chick", tagline: "Hatched in the chilli patch",
    style: "One chilli becomes five. Best dropped on a crowd.",
    hp: 95,
    colors: { body: "#dc5038", belly: "#bd3d2b", wing: "#c5432f", comb: LEAF, beak: STRAW, leg: STRAW_DEEP, tail: "#bd3d2b", eye: INK },
    look: { comb: 0, wattle: 0, tail: "none" },
    signature: "chilli", ammo: 3,
  }),
  build({
    id: "puddles", name: "Puddles", breed: "hen", tagline: "The pond's own",
    style: "Skips stones across the water to reach birds on the far bank.",
    hp: 94, walk: 0.9, swims: true,
    colors: { body: "#fbfaf4", belly: "#e9e4d4", wing: "#e3ddca", comb: "#e3ddca", beak: CARROT, leg: CARROT, tail: "#e3ddca", eye: INK },
    look: { comb: 0, wattle: 0, tail: "tuft" },
    signature: "skim", ammo: 3,
  }),
  build({
    id: "tom", name: "Tom", breed: "rooster", tagline: "The biggest bird in the yard",
    style: "Slow on his feet, slow to throw, and very hard to knock over.",
    hp: 120, walk: 0.75, stamina: 110, jump: 4.6, radius: 16,
    colors: { body: "#6b4a34", belly: "#523624", wing: "#7d5a3f", comb: "#c23b3b", beak: "#c9a26b", leg: "#c26a6a", tail: "#8a6440", eye: INK },
    look: { comb: 0.7, wattle: 2.4, tail: "plume", spots: "#a58363" },
    signature: "pumpkin", ammo: 2,
  }),
  build({
    id: "clover", name: "Clover", breed: "hen", tagline: "Keeper of the beehives",
    style: "Slows the other side down: honey to stick their feet, frost to stop them dead.",
    hp: 104,
    colors: { body: "#7a5a3a", belly: "#e7b84a", wing: "#664a2f", comb: BARN, beak: STRAW, leg: STRAW_DEEP, tail: "#e7b84a", eye: INK },
    look: { comb: 0.9, wattle: 0.9, tail: "tuft", spots: "#e7b84a" },
    signature: "honey", ammo: 3,
  }),
  build({
    id: "scramble", name: "Scramble", breed: "chick", tagline: "Here one second, gone the next",
    style: "Swaps places with whatever its egg lands by. Gets out of trouble, and puts others in it.",
    hp: 88,
    colors: { body: "#b9c4d6", belly: "#9aa7bd", wing: "#8d9ab2", comb: "#8d9ab2", beak: CARROT, leg: CARROT, tail: "#9aa7bd", eye: INK },
    look: { comb: 0, wattle: 0, tail: "none", spots: "#6f7c94" },
    signature: "swap", ammo: 3,
  }),
];

/** What hatches from Henrietta's egg: a small, quick chick that can only peck and throw eggs. */
export const HATCHLING: ChickenDef = build({
  id: "chickling", name: "Chickling", breed: "chick", tagline: "Just hatched", style: "Small and new to all this.",
  hp: 45,
  colors: { body: "#fbe7a1", belly: "#f3d77a", wing: "#f0d070", comb: "#f0d070", beak: CARROT, leg: CARROT, tail: "#f3d77a", eye: INK },
  look: { comb: 0, wattle: 0, tail: "none" },
  signature: "cheep", ammo: 0,
});

/** Pecking Order's training dummy, here for the tutorial. It takes its turns by doing nothing, and takes a lot of knocking over. */
const SCARECROW: ChickenDef = build({
  id: "scarecrow", name: "Scarecrow", breed: "rooster", tagline: "Stuffed, and not bothered", style: "Stands there.",
  hp: 200,
  colors: { body: "#d8b77a", belly: "#c9a25a", wing: "#8f3a2c", comb: "#3f2316", beak: "#c9a25a", leg: "#5a3421", tail: "#c9a25a", eye: INK },
  look: { comb: 0, wattle: 0, tail: "none" },
  signature: "brunch", ammo: 0,
});

/** A lighter dummy for the challenges: it goes down, or in, with a little effort. */
const STRAW_DUMMY: ChickenDef = { ...SCARECROW, id: "dummy", name: "Straw dummy", hp: 50 };

/** A straw dummy for the challenges that fights back: on its turn it marches at the nearest bird and pecks it. */
const STRAW_BULLY: ChickenDef = {
  ...STRAW_DUMMY, id: "bully", name: "Straw bully", tagline: "Stuffed with sand, and spoiling for it", style: "Walks straight at you and pecks. Too heavy to knock back far.", script: "bully", heavy: 0.15,
  colors: { ...STRAW_DUMMY.colors, wing: "#3f6a8c", comb: BARN },
};

/** A straw dummy that throws back: on its turn it stands where it is and lobs an egg, high, at the nearest bird. */
const STRAW_LOBBER: ChickenDef = {
  ...STRAW_DUMMY, id: "lobber", name: "Straw lobber", tagline: "Stuffed, and a fair arm on it", style: "Stands its ground and lobs eggs at you, high and true. Knocks over like any dummy.", script: "lobber",
  colors: { ...STRAW_DUMMY.colors, wing: "#6a8c3f", comb: "#c9a25a" },
};

/**
 * Old Spur, from Pecking Order: top of the pecking order since before you hatched. The campaign's
 * last opponent, and playable once he has been beaten. Below half health he gets serious.
 */
export const BOSS: ChickenDef = build({
  id: "oldspur", name: "Old Spur", breed: "rooster", tagline: "Top of the pecking order since before you hatched",
  style: "The old king of the yard. A crow that carries, and a second wind at half health.",
  hp: 240, walk: 0.9, stamina: 140, arm: 1.08,
  colors: { body: "#8c90a0", belly: "#6f7384", wing: "#646878", comb: "#8f2c22", beak: STRAW, leg: STRAW_DEEP, tail: CREAM, eye: CREAM },
  look: { comb: 2.2, wattle: 2, tail: "plume", crown: true },
  signature: "decree", ammo: 3,
  rage: { signature: "edict", ammo: 3, banner: "Old Spur gets serious!" },
});

/**
 * The Gobbler: a turkey the size of a shed, for boss raids. Two squads take it on together. It
 * throws prize pumpkins, stomps the ground to fling everyone near it, and whistles up foxes.
 */
export const GOBBLER: ChickenDef = build({
  id: "gobbler", name: "The Gobbler", breed: "rooster", tagline: "A turkey the size of a shed",
  style: "Stomps, whistles up foxes, and throws prize pumpkins. Furious at half health.",
  hp: 760, walk: 0.55, stamina: 90, jump: 3.6, arm: 1.04, radius: 28, scale: 2, specials: true, heavy: 0.15, swims: true,
  colors: { body: "#4a3426", belly: "#3a281c", wing: "#5d4231", comb: "#b8322a", beak: "#c9a26b", leg: "#b86060", tail: "#7a5636", eye: INK },
  look: { comb: 0.8, wattle: 3, tail: "plume", spots: "#8a6a4c" },
  signature: "pumpkin", ammo: 6,
  rage: { signature: "boot", ammo: 5, banner: "The Gobbler is furious!" },
});

/** Old Spur as a player picks him: the same bird, without the boss's health and second wind. */
export const SPUR_PLAYABLE: ChickenDef = { ...BOSS, id: "spur", hp: 125, rage: undefined, ammo: 2 };

function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift: number) => Math.round(((pa >> shift) & 255) + (((pb >> shift) & 255) - ((pa >> shift) & 255)) * t);
  return `#${((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1)}`;
}

/** A second set of feathers, as Pecking Order gives each fighter: warm birds go cool and cool birds go warm. */
function alternate(def: ChickenDef): ChickenDef {
  const c = def.colors;
  const body = parseInt(c.body.slice(1), 16);
  const tint = (body & 255) > ((body >> 16) & 255) ? "#d98a4a" : "#6f8fc0";
  return {
    ...def,
    id: `${def.id}*`,
    colors: { ...c, body: mixHex(c.body, tint, 0.45), belly: mixHex(c.belly, tint, 0.45), wing: mixHex(c.wing, tint, 0.45), tail: mixHex(c.tail, tint, 0.3) },
  };
}

const alts = new Map<string, ChickenDef>();

const hatted = new Map<string, ChickenDef>();

/**
 * The bird with this id. An id ending in "*" is the same bird in its alternate feathers, and
 * "^" and a hat's name after that puts a hat on it: "pip*^straw".
 */
export function chickenById(id: string): ChickenDef {
  const at = id.indexOf("^");
  if (at >= 0) {
    let def = hatted.get(id);
    if (!def) {
      const plain = chickenById(id.slice(0, at));
      hatted.set(id, (def = { ...plain, id, look: { ...plain.look, hat: id.slice(at + 1) } }));
    }
    return def;
  }
  if (id.endsWith("*")) {
    const base = id.slice(0, -1);
    let alt = alts.get(base);
    if (!alt) alts.set(base, (alt = alternate(chickenById(base))));
    return alt;
  }
  return [SCARECROW, STRAW_DUMMY, STRAW_BULLY, STRAW_LOBBER, BOSS, SPUR_PLAYABLE, HATCHLING, GOBBLER].find((c) => c.id === id) ?? ROSTER.find((c) => c.id === id) ?? ROSTER[0];
}

/** The bird's own id, without any "*" for its feathers. */
export const baseId = (id: string) => id.replace(/\^.*$/, "").replace(/\*$/, "");

/** Height of the middle of the body above the feet, and of the top of the head. */
/** A bird's body as it stands: its breed's, made bigger for a big bird. */
export function bodyOf(b: { def: ChickenDef }): { centre: number; height: number } {
  const body = BODY[b.def.breed];
  const s = b.def.scale ?? 1;
  return s === 1 ? body : { centre: body.centre * s, height: body.height * s };
}

export const BODY: Record<Breed, { centre: number; height: number }> = {
  rooster: { centre: 24, height: 50 },
  hen: { centre: 21, height: 43 },
  chick: { centre: 12, height: 27 },
};
