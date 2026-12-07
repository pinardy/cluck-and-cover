import { registerMap, type MapDef } from "./maps";
import { DEFAULT_RULES, type Setup } from "./state";
import { AIR, HARD, SOIL, carve, fillBelow, fillRect } from "./terrain";
import type { ItemId } from "./types";

/** Each throw's facing, aim, ticks held and shot (0 egg, 1 signature), and ticks walked first, if any (less than 0 to the left). */
export type Way = [facing: 1 | -1, aim: number, hold: number, weapon: 0 | 1, walk?: number][];

// Challenges: short puzzles on small fields of their own. One bird, a few throws, and some
// straw dummies to put down or in the water. Each keeps a way through, found by a search (see
// solve.ts), and the tests play it, so none of them is a trick.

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
  /** The bird's own health, if not its usual. */
  hp?: number;
  drums?: number[];
  /** Cannot be done without the bird's signature shot (the tests prove this too). */
  needsShot?: boolean;
  /** Cannot be done without walking somewhere first (the tests prove this too). */
  needsWalk?: boolean;
  /** The bird's perks: "alt" for its second signature shot. */
  perks?: string[];
  /** Cannot be done with the bird's first signature shot either, only its second (the tests prove this too). */
  onlyAlt?: boolean;
  /** What the dummies are: straw dummies that stand there, straw bullies that come and peck, or straw lobbers that throw back. */
  foe?: "dummy" | "bully" | "lobber";
  /** A way through, for "Show me". Found by the solver; the tests play it. */
  way?: Way;
  map: MapDef;
}

const W = 1400;
const H = 900;

const field = (id: string, look: string, waterY: number, build: MapDef["build"], more: Partial<MapDef> = {}): MapDef => {
  const def: MapDef = { id, name: "", blurb: "", w: W, h: H, waterY, windMax: 1, drink: "the water", twist: "", look, build, ...more };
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
    way: [[1, 1.12, 78, 0], [1, 1.06, 74, 0]],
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
    way: [[1, 0.84, 96, 0], [1, 0.7, 96, 0]],
    brief: "The dummy is up the hill, and the wind is against you. Three eggs.",
    hint: "The wind pushes the egg back the whole way, so aim higher than you think and throw hard.",
    bird: "henrietta", ammo: 0, throws: 3, wind: -0.5, at: 260, dummies: [1060], dummyHp: 50,
    map: field("ch-wind", "haystacks", 850, (t) => {
      fillBelow(t, (x) => flat(650)(x) - 200 / (1 + Math.exp(-(x - 850) / 70)), SOIL);
    }),
  },
  {
    id: "round-the-bend", name: "Round the bend",
    way: [[1, 0.92, 74, 1]],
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
    way: [[1, 0.14, 94, 1]],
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
    way: [[1, 0.64, 96, 1]],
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
    way: [[1, -0.02, 24, 1], [1, 0.46, 66, 0]],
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
    way: [[1, 0.24, 96, 0]],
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
    way: [[1, 1, 60, 1], [-1, 1.18, 80, 0]],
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
    way: [[1, 1.06, 96, 1], [-1, 0.38, 30, 0]],
    brief: "The dummy is hard up against the far side of the barn, where no egg can drop on it from here. One Switcheroo, then one egg.",
    hint: "With nobody near where it lands, a Switcheroo takes Scramble there herself. Land it well past the barn, then throw back at the dummy.",
    bird: "scramble", ammo: 1, throws: 2, wind: 0, at: 260, needsShot: true, dummies: [1010], dummyHp: 30,
    map: field("ch-pop", "barnyard", 850, (t) => {
      fillBelow(t, flat(640), SOIL);
      fillRect(t, 700, 380, 960, 640, HARD);
    }),
  },
  {
    id: "stand-off", name: "Stand-off",
    way: [[1, 0.04, 84, 1], [1, -0.2, 68, 0]],
    brief: "A straw bully is coming to peck Clover off the cliff. Stop it before it gets there. Two throws.",
    hint: "Clover’s honey pot sticks a bird’s feet: on its next turn it only gets half as far. Splat the bully first, then finish it.",
    bird: "clover", ammo: 1, throws: 2, wind: 0, at: 300, dummies: [460], dummyHp: 50, foe: "bully", needsShot: true,
    map: field("ch-standoff", "meadow", 850, (t) => {
      fillBelow(t, (x) => (x < 288 ? H : flat(640)(x)), SOIL);
    }),
  },
  {
    id: "cold-feet", name: "Cold feet",
    way: [[1, -0.2, 90, 1], [1, -0.4, 52, 0]],
    brief: "The bully is almost on top of Clover. Honey will not hold it back from here. Two throws.",
    hint: "A cold snap freezes a bird solid: on its next turn it cannot take a single step. It is Clover’s second shot.",
    // Not marked as needing the cold snap: an egg at Clover's own feet digs a pit the bully drops into,
    // just out of reach, and a second egg finishes it there. A fair way through too.
    bird: "clover", perks: ["alt"], ammo: 1, throws: 2, wind: 0, at: 300, dummies: [362], dummyHp: 50, foe: "bully",
    map: field("ch-cold", "winter", 850, (t) => {
      fillBelow(t, (x) => (x < 288 ? H : flat(640)(x)), SOIL);
    }),
  },
  {
    id: "musical-chairs", name: "Musical chairs",
    way: [[-1, 0.04, 92, 0], [1, -0.4, 6, 1], [-1, 1.2, 28, 0]],
    brief: "One dummy out on the jetty, one down a hole right beside Scramble. Both in the water. Three throws, one of them a Mix-up.",
    hint: "A Mix-up swaps the two birds nearest where it lands, Scramble too if she is one of them. Get the one in the hole up to the cliff edge.",
    bird: "scramble", perks: ["alt"], ammo: 1, throws: 3, wind: 0, at: 670, dummies: [300, 768], dummyHp: 120, needsShot: true,
    map: field("ch-chairs", "pond", 790, (t) => {
      fillBelow(t, (x) => (x < 656 ? H : flat(600)(x)), SOIL);
      // The jetty, and the hole.
      fillRect(t, 220, 640, 330, 652, HARD);
      fillRect(t, 748, 600, 788, 660, AIR);
    }),
  },
  {
    id: "minefield", name: "Minefield",
    way: [[1, 0.3, 96, 1], [1, 0.04, 88, 0]],
    brief: "A straw bully is marching on Shelly, and two eggs will not stop it. Two throws.",
    hint: "A shell mine lies where it lands and goes off when somebody walks past. Put one in the bully’s way, then finish it with an egg.",
    bird: "shelly", ammo: 1, throws: 2, wind: 0, at: 300, dummies: [700], dummyHp: 80, foe: "bully", needsShot: true,
    map: field("ch-mines", "barnyard", 850, (t) => {
      fillBelow(t, (x) => (x < 288 ? H : flat(640)(x)), SOIL);
    }),
  },
  {
    id: "pincer", name: "Pincer",
    way: [[1, 0.18, 94, 1], [-1, -0.32, 68, 1]],
    brief: "Two straw bullies, one each side, and an egg will not stop either. Two throws.",
    hint: "Each bully walks straight at Shelly on its turn. A shell mine in each one’s way does it, so long as it lies where they will walk past.",
    bird: "shelly", ammo: 2, throws: 2, wind: 0, at: 700, dummies: [380, 1020], dummyHp: 50, foe: "bully", needsShot: true,
    map: field("ch-pincer", "cornfield", 850, (t) => {
      fillBelow(t, flat(640), SOIL);
    }),
  },
  {
    id: "crossfire", name: "Crossfire",
    way: [[1, 0.34, 96, 1], [-1, 0.36, 96, 1]],
    brief: "Two straw lobbers have Duke between them, and two of their eggs will finish him. Two throws.",
    hint: "An egg will not put a lobber down, and there is no time for two each. Duke’s hayloft heavy hits hard enough for one each.",
    bird: "duke", ammo: 2, throws: 2, wind: 0, at: 700, dummies: [300, 1100], dummyHp: 50, hp: 60, foe: "lobber", needsShot: true,
    map: field("ch-crossfire", "haystacks", 850, (t) => {
      const hill = (x: number, at: number) => 40 * Math.exp(-(((x - at) / 70) ** 2));
      fillBelow(t, (x) => flat(640)(x) - hill(x, 300) - hill(x, 1100), SOIL);
    }),
  },
  {
    id: "take-cover", name: "Take cover",
    way: [[1, 0.22, 90, 0, 96], [1, 0.18, 96, 0]],
    brief: "One egg from the straw lobber and Dot is done, and it takes two of hers to put it down. Two throws.",
    hint: "The lobber throws high, at wherever Dot stands, and never minds what is in the way. Walk under the shelter before you throw.",
    bird: "dot", ammo: 0, throws: 2, wind: 0, at: 250, dummies: [820], dummyHp: 50, hp: 30, foe: "lobber", needsWalk: true,
    map: field("ch-cover", "henhouse", 850, (t) => {
      fillBelow(t, flat(640), SOIL);
      // The shelter: a roof on its own, high enough to walk under.
      fillRect(t, 400, 530, 540, 544, HARD);
    }),
  },
];

/** The fewest throws the challenge is known to take: its way through's. Can be fewer than it allows. */
export const targetOf = (c: Challenge): number => c.way?.length ?? c.throws;

export function challengeById(id: string): Challenge | undefined {
  return CHALLENGES.find((c) => c.id === id);
}

export function challengeSetup(c: Challenge): Setup {
  return {
    mapId: c.map.id,
    seed: 1,
    teams: [[c.bird], c.dummies.map(() => c.foe ?? "dummy")],
    perks: [[c.perks ?? []], []],
    at: [[c.at], c.dummies],
    hp: [c.hp ? [c.hp] : [], c.dummies.map(() => c.dummyHp)],
    ammo: [[c.ammo], c.dummies.map(() => 0)],
    items: [c.items ?? {}, {}],
    drums: c.drums ?? [],
    first: 0,
    rules: { ...DEFAULT_RULES, turnSeconds: 0, crateEvery: 0, suddenDeath: 9999, fixedWind: c.wind, retreatSeconds: 0, fury: false },
  };
}
