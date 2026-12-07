// Everything the engine knows about, as plain data. Nothing in src/game touches the DOM, and the
// same inputs always give the same battle, so the CPU can try shots out on a copy of the world.

export type Breed = "rooster" | "hen" | "chick";

/** The same shape Pecking Order paints its birds from, so its drawing code works unchanged. */
export interface Palette {
  body: string;
  belly: string;
  wing: string;
  comb: string;
  beak: string;
  leg: string;
  tail: string;
  eye: string;
}

interface Look {
  /** Comb height multiplier. 0 draws a tuft of fluff instead. */
  comb: number;
  wattle: number;
  tail: "plume" | "tuft" | "none";
  spots?: string;
  shell?: boolean;
  crown?: boolean;
  /** A hat, earned and chosen: see ui/hats.ts for the list. */
  hat?: string;
}

export type WeaponId =
  | "egg" | "brunch" | "crow" | "cheep" | "clod" | "mine" | "boot" | "golden" | "quill" | "chilli" | "decree" | "edict" | "skim" | "pumpkin"
  // Second signature shots, unlocked in Your flock.
  | "softboiled" | "wakeup" | "chirp" | "dustdevil" | "scatter" | "drop" | "goose" | "volley" | "ghost" | "drake" | "patch"
  // Clover's and Scramble's, and their second ones.
  | "honey" | "frost" | "swap" | "mixup";

/** Things a bird carries besides its shots. Using one never ends the turn. */
export type ItemId = "boost" | "nest" | "plank" | "twine" | "shovel" | "decoy";

/** What a shot looks like in the air. */
export type ShotKind = "egg" | "crow" | "cheep" | "clod" | "shard" | "ball" | "golden" | "quill" | "chilli" | "seed" | "skim" | "pumpkin" | "honey" | "frost" | "swap";

export interface WeaponDef {
  id: WeaponId;
  name: string;
  /** One line for the squad screen and the weapon button. */
  blurb: string;
  kind: ShotKind;
  /** Launch speed at full power, in world units per tick. */
  speed: number;
  /** How hard gravity and the wind pull on it; 0 flies dead straight. */
  gravity: number;
  wind: number;
  /** Collision radius of the shot itself. */
  size: number;
  /** Crater radius. Damage reaches a little further than the hole. */
  blast: number;
  /** Damage to a bird standing at the centre of the blast. */
  damage: number;
  /** Shove at the centre of the blast, in units per tick. */
  knock: number;
  /** Fire this many, fanned by `spread` radians or staggered by `every` ticks. */
  count?: number;
  spread?: number;
  every?: number;
  /** Bounces off the ground and goes off when the fuse (in ticks) runs out. */
  bounce?: { fuse: number; keep: number };
  /** Burrows this far through the ground before it goes off. */
  drill?: number;
  /** Lands, arms itself and waits for somebody to walk past. */
  mine?: boolean;
  /** Splits into this many seeds where it lands. */
  cluster?: number;
  /** Piles up a mound of dirt this big instead of digging a hole. */
  fill?: number;
  /** Ticks it lives; a shot with a life fizzles out at the end of it. */
  life?: number;
  /** Skips off the top of the water this many times, if it comes in low and fast enough. */
  skims?: number;
  /** Leaves a patch burning where it goes off, for this many turns. */
  burn?: number;
  /** Birds it catches are stuck on their next turn: half the walk, and no jumping. */
  sticky?: boolean;
  /** Birds it catches are frozen solid on their next turn: no walking or jumping at all. */
  freeze?: boolean;
  /**
   * Where it lands, birds change places. "swap": the thrower and the nearest bird (or, with
   * nobody near, the thrower goes there itself). "mix": the two birds nearest to it.
   */
  swap?: "swap" | "mix";
  /** How far it pushes the thrower's next turn back, when turns go by weight. */
  weight: number;
}

export interface ChickenDef {
  id: string;
  name: string;
  breed: Breed;
  tagline: string;
  /** How this bird fights, in a sentence. */
  style: string;
  hp: number;
  /** Walking speed in units per tick, and how far it can go in one turn. */
  walk: number;
  stamina: number;
  /** Take-off speed of a jump. */
  jump: number;
  /** Throwing arm: multiplies launch speed. */
  arm: number;
  /** Body radius for being hit. */
  radius: number;
  colors: Palette;
  look: Look;
  signature: WeaponId;
  /** Signature shots it starts a battle with. */
  ammo: number;
  /** A boss's second phase: below half health it gets this shot instead, and more of them. */
  rage?: { signature: WeaponId; ammo: number; banner: string };
  /** Floats: a bird in the water treads it for as long as it likes, and takes no harm (Puddles). */
  swims?: boolean;
  /** Can lay an egg instead of throwing one, which hatches into a chick that fights (Henrietta). */
  lays?: boolean;
  /** Drawn this much bigger, and hit as bigger: a raid boss. */
  scale?: number;
  /** A raid boss: it can stomp, or call in a fox, instead of throwing. */
  specials?: boolean;
  /** Takes this share of the shove from blasts (a perk makes it less than 1). */
  heavy?: number;
  /** Its nest stops all of the shove, not half. */
  thickNest?: boolean;
  /** Its shots leave a trail of gold sparkles: a top-level bird of your flock. Only for show. */
  trail?: boolean;
  /** Fire never burns it (a perk). */
  fireproof?: boolean;
  /**
   * Plays its own turns, whatever the input says: "bully" walks at the nearest bird on the other side and pecks it
   * (the challenges' straw bully); "lobber" stays put and lobs an egg at it. Never dizzy, though honey and frost still work on them.
   */
  script?: "bully" | "lobber";
  /** Never dizzy, stuck or frozen (a perk). */
  clearHead?: boolean;
}

export interface Chicken {
  /** Index into Match.birds. */
  id: number;
  def: ChickenDef;
  /** Which squad: 0 to 3. */
  team: number;
  /** Feet. y grows downwards, as in the terrain bitmap. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  facing: 1 | -1;
  hp: number;
  /** Health it started with: its own, times the battle's health rule. */
  maxHp: number;
  alive: boolean;
  /** Elevation of the aim above the horizon, in radians, on the side it is facing. */
  aim: number;
  /** Power of its last shot (0 to 1), kept as a mark on the gauge. */
  lastPower: number;
  ammo: number;
  items: Record<ItemId, number>;
  /** A nest is up: the next blast to reach this bird does no damage and only half the shove. */
  shield: boolean;
  /** Gliding down after a wing boost: falls slowly, and lands without hurting itself. */
  glide: boolean;
  /** The boss has passed half health and gone into its second phase. */
  raging: boolean;
  /** When turns go by weight: the lower, the sooner this bird is up again. */
  delay: number;
  /** Flaps left before it has to land (hens get one). */
  flaps: number;
  /** Ticks left of flinching after being hit. */
  hurt: number;
  /** Ticks it has stood still on the ground. */
  rest: number;
  /** Fastest it has fallen since it last stood on something. */
  fallSpeed: number;
  /** Counts up while it walks; drives the leg animation. */
  stride: number;
  /** Damage taken since the last time it was shown as a number over its head. */
  tally: number;
  /** Set in the tick it dies, for the renderer. */
  outBy: "" | "ko" | "drink" | "fell";
  /** The bird that last hurt it, or -1; whoever that was gets the credit if it goes in the drink. */
  lastHit: number;
  /** The last time an enemy hit it: which squad, which bird, on which turn. A teammate following up soon after makes a combo. */
  mark: { team: number; bird: number; turn: number } | null;
  stats: { dealt: number; taken: number; outs: number; best: number; eggs: number; sigs: number };
  /** Fury, 0 to 100: fills with damage dealt and taken. Full, the next signature shot is a super one. */
  fury: number;
  /** Dug in instead of throwing: half damage and no shove until its next turn. */
  braced: boolean;
  /** Ticks before it can be bowled into (or bowl into) another bird again. */
  bump: number;
  /** In the water: end-of-turns left before it goes under. -1 on dry land. */
  swim: number;
  /** Has laid its egg this battle. */
  laid: boolean;
  /** Swinging on a length of twine hooked into the ground. */
  rope: { x: number; y: number; len: number } | null;
  /** Hit hard: on its next turn it cannot walk or jump. */
  dizzy: number;
  /** Frozen by a cold snap: dizzy, but drawn in ice. Thaws when its turn comes. */
  frozen: boolean;
  /** Honey: 1, caught, so its next turn is stuck (half the walk, no jumping); 2, stuck now. */
  sticky: number;
  /** Been in the water: its own turns left before it dries out; fire cannot burn it till then. */
  soaked: number;
  /** Crop dusters it can call in. */
  duster: number;
}

/** Egg golf, for one to four players, each a squad of one bird. */
interface Golf {
  hole: { x: number; y: number };
  par: number;
  strokes: number[];
  ball: ({ x: number; y: number } | null)[];
  holed: boolean[];
}

/** A windmill on the field: its sails push shots that fly through them. */
export interface Windmill {
  x: number;
  /** Ground at its foot. */
  y: number;
  /** Height of the hub above the ground, and the sails' reach. */
  h: number;
  r: number;
  angle: number;
}

/** A springboard: whatever lands or walks on it is thrown high in the air. */
export interface Spring {
  x: number;
  y: number;
  vy: number;
  /** Ticks before it can throw again. */
  cool: number;
}

/** A crop duster crossing the sky, dropping seed bombs at each of `drops` in turn. */
interface Plane {
  x: number;
  y: number;
  dir: 1 | -1;
  drops: number[];
  owner: number;
}

export interface Shot {
  w: WeaponDef;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  /** Chicken that fired it; it cannot hit that bird for the first few ticks. */
  owner: number;
  /** Ticks before it leaves the beak (volleys). */
  delay: number;
  /** Fuse for bouncers; counts down. */
  fuse: number;
  /** Distance left to burrow, once it has entered the ground. -1 before that. */
  dig: number;
  /** Heading, for shots that are drawn pointing along their path. */
  rot: number;
  /** It cannot touch a bird until it is older than this (seeds, which start in the middle of things). */
  shy: number;
  /** Times it has skipped off the water. */
  skips: number;
  /** Times it has glanced off steel. */
  ricochets: number;
  /** A super shot, thrown with full fury. */
  super?: boolean;
  /** -1 backspin (floats, stops dead), 1 topspin (dips, runs on). */
  spin?: number;
  /** Egg golf: ticks the ball has been all but still. */
  calm?: number;
}

/** A round bale: sits still until a blast knocks it, then rolls downhill over whoever is in the way. */
export interface Bale {
  x: number;
  /** Bottom of the bale, where it touches the ground. */
  y: number;
  vx: number;
  vy: number;
  r: number;
  rolling: boolean;
  /** Turning, for drawing. */
  spin: number;
  /** Whose blast set it going, for the credit. */
  by: number;
}

/** An egg on the field: a squad's nest egg (smash it and the squad is out), or a hen's egg about to hatch. */
export interface Egg {
  kind: "nest" | "hatch";
  team: number;
  x: number;
  y: number;
  vy: number;
  hp: number;
  maxHp: number;
  /** Hatching eggs: turns since it was laid. */
  turns: number;
  /** Who laid it. */
  mother: number;
  alive: boolean;
}

/** A scarecrow a bird has stuck in the ground: it stops shots, soaks up blasts, and looks enough like a bird to fool the CPU. */
export interface Decoy {
  x: number;
  y: number;
  vy: number;
  hp: number;
  team: number;
}

/** A hawk, come down on the yard during a farm event: it snatches a bird and drops it somewhere else. */
export interface Hawk {
  x: number;
  y: number;
  dir: 1 | -1;
  /** The bird it is after, or carrying. */
  target: number;
  /** It has the bird in its talons. */
  carry: boolean;
  /** Where it means to let go. */
  dropX: number;
  /** It has let go (or been scared off) and is flying away. */
  done: boolean;
  /** Ticks since it came. */
  t: number;
}

/** A fox, come in after the birds during a farm event. */
interface Fox {
  x: number;
  y: number;
  dir: 1 | -1;
  /** The bird it is after. */
  target: number;
  /** It has had its bite (or been scared off) and is going home. */
  done: boolean;
  /** Ticks since it came in. */
  t: number;
}

/** A fruit tree in the orchard. Only drawn: shots go through the leaves. */
export interface Tree {
  x: number;
  /** Where the trunk meets the ground, and how tall it is. */
  y: number;
  h: number;
}

/** An apple: hangs in a tree until a blast shakes it loose, then falls (on somebody, with luck). */
export interface Fruit {
  x: number;
  y: number;
  vy: number;
  falling: boolean;
  /** Whose blast shook it down, for the credit. */
  by: number;
}

export interface Mine {
  x: number;
  y: number;
  vy: number;
  /** Ticks until it is live. */
  arm: number;
  /** Once tripped, ticks until it goes off. -1 while waiting. */
  trip: number;
  owner: number;
}

export type CrateKind = "corn" | "ammo" | "duster" | ItemId;

/** A drum of feed that goes up when a blast reaches it. */
export interface Drum {
  x: number;
  y: number;
  vy: number;
  /** Once caught by a blast, ticks until it goes off. -1 while whole. */
  fuse: number;
  /** The bird whose blast set it off, for the credit. */
  by: number;
  /** A beehive, not a drum: caught in a blast, it lets out a swarm instead of going up. */
  hive?: boolean;
}

/** Bees out of a broken hive: they chase the nearest bird, sting it, and go. */
export interface Swarm {
  x: number;
  y: number;
  /** The bird it is after, or -1 while it looks for one. */
  target: number;
  /** Whose blast broke the hive, for the credit. */
  by: number;
  /** Ticks it has been out. */
  t: number;
}

/** A patch of ground on fire. */
export interface Fire {
  x: number;
  y: number;
  /** Turns of the battle it has left. */
  turns: number;
  owner: number;
}

export interface Crate {
  kind: CrateKind;
  /** Fallen from a tree in the orchard, rather than dropped in: drawn as an apple. */
  apple?: boolean;
  x: number;
  y: number;
  vy: number;
  grounded: boolean;
}

type Phase =
  /** A bird is being moved and aimed. */
  | "turn"
  /** It has thrown, and has a few seconds to walk to safety while the shot flies. Shown as "flight" too. */
  /** Shots are in the air. */
  | "flight"
  /** Waiting for everything to stop moving before the next turn. */
  | "settle"
  | "over";

/** What the player (or the CPU) is holding down this tick. */
export interface Input {
  /** -1 walks left, 1 walks right. */
  move: -1 | 0 | 1;
  /** True on the tick the jump button goes down. */
  jump: boolean;
  /** Raise (1) or lower (-1) the aim. */
  tilt: -1 | 0 | 1;
  /** Aim straight at this angle instead: elevation in radians, and which way to face. */
  aimAt?: { elevation: number; facing: 1 | -1 };
  /** The fire button is held. Power builds while it is, and the shot leaves when it is let go. */
  fire: boolean;
  /** Throw now, at this power (0 to 1), without holding to charge: slingshot aiming. */
  throwAt?: number;
  /** Switch to the egg (0) or the signature shot (1). */
  weapon?: 0 | 1 | 2;
  /** Spin on the next throw: -1 back, 0 none, 1 top. */
  spin?: -1 | 0 | 1;
  /** A raid boss's moves instead of a throw. */
  special?: "stomp" | "foxes";
  /** Give the turn up (or, while retreating, end the retreat). */
  pass?: boolean;
  /** Use one of the bird's items. */
  use?: ItemId;
  /** Close range: a peck shoves a bird beside you (and is your attack for the turn); a kick digs sideways. */
  melee?: "peck" | "kick";
  /** Practice only: put the target dummy down at this x. */
  place?: number;
  /** Dig in instead of throwing: half damage and no shove until this bird's next turn. Ends the turn. */
  brace?: boolean;
  /** Seconds on a bouncing shot's fuse, 1 to 5. */
  fuse?: number;
  /** Spend the squad's corn on an item or two more signature shots. */
  buy?: ItemId | "ammo";
  /** A hen that can lays an egg instead of throwing. Ends the turn. */
  lay?: boolean;
}

export const NO_INPUT: Input = { move: 0, jump: false, tilt: 0, fire: false };

/** Things that happened this tick, for the renderer and the sound. They never feed back into the engine. */
export type GameEvent =
  | { type: "carve"; x: number; y: number; r: number }
  | { type: "fill"; x: number; y: number; r: number }
  | { type: "boom"; x: number; y: number; r: number; big: boolean }
  | { type: "fire"; x: number; y: number; kind: ShotKind; bird: number }
  | { type: "bounce"; x: number; y: number }
  | { type: "hurt"; bird: number; amount: number }
  | { type: "number"; bird: number; amount: number }
  | { type: "heal"; bird: number; amount: number }
  | { type: "out"; bird: number; by: "ko" | "drink" | "fell"; x: number; y: number }
  | { type: "splash"; x: number; y: number }
  | { type: "jump"; bird: number }
  | { type: "flap"; bird: number }
  | { type: "land"; bird: number; hard: boolean }
  | { type: "turn"; bird: number }
  | { type: "mineSet"; x: number; y: number }
  | { type: "mineTrip"; x: number; y: number }
  | { type: "crate"; x: number; kind: CrateKind }
  | { type: "pickup"; bird: number; kind: CrateKind }
  | { type: "split"; x: number; y: number }
  | { type: "dig"; x: number; y: number }
  | { type: "rise"; level: number; first?: boolean }
  /** Snow settled: one pixel on top of the ground at each x, as x, y pairs. */
  | { type: "snow"; at: number[] }
  /** A blast that only just missed: a shove, and a little fury for whoever threw it. */
  | { type: "close"; bird: number; by: number }
  /** A teammate followed up on a hit: extra damage. */
  | { type: "combo"; bird: number; by: number; bonus: number }
  | { type: "item"; bird: number; item: ItemId }
  | { type: "shield"; bird: number }
  | { type: "gust"; wind: number }
  | { type: "drum"; x: number; y: number }
  | { type: "ignite"; x: number; y: number }
  | { type: "burn"; bird: number }
  | { type: "rage"; bird: number; banner: string }
  | { type: "retreat"; bird: number; ticks: number }
  | { type: "plank"; x0: number; y0: number; x1: number; y1: number }
  | { type: "tick"; left: number }
  | { type: "over"; winner: number }
  | { type: "peck"; bird: number; target: number }
  | { type: "kick"; bird: number; x: number; y: number }
  | { type: "douse" }
  | { type: "farm"; kind: FarmEvent }
  | { type: "bite"; bird: number }
  | { type: "foxOff"; x: number; y: number }
  | { type: "strike"; x: number; y: number }
  | { type: "fruitFall"; x: number; y: number }
  | { type: "bonk"; bird: number }
  | { type: "skim"; x: number; y: number }
  | { type: "fury"; bird: number }
  | { type: "brace"; bird: number }
  | { type: "bowl"; a: number; b: number }
  | { type: "swim"; bird: number }
  | { type: "ashore"; bird: number }
  | { type: "tide"; level: number; rising: boolean }
  | { type: "baleRoll"; x: number; y: number }
  | { type: "baleHit"; bird: number }
  | { type: "ricochet"; x: number; y: number }
  | { type: "squelch"; x: number; y: number }
  | { type: "spread"; x: number; y: number }
  | { type: "eggCrack"; x: number; y: number }
  | { type: "eggBroken"; team: number; kind: "nest" | "hatch"; x: number; y: number }
  | { type: "lay"; bird: number }
  | { type: "hatch"; bird: number }
  | { type: "buy"; bird: number; what: ItemId | "ammo" }
  | { type: "rope"; bird: number; x: number; y: number }
  | { type: "ropeMiss"; bird: number }
  | { type: "letGo"; bird: number }
  | { type: "spring"; x: number; y: number }
  | { type: "dizzy"; bird: number }
  | { type: "soaked"; bird: number }
  | { type: "plane"; dir: 1 | -1; x: number }
  | { type: "bombs"; x: number; y: number }
  | { type: "hillScore"; team: number; score: number }
  | { type: "holed"; strokes: number; par: number; team: number }
  | { type: "penalty" }
  | { type: "ballStop"; x: number; y: number; team: number }
  | { type: "stomp"; bird: number; x: number; y: number }
  | { type: "foxes"; bird: number }
  | { type: "corn"; team: number; amount: number }
  | { type: "stuck"; bird: number }
  | { type: "freeze"; bird: number }
  /** Birds changed places: `b` is -1 when the thrower went to the spot on its own. */
  | { type: "swap"; a: number; b: number; x: number; y: number }
  | { type: "decoy"; x: number; y: number; team: number }
  | { type: "decoyDown"; x: number; y: number }
  | { type: "shovel"; bird: number; x: number; y: number }
  | { type: "grab"; bird: number }
  | { type: "swarm"; x: number; y: number }
  | { type: "sting"; bird: number }
  | { type: "letDrop"; bird: number }
  /** Ground turned to mud: x, y and depth for each pixel. */
  | { type: "muddy"; at: number[] }
  /** Dig in first: a building turn, and how many rounds of building are left after this one. */
  | { type: "build"; left: number }
  | { type: "fight" };

/** What the farm can throw at a battle, every few turns, when the farm events rule is on. */
export type FarmEvent = "gust" | "fox" | "storm" | "bounty" | "hawk" | "mud";

export interface Terrain {
  w: number;
  h: number;
  /** One byte per pixel: 0 is air, anything else is a material (see maps.ts). */
  solid: Uint8Array;
}

export interface Rules {
  /** Seconds a turn lasts; 0 for no clock. */
  turnSeconds: number;
  /** Turns before the water starts to rise. */
  suddenDeath: number;
  /** A crate comes down every this many turns; 0 for none. */
  crateEvery: number;
  /** Multiplies every bird's health. */
  health: number;
  /** Multiplies how hard the wind can blow; 0 for none. */
  windScale: number;
  /** Seconds to walk to safety after a throw. */
  retreatSeconds: number;
  /** "alternate": the squads take turns. "weight": whoever has done least goes next, as in Gunbound. */
  turnOrder: "alternate" | "weight";
  /** Rain puts fires out and makes thrown birds slide further; night is dark (it changes only how it looks). */
  weather?: "clear" | "rain" | "night" | "fog" | "snow";
  /** Wind that never changes, from -1 to 1, for challenges. */
  fixedWind?: number;
  /** Every few turns the farm does something: a gust, a fox, a lightning strike, a drop of crates. */
  events?: boolean;
  /** Which side each squad is on, for team battles: squads on the same side win together. */
  sides?: number[];
  /** Practice: shots never run out and nobody's turn ends until they say so. */
  practice?: boolean;
  /** Fury and super shots. On unless turned off (challenges turn it off). */
  fury?: boolean;
  /** Birds that go in the water tread it for a turn instead of going straight under. */
  swim?: boolean;
  /** The water comes up and goes down again every few turns. */
  tides?: boolean;
  /** Each squad has an egg in a nest: smash a squad's egg and that squad is out. */
  nestEggs?: boolean;
  /** Damage earns corn, spent on items and shots; nobody starts with an item. */
  corn?: boolean;
  /** King of the hill: a squad scores each turn it ends holding the hilltop; first to `hillTarget` wins. */
  hill?: boolean;
  hillTarget?: number;
  /** Egg golf: one bird, one hole, as few throws as possible. */
  golf?: boolean;
  /** Dig in first: the first rounds are for building (mounds of dirt, planks, holes), not fighting. */
  digIn?: boolean;
  /** Mutators. */
  lowGravity?: boolean;
  giantBlasts?: boolean;
  oneHit?: boolean;
  endless?: boolean;
}

export interface Match {
  mapId: string;
  seed: number;
  rules: Rules;
  terrain: Terrain;
  /** Everything below this line is the drink. It rises in sudden death. */
  waterY: number;
  birds: Chicken[];
  shots: Shot[];
  mines: Mine[];
  crates: Crate[];
  drums: Drum[];
  fires: Fire[];
  phase: Phase;
  /** Ticks left to walk to safety after the throw. */
  retreat: number;
  /** How much the bird whose turn it is has done this turn, for the weight rule. */
  spent: number;
  /** Fire has already burned at the end of this turn. */
  burnt: boolean;
  /** Swimmers have been dealt with this turn. */
  swum: boolean;
  tick: number;
  /** How many turns have been taken. */
  turnNo: number;
  /** The bird whose turn it is. */
  active: number;
  /** Which bird each team sent out last, so the turns go round the whole squad. */
  lastOf: number[];
  /** How many squads there are. */
  teams: number;
  /** Which side each squad is on. Every squad is its own side unless it is a team battle. */
  side: number[];
  /** Farm events: the fox, if one is about, and the hawk. */
  fox: Fox | null;
  hawk: Hawk | null;
  /** Scarecrows stuck in the ground. */
  decoys: Decoy[];
  /** Bees out of broken hives (the meadow). */
  swarms: Swarm[];
  /** The orchard's trees and apples. */
  trees: Tree[];
  fruit: Fruit[];
  bales: Bale[];
  eggs: Egg[];
  /** Each squad's corn, when corn is in the rules. */
  corn: number[];
  /** Seconds chosen for a bouncing shot's fuse; 0 for the shot's own. */
  fuse: number;
  /** Where the water stands before the tide: the tide goes up and down from here. */
  waterBase: number;
  /** How far the water climbs each turn of sudden death: set when it starts, by how far it has to go. */
  riseStep: number;
  /** Fog: the turn until which each bird can be seen by everyone, having been given away by a throw or a blast near it. */
  spotted: number[];
  /** -1 blows hard left, 1 hard right. */
  wind: number;
  windMax: number;
  /** Ticks left on the turn clock. */
  clock: number;
  /** Distance the active bird can still walk this turn. */
  stamina: number;
  /** 0 the egg, 1 the signature shot. */
  weapon: 0 | 1 | 2;
  /** Spin chosen for this turn's throw. */
  spin: number;
  windmills: Windmill[];
  springs: Spring[];
  plane: Plane | null;
  /** King of the hill: the hilltop, and each squad's score. */
  hill: { x: number; y: number; r: number } | null;
  score: number[];
  /** Egg golf: the hole and par, and for each player (squad) throws taken, where its ball last stopped, and whether it is down. */
  golf: Golf | null;
  /** Turn-end bookkeeping already done this turn (the hill). */
  scored: boolean;
  /** Power building while fire is held, 0 to 1. -1 when not charging. */
  charge: number;
  /** True once the active bird has fired, so it cannot fire twice. */
  fired: boolean;
  /** Damage done to the other side by the shot now in the air, for "best shot". */
  volley: number;
  /** Ticks the world has been still during "settle". */
  calm: number;
  /** Ticks spent in the current phase. */
  phaseT: number;
  /** The squad that won, -1 if nobody is left, null while it goes on. */
  winner: number | null;
  /** State of the random number generator. */
  rng: number;
  events: GameEvent[];
}
