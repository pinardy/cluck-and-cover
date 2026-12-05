import type { Skill } from "./ai";
import { ROSTER } from "./roster";
import { DEFAULT_RULES, type Setup } from "./state";
import type { Rules } from "./types";

// The campaign: nine battles up the yard, each a little harder, to Old Spur on the coop roof.
// He calls down before each one. Beat him and he can be picked for any battle after that.

export interface Stage {
  id: string;
  name: string;
  mapId: string;
  /** What Old Spur has to say before it. */
  intro: string;
  foes: string[];
  skill: Skill;
  rules?: Partial<Rules>;
  /** Win in this many turns or fewer, without losing a bird, for the third star. */
  par: number;
  /** More squads besides the foes, for a free-for-all. */
  extraSquads?: string[][];
  /** A CPU squad on the player's side. */
  partners?: string[];
}

export const STAGES: readonly Stage[] = [
  {
    id: "first-light", name: "First light", mapId: "barnyard", foes: ["pip", "dot"], skill: "easy", par: 16,
    intro: "Two chicks and a speckled hen. Start there, and we will see.",
  },
  {
    id: "ripples", name: "Ripples", mapId: "pond", foes: ["shelly", "goldie", "pepper"], skill: "easy", par: 20,
    intro: "Mind your footing at the pond. Most of what goes in there stays in there.",
  },
  {
    id: "the-ridge", name: "Over the ridge", mapId: "cornfield", foes: ["rusty", "pip", "ziggy"], skill: "medium", par: 20,
    intro: "The cornfield has a ridge down the middle. Over it, or through it. Your choice.",
  },
  {
    id: "lights-out", name: "Lights out", mapId: "henhouse", foes: ["goldie", "dot", "shelly"], skill: "medium", par: 22,
    rules: { turnSeconds: 25 },
    intro: "Indoors, in the dark, and no dawdling: twenty-five seconds a turn in here.",
  },
  {
    id: "hay-fever", name: "Hay fever", mapId: "haystacks", foes: ["duke", "pepper", "henrietta"], skill: "medium", par: 22,
    rules: { windScale: 1.4 },
    intro: "It blows hard over the bales today. Watch the arrows.",
  },
  {
    id: "underneath", name: "Underneath", mapId: "burrows", foes: ["ziggy", "shelly", "dot", "pip"], skill: "medium", par: 30,
    intro: "Four of them, down the mole holes. Bring a shovel. Or a dart.",
  },
  {
    id: "thin-ice", name: "Thin ice", mapId: "winter", foes: ["rusty", "goldie", "duke"], skill: "hard", par: 22,
    rules: { weather: "snow" },
    intro: "Careful on the ice. Things that start sliding out there tend to keep going. And it is snowing: holes fill in, a little every turn.",
  },
  {
    id: "old-ways", name: "The old ways", mapId: "cornfield", foes: ["pepper", "ziggy", "henrietta", "goldie"], skill: "hard", par: 26,
    rules: { turnOrder: "weight" },
    intro: "We used to play it this way: whoever has done least goes next. Heavy shots cost you.",
  },
  {
    id: "the-top", name: "The top of the pecking order", mapId: "rooftop", foes: ["oldspur", "duke", "rusty"], skill: "hard", par: 30,
    intro: "So. You made it up here. Come on, then. I have been waiting a long time for this.",
  },
];

export const ENDING =
  "Old Spur sits down on the ridge tiles, out of puff and smiling. “About time,” he says, and hands over the weathervane. He can be picked for any battle now.";

export const SQUAD_SIZE = 3;

/** The battle for a stage. Any foe already in the player's squad is swapped for a bird nobody has. */
export function stageSetup(stage: Stage, squad: string[], seed: number): Setup {
  const taken = new Set(squad.map((id) => id.replace(/\*$/, "")));
  const named = new Set([...stage.foes, ...(stage.extraSquads ?? []).flat()]);
  const spare = ROSTER.map((c) => c.id).filter((id) => !taken.has(id) && !named.has(id));
  // A foe already in the player's squad is swapped for a spare bird, or failing that wears its other feathers.
  const swap = (id: string) => (taken.has(id) ? (spare.shift() ?? `${id}*`) : id);
  const foes = stage.foes.map(swap);
  const extra = (stage.extraSquads ?? []).map((t) => t.map(swap));
  if (stage.partners) {
    // A partner squad fights alongside: it goes between the player and the other side.
    const partners = stage.partners.map(swap);
    return { mapId: stage.mapId, seed, teams: [squad, partners, foes], rules: { ...DEFAULT_RULES, ...stage.rules, sides: [0, 0, 1] } };
  }
  return { mapId: stage.mapId, seed, teams: [squad, foes, ...extra], rules: { ...DEFAULT_RULES, ...stage.rules } };
}

/** Stars for a win: one for winning, two without losing a bird, three for that and within par. */
export function starsFor(stage: Stage, lost: number, turns: number): number {
  if (lost > 0) return 1;
  return turns <= stage.par ? 3 : 2;
}

// Chapter two: beyond the yard. Opens once Old Spur has been beaten; Old Spur rides along and
// calls the battles. It ends with the Gobbler, who has been eating the whole farm's feed.

export const FARM_STAGES: readonly Stage[] = [
  {
    id: "farm-high-water", name: "High water", mapId: "pond", foes: ["puddles", "shelly", "goldie"], skill: "medium", par: 24,
    rules: { swim: true },
    intro: "The tide is up and down all day at the pond. Today a bird that goes in can swim out, if it is quick. Mind the low ground.",
  },
  {
    id: "farm-nest-eggs", name: "Guard the nest", mapId: "barnyard", foes: ["rusty", "dot", "pepper"], skill: "medium", par: 22,
    rules: { nestEggs: true },
    intro: "Each squad has its egg in a nest at its own end. Smash theirs and they are out. Lose yours and so are you.",
  },
  {
    id: "farm-hilltop", name: "The hilltop", mapId: "cornfield", foes: ["duke", "ziggy", "tom"], skill: "medium", par: 24,
    rules: { hill: true, hillTarget: 4, weather: "fog" },
    intro: "There is a flag on the ridge. Stand there alone at the end of a turn and it counts. Four counts wins it. The fog is in: you will not see them coming until they are close.",
  },
  {
    id: "farm-rolling", name: "Rolling hay", mapId: "haystacks", foes: ["henrietta", "pip", "goldie", "pepper"], skill: "hard", par: 34,
    rules: { windScale: 1.2, corn: true },
    intro: "Bales on the slopes and corn to spend. Every hit earns some. Knock a bale loose and watch it go.",
  },
  {
    id: "farm-steel", name: "Ricochet", mapId: "silo", foes: ["rusty", "tom", "dot", "ziggy"], skill: "hard", par: 32,
    rules: { events: true },
    intro: "The silo again, with the farm doing as it likes: gusts, foxes, lightning. Bank a shot off the steel if you have the nerve.",
  },
  {
    id: "farm-meadow", name: "Bee line", mapId: "meadow", foes: ["clover", "scramble", "pepper"], skill: "hard", par: 26,
    intro: "Clover keeps the hives in the meadow, and she has brought Scramble. A blast near a hive lets the bees out, and they go for whoever is nearest. See that it is them. And keep off the honey: you will only hop.",
  },
  {
    id: "farm-gobbler", name: "The Gobbler", mapId: "orchard", foes: ["gobbler"], partners: ["shelly", "duke", "puddles"], skill: "hard", par: 30,
    intro: "So that is where the feed has gone. A turkey the size of a shed. Shelly’s lot will fight with you. Keep clear of its feet.",
  },
];

export const FARM_ENDING =
  "The Gobbler sits down in the orchard with a thump that shakes every apple loose, and does not get up. Old Spur walks round it twice. “Well,” he says. “That is one way to feed the whole farm for a winter.”";
