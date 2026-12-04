import type { Skill } from "./ai";
import type { Stage } from "./campaign";
import { MAPS } from "./maps";
import { makeRandom } from "./rng";
import { ROSTER } from "./roster";
import { PERK_IDS } from "./perks";
import { DEFAULT_RULES, type Setup } from "./state";
import type { ItemId, Rules } from "./types";

// The daily field, survival, and Old Spur's own ladder.

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function shuffled<T>(list: readonly T[], rnd: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface Daily {
  date: string;
  setup: Setup;
  skill: Skill;
  squad: string[];
  foes: string[];
}

/** The first daily field that can be foggy or snowy. */
const NEW_WEATHER_FROM = "2026-12-04";

/** Today's field: the same field, squads and weather for everyone who plays it on this date. */
export function dailyFor(date: string): Daily {
  const seed = hash(`cluck-${date}`);
  const rnd = makeRandom(seed);
  const birds = shuffled(ROSTER.map((c) => c.id), rnd);
  const map = MAPS[Math.floor(rnd() * MAPS.length)];
  const r = rnd();
  // Fog and snow join from the day they were added, taken out of the clear days; earlier fields stay as they were.
  const both = date >= NEW_WEATHER_FROM;
  const weather: Rules["weather"] = r < 0.18 ? "rain" : r < 0.32 ? "night" : both && r < 0.42 ? "fog" : both && r < 0.5 ? "snow" : "clear";
  const squad = birds.slice(0, 3);
  const foes = birds.slice(3, 6);
  return {
    date, squad, foes, skill: "medium",
    setup: { mapId: map.id, seed: seed % 60466176, teams: [squad, foes], rules: { ...DEFAULT_RULES, weather }, first: 0 },
  };
}

/** A win's score: being quick, keeping birds and keeping health all count. Nothing for a loss. */
export function dailyScore(won: boolean, turns: number, kept: number, healthLeft: number): number {
  if (!won) return 0;
  return Math.max(100, 1000 + kept * 150 + Math.round(healthLeft * 300) - turns * 15);
}

/** The date in the player's own time zone, as YYYY-MM-DD. */
export function today(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Survival: one squad, wave after wave. Wounds and items carry over.

export interface SurvivalRun {
  squad: string[];
  wave: number;
  /** Each bird's health, out of its full health; 0 for a bird that is out. */
  health: number[];
  items: Partial<Record<ItemId, number>>[];
  seed: number;
}

export function newRun(squad: string[], seed: number): SurvivalRun {
  return { squad, wave: 1, health: squad.map(() => 1), items: squad.map(() => ({})), seed };
}

export function waveSkill(wave: number): Skill {
  return wave <= 2 ? "easy" : wave <= 5 ? "medium" : "hard";
}

/** The battle for this wave. Birds that are out stay out. */
export function waveSetup(run: SurvivalRun): Setup {
  const rnd = makeRandom(run.seed + run.wave * 7919);
  const count = Math.min(4, 2 + Math.floor((run.wave - 1) / 2));
  const others = shuffled(ROSTER.map((c) => c.id), rnd);
  // The other side wears its alternate feathers, so a bird on both sides can still be told apart.
  const foes = others.slice(0, count).map((id) => (run.squad.includes(id) ? `${id}*` : id));
  const map = MAPS[Math.floor(rnd() * MAPS.length)];
  const alive = run.squad.map((id, i) => ({ id, i })).filter((b) => run.health[b.i] > 0);
  const foeHealth = 1 + 0.06 * (run.wave - 1);
  return {
    mapId: map.id,
    seed: Math.floor(rnd() * 60466176),
    teams: [alive.map((b) => b.id), foes],
    hpLeft: [alive.map((b) => run.health[b.i]), foes.map(() => 1)],
    hp: [[], foes.map((id) => Math.round((ROSTER.find((c) => id.startsWith(c.id))?.hp ?? 100) * foeHealth))],
    itemsEach: [alive.map((b) => run.items[b.i]), foes.map(() => ({}))],
    rules: { ...DEFAULT_RULES, suddenDeath: 30 },
    first: 0,
  };
}

/** Between waves: every bird still standing gets some health back. */
export const WAVE_HEAL = 0.25;

// Old Spur's ladder: playing as him, with two of his choosing, against the yard's best.

export const SPUR_STAGES: readonly Stage[] = [
  {
    id: "spur-dawn-patrol", name: "Dawn patrol", mapId: "barnyard", foes: ["rusty", "henrietta", "dot"], skill: "hard", par: 20,
    intro: "Old Spur: “They all want my roof. Let us remind them why it is mine.”",
  },
  {
    id: "spur-downpour", name: "Downpour", mapId: "pond", foes: ["goldie", "shelly", "pip"], skill: "hard", par: 24,
    rules: { weather: "rain" },
    intro: "Rain on the pond. The ground is slick; a good shove goes a long way.",
  },
  {
    id: "spur-lights-out", name: "No moon", mapId: "henhouse", foes: ["ziggy", "pepper", "duke"], skill: "hard", par: 24,
    rules: { weather: "night" },
    intro: "Night in the henhouse. You will see them when the eggs light the place up.",
  },
  {
    id: "spur-four-ways", name: "Everybody at once", mapId: "haystacks", foes: ["rusty", "pip"], skill: "hard", par: 28,
    extraSquads: [["goldie", "dot"], ["ziggy", "shelly"]],
    intro: "Four squads, one yard. They will go for each other too. Let them.",
  },
  {
    id: "spur-heavy-going", name: "Heavy going", mapId: "winter", foes: ["duke", "goldie", "henrietta", "rusty"], skill: "hard", par: 30,
    rules: { turnOrder: "weight", health: 1.2 },
    intro: "Four of them, on the ice, and turns by weight. Throw light and often.",
  },
  {
    id: "spur-pretenders", name: "The pretenders", mapId: "rooftop", foes: ["rusty", "ziggy", "duke", "pepper"], skill: "hard", par: 32,
    rules: { health: 1.35, weather: "night" },
    intro: "The four of them think they are ready for the roof. At night. Show them they are not.",
  },
];

export const SPUR_ENDING =
  "The pretenders slide off the coop roof one by one, into the mist. Old Spur straightens his crown. “Same time next year,” he says, to nobody in particular.";

// The long road: a squad goes from field to field. After every win it picks one of three perks
// for the whole squad; one loss and the road ends. The other side picks up perks too as it goes.

export interface RoadRun {
  squad: string[];
  /** The battle about to be played, from 1. */
  stage: number;
  /** Perks the squad has picked, in order. Every bird has all of them. */
  perks: string[];
  /** Each bird's health, out of its full health; 0 for a bird that is out. */
  health: number[];
  seed: number;
  /** After a win: the three perks on offer, until one is picked. */
  offers?: string[];
}

/** How many battles make the whole road. */
export const ROAD_LENGTH = 8;

export function newRoad(squad: string[], seed: number): RoadRun {
  return { squad, stage: 1, perks: [], health: squad.map(() => 1), seed };
}

export function roadSkill(stage: number): Skill {
  return stage <= 3 ? "easy" : stage <= 7 ? "medium" : "hard";
}

/** The battle at this stage of the road. */
/** The long road's weather, battle by battle: it gets worse the further you go. */
const ROAD_WEATHER: NonNullable<Rules["weather"]>[] = ["clear", "clear", "rain", "night", "snow", "fog", "rain", "night"];

export function roadSetup(run: RoadRun): Setup {
  const rnd = makeRandom(run.seed + run.stage * 104729);
  // Two of them for the first three battles, three after that, four for the last.
  const count = run.stage <= 3 ? 2 : run.stage <= 7 ? 3 : 4;
  const others = shuffled(ROSTER.map((c) => c.id), rnd);
  const foes = others.slice(0, count).map((id) => (run.squad.includes(id) ? `${id}*` : id));
  // A different field each time, round all of them.
  const fields = shuffled(MAPS, makeRandom(run.seed));
  const map = fields[(run.stage - 1) % fields.length];
  const alive = run.squad.map((id, i) => ({ id, i })).filter((b) => run.health[b.i] > 0);
  // The other side picks up a perk every other stage.
  const foePerks = shuffled(PERK_IDS, rnd).slice(0, Math.floor((run.stage - 1) / 4));
  const weather = ROAD_WEATHER[(run.stage - 1) % ROAD_WEATHER.length];
  return {
    mapId: map.id,
    seed: Math.floor(rnd() * 60466176),
    teams: [alive.map((b) => b.id), foes],
    hpLeft: [alive.map((b) => run.health[b.i]), foes.map(() => 1)],
    perks: [alive.map(() => [...run.perks]), foes.map(() => [...foePerks])],
    rules: { ...DEFAULT_RULES, suddenDeath: 30, weather },
    first: 0,
  };
}

/** Three perks to choose from after a win, picked the same way every time for the same run. */
export function roadOffers(run: RoadRun): string[] {
  const rnd = makeRandom(run.seed + run.stage * 31337);
  // Items and numbers stack; the one-off perks are not offered twice.
  const once = ["heavy", "thick", "steady", "fireproof", "clear"];
  const pool = PERK_IDS.filter((p) => !(once.includes(p) && run.perks.includes(p)));
  return shuffled(pool, rnd).slice(0, 3);
}

/** Between battles on the road: every bird still standing gets some health back, and a bird knocked out comes back weak. */
const ROAD_HEAL = 0.6;
const ROAD_REVIVE = 0.45;

/** The road after a win: health carried on, healed a little, the fallen back on their feet, the next stage, three perks on offer. */
export function roadAfterWin(run: RoadRun, birds: { fit: boolean; health?: number }[]): RoadRun {
  const alive = run.squad.map((_, i) => i).filter((i) => run.health[i] > 0);
  const health = run.health.map(() => ROAD_REVIVE);
  alive.forEach((i, k) => {
    const b = birds[k];
    health[i] = b && b.fit ? Math.min(1, (b.health ?? 0) + ROAD_HEAL) : ROAD_REVIVE;
  });
  const next: RoadRun = { ...run, stage: run.stage + 1, health };
  return { ...next, offers: roadOffers(next) };
}
