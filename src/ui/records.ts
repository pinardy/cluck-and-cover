import { CHALLENGES, MAPS, ROAD_LENGTH, ROSTER, SPUR_STAGES, STAGES, baseId, type ItemId, type RoadRun, type Skill, type SurvivalRun, RUSH_STAGES, type RushRun } from "../game";
import type { Tourney } from "./Tourney";

// What has been played on this device: totals, each bird's record, the campaign's stars, the
// challenges done, and achievements. Kept in localStorage; losing it loses nothing but records.

interface BirdRecord {
  played: number;
  won: number;
  dealt: number;
  outs: number;
  best: number;
  /** Throws of each kind, for a favourite shot. */
  eggs?: number;
  sigs?: number;
}

/** One battle in the history on the records screen. */
interface Result1 {
  at: string;
  mode: BattleReport["mode"];
  mapId: string;
  won: boolean;
  squad: string[];
  dealt: number;
}

export interface Records {
  battles: number;
  wins: number;
  birds: Record<string, BirdRecord>;
  /** Wins on each field. */
  mapWins: Record<string, number>;
  /** Achievement id, and the day it was earned. */
  unlocked: Record<string, string>;
  campaign: { squad: string[]; stars: Record<string, number>; beaten: boolean };
  /** Challenge id, and the fewest throws it has been done in. */
  challenges: Record<string, number>;
  items: Record<ItemId, number>;
  /** The daily field: best score for each date played, and the run of days in a row. */
  daily: Record<string, number>;
  streak: { last: string; days: number };
  /** The daily field: how many times each date's has been played, won or not. */
  dailyTries: Record<string, number>;
  /** Survival: the most waves cleared. */
  survivalBest: number;
  /** Birds whose alternate feathers have been earned. */
  feathers: string[];
  /** Fields drawn in the editor: a name and the field code. */
  fields: { name: string; code: string }[];
  /** Old Spur's own ladder has been finished. */
  spurDone: boolean;
  /** Puzzles made here or played from a code: the code, its name, whether it was made here, and the fewest throws. */
  puzzles: { name: string; code: string; mine?: boolean; best?: number }[];
  /** A tournament under way. */
  tourney: Tourney | null;
  /** Hats earned, and the one each bird wears. */
  hats: string[];
  worn: Record<string, string>;
  /** A survival run stopped between waves, to carry on later. */
  survivalRun: SurvivalRun | null;
  /** The last battles played, newest first. */
  history?: Result1[];
  /** Your flock: each bird's experience, and the perks it has picked as it levelled up. */
  flock: Record<string, { xp: number; perks: string[] }>;
  /** Egg golf: the fewest throws on each field. */
  golf: Record<string, number>;
  /** Egg golf: where the egg stopped, throw by throw, on the best round of each field's hole. */
  golfGhost?: Record<string, { x: number; y: number }[]>;
  /** Egg golf: the best nine-hole round, against par. */
  golfCourse?: number;
  /** The long road: a run under way, and the most battles won on one. */
  road: RoadRun | null;
  roadBest: number;
  /** Boss rush: a rush under way, and the most fights won on one. */
  rush: RushRun | null;
  rushBest: number;
  /** The adaptive CPU's level, from 0 (easy) to 2 (hard): up after a win against it, down after a loss. */
  adapt: number;
}

export interface Achievement {
  id: string;
  name: string;
  how: string;
}

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: "first-win", name: "First blood", how: "Win a battle." },
  { id: "clean-sweep", name: "Not a feather out of place", how: "Win without losing a bird." },
  { id: "hat-trick", name: "Three in one", how: "Knock out three birds with one throw." },
  { id: "splashdown", name: "Splashdown", how: "Knock a bird into the drink." },
  { id: "century", name: "Century", how: "Do 100 damage with one throw." },
  { id: "domino", name: "Domino effect", how: "Knock a bird out with a feed drum." },
  { id: "handy", name: "Handy", how: "Use a wing boost, a nest and a plank." },
  { id: "hard-win", name: "Hard as nails", how: "Beat the CPU on Hard." },
  { id: "grand-tour", name: "Grand tour", how: "Win on every field." },
  { id: "top", name: "Top of the pecking order", how: "Beat Old Spur at the end of the campaign." },
  { id: "gold-stars", name: "Gold stars", how: "Get three stars on every stage of the campaign." },
  { id: "puzzled-out", name: "Puzzled out", how: "Finish every challenge." },
  { id: "daily", name: "Same time tomorrow", how: "Win the daily field." },
  { id: "week", name: "Every day this week", how: "Win the daily field seven days in a row." },
  { id: "survivor", name: "Survivor", how: "Clear five waves in survival." },
  { id: "peck-off", name: "Peck off", how: "Peck a bird into the drink." },
  { id: "old-king", name: "Long live the king", how: "Finish Old Spur’s own ladder." },
  { id: "under-par", name: "Under par", how: "Finish a hole of egg golf under par." },
  { id: "king-hill", name: "King of the hill", how: "Win a game of king of the hill." },
  { id: "giant-slayer", name: "Giant slayer", how: "Beat the Gobbler in a boss raid." },
  { id: "road-end", name: "End of the road", how: "Win every battle on the long road." },
  { id: "rush-end", name: "Boss of bosses", how: "Win all five fights of a boss rush." },
  { id: "veteran", name: "Veteran", how: "Get a bird to level 4 in Your flock." },
];

const KEY = "cluck-and-cover:records";
const ROSTER_IDS = new Set(ROSTER.map((c) => c.id));

export function emptyRecords(): Records {
  return {
    battles: 0, wins: 0, birds: {}, mapWins: {}, unlocked: {},
    campaign: { squad: [], stars: {}, beaten: false },
    challenges: {}, items: { boost: 0, nest: 0, plank: 0, twine: 0, shovel: 0, decoy: 0 },
    daily: {}, streak: { last: "", days: 0 }, dailyTries: {}, survivalBest: 0, feathers: [], fields: [], spurDone: false, survivalRun: null, puzzles: [], tourney: null, hats: [], worn: {},
    flock: {}, golf: {}, road: null, roadBest: 0, rush: null, rushBest: 0, adapt: 1,
  };
}

export function loadRecords(): Records {
  try {
    return loadRecordsFrom(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Records>);
  } catch {
    return emptyRecords();
  }
}

/** Records from saved data, with anything missing (from an older version) filled in. */
// Your flock: birds earn experience in battle and level up; each level offers a choice of two perks.

/** Experience needed for each level. */
export const LEVELS = [100, 260, 480, 760, 1100];
/** The level at which a bird can take its second signature shot into battle. */
export const ALT_LEVEL = 2;
/** The two perks each level offers. */
export const LEVEL_CHOICES: [string, string][] = [["legs", "arm"], ["tough", "ammo"], ["nest", "twine"], ["heavy", "steady"], ["fireproof", "clear"]];
/** From this level a bird's shots sparkle, and it counts as a veteran. */
export const SPARKLE_LEVEL = 4;

export const levelOf = (xp: number) => LEVELS.filter((n) => xp >= n).length;

/** Experience a bird earns from one battle. */
function xpFor(b: { dealt: number; outs: number; fit: boolean }, won: boolean): number {
  return Math.round(12 + b.dealt / 6 + b.outs * 12 + (won ? 20 : 0) + (b.fit ? 5 : 0));
}

/** Battles where your birds earn experience and use their perks. */
const FLOCK_MODES = new Set(["cpu", "ffa", "teams", "hill", "raid", "road", "rush", "survival", "campaign", "daily"]);
/** Battles where perks are used (not in the campaign or the daily field, which are the same for everybody). */
export const PERK_MODES = new Set(["cpu", "ffa", "teams", "hill", "raid", "road", "rush"]);

export function loadRecordsFrom(saved: Partial<Records>): Records {
  const blank = emptyRecords();
  return { ...blank, ...saved, flock: { ...saved.flock }, golf: { ...saved.golf }, dailyTries: { ...blank.dailyTries, ...saved.dailyTries }, campaign: { ...blank.campaign, ...saved.campaign }, items: { ...blank.items, ...saved.items }, streak: { ...blank.streak, ...saved.streak } };
}

export function saveRecords(r: Records) {
  try {
    localStorage.setItem(KEY, JSON.stringify(r));
  } catch {
    /* private browsing: records last for this visit only */
  }
}

/** What a battle hands back when it is over, for the records. */
export interface BattleReport {
  mode: "cpu" | "pass" | "campaign" | "challenge" | "daily" | "survival" | "online" | "ffa" | "teams" | "practice" | "tourney" | "puzzle" | "hill" | "raid" | "road" | "rush" | "golf";
  skill: Skill;
  mapId: string;
  /** The squad that won, or -1. */
  winner: number;
  /** In a team battle, every squad on the winning side. */
  winners?: number[];
  /** Squads played by a person. */
  people: number[];
  birds: { id: string; team: number; fit: boolean; dealt: number; outs: number; best: number; eggs?: number; sigs?: number; health?: number; items?: Partial<Record<ItemId, number>> }[];
  /** Turns the battle took. */
  turns?: number;
  /** Things done by a person's bird during the battle. */
  feats: { hatTrick: boolean; splash: boolean; domino: boolean; peckOff?: boolean };
  items: ItemId[];
  /** Campaign stage and stars, or challenge and throws used, when it was one of those. */
  stage?: { id: string; stars: number };
  challenge?: { id: string; throws: number; done: boolean };
  /** The daily field: its date and the score. */
  daily?: { date: string; score: number };
  /** Survival: waves cleared so far in this run. */
  waves?: number;
  /** Egg golf: throws taken and par, when the hole was finished. */
  golf?: { strokes: number; par: number; holed: boolean; all?: number[]; down?: boolean[]; path?: { x: number; y: number }[] };
  /** Boss rush: fights won on this rush. */
  rush?: number;
  /** The long road: battles won on this run. */
  road?: number;
  /** A golf course finished: its score against par. */
  course?: number;
}

/** The day before a YYYY-MM-DD date. */
export function dayBefore(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Folds a finished battle into the records. Returns the new records, and any achievements it earned. */
export function record(prev: Records, rep: BattleReport): { next: Records; earned: Achievement[] } {
  const r: Records = JSON.parse(JSON.stringify(prev));
  const winners = rep.winners?.length ? rep.winners : [rep.winner];
  const won = rep.people.some((p) => winners.includes(p));
  if (rep.mode !== "challenge" && rep.mode !== "practice" && rep.mode !== "golf") {
    r.battles++;
    if (won) {
      r.wins++;
      r.mapWins[rep.mapId] = (r.mapWins[rep.mapId] ?? 0) + 1;
    }
    for (const b of rep.birds) {
      if (!rep.people.includes(b.team)) continue;
      const br = (r.birds[baseId(b.id)] ??= { played: 0, won: 0, dealt: 0, outs: 0, best: 0 });
      br.played++;
      if (winners.includes(b.team)) br.won++;
      br.dealt += b.dealt;
      br.outs += b.outs;
      br.best = Math.max(br.best, b.best);
      br.eggs = (br.eggs ?? 0) + (b.eggs ?? 0);
      br.sigs = (br.sigs ?? 0) + (b.sigs ?? 0);
    }
    // The history: the last few battles, newest first.
    const mine = rep.birds.filter((b) => rep.people.includes(b.team));
    r.history = [
      { at: new Date().toISOString(), mode: rep.mode, mapId: rep.mapId, won, squad: mine.map((b) => baseId(b.id)), dealt: mine.reduce((a, b) => a + b.dealt, 0) },
      ...(r.history ?? []),
    ].slice(0, 20);
  }
  // Experience for your flock.
  if (FLOCK_MODES.has(rep.mode)) {
    for (const b of rep.birds) {
      if (!rep.people.includes(b.team)) continue;
      const id = baseId(b.id);
      if (!ROSTER_IDS.has(id)) continue;
      const f = (r.flock[id] ??= { xp: 0, perks: [] });
      f.xp += xpFor(b, winners.includes(b.team));
    }
  }
  for (const item of rep.items) r.items[item]++;
  if (rep.stage) r.campaign.stars[rep.stage.id] = Math.max(r.campaign.stars[rep.stage.id] ?? 0, rep.stage.stars);
  // Winning a campaign stage earns each bird in the squad its alternate feathers.
  if (rep.stage && rep.stage.stars > 0) {
    for (const b of rep.birds) if (rep.people.includes(b.team) && !r.feathers.includes(baseId(b.id))) r.feathers.push(baseId(b.id));
  }
  if (rep.stage && rep.stage.id === SPUR_STAGES[SPUR_STAGES.length - 1].id && rep.stage.stars > 0) r.spurDone = true;
  if (rep.daily) r.dailyTries[rep.daily.date] = (r.dailyTries[rep.daily.date] ?? 0) + 1;
  if (rep.daily && rep.daily.score > 0) {
    r.daily[rep.daily.date] = Math.max(r.daily[rep.daily.date] ?? 0, rep.daily.score);
    if (r.streak.last !== rep.daily.date) r.streak = { last: rep.daily.date, days: r.streak.last === dayBefore(rep.daily.date) ? r.streak.days + 1 : 1 };
  }
  if (rep.waves !== undefined) r.survivalBest = Math.max(r.survivalBest, rep.waves);
  if (rep.golf?.holed) {
    // A new best on this hole: keep its throws as the ghost to play against.
    if (rep.golf.strokes < (r.golf[rep.mapId] ?? 99) && rep.golf.path) r.golfGhost = { ...r.golfGhost, [rep.mapId]: rep.golf.path };
    r.golf[rep.mapId] = Math.min(r.golf[rep.mapId] ?? 99, rep.golf.strokes);
  }
  if (rep.course !== undefined) r.golfCourse = Math.min(r.golfCourse ?? 999, rep.course);
  if (rep.road !== undefined) r.roadBest = Math.max(r.roadBest, rep.road);
  if (rep.rush !== undefined) r.rushBest = Math.max(r.rushBest, rep.rush);
  if (rep.stage && rep.stage.id === STAGES[STAGES.length - 1].id && rep.stage.stars > 0) r.campaign.beaten = true;
  if (rep.challenge?.done) {
    const puzzle = r.puzzles.find((p) => `puzzle-${p.code}` === rep.challenge!.id || rep.challenge!.id === puzzleIdOf(p.code));
    if (puzzle) puzzle.best = Math.min(puzzle.best ?? 99, rep.challenge.throws);
    else r.challenges[rep.challenge.id] = Math.min(r.challenges[rep.challenge.id] ?? 99, rep.challenge.throws);
  }

  const mine = rep.birds.filter((b) => rep.people.includes(b.team));
  const lost = mine.some((b) => !b.fit);
  const earned = new Set<string>();
  if (won && rep.mode !== "challenge") earned.add("first-win");
  if (won && rep.mode !== "challenge" && !lost) earned.add("clean-sweep");
  if (rep.feats.hatTrick) earned.add("hat-trick");
  if (rep.feats.splash) earned.add("splashdown");
  if (rep.feats.domino) earned.add("domino");
  if (mine.some((b) => b.best >= 100)) earned.add("century");
  if ((["boost", "nest", "plank"] as const).every((i) => r.items[i] > 0)) earned.add("handy");
  if (won && (rep.mode === "cpu" || rep.mode === "campaign") && rep.skill === "hard") earned.add("hard-win");
  if (MAPS.every((m) => (r.mapWins[m.id] ?? 0) > 0)) earned.add("grand-tour");
  if (r.campaign.beaten) earned.add("top");
  if (STAGES.every((s) => (r.campaign.stars[s.id] ?? 0) >= 3)) earned.add("gold-stars");
  if (CHALLENGES.every((c) => r.challenges[c.id] !== undefined)) earned.add("puzzled-out");
  if (rep.daily && rep.daily.score > 0) earned.add("daily");
  if (r.streak.days >= 7) earned.add("week");
  if (r.survivalBest >= 5) earned.add("survivor");
  if (rep.feats.peckOff) earned.add("peck-off");
  if (r.spurDone) earned.add("old-king");
  if (rep.golf?.holed && rep.golf.strokes < rep.golf.par) earned.add("under-par");
  if (won && rep.mode === "hill") earned.add("king-hill");
  if ((won && rep.mode === "raid") || (rep.stage?.id === "farm-gobbler" && rep.stage.stars > 0)) earned.add("giant-slayer");
  if (r.roadBest >= ROAD_LENGTH) earned.add("road-end");
  if (r.rushBest >= RUSH_STAGES.length) earned.add("rush-end");
  if (Object.values(r.flock).some((f) => levelOf(f.xp) >= SPARKLE_LEVEL)) earned.add("veteran");

  const fresh = ACHIEVEMENTS.filter((a) => earned.has(a.id) && !r.unlocked[a.id]);
  const today = new Date().toISOString().slice(0, 10);
  for (const a of fresh) r.unlocked[a.id] = today;
  return { next: r, earned: fresh };
}

// Field codes: a field's short name and its seed, so a field can be passed on and played again.

const SHORT: Record<string, string> = {
  barnyard: "BARN", cornfield: "CORN", henhouse: "HENS", rooftop: "ROOF", pond: "POND", burrows: "MOLE", haystacks: "HAYS", winter: "SNOW", orchard: "ORCH", silo: "SILO", meadow: "BEES",
};

const SEED_LIMIT = 36 ** 5;
export const newSeed = () => Math.floor(Math.random() * SEED_LIMIT);

export function fieldCode(mapId: string, seed: number): string {
  return `${SHORT[mapId] ?? "BARN"}-${seed.toString(36).toUpperCase().padStart(5, "0")}`;
}

export function readFieldCode(code: string): { mapId: string; seed: number } | null {
  const m = /^\s*([A-Za-z]{4})\s*-?\s*([0-9A-Za-z]{1,5})\s*$/.exec(code);
  if (!m) return null;
  const mapId = Object.keys(SHORT).find((k) => SHORT[k] === m[1].toUpperCase());
  const seed = parseInt(m[2], 36);
  if (!mapId || Number.isNaN(seed)) return null;
  return { mapId, seed };
}

/** A puzzle's challenge id, as the battle screen reports it. */
function puzzleIdOf(code: string): string {
  let h = 2166136261;
  for (let i = 0; i < code.length; i++) h = Math.imul(h ^ code.charCodeAt(i), 16777619);
  return `puzzle-${(h >>> 0).toString(36)}`;
}
