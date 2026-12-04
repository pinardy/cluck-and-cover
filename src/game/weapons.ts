import type { ItemId, WeaponDef, WeaponId } from "./types";

// Every bird can throw an egg, as often as it likes. Each also has one signature shot of its
// own, taken from what it does in Pecking Order, and only a few of those to spend per battle.

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  egg: {
    id: "egg", name: "Egg", blurb: "A plain egg. Never runs out.",
    kind: "egg", speed: 11.5, gravity: 1, wind: 1, size: 5, blast: 34, damage: 38, knock: 4.2, weight: 0,
  },
  brunch: {
    id: "brunch", name: "Sunday brunch", blurb: "Three eggs at once, fanned out.",
    kind: "egg", speed: 11.5, gravity: 1, wind: 1, size: 4.5, blast: 27, damage: 28, knock: 3.2, count: 3, spread: 0.09, weight: 40,
  },
  crow: {
    id: "crow", name: "Dawn crow", blurb: "A crow that flies dead straight, wind or no wind, and shoves hard.",
    kind: "crow", speed: 9.5, gravity: 0, wind: 0, size: 9, blast: 22, damage: 22, knock: 9, life: 110, weight: 30,
  },
  cheep: {
    id: "cheep", name: "Cheep shots", blurb: "Five quick cheeps, one after another.",
    kind: "cheep", speed: 12.5, gravity: 0.9, wind: 0.6, size: 3.5, blast: 18, damage: 17, knock: 2.2, count: 5, every: 7, weight: 30,
  },
  clod: {
    id: "clod", name: "Dust bath", blurb: "Piles up a mound of dirt where it lands: a wall, a bridge or a burial.",
    kind: "clod", speed: 11, gravity: 1.1, wind: 0.8, size: 6, blast: 0, damage: 20, knock: 2.6, fill: 42, weight: 20,
  },
  mine: {
    id: "mine", name: "Shell mine", blurb: "Lies where it lands and goes off when somebody walks past.",
    kind: "shard", speed: 10, gravity: 1.1, wind: 0.7, size: 5, blast: 48, damage: 60, knock: 5.8, mine: true, weight: 30,
  },
  boot: {
    id: "boot", name: "Hayloft heavy", blurb: "A cannonball. Short range, a very big hole.",
    kind: "ball", speed: 9.6, gravity: 1.25, wind: 0.45, size: 8, blast: 50, damage: 56, knock: 6.5, weight: 70,
  },
  golden: {
    id: "golden", name: "Golden egg", blurb: "Bounces, rolls, and goes off after three seconds.",
    kind: "golden", speed: 10.5, gravity: 1, wind: 0.8, size: 6, blast: 48, damage: 56, knock: 5.5, bounce: { fuse: 190, keep: 0.5 }, weight: 50,
  },
  quill: {
    id: "quill", name: "Quill dart", blurb: "Burrows through the ground before it goes off. Nowhere is cover.",
    kind: "quill", speed: 13, gravity: 0.85, wind: 0.5, size: 3.5, blast: 30, damage: 44, knock: 4, drill: 110, weight: 50,
  },
  chilli: {
    id: "chilli", name: "Five-alarm chilli", blurb: "Bursts into five hot seeds that scatter and pop.",
    kind: "chilli", speed: 11, gravity: 1, wind: 1, size: 6, blast: 24, damage: 24, knock: 3, cluster: 5, weight: 50,
  },
  decree: {
    id: "decree", name: "Royal decree", blurb: "A crow that carries: dead straight, wind or no wind, and it hits hard.",
    kind: "crow", speed: 10, gravity: 0, wind: 0, size: 11, blast: 34, damage: 42, knock: 10, life: 140, weight: 40,
  },
  edict: {
    id: "edict", name: "Last word", blurb: "Three royal crows, one after another.",
    kind: "crow", speed: 10.5, gravity: 0, wind: 0, size: 11, blast: 30, damage: 32, knock: 9, life: 140, count: 3, every: 12, weight: 70,
  },
  skim: {
    id: "skim", name: "Skipping stone", blurb: "Thrown low over water, it skips up to three times before it lands.",
    kind: "skim", speed: 12.5, gravity: 0.9, wind: 0.5, size: 4.5, blast: 30, damage: 40, knock: 4.5, skims: 3, weight: 30,
  },
  pumpkin: {
    id: "pumpkin", name: "Prize pumpkin", blurb: "Slow, heavy and hardly touched by the wind. Makes a very big hole.",
    kind: "pumpkin", speed: 9.8, gravity: 1.3, wind: 0.25, size: 8.5, blast: 56, damage: 50, knock: 7.2, weight: 80,
  },
  // Second signature shots: one for each bird, unlocked at level 2 in Your flock, picked before a battle.
  softboiled: {
    id: "softboiled", name: "Soft-boiled", blurb: "One egg that bounces once and then goes off.",
    kind: "egg", speed: 11.5, gravity: 1, wind: 1, size: 5, blast: 40, damage: 48, knock: 4.8, bounce: { fuse: 70, keep: 0.45 }, weight: 40,
  },
  wakeup: {
    id: "wakeup", name: "Wake-up call", blurb: "A crow, dead straight, that leaves a fire where it lands.",
    kind: "crow", speed: 9.5, gravity: 0, wind: 0, size: 9, blast: 24, damage: 20, knock: 5, life: 110, burn: 2, weight: 30,
  },
  chirp: {
    id: "chirp", name: "Chirp chain", blurb: "Three bigger cheeps at once, fanned out.",
    kind: "cheep", speed: 12.5, gravity: 0.9, wind: 0.6, size: 4, blast: 24, damage: 26, knock: 3, count: 3, spread: 0.08, weight: 30,
  },
  dustdevil: {
    id: "dustdevil", name: "Dust devil", blurb: "Two smaller mounds of dirt, one after the other.",
    kind: "clod", speed: 11, gravity: 1.1, wind: 0.8, size: 6, blast: 0, damage: 16, knock: 2.4, fill: 30, count: 2, every: 14, weight: 20,
  },
  scatter: {
    id: "scatter", name: "Shell scatter", blurb: "Three small mines at once, fanned out.",
    kind: "shard", speed: 10, gravity: 1.1, wind: 0.7, size: 4.5, blast: 34, damage: 30, knock: 4.2, mine: true, count: 3, spread: 0.12, weight: 35,
  },
  drop: {
    id: "drop", name: "Hayloft drop", blurb: "A cannonball that bores into the ground a little before it goes off.",
    kind: "ball", speed: 9.6, gravity: 1.25, wind: 0.45, size: 8, blast: 44, damage: 50, knock: 6, drill: 40, weight: 70,
  },
  goose: {
    id: "goose", name: "Golden goose", blurb: "Two golden eggs, one after the other, on shorter fuses.",
    kind: "golden", speed: 10.5, gravity: 1, wind: 0.8, size: 5.5, blast: 34, damage: 34, knock: 4.2, bounce: { fuse: 130, keep: 0.5 }, count: 2, every: 16, weight: 55,
  },
  volley: {
    id: "volley", name: "Quill volley", blurb: "Three quills at once, fanned out, burrowing a little.",
    kind: "quill", speed: 13, gravity: 0.85, wind: 0.5, size: 3.5, blast: 22, damage: 24, knock: 3, drill: 50, count: 3, spread: 0.07, weight: 50,
  },
  ghost: {
    id: "ghost", name: "Ghost pepper", blurb: "One fierce chilli: no seeds, a big blast, and it burns.",
    kind: "chilli", speed: 11, gravity: 1, wind: 1, size: 6, blast: 40, damage: 44, knock: 4.5, burn: 3, weight: 50,
  },
  drake: {
    id: "drake", name: "Duck and drake", blurb: "A lighter stone that skips up to five times.",
    kind: "skim", speed: 12.5, gravity: 0.9, wind: 0.5, size: 4.5, blast: 26, damage: 34, knock: 4, skims: 5, weight: 30,
  },
  patch: {
    id: "patch", name: "Pumpkin patch", blurb: "A pumpkin that bursts into three pieces where it lands.",
    kind: "pumpkin", speed: 9.8, gravity: 1.3, wind: 0.25, size: 8, blast: 36, damage: 30, knock: 5, cluster: 3, weight: 75,
  },
  // Clover's: shots that slow the other side down.
  honey: {
    id: "honey", name: "Honey pot", blurb: "Splats honey on everyone near: next turn they walk half as far and cannot jump.",
    kind: "honey", speed: 11, gravity: 1, wind: 0.9, size: 6, blast: 30, damage: 22, knock: 2.4, sticky: true, weight: 35,
  },
  frost: {
    id: "frost", name: "Cold snap", blurb: "Freezes everyone near solid: next turn they cannot walk or jump. Puts fires out.",
    kind: "frost", speed: 11.5, gravity: 1, wind: 1, size: 5.5, blast: 26, damage: 18, knock: 2, freeze: true, weight: 40,
  },
  // Scramble's: shots that move birds about.
  swap: {
    id: "swap", name: "Switcheroo", blurb: "Scramble swaps places with the bird nearest where it lands. Nobody near? Scramble goes there.",
    kind: "swap", speed: 11.5, gravity: 1, wind: 1, size: 5, blast: 18, damage: 14, knock: 1.5, swap: "swap", weight: 40,
  },
  mixup: {
    id: "mixup", name: "Mix-up", blurb: "The two birds nearest where it lands swap places, wherever Scramble is.",
    kind: "swap", speed: 11.5, gravity: 1, wind: 1, size: 5, blast: 18, damage: 14, knock: 1.5, swap: "mix", weight: 40,
  },
};

/** Each bird's second signature shot, by bird. */
export const ALT_SIGNATURE: Partial<Record<string, WeaponId>> = {
  henrietta: "softboiled", rusty: "wakeup", pip: "chirp", dot: "dustdevil", shelly: "scatter", duke: "drop",
  goldie: "goose", ziggy: "volley", pepper: "ghost", puddles: "drake", tom: "patch", clover: "frost", scramble: "mixup",
};

/** What a chilli scatters. Not something a bird can pick. */
export const SEED: WeaponDef = {
  id: "chilli", name: "Seed", blurb: "", kind: "seed", speed: 0, gravity: 1, wind: 1, size: 3, blast: 24, damage: 23, knock: 3, burn: 3, weight: 0,
};

/** Egg golf's ball: an egg that bounces and rolls and never goes off. */
export const GOLF_BALL: WeaponDef = {
  id: "egg", name: "Golf egg", blurb: "Bounces and rolls, and never goes off. Get it in the hole.",
  kind: "egg", speed: 11.5, gravity: 1, wind: 1, size: 4.5, blast: 0, damage: 0, knock: 0, bounce: { fuse: 720, keep: 0.42 }, weight: 0,
};

/** What a crop duster calls in, for the shot buttons; the plane does the rest. */
export const DUSTER: WeaponDef = {
  id: "egg", name: "Crop duster", blurb: "A plane drops six seed bombs in a line. Hold to choose how far away.",
  kind: "seed", speed: 0, gravity: 0, wind: 0, size: 0, blast: 26, damage: 26, knock: 3.5, weight: 60,
};

/** What a crop duster drops. */
export const DUSTER_BOMB: WeaponDef = {
  id: "egg", name: "Seed bomb", blurb: "", kind: "seed", speed: 0, gravity: 1, wind: 1, size: 4, blast: 26, damage: 26, knock: 3.5, weight: 0,
};

/**
 * Dig in first: while the squads build, every throw is a mound of dirt. It flies exactly as an egg does,
 * so the aim guide shows true, and hurts nobody.
 */
export const MOUND: WeaponDef = {
  id: "clod", name: "Mound of dirt", blurb: "While you dig in, every throw piles up a mound of dirt: a wall, a roof or a ramp.",
  kind: "clod", speed: 11.5, gravity: 1, wind: 1, size: 5, blast: 0, damage: 0, knock: 0, fill: 34, weight: 20,
};

/** A lightning strike, in a farm event storm. */
export const LIGHTNING: WeaponDef = {
  id: "egg", name: "Lightning", blurb: "", kind: "ball", speed: 0, gravity: 0, wind: 0, size: 0, blast: 30, damage: 30, knock: 5, burn: 3, weight: 0,
};

/** What a feed drum does when it goes up. */
export const DRUM_BLAST: WeaponDef = {
  id: "egg", name: "Feed drum", blurb: "", kind: "ball", speed: 0, gravity: 0, wind: 0, size: 0, blast: 44, damage: 40, knock: 6.5, weight: 0,
};

interface ItemDef {
  id: ItemId;
  name: string;
  blurb: string;
}

export const ITEMS: Record<ItemId, ItemDef> = {
  boost: { id: "boost", name: "Wing boost", blurb: "A huge leap the way the bird is facing. Usable while retreating, too." },
  nest: { id: "nest", name: "Nest", blurb: "The next blast to reach this bird does no damage, and shoves it half as far." },
  plank: { id: "plank", name: "Plank", blurb: "Lays a plank ahead of the bird, to bridge a gap or roof a hole." },
  twine: { id: "twine", name: "Twine", blurb: "Hooks the ground the way you aim. Swing with walk, climb with aim, let go with jump." },
  shovel: { id: "shovel", name: "Shovel", blurb: "Digs a foxhole straight down where the bird stands, to drop into for cover." },
  decoy: { id: "decoy", name: "Scarecrow", blurb: "Stands a scarecrow up just ahead: it stops shots, soaks up a blast or two, and fools the CPU." },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

/** Pull on every shot per tick, before its own multiplier, and how hard a full wind pushes. */
export const SHOT_GRAVITY = 0.12;
export const WIND_PUSH = 0.032;
/** Ticks of holding fire to reach full power. */
export const CHARGE_TICKS = 96;
/** The weakest and the steepest a bird can aim, in radians above the horizon. */
export const AIM_MIN = -0.5;
export const AIM_MAX = Math.PI / 2;

/** Launch speed of a shot for a given power (0 to 1) and throwing arm. */
export function launchSpeed(w: WeaponDef, arm: number, power: number): number {
  return w.speed * arm * (0.16 + 0.84 * Math.max(0, Math.min(1, power)));
}
