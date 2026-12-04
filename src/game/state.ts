import { makeBird, noItems } from "./birds";
import { decodeField, fieldMap } from "./field";
import { mapById } from "./maps";
import { makeRandom, nextRandom } from "./rng";
import { chickenById } from "./roster";
import { DRUM_R, RISE, TIDE_HIGH } from "./core";
import { beginTurn, startTurn, turnQueue } from "./step";
import { HONEY, MUD, SOIL, groundBelow, makeTerrain, solidAt } from "./terrain";
import type { Bale, Egg, Fruit, Tree, Chicken, Drum, ItemId, Match, Rules, Spring, Terrain, Windmill } from "./types";
import { perkFury, perkItems, withPerks } from "./perks";
import { ITEM_IDS } from "./weapons";

export interface Setup {
  mapId: string;
  seed: number;
  /** Chicken ids for each squad (two to four squads), in the order they take their turns. An id ending in "*" wears its alternate feathers. */
  teams: string[][];
  rules: Rules;
  /** Where each bird starts, as x positions, for a battle that must begin the same way every time. Otherwise the map decides. */
  at?: number[][];
  /** Signature shots for each bird, instead of what it usually carries. */
  ammo?: number[][];
  /** Items for every bird of each squad, instead of one picked at random. */
  items?: Partial<Record<ItemId, number>>[];
  /** Items for each bird, overriding `items`: survival carries them over from wave to wave. */
  itemsEach?: Partial<Record<ItemId, number>>[][];
  /** Feed drums at these x positions, instead of where the map would put them. */
  drums?: number[];
  /** Which squad goes first, instead of a coin toss. */
  first?: number;
  /** Health for each bird, instead of its own. */
  hp?: number[][];
  /** Health each bird starts with, out of its full health: survival carries wounds over. */
  hpLeft?: number[][];
  /** A hand-drawn field, as a field code from the editor. Overrides mapId's ground. */
  field?: string;
  /** Perks for each bird of each squad: earned by levelling up, or picked up on the long road. */
  perks?: string[][][];
  /** Crop dusters for every bird of each squad (the practice range hands them out). */
  dusters?: number[];
}

export const DEFAULT_RULES: Rules = {
  turnSeconds: 30, suddenDeath: 26, crateEvery: 3, health: 1, windScale: 1, retreatSeconds: 3, turnOrder: "alternate", fury: true,
};

/** How far the tide comes up above its usual line, at its highest. */


interface Spot {
  x: number;
  y: number;
}

/** Everywhere a bird could be set down: level enough ground with room overhead, clear of the drink. */
export function standingSpots(t: Terrain, waterY: number): Spot[] {
  const spots: Spot[] = [];
  for (let x = 44; x < t.w - 44; x += 6) {
    let open = 0;
    for (let y = 0; y < waterY - 26; y++) {
      if (!solidAt(t, x, y)) {
        open++;
        continue;
      }
      if (open >= 58) {
        const left = groundBelow(t, x - 10, y - 12, y + 13);
        const right = groundBelow(t, x + 10, y - 12, y + 13);
        if (left >= 0 && right >= 0 && Math.abs(left - y) <= 9 && Math.abs(right - y) <= 9) spots.push({ x, y });
      }
      open = 0;
    }
  }
  return spots;
}

/** Picks `count` spots well apart from each other and from those already taken. */
function pick(spots: Spot[], count: number, taken: Spot[], rnd: () => number): Spot[] {
  const out: Spot[] = [];
  for (let apart = 150; out.length < count && apart > 8; apart *= 0.8) {
    for (let tries = 0; tries < 60 && out.length < count; tries++) {
      const s = spots[Math.floor(rnd() * spots.length)];
      if (s && [...taken, ...out].every((o) => Math.hypot(o.x - s.x, o.y - s.y) >= apart)) out.push(s);
    }
  }
  return out;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function createMatch(setup: Setup): Match {
  const custom = setup.field ? decodeField(setup.field) : null;
  const map = custom ? fieldMap(custom) : mapById(setup.mapId);
  const terrain = makeTerrain(map.w, map.h);
  const rnd = makeRandom(setup.seed);
  map.build(terrain, rnd);
  const teams = setup.teams.length;
  const tides = !!(setup.rules.tides || map.tides);

  // Mud, and the meadow's honey: a few soft patches on the surface, a hand's depth deep.
  const patches = [...Array<number>(map.mud ?? 0).fill(MUD), ...Array<number>(map.honey ?? 0).fill(HONEY)];
  for (const material of patches) {
    // Somewhere with ground above the water to lie on.
    let cx = 0;
    for (let tries = 0; tries < 12; tries++) {
      cx = Math.round(map.w * (0.12 + rnd() * 0.76));
      const top = groundBelow(terrain, cx, 0, map.waterY);
      if (top >= 0 && top < map.waterY - 10) break;
    }
    const half = 26 + Math.round(rnd() * 26);
    for (let x = cx - half; x <= cx + half; x++) {
      const top = groundBelow(terrain, x, 0, map.waterY + 20);
      if (top < 0 || terrain.solid[top * terrain.w + x] !== SOIL) continue;
      const depth = Math.round(12 * Math.sqrt(1 - ((x - cx) / half) ** 2));
      for (let y = top; y < top + depth; y++) if (terrain.solid[y * terrain.w + x] === SOIL) terrain.solid[y * terrain.w + x] = material;
    }
  }

  // Each squad starts in its own stretch of the field, left to right, with a gap between.
  // Partners in a team battle get neighbouring stretches, so each side starts together.
  // With tides, nobody starts where the high tide would reach.
  const all = standingSpots(terrain, map.waterY - (tides ? TIDE_HIGH + 4 : 0));
  const side = setup.rules.sides && setup.rules.sides.length === teams ? [...setup.rules.sides] : setup.teams.map((_, i) => i);
  const slots = setup.teams.map((_, i) => i).sort((a, b) => side[a] - side[b] || a - b);
  const band = (team: number) => {
    const t = slots.indexOf(team);
    const lo = (map.w * t) / teams;
    const hi = (map.w * (t + 1)) / teams;
    const gap = map.w * (teams === 2 ? 0.04 : 0.03);
    return all.filter((s) => s.x > lo + (t > 0 ? gap : 0) && s.x < hi - (t < teams - 1 ? gap : 0));
  };
  const placed: Spot[][] = [];
  // Egg golf: the bird tees off at one end, and the hole is near the other.
  const golf = setup.rules.golf;
  let hole: Spot | null = null;
  if (golf) {
    const left = all.filter((p) => p.x < map.w * 0.2);
    const tee = (setup.at?.[0] ? { x: setup.at[0][0], y: groundBelow(terrain, setup.at[0][0], 0) } : null) ?? left[Math.floor(rnd() * left.length)] ?? all[0];
    const right = all.filter((p) => p.x > map.w * 0.72 && p.x < map.w - 70);
    const placedHole = map.place?.hole;
    hole = placedHole !== undefined ? { x: placedHole, y: groundBelow(terrain, placedHole, 0) } : (right[Math.floor(rnd() * right.length)] ?? all[all.length - 1]);
    // A cup in the ground: a little round-bottomed hole the egg can drop into and stay.
    for (let y = hole.y - 2; y < hole.y + 14; y++) {
      for (let x = hole.x - 9; x <= hole.x + 9; x++) {
        const deep = y - hole.y;
        if (deep < 8 || Math.hypot(x - hole.x, (deep - 8) * 1.4) < 9) if (x >= 0 && y >= 0 && x < terrain.w && y < terrain.h) terrain.solid[y * terrain.w + x] = 0;
      }
    }
    // Everyone tees off from the same spot, a step apart.
    for (let t = 0; t < teams; t++) {
      const x = clamp(tee.x + (t % 2 ? 1 : -1) * Math.ceil(t / 2) * 14, 10, map.w - 10);
      const y = groundBelow(terrain, x, tee.y - 30, map.waterY);
      placed[t] = [{ x, y: y >= 0 ? y : tee.y }];
    }
  }
  for (let team = golf ? teams : 0; team < teams; team++) {
    const own = band(team);
    const pool = own.length >= setup.teams[team].length ? own : all;
    const fixed = setup.at?.[team];
    // A raid boss stands well in from the edge, in the middle of its own stretch.
    const boss = setup.teams[team].length === 1 && chickenById(setup.teams[team][0]).specials;
    const mid = pool.length ? (pool[0].x + pool[pool.length - 1].x) / 2 : 0;
    const central = boss ? [...pool].sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid)).slice(0, 6) : pool;
    placed[team] = fixed ? fixed.map((x) => ({ x, y: groundBelow(terrain, x, 0) })) : pick(central, setup.teams[team].length, placed.flat(), rnd);
  }

  const birds: Chicken[] = [];
  const most = Math.max(...setup.teams.map((t) => t.length));
  for (let i = 0; i < most; i++) {
    for (let team = 0; team < teams; team++) {
      const id = setup.teams[team][i];
      const spot = placed[team][i];
      if (!id || !spot) continue;
      const perks = setup.perks?.[team]?.[i] ?? [];
      const def = withPerks(chickenById(id), perks);
      const full = setup.hp?.[team]?.[i] ?? Math.round(def.hp * setup.rules.health);
      const hp = Math.max(1, Math.round(full * (setup.hpLeft?.[team]?.[i] ?? 1)));
      // Every bird starts with one item, picked at random, unless the battle says otherwise.
      const items = noItems();
      if (setup.itemsEach?.[team]?.[i]) Object.assign(items, setup.itemsEach[team][i]);
      else if (setup.items) Object.assign(items, setup.items[team] ?? {});
      // With corn in the rules, items are bought, not handed out.
      else if (!setup.rules.corn && !golf) items[ITEM_IDS[Math.floor(rnd() * ITEM_IDS.length)]] = 1;
      for (const [k, n] of Object.entries(perkItems(perks)) as [ItemId, number][]) items[k] += n;
      // Digging in: everyone gets a plank and a shovel to build with.
      if (setup.rules.digIn && !golf) {
        items.plank++;
        items.shovel++;
      }
      const bird = makeBird(birds.length, def, team, spot.x, spot.y, {
        hp, maxHp: full, ammo: setup.ammo?.[team]?.[i] ?? def.ammo, items, facing: spot.x < map.w / 2 ? 1 : -1, delay: Math.floor(rnd() * 30),
      });
      bird.fury = perkFury(perks);
      bird.duster = setup.dusters?.[team] ?? 0;
      birds.push(bird);
    }
  }

  // Feed drums stand where no bird is: on open ground, apart from each other.
  const drums: Drum[] = [];
  const taken = placed.flat();
  const drumSpots = setup.drums
    ? setup.drums.map((x) => ({ x, y: groundBelow(terrain, x, 0) }))
    : pick(all.filter((s) => taken.every((o) => Math.hypot(o.x - s.x, o.y - s.y) > 90)), map.drums ?? 0, taken, rnd);
  for (const s of drumSpots) {
    if (s.y < 0) continue;
    // Stood on the higher of its two edges, so it does not sink into a slope.
    const y = Math.min(groundBelow(terrain, s.x - DRUM_R + 2, s.y - 20, s.y + 20), groundBelow(terrain, s.x + DRUM_R - 2, s.y - 20, s.y + 20), s.y);
    drums.push({ x: s.x, y: y < 0 ? s.y : y, vy: 0, fuse: -1, by: -1 });
  }
  // Beehives stand the same way, in the meadow. They ride along with the drums.
  if (!setup.drums) {
    const hiveSpots = pick(all.filter((s) => [...taken, ...drums].every((o) => Math.hypot(o.x - s.x, o.y - s.y) > 110)), map.hives ?? 0, [...taken, ...drums], rnd);
    for (const s of hiveSpots) {
      if (s.y < 0) continue;
      const y = Math.min(groundBelow(terrain, s.x - DRUM_R + 2, s.y - 20, s.y + 20), groundBelow(terrain, s.x + DRUM_R - 2, s.y - 20, s.y + 20), s.y);
      drums.push({ x: s.x, y: y < 0 ? s.y : y, vy: 0, fuse: -1, by: -1, hive: true });
    }
  }

  // Round bales, standing on open ground away from everyone.
  const bales: Bale[] = [];
  if (map.place?.bales?.length) {
    for (const x of map.place.bales) {
      const y = groundBelow(terrain, x, 0, map.waterY);
      if (y >= 0) bales.push({ x, y, vx: 0, vy: 0, r: 16, rolling: false, spin: 0, by: -1 });
    }
  } else if (map.bales) {
    const held = [...taken, ...drums];
    for (const s of pick(all.filter((p) => held.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 70)), map.bales, held, rnd)) {
      bales.push({ x: s.x, y: s.y, vx: 0, vy: 0, r: 16, rolling: false, spin: 0, by: -1 });
    }
  }

  // Nest eggs: one for each squad, at the far end of its own stretch.
  const eggs: Egg[] = [];
  if (setup.rules.nestEggs) {
    const used = [...taken, ...drums, ...bales];
    for (let team = 0; team < teams; team++) {
      const mid = map.w / 2;
      const own = band(team).filter((p) => used.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 45));
      const spot = (own.length ? own : all).slice().sort((a, b) => Math.abs(b.x - mid) - Math.abs(a.x - mid))[Math.floor(rnd() * Math.min(3, own.length || 1))];
      if (!spot) continue;
      used.push(spot);
      eggs.push({ kind: "nest", team, x: spot.x, y: spot.y, vy: 0, hp: 80, maxHp: 80, turns: 0, mother: -1, alive: true });
    }
  }

  // The orchard: trees along the field, three apples in each.
  const trees: Tree[] = [];
  const fruit: Fruit[] = [];
  if (map.orchard) {
    const spots = pick(all.filter((s) => taken.every((o) => Math.abs(o.x - s.x) > 30)), map.orchard, [], rnd);
    for (const s of spots) {
      const h = 80 + Math.round(rnd() * 40);
      trees.push({ x: s.x, y: s.y, h });
      for (let i = 0; i < 3; i++) fruit.push({ x: s.x + (i - 1) * 22 + Math.round((rnd() - 0.5) * 8), y: s.y - h + 8 + Math.round(rnd() * 16), vy: 0, falling: false, by: -1 });
    }
  }

  // Windmills and springboards, on the fields that have them.
  const windmills: Windmill[] = [];
  const springs: Spring[] = [];
  if (map.place) {
    for (const x of map.place.windmills ?? []) {
      const y = groundBelow(terrain, x, 0, map.waterY);
      if (y >= 0) windmills.push({ x, y, h: 104, r: 50, angle: rnd() * Math.PI });
    }
    for (const x of map.place.springs ?? []) {
      const y = groundBelow(terrain, x, 0, map.waterY);
      if (y >= 0) springs.push({ x, y, vy: 0, cool: 0 });
    }
  } else if (map.windmills || map.springs) {
    const held = [...taken, ...drums, ...bales, ...eggs];
    for (const s of pick(all.filter((p) => p.x > 120 && p.x < map.w - 120 && held.every((o) => Math.abs(o.x - p.x) > 36)), map.windmills ?? 0, held, rnd)) {
      windmills.push({ x: s.x, y: s.y, h: 104, r: 50, angle: rnd() * Math.PI });
      held.push(s);
    }
    for (const s of pick(all.filter((p) => held.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 60)), map.springs ?? 0, held, rnd)) {
      springs.push({ x: s.x, y: s.y, vy: 0, cool: 0 });
      held.push(s);
    }
  }

  // King of the hill: the highest place to stand near the middle.
  let hill: Match["hill"] = null;
  if (setup.rules.hill) {
    const middle = all.filter((p) => p.x > map.w * 0.36 && p.x < map.w * 0.64);
    const top = (middle.length ? middle : all).reduce((a, b) => (b.y < a.y ? b : a));
    const at = map.place?.hill;
    hill = at !== undefined ? { x: at, y: groundBelow(terrain, at, 0), r: 56 } : { x: top.x, y: top.y, r: 56 };
  }

  const m: Match = {
    spin: 0, windmills, springs, plane: null, hill, score: setup.teams.map(() => 0), scored: false,
    golf: golf && hole
      ? {
          hole: { x: hole.x, y: hole.y + 12 }, par: Math.max(3, Math.min(6, 1 + Math.round(Math.abs(hole.x - placed[0][0].x) / 380))),
          strokes: setup.teams.map(() => 0), ball: setup.teams.map(() => null), holed: setup.teams.map(() => false),
        }
      : null,
    side, fox: null, hawk: null, decoys: [], swarms: [], trees, fruit, bales, eggs, corn: setup.teams.map(() => 0), fuse: 0, waterBase: map.waterY, riseStep: RISE, spotted: [],
    mapId: map.id, seed: setup.seed, rules: setup.rules, terrain, waterY: map.waterY, birds, shots: [], mines: [], crates: [], drums, fires: [],
    phase: "turn", retreat: 0, spent: 0, burnt: false, swum: false, tick: 0, turnNo: 0, active: 0, lastOf: setup.teams.map(() => -1), teams,
    wind: 0, windMax: map.windMax, clock: 0, stamina: 0,
    weapon: 0, charge: -1, fired: false, volley: 0, calm: 0, phaseT: 0, winner: null, rng: (setup.seed ^ 0x9e3779b9) | 0, events: [],
  };
  if (setup.rules.turnOrder === "weight") {
    startTurn(m, m.birds[turnQueue(m, 1)[0]]);
  } else {
    const first = setup.first ?? Math.floor(nextRandom(m) * teams);
    for (let k = 0; k < teams && !beginTurn(m, (first + k) % teams); k++);
  }
  return m;
}

/**
 * Whether a hand-drawn field has room for two squads of four: enough places to stand on each
 * half, clear of the water. Returns how many places each half has.
 */
export function fieldRoom(code: string): { left: number; right: number; spots: { x: number; y: number }[] } {
  const map = fieldMap(decodeField(code));
  const terrain = makeTerrain(map.w, map.h);
  map.build(terrain, () => 0.5);
  const spots = standingSpots(terrain, map.waterY);
  const apart: Spot[] = [];
  const far = (list: Spot[]) => {
    // Count places at least a bird's width apart.
    let n = 0;
    let last = -1e9;
    for (const s of [...list].sort((a, b) => a.x - b.x)) {
      if (s.x - last >= 40) {
        n++;
        last = s.x;
        apart.push(s);
      }
    }
    return n;
  };
  const left = far(spots.filter((s) => s.x < map.w * 0.48));
  const right = far(spots.filter((s) => s.x > map.w * 0.52));
  return { left, right, spots: apart };
}
