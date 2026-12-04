import { bodyOf, ITEMS, type Chicken, type GameEvent, type Match } from "../game";
import { CARROT, CREAM, CREAM_DEEP, STRAW } from "../palette";
import type { Ground } from "./ground";
import type { Particles } from "./particles";
import { TEAM_COLORS, TEAM_NAMES } from "./teams";

// What the scene shows when something happens in the battle: dust, feathers, splashes, a word over
// a bird, a jolt of the screen. One small handler per kind of event; events with nothing to show
// have none.

/** What a handler may do to the scene. */
export interface Fx {
  m: Match;
  p: Particles;
  ground: Ground;
  /** The colour of the earth the field is made of. */
  soil: string;
  /** The field's water: deep, surface, foam. */
  water: [string, string, string];
  /** Everything that happened this tick, for an event that depends on another. */
  events: GameEvent[];
  /** Jolts the screen at least this hard. */
  shake(n: number): void;
  /** Lights the place up for a while, at night. */
  flash(x: number, y: number, r: number, life: number): void;
  /** A lightning bolt down to here. */
  strike(x: number, y: number): void;
  /** A bird has just thrown from here: trace its shot. */
  trace(bird: number, x: number, y: number): void;
}

type Handlers = { [K in GameEvent["type"]]?: (e: Extract<GameEvent, { type: K }>, fx: Fx) => void };

/** A word over a bird's head. */
function over(fx: Fx, b: Chicken, text: string, color: string, size: number, lift = 30) {
  fx.p.word(b.x, b.y - bodyOf(b).height - lift, text, color, size);
}

/** Where a bird's middle is. */
const middle = (b: Chicken) => b.y - bodyOf(b).centre;

const SAY_FARM = {
  gust: "A gust! The wind turns right round", fox: "A fox is in the yard!", storm: "Lightning!", bounty: "Supplies! Crates are coming down",
  hawk: "A hawk! Look up!", mud: "A downpour: the ground turns to mud",
};

const EFFECTS: Handlers = {
  carve: (e, fx) => fx.ground.carve(e.x, e.y, e.r),
  snow: (e, fx) => fx.ground.snow(e.at),
  muddy: (e, fx) => {
    fx.ground.mud(e.at);
    for (let i = 0; i < e.at.length; i += 60) fx.p.dust(e.at[i], e.at[i + 1], "#5c3d27", 2);
  },
  stuck: (e, fx) => {
    const b = fx.m.birds[e.bird];
    over(fx, b, fx.m.active === b.id && fx.m.phase === "turn" ? "Stuck in honey: half the walk, no jumping" : "Stuck in honey!", "#f0b840", 13);
  },
  freeze: (e, fx) => {
    const b = fx.m.birds[e.bird];
    over(fx, b, fx.m.active === b.id && fx.m.phase === "turn" ? "Frozen solid: no walking this turn" : "Frozen solid!", "#bfe6f8", 13);
    fx.p.stars(b.x, middle(b), "#eaf8ff", 6);
  },
  swap: (e, fx) => {
    const a = fx.m.birds[e.a];
    fx.p.stars(a.x, middle(a), "#c7b6e6", 10);
    if (e.b >= 0) {
      const b = fx.m.birds[e.b];
      fx.p.stars(b.x, middle(b), "#c7b6e6", 10);
      over(fx, a, "Switcheroo!", "#c7b6e6", 15);
    } else over(fx, a, "Pop!", "#c7b6e6", 15);
  },
  decoy: (e, fx) => {
    fx.p.dust(e.x, e.y, STRAW, 6);
    fx.p.word(e.x, e.y - 60, "A scarecrow goes up", CREAM, 13);
  },
  decoyDown: (e, fx) => {
    fx.p.feathers(e.x, e.y - 20, STRAW, 12, 2.4);
    fx.p.word(e.x, e.y - 60, "Only a scarecrow!", STRAW, 14);
  },
  shovel: (e, fx) => fx.p.thump(e.x, e.y, 18, fx.soil),
  grab: (e, fx) => {
    const b = fx.m.birds[e.bird];
    fx.p.feathers(b.x, middle(b), b.def.colors.body, 8, 2.6);
    over(fx, b, "Snatched by a hawk!", "#ee8f3b", 14);
    fx.shake(4);
  },
  swarm: (e, fx) => {
    fx.p.feathers(e.x, e.y, STRAW, 10, 2.2);
    fx.p.word(e.x, e.y - 40, "The bees are out!", "#f2c14e", 15);
    fx.shake(3);
  },
  sting: (e, fx) => {
    const b = fx.m.birds[e.bird];
    fx.p.stars(b.x, middle(b), "#f2c14e", 6);
    over(fx, b, "Stung!", "#f2c14e", 14);
  },
  letDrop: (e, fx) => over(fx, fx.m.birds[e.bird], "Dropped!", CREAM, 14),
  build: (e, fx) => {
    const up = fx.m.birds[fx.m.active];
    fx.p.word(up.x, up.y - 92, e.left > 0 ? "Dig in! Every throw is a mound of dirt" : "Last round of digging in", "#c9a27a", 15);
  },
  fight: (_, fx) => {
    const up = fx.m.birds[fx.m.active];
    fx.p.word(up.x, up.y - 92, "Digging is over. Fight!", "#ff8a6a", 18);
    fx.shake(4);
  },
  fill: (e, fx) => {
    fx.ground.fill(e.x, e.y, e.r);
    fx.p.thump(e.x, e.y, e.r, fx.soil);
  },
  boom: (e, fx) => {
    // A blast that filled the ground in has thrown up its earth already.
    if (e.r > 0 && !fx.events.some((o) => o.type === "fill" && o.x === e.x && o.y === e.y)) fx.p.boom(e.x, e.y, e.r, fx.soil);
    fx.shake(Math.min(13, e.r * 0.2));
    fx.flash(e.x, e.y, Math.max(90, e.r * 4.5), 70);
  },
  fire: (e, fx) => {
    fx.p.puff(e.x, e.y);
    fx.trace(e.bird, e.x, e.y);
  },
  bounce: (e, fx) => fx.p.dust(e.x, e.y + 4, CREAM_DEEP, 3),
  dig: (e, fx) => fx.p.dust(e.x, e.y, fx.soil, 2),
  hurt: (e, fx) => {
    const b = fx.m.birds[e.bird];
    fx.p.feathers(b.x, middle(b), b.def.colors.body, Math.min(12, 3 + Math.round(e.amount / 7)));
  },
  number: (e, fx) => over(fx, fx.m.birds[e.bird], `-${e.amount}`, "#ffab94", 17),
  close: (e, fx) => over(fx, fx.m.birds[e.bird], "Close!", CREAM, 13, 18),
  combo: (e, fx) => {
    const b = fx.m.birds[e.bird];
    over(fx, b, `Combo +${e.bonus}`, "#ffd36b", 16, 52);
    fx.p.stars(b.x, middle(b), STRAW, 6);
  },
  heal: (e, fx) => {
    if (e.amount > 0) over(fx, fx.m.birds[e.bird], `+${e.amount}`, "#a8e6bd", 17);
  },
  pickup: (e, fx) => {
    const b = fx.m.birds[e.bird];
    fx.p.stars(b.x, middle(b), STRAW, 8);
    if (e.kind === "ammo") over(fx, b, "+2 shots", CREAM, 14);
  },
  out: (e, fx) => {
    if (e.by !== "ko") return;
    const b = fx.m.birds[e.bird];
    const y = e.y - bodyOf(b).centre;
    fx.p.feathers(e.x, y, b.def.colors.body, 18, 3.4);
    fx.p.feathers(e.x, y, b.def.colors.wing, 8, 2.6);
    fx.p.stars(e.x, y, CREAM, 8);
  },
  splash: (e, fx) => fx.p.splash(e.x, e.y, fx.water[1], fx.water[2]),
  jump: (e, fx) => {
    const b = fx.m.birds[e.bird];
    fx.p.dust(b.x, b.y, CREAM_DEEP, 3);
  },
  flap: (e, fx) => {
    const b = fx.m.birds[e.bird];
    fx.p.feathers(b.x, middle(b), b.def.colors.wing, 3, 1.2);
  },
  land: (e, fx) => {
    const b = fx.m.birds[e.bird];
    fx.p.dust(b.x, b.y, CREAM_DEEP, e.hard ? 7 : 3);
  },
  mineSet: (e, fx) => fx.p.dust(e.x, e.y, fx.soil, 4),
  mineTrip: (e, fx) => fx.p.word(e.x, e.y - 16, "!", "#ff8a6a", 20),
  split: (e, fx) => fx.p.stars(e.x, e.y, CARROT, 10),
  plank: (e, fx) => {
    fx.ground.plank(e.x0, e.y0, e.x1, e.y1);
    fx.p.dust((e.x0 + e.x1) / 2, e.y0, CREAM_DEEP, 5);
  },
  item: (e, fx) => {
    const b = fx.m.birds[e.bird];
    over(fx, b, ITEMS[e.item].name, CREAM, 14);
    if (e.item === "boost") fx.p.feathers(b.x, b.y - 6, b.def.colors.wing, 8, 2.2);
  },
  shield: (e, fx) => {
    const b = fx.m.birds[e.bird];
    over(fx, b, "The nest held", STRAW, 14);
    fx.p.feathers(b.x, b.y - 4, STRAW, 10, 2.6);
  },
  ignite: (e, fx) => fx.p.spark(e.x, e.y - 6, 10),
  burn: (e, fx) => {
    const b = fx.m.birds[e.bird];
    fx.p.stars(b.x, b.y - 8, "#f2a03d", 6);
  },
  peck: (e, fx) => {
    const b = fx.m.birds[e.bird];
    const o = fx.m.birds[e.target];
    fx.p.spark((b.x + o.x) / 2, middle(o), 9);
    fx.p.feathers(o.x, middle(o), o.def.colors.body, 5, 2.4);
    over(fx, b, "Peck!", CREAM, 15);
    fx.shake(4);
  },
  kick: (e, fx) => fx.p.thump(e.x, e.y, 14, fx.soil),
  farm: (e, fx) => {
    const up = fx.m.birds[fx.m.active];
    fx.p.word(up.x, up.y - 92, SAY_FARM[e.kind], STRAW, 15);
  },
  strike: (e, fx) => {
    fx.strike(e.x, e.y);
    fx.shake(9);
    fx.flash(e.x, e.y - 80, 260, 18);
  },
  bite: (e, fx) => over(fx, fx.m.birds[e.bird], "Bitten!", "#ee8f3b", 14),
  foxOff: (e, fx) => fx.p.word(e.x, e.y - 40, "The fox runs for it", CREAM, 12),
  bonk: (e, fx) => over(fx, fx.m.birds[e.bird], "Bonk!", "#d23a2c", 14),
  skim: (e, fx) => fx.p.splash(e.x, e.y, fx.water[1], fx.water[2]),
  douse: (_, fx) => {
    const up = fx.m.birds[fx.m.active];
    fx.p.word(up.x, up.y - 70, "The rain puts the fires out", CREAM, 13);
  },
  rope: (e, fx) => fx.p.dust(e.x, e.y, CREAM_DEEP, 4),
  ropeMiss: (e, fx) => over(fx, fx.m.birds[e.bird], "Nothing to hook on to", CREAM, 13),
  spring: (e, fx) => {
    fx.p.dust(e.x, e.y, CREAM_DEEP, 5);
    fx.p.word(e.x, e.y - 30, "Boing!", "#dc5038", 15);
  },
  dizzy: (e, fx) => {
    const b = fx.m.birds[e.bird];
    over(fx, b, fx.m.active === b.id && fx.m.phase === "turn" ? "Too dizzy to walk this turn" : "Seeing stars", STRAW, 13);
  },
  plane: (e, fx) => fx.p.word(e.x, 120, "Crop duster incoming!", "#dc5038", 16),
  bombs: (e, fx) => fx.p.dust(e.x, e.y + 8, CREAM, 3),
  hillScore: (e, fx) => {
    const h = fx.m.hill;
    if (h) fx.p.word(h.x, h.y - 90, `${TEAM_NAMES[e.team]} holds the hill: ${e.score}`, TEAM_COLORS[e.team], 15);
  },
  holed: (e, fx) => {
    const g = fx.m.golf;
    if (!g) return;
    fx.p.stars(g.hole.x, g.hole.y - 10, STRAW, 20);
    fx.p.word(g.hole.x, g.hole.y - 60, golfWord(e.strokes, e.par), STRAW, 20);
  },
  penalty: (_, fx) => {
    const b = fx.m.birds[fx.m.active];
    fx.p.word(b.x, b.y - 80, "Lost ball: one stroke penalty", "#ff8a6a", 14);
  },
  stomp: (e, fx) => {
    fx.p.thump(e.x, e.y, 60, fx.soil);
    fx.p.dust(e.x - 40, e.y, fx.soil, 8);
    fx.p.dust(e.x + 40, e.y, fx.soil, 8);
    fx.shake(12);
    fx.p.word(e.x, e.y - 110, "STOMP!", "#dc5038", 20);
  },
  foxes: (e, fx) => over(fx, fx.m.birds[e.bird], "A whistle: here comes a fox!", "#ee8f3b", 15),
  fury: (e, fx) => {
    const b = fx.m.birds[e.bird];
    over(fx, b, "Fury full! Next signature shot is super", "#ff9a4a", 13);
    fx.p.stars(b.x, middle(b), "#ff9a4a", 12);
  },
  brace: (e, fx) => {
    const b = fx.m.birds[e.bird];
    over(fx, b, "Dug in", CREAM, 14);
    fx.p.dust(b.x, b.y, fx.soil, 8);
  },
  bowl: (e, fx) => {
    const a = fx.m.birds[e.a];
    const o = fx.m.birds[e.b];
    fx.p.spark((a.x + o.x) / 2, middle(o), 10);
    over(fx, o, "Bowled over!", CREAM, 14);
    fx.shake(5);
  },
  swim: (e, fx) => {
    const b = fx.m.birds[e.bird];
    fx.p.word(b.x, b.y - 46, b.def.swims ? "Swimming" : "Treading water: one turn to get out!", "#bfe3f5", 13);
  },
  ashore: (e, fx) => {
    const b = fx.m.birds[e.bird];
    fx.p.splash(b.x, fx.m.waterY, fx.water[1], fx.water[2]);
    fx.p.word(b.x, b.y - 50, "Out of the water", CREAM, 13);
  },
  tide: (e, fx) => {
    const up = fx.m.birds[fx.m.active];
    fx.p.word(up.x, up.y - 92, e.rising ? "The tide is coming in" : "The tide is going out", "#bfe3f5", 13);
  },
  baleRoll: (e, fx) => fx.p.dust(e.x, e.y, STRAW, 5),
  baleHit: (e, fx) => {
    const b = fx.m.birds[e.bird];
    over(fx, b, "Flattened!", STRAW, 14);
    fx.p.feathers(b.x, middle(b), b.def.colors.body, 6, 2.4);
    fx.shake(5);
  },
  ricochet: (e, fx) => fx.p.spark(e.x, e.y, 8),
  squelch: (e, fx) => {
    fx.p.dust(e.x, e.y, "#5c3d27", 10);
    fx.p.word(e.x, e.y - 30, "Squelch", "#c9a27a", 13);
  },
  spread: (e, fx) => fx.p.spark(e.x, e.y - 6, 6),
  eggCrack: (e, fx) => fx.p.dust(e.x, e.y - 10, CREAM, 3),
  eggBroken: (e, fx) => {
    fx.p.feathers(e.x, e.y - 12, CREAM, 10, 2.6);
    fx.p.word(e.x, e.y - 40, e.kind === "nest" ? "The nest egg is smashed!" : "The egg is smashed", "#ff8a6a", 14);
    fx.shake(e.kind === "nest" ? 10 : 4);
  },
  lay: (e, fx) => over(fx, fx.m.birds[e.bird], "An egg is laid", CREAM, 14),
  hatch: (e, fx) => {
    const b = fx.m.birds[e.bird];
    fx.p.feathers(b.x, b.y - 8, CREAM, 12, 2.2);
    fx.p.stars(b.x, b.y - 10, STRAW, 10);
    fx.p.word(b.x, b.y - 50, "Hatched! A chick joins the squad", STRAW, 14);
  },
  buy: (e, fx) => over(fx, fx.m.birds[e.bird], e.what === "ammo" ? "Bought: two more shots" : `Bought: ${ITEMS[e.what].name}`, STRAW, 13),
  rage: (e, fx) => {
    const b = fx.m.birds[e.bird];
    fx.p.stars(b.x, middle(b), STRAW, 16);
    fx.shake(10);
  },
};

/** Shows what happened in one tick. */
export function showEvents(fx: Fx) {
  for (const e of fx.events) (EFFECTS[e.type] as ((e: GameEvent, fx: Fx) => void) | undefined)?.(e, fx);
}

/** A golf score in words. */
export function golfWord(strokes: number, par: number): string {
  if (strokes === 1) return "Hole in one!";
  const d = strokes - par;
  return d <= -3 ? "Albatross!" : d === -2 ? "Eagle!" : d === -1 ? "Birdie!" : d === 0 ? "Par" : d === 1 ? "Bogey" : d === 2 ? "Double bogey" : `${d} over par`;
}
