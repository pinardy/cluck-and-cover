import type { Player } from "../Battle";
// What a battle shows and hears, worked out from the match: the HUD, the held controls, tips, sounds.
import { building, canMove, peckTarget, signatureOf, turnQueue, roundQueue, weaponOf, PERSONALITIES, chickenById, type Personality, type GameEvent, type Input, type ItemId, type Match, type Setup, type WeaponId } from "../../game";
import { play, type SfxName } from "../../sounds";

/** What can be said to the other player online. A fixed list: nothing typed travels. */
export const EMOTES = ["Cluck!", "Nice shot", "Ouch", "Oops", "Bwak?!", "Good game"];

/** Items' names, short enough to sit under their icons. */
export const ITEM_SHORT: Record<ItemId, string> = { boost: "Boost", nest: "Nest", plank: "Plank", twine: "Twine", shovel: "Shovel", decoy: "Scarecrow" };

/** How a CPU squad plays: a personality picked from the battle's seed, except where the battle is a set piece. */
export function personaOf(setup: Setup, team: number, mode?: string): Personality {
  if (mode === "campaign" || mode === "challenge" || mode === "puzzle" || mode === "practice" || mode === "golf") return "steady";
  if (setup.teams[team]?.some((id) => chickenById(id).specials)) return "steady";
  return PERSONALITIES[(setup.seed + team * 7) % PERSONALITIES.length];
}
export const PERSONA_NAME: Record<Personality, string> = { steady: "", reckless: "Reckless", careful: "Careful", trickster: "Trickster" };

/** A one-time tip for something new happening to one of a person's birds. */
export function tipFor(e: GameEvent, m: Match, mine: (bird: number) => boolean): { id: string; text: string } | null {
  switch (e.type) {
    case "fury":
      return mine(e.bird) ? { id: "fury", text: "Fury full! This bird’s next signature shot goes as a super one: bigger, harder, one more of it." } : null;
    case "dizzy":
      return mine(e.bird) && e.bird === m.active && m.phase === "turn" ? { id: "dizzy", text: "Dizzy from a big hit: no walking or jumping this turn. It can still throw." } : null;
    case "pickup":
      return mine(e.bird) && e.kind === "duster" ? { id: "duster", text: "A crop duster! Pick the plane from the shots and hold Throw: the red marks show where the bombs will fall." } : mine(e.bird) && e.kind === "twine" ? { id: "twine", text: "Twine: aim at ground above or ahead, and the little hook shows where it will catch." } : null;
    case "swim":
      return mine(e.bird) ? { id: "swim", text: "Treading water: on its next turn, paddle to a bank low enough to climb, or it goes under." } : null;
    case "spring":
      return { id: "spring", text: "Springboards throw whatever lands on them high in the air: birds, and rolling bales too." };
    case "tide":
      return { id: "tide", text: "The tide comes in and goes out every few turns. Mind the low ground." };
    case "baleRoll":
      return { id: "bale", text: "A round bale is rolling: it flattens anyone in its way." };
    case "combo":
      return mine(e.by) ? { id: "combo", text: "A combo! Hitting a bird one of your squad hit on its last go does a quarter more damage. Gang up on one bird at a time." } : null;
    case "close":
      return mine(e.by) ? { id: "close", text: "Close! A near miss still shoves the bird and fills a little fury." } : null;
    case "stomp":
      return { id: "stomp", text: "The Gobbler stomps everyone near it. Keep your distance, or brace." };
    case "stuck":
      return mine(e.bird) ? { id: "stuck", text: "Stuck in honey: on its next turn this bird walks half as far and cannot jump. Items still work." } : null;
    case "freeze":
      return mine(e.bird) ? { id: "freeze", text: "Frozen solid: on its next turn this bird cannot walk or jump. It can still throw." } : null;
    case "swap":
      return mine(e.a) || (e.b >= 0 && mine(e.b)) ? { id: "swap", text: "A swap: birds change places where a Switcheroo or Mix-up lands. A braced bird stays put." } : null;
    case "decoy":
      return { id: "decoy", text: "A scarecrow stops shots and soaks up blasts, and the CPU cannot tell it from a bird." };
    case "grab":
      return { id: "hawk", text: "A hawk carries a bird off and drops it somewhere dry if it can. A blast near it makes it let go." };
    case "swarm":
      return { id: "swarm", text: "The bees are out: they go for whichever bird is nearest the hive, wherever it walks. Blow a hive up next to the other side." };
    case "build":
      return { id: "build", text: "Digging in: for the first rounds every throw is a mound of dirt. Build walls, and use the shovel and plank each bird was given." };
    default:
      return null;
  }
}

/** Every squad on the winning side: the winner, and its partners in a team battle. */
export function winnersOf(m: Match): number[] {
  if (m.winner === null || m.winner < 0) return [];
  return Array.from({ length: m.teams }, (_, t) => t).filter((t) => m.side[t] === m.side[m.winner!]);
}

/** Battle kinds, in words, for the list of recent battles. */
export const KIND: Record<string, string> = {
  hill: "King of the hill", raid: "Boss raid", road: "The long road", rush: "Boss rush", golf: "Egg golf",
  cpu: "Quick battle", pass: "Two players", teams: "Team battle", practice: "Practice", tourney: "Tournament", campaign: "Campaign", daily: "Daily field", survival: "Survival", online: "Online", ffa: "Free-for-all",
};


export interface Hud {
  phase: Match["phase"];
  name: string;
  team: number;
  /** A person is up, and can still aim and throw. */
  mine: boolean;
  /** A person is up and retreating: walking, jumping and items only. */
  retreat: number | null;
  weapon: 0 | 1 | 2;
  signature: WeaponId;
  /** Crop dusters to call in. */
  duster: number;
  spin: number;
  /** Hanging on twine. */
  roped: boolean;
  /** Golf: throws so far and par. */
  golf: { strokes: number; par: number; players: number } | null;
  /** King of the hill: each squad's score, and what wins. */
  hill: { score: number[]; target: number } | null;
  ammo: number;
  items: Record<ItemId, number>;
  shield: boolean;
  /** Under the weight rule: who is up next, in order. */
  queue: { name: string; team: number }[] | null;
  /** Somebody is close enough to peck; there are legs enough to kick. */
  peck: boolean;
  kick: boolean;
  tick: number;
  /** The angle the bird up is aiming at, in degrees, and whether a throw is being wound up. */
  aimDeg: number;
  charging: boolean;
  clock: number | null;
  wind: number;
  lastPower: number;
  squads: { hp: number; max: number; birds: { fit: boolean; up: boolean }[] }[];
  /** How full the bird's fury is, 0 to 100, or null with the rule off. */
  fury: number | null;
  /** It can dig in instead of throwing. */
  brace: boolean;
  /** It can lay an egg: true now, false not now, null never (or it has). */
  lay: boolean | null;
  /** The shot chosen bounces, so it has a fuse to set; and what the fuse is set to, in seconds. */
  bounce: boolean;
  fuse: number;
  /** The squad's corn, or null with no corn rule. */
  corn: number | null;
  swimming: boolean;
  /** Dig in first: the squads are still building, so the only throw is a mound of dirt. */
  building: boolean;
}

export function readHud(m: Match, players: Player[]): Hud {
  const b = m.birds[m.active];
  return {
    phase: m.phase,
    name: b.def.name,
    team: b.team,
    mine: players[b.team] === "human" && canMove(m) === "turn",
    retreat: players[b.team] === "human" && canMove(m) === "retreat" ? Math.ceil(m.retreat / 60) : null,
    weapon: m.weapon,
    signature: signatureOf(b),
    duster: b.duster,
    spin: m.spin,
    roped: !!b.rope,
    golf: m.golf ? { strokes: m.golf.strokes[b.team], par: m.golf.par, players: m.teams } : null,
    hill: m.hill ? { score: [...m.score], target: m.rules.hillTarget ?? 5 } : null,
    ammo: b.ammo,
    items: { ...b.items },
    shield: b.shield,
    // Under the weight rule, or with more than two squads, it is worth saying who is up next.
    queue:
      m.phase === "over" ? null
      : m.rules.turnOrder === "weight" ? turnQueue(m, 5).map((id) => ({ name: m.birds[id].def.name, team: m.birds[id].team }))
      : m.teams > 2 ? roundQueue(m, 5).map((id) => ({ name: m.birds[id].def.name, team: m.birds[id].team }))
      : null,
    peck: canMove(m) === "turn" && b.grounded && peckTarget(m, b) >= 0 && !building(m),
    kick: canMove(m) === "turn" && b.grounded && m.stamina >= 30,
    tick: Math.floor(m.tick / 30),
    aimDeg: Math.round((b.aim * 180) / Math.PI),
    charging: m.charge >= 0,
    clock: m.rules.turnSeconds > 0 && m.phase === "turn" ? Math.ceil(m.clock / 60) : null,
    wind: m.wind,
    lastPower: b.lastPower,
    squads: Array.from({ length: m.teams }, (_, team) => {
      const birds = m.birds.filter((x) => x.team === team);
      return {
        hp: birds.reduce((sum, x) => sum + Math.max(0, x.hp), 0),
        max: birds.reduce((sum, x) => sum + x.maxHp, 0),
        birds: birds.map((x) => ({ fit: x.alive && x.hp > 0, up: x.id === m.active && m.phase !== "over" })),
      };
    }),
    fury: m.rules.fury === false ? null : Math.round(b.fury),
    brace: canMove(m) === "turn" && b.grounded && b.swim < 0,
    lay: b.def.lays && !b.laid ? canMove(m) === "turn" && b.grounded && b.swim < 0 : null,
    bounce: !!weaponOf(m, b).bounce && !m.golf,
    fuse: m.fuse || Math.round((weaponOf(m, b).bounce?.fuse ?? 180) / 60),
    corn: m.rules.corn ? m.corn[b.team] : null,
    swimming: b.swim >= 0,
    building: building(m),
  };
}

/** What the fingers and keys are holding down right now. */
export interface Held {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  fire: boolean;
  jump: boolean;
  pass: boolean;
  weapon?: 0 | 1 | 2;
  use?: ItemId;
  melee?: "peck" | "kick";
  aimAt?: Input["aimAt"];
  place?: number;
  brace?: boolean;
  lay?: boolean;
  spin?: -1 | 0 | 1;
  fuse?: number;
  buy?: Input["buy"];
  /** Slingshot aiming: let go, at this power. */
  throwAt?: number;
}

export const fresh = (): Held => ({ left: false, right: false, up: false, down: false, fire: false, jump: false, pass: false });

export interface Banner {
  id: number;
  text: string;
  sub: string;
  team: number;
}

/** The sound for each thing the engine says happened, where it is always the same one. */
const SOUND: Partial<Record<GameEvent["type"], SfxName>> = {
  close: "tick", combo: "super",
  bounce: "bounce", splash: "splash", jump: "jump", flap: "flap", turn: "round", mineSet: "tap", mineTrip: "beep", crate: "crate", pickup: "pick",
  split: "crack", dig: "dig", rise: "wind", tick: "tick", shield: "guard", gust: "wind", ignite: "pop", burn: "peck", rage: "super", peck: "wallop",
  kick: "dirt", douse: "splash", strike: "bigBoom", bite: "wallop", bonk: "peck", fruitFall: "tap", skim: "splash", fury: "super", brace: "dig",
  bowl: "wallop", tide: "wind", baleRoll: "thump", baleHit: "wallop", ricochet: "bounce", squelch: "dirt", spread: "pop", eggCrack: "crack",
  lay: "pick", hatch: "cheep", buy: "pick", rope: "tap", ropeMiss: "tick", letGo: "flap", spring: "bounce", plane: "wind", bombs: "throw",
  hillScore: "pick", holed: "super", penalty: "splash", ballStop: "tap", stomp: "bigBoom", foxes: "gasp", swim: "splash", ashore: "splash",
  stuck: "splat", freeze: "crack", swap: "super", decoy: "thump", decoyDown: "crack", shovel: "dig", grab: "gasp", letDrop: "flap", muddy: "dirt", swarm: "crack", sting: "peck",
  build: "round", fight: "fight",
};

/** Plays the sounds for what the engine says happened. */
export function sounds(events: GameEvent[], players: Player[], side: number[] = []) {
  const filled = events.some((e) => e.type === "fill");
  let thumped = false;
  for (const e of events) {
    let name: SfxName | null = SOUND[e.type] ?? null;
    switch (e.type) {
      case "fire": name = e.kind === "crow" ? "crow" : e.kind === "cheep" ? "cheep" : "throw"; break;
      case "boom": name = filled ? "dirt" : e.big ? "bigBoom" : e.r < 20 ? "pop" : "boom"; break;
      case "hurt":
        // One thump however many birds a blast catches.
        if (!thumped) name = e.amount > 20 ? "wallop" : "peck";
        thumped = true;
        break;
      case "out": name = e.by === "ko" ? "ko" : "gasp"; break;
      case "land": name = e.hard ? "down" : "land"; break;
      case "item": name = e.item === "boost" ? "flap" : e.item === "plank" ? "thump" : "pick"; break;
      case "farm": name = e.kind === "storm" ? null : e.kind === "fox" ? "gasp" : e.kind === "bounty" ? "crate" : "wind"; break;
      case "eggBroken": name = e.kind === "nest" ? "ko" : "crack"; break;
      case "dizzy": name = e.bird === undefined ? null : "gasp"; break;
      case "over": {
        // With one person playing, their side winning is a win; otherwise somebody won, so cheer.
        const people = players.map((p, t) => (p === "human" ? t : -1)).filter((t) => t >= 0);
        const lost = people.length === 1 && (e.winner < 0 || (side[e.winner] ?? e.winner) !== (side[people[0]] ?? people[0]));
        play(lost ? "lose" : "win");
        if (!lost) play("crowd");
        break;
      }
    }
    if (name) play(name);
  }
}
