import { registerMap, type MapDef } from "./maps";
import { DEFAULT_RULES, type Setup } from "./state";
import { AIR, HARD, SOIL, carve, fillBelow, fillRect } from "./terrain";
import type { ItemId } from "./types";

// Challenges: short puzzles on small fields of their own. One bird, a few throws, and some
// straw dummies to put down or in the water. Each one is proved solvable by a search in the
// tests (see solve.ts), so none of them is a trick.

export interface Challenge {
  id: string;
  name: string;
  /** What to do, in a sentence. */
  brief: string;
  /** A nudge, shown after a failed try. */
  hint: string;
  bird: string;
  /** Signature shots the bird has. */
  ammo: number;
  items?: Partial<Record<ItemId, number>>;
  /** Throws allowed. */
  throws: number;
  wind: number;
  /** Where the bird starts, and where each dummy stands. */
  at: number;
  dummies: number[];
  /** Each dummy's health. */
  dummyHp: number;
  drums?: number[];
  /** Cannot be done without the bird's signature shot (the tests prove this too). */
  needsShot?: boolean;
  map: MapDef;
}

const W = 1400;
const H = 900;

const field = (id: string, look: string, waterY: number, build: MapDef["build"]): MapDef => {
  const def: MapDef = { id, name: "", blurb: "", w: W, h: H, waterY, windMax: 1, drink: "the water", twist: "", look, build };
  registerMap(def);
  return def;
};

/** Flat ground at this height, falling away at the edges into the water. */
const flat = (y: number) => (x: number) => {
  const edge = Math.min(x, W - 1 - x);
  return edge < 60 ? y + (60 - edge) * 6 : y;
};

export const CHALLENGES: readonly Challenge[] = [
  {
    id: "over-the-wall", name: "Over the wall",
    brief: "Put the dummy behind the wall down with plain eggs. Two throws.",
    hint: "Aim high, around 60°, and use the mark on the power bar to adjust the second throw.",
    bird: "henrietta", ammo: 0, throws: 2, wind: 0, at: 300, dummies: [920], dummyHp: 50,
    map: field("ch-wall", "barnyard", 850, (t) => {
      fillBelow(t, flat(640), SOIL);
      fillRect(t, 700, 380, 744, 640, HARD);
    }),
  },
  {
    id: "into-the-wind", name: "Into the wind",
    brief: "The dummy is up the hill, and the wind is against you. Three eggs.",
    hint: "The wind pushes the egg back the whole way, so aim higher than you think and throw hard.",
    bird: "henrietta", ammo: 0, throws: 3, wind: -0.5, at: 260, dummies: [1060], dummyHp: 50,
    map: field("ch-wind", "haystacks", 850, (t) => {
      fillBelow(t, (x) => flat(650)(x) - 200 / (1 + Math.exp(-(x - 850) / 70)), SOIL);
    }),
  },
  {
    id: "round-the-bend", name: "Round the bend",
    brief: "The dummy is tucked under a roof where no egg can drop on it. One throw.",
    hint: "Goldie’s golden egg bounces and rolls. Land it short of the roof and let it roll in.",
    bird: "goldie", ammo: 1, throws: 1, wind: 0, at: 280, dummies: [1000], dummyHp: 50,
    map: field("ch-bend", "henhouse", 850, (t) => {
      fillBelow(t, flat(640), SOIL);
      fillRect(t, 820, 548, 1120, 572, HARD);
      fillRect(t, 1100, 548, 1140, 640, HARD);
    }),
  },
  {
    id: "through-the-floor", name: "Through the floor",
    brief: "The dummy is shut in a room underground. One throw.",
    hint: "Ziggy’s quill burrows a long way through ground before it goes off. Land it just short of the room.",
    bird: "ziggy", ammo: 1, throws: 1, wind: 0, at: 300, dummies: [950], dummyHp: 40,
    map: field("ch-floor", "burrows", 850, (t) => {
      fillBelow(t, flat(600), SOIL);
      carve(t, 950, 740, 46);
      fillRect(t, 900, 780, 1000, 800, SOIL);
    }),
  },
  {
    id: "spice-rack", name: "Spice rack",
    brief: "Three dummies on a shelf. One chilli.",
    hint: "The chilli bursts into seeds that scatter both ways. Land it in the middle of them.",
    bird: "pepper", ammo: 1, throws: 1, wind: 0, at: 300, dummies: [880, 940, 1000], dummyHp: 24,
    map: field("ch-spice", "cornfield", 850, (t) => {
      fillBelow(t, flat(660), SOIL);
      fillRect(t, 840, 540, 1050, 556, HARD);
      fillRect(t, 930, 556, 950, 660, HARD);
    }),
  },
  {
    id: "splash", name: "Splash",
    brief: "Three dummies on the jetty. Knock them all in. Three throws.",
    hint: "Rusty’s crow flies dead straight and shoves hard. Aim it low along the jetty.",
    bird: "rusty", ammo: 3, throws: 3, wind: 0, at: 300, dummies: [740, 800, 880], dummyHp: 50,
    map: field("ch-splash", "pond", 790, (t) => {
      fillBelow(t, (x) => (x < 540 ? flat(640)(x) : H), SOIL);
      fillRect(t, 520, 640, 940, 652, HARD);
    }),
  },
  {
    id: "domino", name: "Domino",
    brief: "Two dummies, a feed drum, and a long drop. One egg.",
    hint: "Hit the drum, not the dummies.",
    bird: "henrietta", ammo: 0, throws: 1, wind: 0, at: 300, dummies: [872, 952], dummyHp: 40, drums: [912],
    map: field("ch-domino", "barnyard", 780, (t) => {
      fillBelow(t, (x) => (x < 560 ? flat(640)(x) : H), SOIL);
      fillRect(t, 858, 600, 966, 612, HARD);
      // A post under the middle, so the shelf is plainly held up.
      fillRect(t, 905, 612, 919, 780, HARD);
      void AIR;
    }),
  },
  {
    id: "trade-places", name: "Trade places",
    brief: "The dummy is down a pit, where nothing can knock it out. Get it in the water. One Switcheroo, then one egg.",
    hint: "Scramble’s Switcheroo swaps her with the bird nearest where it lands. Swap the dummy out onto the jetty, then knock it off.",
    bird: "scramble", ammo: 1, throws: 2, wind: 0, at: 322, needsShot: true, dummies: [800], dummyHp: 120,
    map: field("ch-trade", "pond", 790, (t) => {
      fillBelow(t, (x) => (x < 520 ? H : flat(600)(x)), SOIL);
      // The jetty Scramble stands on, out over the water.
      fillRect(t, 220, 640, 334, 652, HARD);
      // The pit, with the dummy at the bottom.
      fillRect(t, 750, 600, 850, 720, AIR);
    }),
  },
  {
    id: "pop-over", name: "Pop over",
    brief: "The dummy is hard up against the far side of the barn, where no egg can drop on it from here. One Switcheroo, then one egg.",
    hint: "With nobody near where it lands, a Switcheroo takes Scramble there herself. Land it well past the barn, then throw back at the dummy.",
    bird: "scramble", ammo: 1, throws: 2, wind: 0, at: 260, needsShot: true, dummies: [1010], dummyHp: 30,
    map: field("ch-pop", "barnyard", 850, (t) => {
      fillBelow(t, flat(640), SOIL);
      fillRect(t, 700, 380, 960, 640, HARD);
    }),
  },
];

export function challengeById(id: string): Challenge | undefined {
  return CHALLENGES.find((c) => c.id === id);
}

export function challengeSetup(c: Challenge): Setup {
  return {
    mapId: c.map.id,
    seed: 1,
    teams: [[c.bird], c.dummies.map(() => "dummy")],
    at: [[c.at], c.dummies],
    hp: [[], c.dummies.map(() => c.dummyHp)],
    ammo: [[c.ammo], c.dummies.map(() => 0)],
    items: [c.items ?? {}, {}],
    drums: c.drums ?? [],
    first: 0,
    rules: { ...DEFAULT_RULES, turnSeconds: 0, crateEvery: 0, suddenDeath: 9999, fixedWind: c.wind, retreatSeconds: 0, fury: false },
  };
}
