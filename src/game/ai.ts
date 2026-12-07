import { nextRandom } from "./rng";
import { bodyOf } from "./roster";
import { BURN, COMBO_BONUS, CORN_PRICE, DRUM_H, MINE_REACH, allies, building, signatureOf, superOf, underfoot, visibleTo } from "./core";
import { DECOY_H, DECOY_R, SWARM_STING, swarmTarget } from "./farmyard";
import { peckTarget, stepAlong, twineHook } from "./moves";
import { advanceShot, swappable, trialShot, type Impact } from "./shots";
import { step } from "./step";
import { cloneMatch } from "./solve";
import { HONEY, groundBelow, solidAt } from "./terrain";
import { NO_INPUT, type Chicken, type Crate, type Input, type Match, type WeaponDef } from "./types";
import { AIM_MAX, AIM_MIN, CHARGE_TICKS, DRUM_BLAST, DUSTER_BOMB, SEED, WEAPONS } from "./weapons";

// The CPU plays the way a careful player would if they could see the future: it tries a few
// hundred shots out on the real ground with the real wind, keeps the best, and then throws it
// with a wobble in the aim and the power. How big the wobble is, is the whole difficulty setting.
//
// Around that it does what a sensible bird does: walks (and hops up ledges) to somewhere with a
// better shot, picks up crates it can reach, puts a nest up when it is hurt, and after throwing
// walks away from wherever its own shot is about to come down.

export type Skill = "easy" | "medium" | "hard";

/**
 * How a CPU squad likes to play. Reckless throws its best shots and does not mind getting hurt;
 * careful hates hurting itself and digs in when it is hurt; a trickster lives for shoving birds
 * off things.
 */
export type Personality = "steady" | "reckless" | "careful" | "trickster";
export const PERSONALITIES: Personality[] = ["reckless", "careful", "trickster"];

interface Mind {
  /** How much worse hurting its own side is than hurting the other. */
  self: number;
  /** What a signature shot has to beat an egg by. */
  sig: number;
  /** What knocking a bird off a drop is worth. */
  drop: number;
  /** Health share below which it digs in when there is nothing to throw at. */
  brace: number;
  /** Health share below which it puts a nest up. */
  nest: number;
  /** Walks in on the other side rather than throw from far. */
  pushy: boolean;
}

const MINDS: Record<Personality, Mind> = {
  steady: { self: 1.7, sig: 6, drop: 30, brace: 0.45, nest: 0.6, pushy: false },
  reckless: { self: 0.8, sig: 0, drop: 30, brace: 0, nest: 0.35, pushy: true },
  careful: { self: 3, sig: 10, drop: 30, brace: 0.65, nest: 0.8, pushy: false },
  trickster: { self: 1.7, sig: 4, drop: 75, brace: 0.45, nest: 0.6, pushy: false },
};
/** The mind of the CPU now thinking. Set each time one is asked for an input. */
let mind: Mind = MINDS.steady;
/** Fog: none of the other side can be seen, so the CPU throws at where it last knew they were, shakily. Set with `mind`. */
let blind = false;

/** One of the other side, still in it, and (in fog) where the CPU can see it. */
const seenFoe = (m: Match, b: Chicken, me: Chicken) => fit(b) && !allies(m, b.team, me.team) && (blind || visibleTo(m, b, me.team));

/** Works out whether the CPU is throwing blind this turn. */
function lookAround(m: Match, me: Chicken) {
  blind = m.rules.weather === "fog" && !m.birds.some((b) => fit(b) && !allies(m, b.team, me.team) && visibleTo(m, b, me.team));
}

const WOBBLE: Record<Skill, { aim: number; power: number }> = {
  easy: { aim: 0.1, power: 0.1 },
  medium: { aim: 0.045, power: 0.05 },
  hard: { aim: 0.012, power: 0.014 },
};

/** How far a CPU's aim and power stray: by skill, or for a level, in between the two skills either side of it. */
function wobbleAt(skill: Skill | number): { aim: number; power: number } {
  if (typeof skill === "string") return WOBBLE[skill];
  const level = Math.max(0, Math.min(2, skill));
  const [lo, hi] = level < 1 ? [WOBBLE.easy, WOBBLE.medium] : [WOBBLE.medium, WOBBLE.hard];
  const k = level < 1 ? level : level - 1;
  return { aim: lo.aim + (hi.aim - lo.aim) * k, power: lo.power + (hi.power - lo.power) * k };
}

/** The skill nearest a level, for the records. */
export const skillAt = (level: number): Skill => (level < 0.5 ? "easy" : level < 1.5 ? "medium" : "hard");

/** How a level moves after a battle against it: up after a win, down a little further after a loss. */
export const adaptAfter = (level: number, won: boolean | null): number =>
  won === null ? level : Math.round(Math.max(0, Math.min(2, level + (won ? 0.15 : -0.2))) * 100) / 100;

interface Plan {
  facing: 1 | -1;
  aim: number;
  power: number;
  weapon: 0 | 1 | 2;
  score: number;
  /** Spin to put on it, and for a bouncing shot, the fuse in seconds. */
  spin?: -1 | 0 | 1;
  fuse?: number;
}

const fit = (b: Chicken) => b.alive && b.hp > 0;

/** Where this shot would end up, flown on the world as it stands. */
function land(m: Match, b: Chicken, weapon: 0 | 1, power: number, spin = 0, fuse = 0): Impact {
  const s = trialShot(b, weapon, power, spin);
  if (fuse > 0 && s.w.bounce) s.fuse = fuse * 60;
  for (let i = 0; i < 900; i++) {
    const hit = advanceShot(m, s);
    if (hit) return hit;
  }
  return { at: "gone", x: s.x, y: s.y, px: s.x, py: s.y, bird: -1 };
}

/** What a blast of this size and strength at (x, y) is worth to `me`: damage to them, less (and then some) damage to us. */
function blastValue(m: Match, me: Chicken, x: number, y: number, reach: number, punch: number, knock: number): number {
  let total = 0;
  for (const b of m.birds) {
    if (!fit(b)) continue;
    const edge = Math.max(0, Math.hypot(b.x - x, b.y - bodyOf(b).centre - y) - b.def.radius);
    if (edge >= reach) continue;
    const f = 1 - edge / reach;
    // A bird another of our squad hit on its last go takes a combo's extra damage.
    const mk = b.mark;
    const combo = mk && mk.team === me.team && mk.bird !== me.id && m.turnNo - mk.turn <= m.teams ? 1 + COMBO_BONUS : 1;
    const dmg = b.shield ? 0 : punch * f * combo;
    let value = Math.min(dmg, b.hp) + (dmg >= b.hp ? 25 : 0);
    // A hard shove is worth more the nearer the bird stands to a drop.
    if (knock * f > 4) {
      const drop = [-40, 40].some((dx) => {
        const gy = groundBelow(m.terrain, b.x + dx, b.y - 20, b.y + 70);
        return gy < 0 || gy > m.waterY;
      });
      value += drop ? mind.drop : knock * f;
    }
    total += allies(m, b.team, me.team) ? -value * mind.self : blind || visibleTo(m, b, me.team) ? value : 0;
  }
  return total;
}

/** How much a mine lying where one of the other side will walk is worth: some of its blast, as it may well be walked onto. */
const TRAP = 0.35;

/**
 * What a mine lying at (x, y), with nobody near enough to set it off yet, is worth to `me` as a trap.
 * Each of the other side is reckoned to walk at the nearest of ours: a mine on its way, on its level
 * and within a turn's legs, may catch it, the more likely the nearer it lies to it. A mine where one of
 * ours stands, or will step back to, counts against.
 */
export function trapValue(m: Match, me: Chicken, x: number, y: number): number {
  const ours = m.birds.filter((b) => fit(b) && allies(m, b.team, me.team));
  let total = 0;
  for (const b of m.birds) {
    if (!fit(b) || allies(m, b.team, me.team) || !seenFoe(m, b, me)) continue;
    // Close enough to set it off where it stands: that is the blast, counted already.
    if (Math.hypot(b.x - x, b.y - bodyOf(b).centre - y) < MINE_REACH + b.def.radius) continue;
    const goal = ours.reduce<Chicken | null>((a, o) => (!a || Math.abs(o.x - b.x) < Math.abs(a.x - b.x) ? o : a), null);
    if (!goal) continue;
    const dir = Math.sign(goal.x - b.x);
    const d = (x - b.x) * dir;
    if (d <= 0 || d >= Math.abs(goal.x - b.x) - 20 || d > b.def.stamina || Math.abs(y - b.y) > 40) continue;
    total += WEAPONS.mine.damage * TRAP * (1 - d / (b.def.stamina + 1));
  }
  for (const o of ours) if (Math.abs(x - o.x) < MINE_REACH + 30 && Math.abs(y - o.y) < 40) total -= 20;
  return total;
}

/** How good an impact is for `me`. */
function worth(m: Match, me: Chicken, w: WeaponDef, hit: Impact): number {
  const foes = m.birds.filter((b) => seenFoe(m, b, me));
  const nearest = Math.min(...foes.map((b) => Math.hypot(b.x - hit.x, b.y - bodyOf(b).centre - hit.y)));
  if (hit.at === "gone" || hit.at === "splash" || hit.at === "end") return -60 - nearest / 100;
  const reach = (w.fill ? w.fill * 0.8 : w.blast * 1.3) + (w.cluster ? 22 : 0);
  const punch = w.damage + (w.cluster ? SEED.damage * 1.6 : 0);
  let total = blastValue(m, me, hit.x, hit.y, reach, punch, w.knock);
  // A feed drum caught in the blast goes up too.
  if (!w.fill) {
    for (const d of m.drums) {
      if (d.fuse < 0 && Math.hypot(d.x - hit.x, d.y - DRUM_H / 2 - hit.y) < reach + 11) {
        if (d.hive) {
          // A beehive: the bees sting whoever is nearest, which had better not be one of ours.
          const stung = swarmTarget(m, d.x, d.y - DRUM_H / 2);
          if (stung >= 0) {
            const b = m.birds[stung];
            total += allies(m, me.team, b.team) ? -SWARM_STING * 1.6 : SWARM_STING + (b.hp <= SWARM_STING ? 40 : 0);
          }
        } else total += blastValue(m, me, d.x, d.y - DRUM_H / 2, DRUM_BLAST.blast * 1.3, DRUM_BLAST.damage, DRUM_BLAST.knock);
      }
    }
  }
  // Eggs: smashing the other side's nest egg puts a whole squad out; our own is to be kept whole.
  if (!w.fill) {
    for (const e of m.eggs) {
      if (!e.alive) continue;
      const edge = Math.max(0, Math.hypot(e.x - hit.x, e.y - 12 - hit.y) - 10);
      if (edge >= reach) continue;
      const dmg = punch * (1 - edge / reach);
      const value = Math.min(dmg, e.hp) + (dmg >= e.hp ? (e.kind === "nest" ? 120 : 30) : 0);
      total += allies(m, e.team, me.team) ? -value * mind.self : value;
    }
  }
  // Scarecrows: from where it stands the CPU cannot tell one from a bird, so it is happy to hit one.
  if (!w.fill) {
    for (const d of m.decoys) {
      if (allies(m, d.team, me.team)) continue;
      const edge = Math.max(0, Math.hypot(d.x - hit.x, d.y - DECOY_H / 2 - hit.y) - DECOY_R);
      if (edge < reach) total += Math.min(punch * (1 - edge / reach), 50) * 0.9;
    }
  }
  // Honey and frost: worth something for every bird caught, on top of the damage.
  if (w.sticky || w.freeze) {
    for (const b of m.birds) {
      if (!fit(b) || b.shield || b.def.clearHead) continue;
      const edge = Math.max(0, Math.hypot(b.x - hit.x, b.y - bodyOf(b).centre - hit.y) - b.def.radius);
      if (edge >= w.blast * 1.3) continue;
      const slow = w.freeze ? 14 : 9;
      total += allies(m, b.team, me.team) ? -slow * mind.self : seenFoe(m, b, me) ? slow : 0;
    }
  }
  // Swapping. Nobody to swap with means the thrower goes there itself: never off a ledge into the drink.
  // Swapping with one of the other side is worth it to get away from the water, or up onto higher ground.
  if (w.swap === "swap") {
    const other = (hit.at === "bird" && m.birds[hit.bird]?.id !== me.id ? [m.birds[hit.bird]] : swappable(m, hit.x, hit.y, me.id))[0];
    if (!other) {
      const gy = groundBelow(m.terrain, hit.px, hit.py - 4, m.waterY + 30);
      total += gy < 0 || gy > m.waterY - 14 ? -80 : 0;
    } else if (!other.braced && !allies(m, other.team, me.team)) {
      const wet = (y: number) => y > m.waterY - 50;
      if (wet(me.y) && !wet(other.y)) total += 30;
      if (other.y < me.y - 40) total += 10;
    }
  }
  // A mix-up that puts one of the other side where one of ours was in danger, or the other way round.
  if (w.swap === "mix") {
    const [a, b] = swappable(m, hit.x, hit.y, -1);
    if (a && b && allies(m, a.team, me.team) !== allies(m, b.team, me.team)) {
      const [ours, theirs] = allies(m, a.team, me.team) ? [a, b] : [b, a];
      if (ours.y > m.waterY - 50 && theirs.y <= m.waterY - 50) total += 30;
    }
  }
  // A mine that lands with nobody by it is not wasted if it lies in their way.
  if (w.mine && hit.at === "ground") total += trapValue(m, me, hit.px, hit.py);
  if (w.mine) total *= 0.75;
  if (w.fill) total *= 0.5;
  if (total > 0) return total - nearest / 100;
  // Nobody in reach. A shot that lands nearer the other side is still something, but where
  // there is rock in the way the better use of it is a tunnel: a hole a short step from us,
  // on the line towards the nearest of them, that we can walk into next turn and dig on from.
  let progress = -nearest / 22;
  if (hit.at === "ground" && !w.fill && !w.mine && w.blast >= 20) {
    const foe = foes.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (foe) {
      const fx = foe.x - me.x;
      const fy = foe.y - bodyOf(foe).centre - (me.y - bodyOf(me).centre);
      const len = Math.hypot(fx, fy) || 1;
      const hx = hit.x - me.x;
      const hy = hit.y - (me.y - bodyOf(me).centre);
      const along = (hx * fx + hy * fy) / len;
      const off = Math.abs(hx * fy - hy * fx) / len;
      if (along > 0) progress = Math.max(progress, -10 - off / 8 - Math.abs(along - 78) / 10);
    }
  }
  return total + progress;
}

/** How many trial shots the CPU flies per tick while it thinks, so the game never stalls on it. */
const TRIALS_PER_TICK = 110;
/** However short of time, it flies at least this many a tick, so its thinking always gets somewhere. */
const TRIALS_AT_LEAST = 6;

/** The grid of throws the CPU looks over: aims from -0.3 up, powers from 0.15 to full, 0.05 apart. */
const AIMS = Math.floor((AIM_MAX + 0.3) / 0.05) + 1;
const POWERS = 18;
const gridAim = (k: number) => -0.3 + k * 0.05;
const gridPower = (j: number) => 0.15 + j * 0.05;
/** Every other place along the grid, and the last one. */
const coarse = (n: number) => [...Array.from({ length: Math.ceil(n / 2) }, (_, i) => i * 2), ...(n % 2 === 0 ? [n - 1] : [])];
/** How many of the first look's best get the whole grid round them. */
const KEEP = 4;
/** A best shot below this after the first look, and the CPU looks over the rest of the grid too. */
const ENOUGH = 15;

/** The best shot from where the bird stands. Works on a copy of the bird, and pauses after every trial. */
function* bestShot(m: Match, bird: Chicken): Generator<void, Plan> {
  const me: Chicken = { ...bird };
  const foes = m.birds.filter((b) => seenFoe(m, b, me));
  const sides = new Set<1 | -1>(foes.map((b) => (b.x >= me.x ? 1 : -1)));
  const weapons: (0 | 1)[] = me.ammo > 0 ? [0, 1] : [0];
  let best: Plan = { facing: me.facing, aim: 0.8, power: 0.6, weapon: 0, score: -Infinity };
  if (m.golf) return yield* golfShot(m, me);
  if (building(m)) return yield* buildShot(m, me);
  const consider = (facing: 1 | -1, aim: number, power: number, weapon: 0 | 1, spin: -1 | 0 | 1 = 0, fuse = 0) => {
    me.facing = facing;
    me.aim = aim;
    const sig = WEAPONS[signatureOf(me)];
    const w = weapon === 1 ? (me.fury >= 100 && m.rules.fury !== false ? superOf(sig) : sig) : WEAPONS.egg;
    // Signature shots are few: only worth it when they clearly beat an egg.
    const score = worth(m, me, w, land(m, me, weapon, power, spin, fuse)) - (weapon === 1 ? mind.sig : 0) - (spin ? 0.5 : 0);
    if (score > best.score) best = { facing, aim, power, weapon, score, spin, fuse: fuse || undefined };
    return score;
  };
  for (const weapon of weapons) {
    for (const facing of sides) {
      // A first look at every other aim and power (and the ends), then the whole grid round the
      // few best spots it found. Near misses score too, so the best of them lie near the best shots.
      const tried = new Set<number>();
      const found: { k: number; j: number; score: number }[] = [];
      const at = function* (k: number, j: number) {
        if (k < 0 || j < 0 || k >= AIMS || j >= POWERS || tried.has(k * 64 + j)) return;
        tried.add(k * 64 + j);
        found.push({ k, j, score: consider(facing, gridAim(k), gridPower(j), weapon) });
        yield;
      };
      for (const k of coarse(AIMS)) for (const j of coarse(POWERS)) yield* at(k, j);
      const tops = found.sort((a, b) => b.score - a.score).slice(0, KEEP);
      for (const t of tops) for (let dk = -1; dk <= 1; dk++) for (let dj = -1; dj <= 1; dj++) yield* at(t.k + dk, t.j + dj);
      // Nothing much found: the good shots may be narrow ones (off steel, down a tunnel), so look at the rest too.
      if (best.score < ENOUGH) for (let k = 0; k < AIMS; k++) for (let j = 0; j < POWERS; j++) yield* at(k, j);
    }
  }
  // A crop duster to call in: try it over each of the other side.
  if (me.duster > 0) {
    for (const foe of foes) {
      const facing: 1 | -1 = foe.x >= me.x ? 1 : -1;
      const power = (Math.abs(foe.x - me.x) - 110) / 880;
      if (power < 0 || power > 1) continue;
      let score = 0;
      for (const d of [-75, -45, -15, 15, 45, 75]) {
        const x = foe.x + d * facing;
        const y = groundBelow(m.terrain, x, 0, m.waterY);
        if (y >= 0) score += blastValue(m, me, x, y, DUSTER_BOMB.blast * 1.3, DUSTER_BOMB.damage, DUSTER_BOMB.knock) * 0.55;
      }
      if (score - 8 > best.score) best = { facing, aim: me.aim, power, weapon: 2, score: score - 8 };
    }
    if (best.weapon === 2) return best;
  }
  const rough = best as Plan & { weapon: 0 | 1 };
  for (let da = -0.04; da <= 0.041; da += 0.01) {
    for (let dp = -0.04; dp <= 0.041; dp += 0.01) {
      consider(rough.facing, Math.max(AIM_MIN, Math.min(AIM_MAX, rough.aim + da)), Math.max(0.08, Math.min(1, rough.power + dp)), rough.weapon);
      yield;
    }
  }
  // Spin: a little top or back can bring a near miss down on them.
  const fine = best as Plan & { weapon: 0 | 1 };
  for (const spin of [-1, 1] as const) {
    for (let da = -0.06; da <= 0.061; da += 0.03) {
      for (let dp = -0.06; dp <= 0.061; dp += 0.02) {
        consider(fine.facing, Math.max(AIM_MIN, Math.min(AIM_MAX, fine.aim + da)), Math.max(0.08, Math.min(1, fine.power + dp)), fine.weapon, spin);
        yield;
      }
    }
  }
  // A bouncing shot: try each fuse, so it goes off where they are, not where it stops.
  const chosen = best as Plan & { weapon: 0 | 1 };
  if (chosen.weapon === 1 && WEAPONS[signatureOf(me)].bounce) {
    for (let fuse = 1; fuse <= 5; fuse++) {
      for (let dp = -0.08; dp <= 0.081; dp += 0.04) {
        consider(chosen.facing, chosen.aim, Math.max(0.08, Math.min(1, chosen.power + dp)), 1, chosen.spin ?? 0, fuse);
        yield;
      }
    }
  }
  return best;
}

/**
 * Digging in: a mound of dirt a little way in front, towards the nearest of the other side, for a wall
 * to throw over. Mounds fly as eggs do, so the egg's path is the mound's.
 */
function* buildShot(m: Match, me: Chicken): Generator<void, Plan> {
  const foes = m.birds.filter((b) => fit(b) && !allies(m, b.team, me.team));
  const near = foes.sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
  const facing: 1 | -1 = near ? (near.x >= me.x ? 1 : -1) : me.facing;
  const tx = me.x + facing * 80;
  const ty = me.y - 6;
  let best: Plan = { facing, aim: 0.8, power: 0.4, weapon: 0, score: -Infinity };
  for (let aim = 0.2; aim <= 1.45; aim += 0.05) {
    for (let power = 0.15; power <= 1.001; power += 0.05) {
      me.facing = facing;
      me.aim = aim;
      const hit = land(m, me, 0, power);
      const score = (hit.at === "ground" ? 0 : -300) - Math.abs(hit.x - tx) - Math.abs(hit.y - ty) * 0.5;
      if (score > best.score) best = { facing, aim, power, weapon: 0, score };
      yield;
    }
  }
  return best;
}

/** Where a golf egg thrown like this comes to rest: in the cup, lost, or somewhere on the ground. */
function golfRest(m: Match, b: Chicken, power: number, spin: number): { x: number; y: number; cup: boolean; lost: boolean } {
  const g = m.golf!;
  const s = trialShot(b, 0, power, spin, true);
  for (let i = 0; i < 720; i++) {
    const bx = s.x;
    const by = s.y;
    const hit = advanceShot(m, s);
    const cup = Math.abs(s.x - g.hole.x) < 9 && s.y > g.hole.y - 14 && s.y < g.hole.y + 4;
    if (hit) return { x: hit.x, y: hit.y, cup: cup && hit.at === "fuse", lost: hit.at !== "fuse" };
    const ground = solidAt(m.terrain, s.x, s.y + 6) || solidAt(m.terrain, s.x - 6, s.y) || solidAt(m.terrain, s.x + 6, s.y);
    s.calm = ground && Math.hypot(s.x - bx, s.y - by) < 1.6 ? (s.calm ?? 0) + 1 : 0;
    if ((s.vx === 0 && s.vy === 0) || s.calm >= 30 || (cup && Math.hypot(s.vx, s.vy) < 1.5)) return { x: s.x, y: s.y, cup, lost: false };
  }
  return { x: s.x, y: s.y, cup: false, lost: false };
}

/** The CPU golfer: the throw that leaves the egg nearest the hole, or in it. */
function* golfShot(m: Match, me: Chicken): Generator<void, Plan> {
  const g = m.golf!;
  const facing: 1 | -1 = g.hole.x >= me.x ? 1 : -1;
  let best: Plan = { facing, aim: 0.8, power: 0.5, weapon: 0, score: -Infinity };
  const tryShot = (aim: number, power: number, spin: -1 | 0 | 1) => {
    me.facing = facing;
    me.aim = aim;
    const r = golfRest(m, me, power, spin);
    // Nearer the hole is better; lost is a stroke thrown away; in the cup is everything.
    const score = r.cup ? 1000 : r.lost ? -2000 : -Math.hypot(r.x - g.hole.x, (r.y - g.hole.y) * 1.5);
    if (score > best.score) best = { facing, aim, power, weapon: 0, score, spin };
  };
  for (let aim = 0.1; aim <= 1.35; aim += 0.075) {
    for (let power = 0.1; power <= 1.001; power += 0.05) {
      tryShot(aim, power, 0);
      yield;
    }
  }
  const rough = best;
  for (const spin of [-1, 0, 1] as const) {
    for (let da = -0.05; da <= 0.051; da += 0.025) {
      for (let dp = -0.04; dp <= 0.041; dp += 0.02) {
        tryShot(Math.max(AIM_MIN, Math.min(AIM_MAX, rough.aim + da)), Math.max(0.05, Math.min(1, rough.power + dp)), spin);
        yield;
      }
    }
  }
  return best;
}

/** Is there ground, and not the drink, a little way ahead? */
function safeAhead(m: Match, b: Chicken, dir: 1 | -1): boolean {
  for (const ahead of [8, 20]) {
    const y = groundBelow(m.terrain, b.x + dir * ahead, b.y - 44, b.y + 28);
    if (y < 0 || y > m.waterY - 14) return false;
  }
  return true;
}

/** How close to the drink a bird can stand before a shove could put it in. */
const EDGE = 24;

/**
 * What standing here costs a bird by its next turn, as a (negative) score: honey underfoot means only
 * hopping and heavy going; a fire burns at every turn's end; the water's edge is one shove from the
 * drink; being the nearest bird to a standing beehive means the bees, if the other side lets them out.
 */
function risk(m: Match, b: Chicken): number {
  let r = underfoot(m, b) === HONEY ? -10 : 0;
  // Fire: it burns whoever stands in it at the end of each turn, a round of them before it is our turn again.
  if (!b.def.fireproof && b.soaked <= 0 && m.fires.some((f) => Math.abs(b.x - f.x) < 26 && Math.abs(b.y - f.y) < 16)) r -= BURN * 2;
  // A drop into the water either side, close by.
  for (const dir of [1, -1]) {
    const y = groundBelow(m.terrain, b.x + dir * EDGE, b.y - 44, b.y + 60);
    if (y < 0 || y > m.waterY - 14) {
      r -= 8;
      break;
    }
  }
  for (const d of m.drums) {
    if (!d.hive || d.fuse >= 0) continue;
    const hy = d.y - DRUM_H / 2;
    const mine = Math.hypot(b.x - d.x, b.y - bodyOf(b).centre - hy);
    if (mine > 120) continue;
    const nearest = m.birds.every((o) => o.id === b.id || !fit(o) || Math.hypot(o.x - d.x, o.y - bodyOf(o).centre - hy) > mine);
    if (nearest) r -= SWARM_STING;
  }
  return r;
}

/** Would a step or two more this way trip a mine? A walk stops short of one. */
function mineAhead(m: Match, b: Chicken, dir: 1 | -1): boolean {
  const x = b.x + dir * 6;
  const y = b.y - bodyOf(b).centre;
  return m.mines.some((k) => k.trip < 0 && Math.hypot(k.x - x, k.y - y) < MINE_REACH + b.def.radius * 0.5 + 2);
}

/** Highest a hop can get a bird up a ledge. */
const HOP = 40;

/**
 * Where a bird would get to walking this way, up to `limit`, hopping up any ledge it could
 * jump. Moves only the copy it is given.
 */
function ghostWalk(m: Match, ghost: Chicken, dir: 1 | -1, limit: number, stopAt?: number): number {
  let walked = 0;
  let hops = 0;
  while (walked + hops * 22 < limit && ghost.grounded && safeAhead(m, ghost, dir) && !mineAhead(m, ghost, dir)) {
    if (stopAt !== undefined && Math.abs(ghost.x - stopAt) < 6) break;
    // Honey takes three times the legs.
    const cost = underfoot(m, ghost) === HONEY ? 3 : 1;
    const went = stepAlong(m, ghost, dir, 2);
    if (went >= 1) {
      walked += went * cost;
      continue;
    }
    // Blocked. Is there somewhere to stand a hop up and along?
    const ax = ghost.x + dir * 14;
    let top = -1;
    for (let y = Math.round(ghost.y - HOP); y < ghost.y; y++) {
      if (solidAt(m.terrain, ax, y) && !solidAt(m.terrain, ax, y - 1)) {
        top = y;
        break;
      }
    }
    if (top < 0 || solidAt(m.terrain, ax, top - bodyOf(ghost).height)) break;
    ghost.x = ax;
    ghost.y = top;
    hops++;
    walked += 14;
  }
  return walked + hops * 22;
}

/** What a crate is worth to this bird. */
function crateValue(me: Chicken, c: Crate): number {
  if (c.kind === "corn") return Math.min(30, me.maxHp - me.hp) * 0.9;
  if (c.kind === "ammo") return 10;
  if (c.kind === "nest") return me.shield ? 4 : 12;
  return 6;
}

/** A CPU's state as plain data, so its thinking can be done on another thread and brought back. */
export type CpuState = Record<string, unknown>;

/** A CPU's thinking, sent to be done elsewhere: the CPU as it stands, and a copy of the battle as it was. */
export interface ThinkJob {
  cpu: CpuState;
  match: Match;
  bird: number;
  kind: "consider" | "decide";
}

/** Tells one job sent away from another, so a late answer to an old one is thrown away. */
let tickets = 0;

/** Plays one team's turns. Ask it for an input every tick while its bird is up. */
/** A walk to somewhere better to throw from. */
type Move = { dir: 1 | -1; far: number; to?: number };
/** The best found so far in a turn's choice: how good, and the walk it takes (none for here). */
type Pick = { score: number; move: Move | null };

export class Cpu {
  private turn = -1;
  private stage: "wait" | "think" | "walk" | "aim" | "hold" | "peck" | "brace" | "lay" | "special" | "twine" | "done" = "wait";
  private special: "stomp" | "foxes" = "stomp";
  private swingPlan: { aim: number; facing: 1 | -1; pump: number } | null = null;
  private swingT = 0;
  private bossTurns = 0;
  private peckDir: 1 | -1 = 1;
  private wait = 0;
  private plan: Plan | null = null;
  private job: Generator<void, void> | null = null;
  private walkDir: 1 | -1 = 1;
  private walkLeft = 0;
  /** Where the walk is headed, if it is going for something in particular. */
  private walkTo: number | undefined;
  private stuck = 0;
  private lastX = 0;
  private idle = 0;
  /** Where the thrown shot is expected to come down, to walk away from. */
  private impact: { x: number; y: number } | null = null;
  /** This turn, to stand a scarecrow up before anything else: which way, or 0 for no. */
  private decoyDir: 0 | 1 | -1 = 0;
  /** Has dug a foxhole this turn, before bracing in it. */
  private dug = false;
  /** Its own random numbers, kept as plain data so they carry on wherever it thinks. */
  private dice: { rng: number };
  /** The job out with the helper, if one is: its ticket. */
  private away = 0;

  /** A skill, or a level from 0 (easy) to 2 (hard) for a CPU that sits anywhere in between. */
  constructor(private skill: Skill | number, seed: number, readonly personality: Personality = "steady") {
    this.dice = { rng: seed | 0 };
  }

  private rnd() {
    return nextRandom(this.dice);
  }

  /**
   * Set by whoever runs the game: does a thinking job elsewhere, on a background thread, and answers
   * with the CPU's state after it. While it works the CPU stands still; if it fails, the CPU stops
   * asking it and thinks here instead. Unset, the CPU thinks here, a little each tick.
   */
  helper?: (job: ThinkJob) => Promise<CpuState>;

  /** Everything about it but its helpers and any job under way, as plain data. */
  private state(): CpuState {
    const { job: _job, hurry: _hurry, helper: _helper, away: _away, ...rest } = this as unknown as CpuState;
    return rest;
  }

  /** Does a job sent away to the end, and answers with the CPU's state after it. For the background thread. */
  static think(job: ThinkJob): CpuState {
    const cpu = Object.assign(new Cpu("medium", 0), job.cpu);
    mind = MINDS[cpu.personality];
    const m = job.match;
    const me = m.birds[job.bird];
    lookAround(m, me);
    const run = job.kind === "consider" ? cpu.consider(m, me) : cpu.decide(m, me);
    while (!run.next().done);
    return cpu.state();
  }

  /** Starts working out what to do: on the helper's thread if there is one, otherwise here, bit by bit. */
  private begin(m: Match, me: Chicken, kind: ThinkJob["kind"]) {
    // A shot in the air holds things that do not copy across; think here then.
    if (this.helper && m.shots.length === 0) {
      const ticket = (this.away = ++tickets);
      this.helper({ cpu: this.state(), match: m, bird: me.id, kind }).then(
        (after) => {
          if (this.away !== ticket) return;
          this.away = 0;
          const { turn: _turn, ...rest } = after;
          Object.assign(this, rest);
        },
        () => {
          if (this.away !== ticket) return;
          this.away = 0;
          this.helper = undefined;
          // Start this turn's thinking over, here. A walk that wanted a shot works it out again once it stops.
          if (kind === "consider") {
            this.stage = "wait";
            this.wait = 1;
          }
        },
      );
      return;
    }
    this.job = kind === "consider" ? this.consider(m, me) : this.decide(m, me);
  }

  /**
   * Set by whoever draws the game: true once this frame has no time left for thinking, so a slow
   * machine thinks for longer rather than stuttering. Unset, the CPU thinks the same amount every
   * tick whatever the machine, which is what tests and trial battles want.
   */
  hurry?: () => boolean;

  /** True while it is working a shot out, for a "thinking" sign. */
  get thinking(): boolean {
    return this.stage === "wait" || this.stage === "think";
  }

  /** Roughly bell-shaped, between -1 and 1. */
  private bell() {
    return (this.rnd() + this.rnd() + this.rnd()) / 1.5 - 1;
  }

  /** Settles on a shot from where the bird stands, wobble and all. `known` is the best shot from here, if already worked out. */
  private *decide(m: Match, me: Chicken, known?: Plan): Generator<void, void> {
    const plan = known ?? (yield* bestShot(m, me));
    const steady = wobbleAt(this.skill);
    // Throwing blind into fog: much less sure.
    const wobble = blind ? { aim: steady.aim * 2.5, power: steady.power * 2.5 } : steady;
    plan.aim = Math.max(AIM_MIN, Math.min(AIM_MAX, plan.aim + this.bell() * wobble.aim));
    plan.power = Math.max(0.08, Math.min(1, plan.power + this.bell() * wobble.power));
    const ghost: Chicken = { ...me, facing: plan.facing, aim: plan.aim };
    if (plan.weapon === 2 || m.golf) this.impact = null;
    else {
      const hit = land(m, ghost, plan.weapon, plan.power);
      this.impact = { x: hit.x, y: hit.y };
    }
    this.plan = plan;
    this.stage = "aim";
    this.wait = 24;
  }

  /**
   * The turn's choice: a peck, a boss's special, a walk somewhere better (the hill, a crate, a better
   * spot, or just nearer), a swing on the twine, laying or digging in, or a throw from right here.
   * Each option is weighed against the best so far, in a fixed order.
   */
  private *consider(m: Match, me: Chicken): Generator<void, void> {
    // Golf: no walking, no pecking the other golfers. Just the throw.
    if (m.golf) {
      yield* this.decide(m, me);
      return;
    }
    // Digging in: just the mound.
    if (building(m)) {
      yield* this.decide(m, me);
      return;
    }
    const here = yield* bestShot(m, me);
    const peck = this.peckFor(m, me, here.score);
    if (peck) {
      this.stage = "peck";
      this.peckDir = peck;
      return;
    }
    const special = me.def.specials ? this.specialFor(m, me, here.score) : null;
    if (special) {
      this.stage = "special";
      this.special = special;
      return;
    }
    // Staying put is worth the shot from here, less what this spot may cost by next turn.
    const stay = risk(m, me);
    const pick: Pick = { score: here.score + stay, move: null };
    yield* this.toHill(m, me, pick);
    yield* this.toCrates(m, me, pick);
    if (!pick.move && (here.score < (mind.pushy ? 20 : 8) || stay < 0) && m.stamina > 30) yield* this.lookNearby(m, me, pick);
    if (!pick.move && pick.score <= 0 && m.stamina > 40) yield* this.closeIn(m, me, pick);
    // Still nothing much, and some twine: try swinging somewhere better (played through on a copy of the battle).
    if (!pick.move && pick.score < 12 && me.items.twine > 0 && m.stamina > 0) {
      const swing = yield* this.trySwing(m, me, pick.score);
      if (swing) {
        this.swingPlan = swing;
        this.stage = "twine";
        this.swingT = 0;
        return;
      }
    }
    const move = pick.move;
    if (!move) {
      // Nothing much to throw at: Henrietta would sooner lay, and a badly hurt bird digs in.
      if (me.def.lays && !me.laid && pick.score < 12 && this.rnd() < 0.7) {
        this.stage = "lay";
        return;
      }
      if (pick.score < 2 && me.hp < me.maxHp * mind.brace && !me.shield) {
        this.stage = "brace";
        return;
      }
      // Staying put: the best shot from here is the one already found, so no need to look again.
      yield* this.decide(m, me, here);
      return;
    }
    this.stage = "walk";
    this.walkDir = move.dir;
    this.walkTo = move.to;
    this.walkLeft = Math.ceil(move.far / me.def.walk) + 30;
    this.stuck = 0;
    this.lastX = me.x;
  }

  /** Somebody right beside us? A peck may beat any throw, above all when it would shove them off something. */
  private peckFor(m: Match, me: Chicken, throwScore: number): 1 | -1 | null {
    for (const dir of [1, -1] as const) {
      const t = peckTarget(m, { ...me, facing: dir });
      if (t < 0 || allies(m, m.birds[t].team, me.team)) continue;
      const o = m.birds[t];
      const drop = [30, 60].some((dx) => {
        const gy = groundBelow(m.terrain, o.x + dir * dx, o.y - 20, o.y + 80);
        return gy < 0 || gy > m.waterY;
      });
      const value = Math.min(10, o.hp) + (o.hp <= 10 ? 25 : 0) + (drop && !o.shield ? mind.drop * 1.5 : 4);
      if (value > throwScore + 4) return dir;
    }
    return null;
  }

  /** A raid boss: stomp when the other side is close, or whistle up a fox. */
  private specialFor(m: Match, me: Chicken, throwScore: number): "stomp" | "foxes" | null {
    const near = m.birds.filter((o) => seenFoe(m, o, me) && Math.abs(o.x - me.x) < 170 && Math.abs(o.y - me.y) < 60).length;
    // Every third turn of its own it does one of them anyway, unless a throw is too good to pass up.
    const due = this.bossTurns++ % 3 === 0 && throwScore < 90;
    if (near >= 1 && (near >= 2 || due || this.rnd() < 0.7) && throwScore < 80) return "stomp";
    if (!m.fox && (due || (throwScore < 70 && this.rnd() < 0.4))) return "foxes";
    return null;
  }

  /** King of the hill: get up there, or stay. */
  private *toHill(m: Match, me: Chicken, pick: Pick): Generator<void, void> {
    const h = m.hill;
    if (!h || m.stamina <= 20) return;
    const onTop = Math.abs(me.x - h.x) < h.r && Math.abs(me.y - h.y) < 40;
    if (onTop) return;
    const dir: 1 | -1 = h.x > me.x ? 1 : -1;
    const ghost: Chicken = { ...me };
    const far = ghostWalk(m, ghost, dir, m.stamina - 10, h.x);
    if (far > 10 && Math.abs(ghost.x - h.x) < h.r && Math.abs(ghost.y - h.y) < 40) {
      const there = yield* bestShot(m, ghost);
      if (there.score + 35 > pick.score) {
        pick.score = there.score + 35;
        pick.move = { dir, far, to: ghost.x };
      }
    }
  }

  /** A crate within reach, worth the walk? */
  private *toCrates(m: Match, me: Chicken, pick: Pick): Generator<void, void> {
    for (const c of m.crates) {
      if (!c.grounded || Math.abs(c.x - me.x) > m.stamina - 20 || Math.abs(c.y - me.y) > 60) continue;
      const dir = c.x > me.x ? 1 : -1;
      const ghost: Chicken = { ...me };
      const far = ghostWalk(m, ghost, dir, m.stamina - 10, c.x);
      if (Math.abs(ghost.x - c.x) > 12) continue;
      const there = yield* bestShot(m, ghost);
      const score = there.score + crateValue(me, c);
      if (score > pick.score + 4) {
        pick.score = score;
        pick.move = { dir, far, to: c.x };
      }
    }
  }

  /** Nothing worth throwing from here: see whether a short walk either way finds something. */
  private *lookNearby(m: Match, me: Chicken, pick: Pick): Generator<void, void> {
    for (const d of [1, -1] as const) {
      const ghost: Chicken = { ...me };
      // From somewhere bad to stand (honey's heavy going, say), look a little further.
      const far = ghostWalk(m, ghost, d, Math.min(risk(m, me) < 0 ? 170 : 110, m.stamina - 10));
      if (far < 24 || !ghost.grounded) continue;
      const there = yield* bestShot(m, ghost);
      const worthIt = there.score + risk(m, ghost);
      if (worthIt > pick.score + 6) {
        pick.score = worthIt;
        pick.move = { dir: d, far, to: ghost.x };
      }
    }
  }

  /** Nobody in reach from anywhere near: close the distance for next turn, then throw what we can. */
  private *closeIn(m: Match, me: Chicken, pick: Pick): Generator<void, void> {
    const foes = m.birds.filter((b) => seenFoe(m, b, me));
    const near = foes.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (!near || Math.abs(near.x - me.x) <= 160) return;
    const dir: 1 | -1 = near.x > me.x ? 1 : -1;
    const ghost: Chicken = { ...me };
    // Stop well short: walking right up to them makes for a shot that hurts us both.
    const far = ghostWalk(m, ghost, dir, m.stamina - 10, near.x - dir * 150);
    const closer = Math.hypot(near.x - me.x, near.y - me.y) - Math.hypot(near.x - ghost.x, near.y - ghost.y);
    if (far >= 30 && closer > 25) {
      const there = yield* bestShot(m, ghost);
      // Worth going even for the same shot, for being nearer next time (but not onto honey, or by a hive).
      if (there.score + risk(m, ghost) > pick.score - 15) pick.move = { dir, far, to: ghost.x };
    }
  }

  /**
   * Twine, tried for real on copies of the battle: hook at a few angles, swing for a while, let go,
   * and see where the bird lands and what it could throw from there.
   */
  private *trySwing(m: Match, me: Chicken, now: number): Generator<void, { aim: number; facing: 1 | -1; pump: number } | null> {
    const foes = m.birds.filter((b) => seenFoe(m, b, me));
    const dirs = new Set<1 | -1>(foes.map((b) => (b.x >= me.x ? 1 : -1)));
    let best: { aim: number; facing: 1 | -1; pump: number; score: number } | null = null;
    for (const facing of dirs) {
      for (const aim of [0.75, 1.0, 1.25]) {
        const probe = { ...me, facing, aim };
        if (!twineHook(m, probe)) continue;
        for (const pump of [45, 90]) {
          const c = cloneMatch(m);
          const b = c.birds[me.id];
          b.facing = facing;
          b.aim = aim;
          step(c, { ...NO_INPUT, use: "twine" });
          if (!b.rope) continue;
          for (let i = 0; i < pump; i++) step(c, { ...NO_INPUT, move: facing });
          step(c, { ...NO_INPUT, jump: true });
          for (let i = 0; i < 240 && !(b.grounded && b.vx === 0) && b.alive; i++) step(c);
          yield;
          if (!b.alive || b.hp < me.hp || b.swim >= 0 || !b.grounded || c.phase !== "turn") continue;
          const there = yield* bestShot(m, { ...me, x: b.x, y: b.y, grounded: true });
          const score = there.score - 6;
          if (score > now + 10 && (!best || score > best.score)) best = { aim, facing, pump, score };
        }
      }
    }
    return best;
  }

  /** Runs the thinking on a little further. Returns true once it is finished. */
  private work(): boolean {
    for (let i = 1; i <= TRIALS_PER_TICK && this.job; i++) {
      if (this.job.next().done) this.job = null;
      else if (i >= TRIALS_AT_LEAST && this.hurry?.()) break;
    }
    return this.job === null;
  }

  /** After throwing: walk away from where the shot will land if it is close, then call it a turn. */
  private retreat(m: Match, me: Chicken): Input {
    const at = this.impact;
    if (!at || Math.abs(at.x - me.x) > (mind === MINDS.careful ? 160 : 110) || Math.abs(at.y - me.y) > 120 || m.stamina < 2) return { ...NO_INPUT, pass: true };
    const away: 1 | -1 = at.x > me.x ? -1 : 1;
    if (!me.grounded) return NO_INPUT;
    if (!safeAhead(m, me, away)) return { ...NO_INPUT, pass: true };
    return { ...NO_INPUT, move: away };
  }

  /** Which way the nearest bank is, from the water. */
  private bank(m: Match, me: Chicken): 1 | -1 {
    for (let d = 8; d < m.terrain.w; d += 8) {
      for (const dir of [1, -1] as const) {
        const x = me.x + dir * d;
        const y = groundBelow(m.terrain, x, m.waterY - 40, m.waterY + 6);
        if (y >= 0 && y > m.waterY - 30) return dir;
      }
    }
    return me.facing;
  }

  input(m: Match): Input {
    mind = MINDS[this.personality];
    const me = m.birds[m.active];
    lookAround(m, me);
    if ((m.phase === "flight" || m.phase === "settle") && m.retreat > 0) return this.retreat(m, me);
    if (m.phase !== "turn" || m.fired) return NO_INPUT;
    if (m.turnNo !== this.turn) {
      this.turn = m.turnNo;
      this.stage = "wait";
      this.wait = 30 + Math.floor(this.rnd() * 30);
      this.plan = null;
      this.job = null;
      this.away = 0;
      this.impact = null;
      this.idle = 0;
      this.dug = false;
      // A scarecrow, now and then, towards whoever is nearest: something for the other side to waste a shot on.
      const near = m.birds.filter((b) => seenFoe(m, b, me)).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
      this.decoyDir = me.items.decoy > 0 && near && !building(m) && this.rnd() < 0.5 ? (near.x >= me.x ? 1 : -1) : 0;
    }
    // In the water: paddle for the nearest bank low enough to climb out on.
    if (me.swim >= 0) {
      if (m.stamina < 2 || ++this.idle > 400) return { ...NO_INPUT, pass: true };
      return { ...NO_INPUT, move: this.bank(m, me) };
    }
    if (this.stage !== "twine" && (!me.grounded || (me.vx !== 0 && this.stage !== "walk"))) return NO_INPUT;

    switch (this.stage) {
      case "brace":
      case "lay":
      case "special": {
        const act = this.stage;
        // Dig a foxhole first, if there is a shovel to hand, and brace down in it once landed.
        if (act === "brace" && me.items.shovel > 0 && !this.dug) {
          this.dug = true;
          return { ...NO_INPUT, use: "shovel" };
        }
        this.stage = "done";
        return act === "brace" ? { ...NO_INPUT, brace: true } : act === "lay" ? { ...NO_INPUT, lay: true } : { ...NO_INPUT, special: this.special };
      }
      case "twine":
        return this.swing(me);
      case "peck":
        if (me.facing !== this.peckDir) return { ...NO_INPUT, aimAt: { elevation: me.aim, facing: this.peckDir } };
        this.stage = "done";
        this.impact = null;
        return { ...NO_INPUT, melee: "peck" };
      case "wait":
        return this.waitThenThink(m, me);
      case "think":
        // The job moves the stage on itself when it finishes.
        this.work();
        return NO_INPUT;
      case "walk":
        return this.walk(m, me);
      case "aim":
        return this.aim(m, me);
      case "hold": {
        const plan = this.plan!;
        if (m.charge >= 0 && m.charge + 0.5 / CHARGE_TICKS < plan.power) return { ...NO_INPUT, fire: true };
        this.stage = "done";
        return NO_INPUT;
      }
      default:
        // The shot should have gone by now. If something stopped it, think again.
        if (m.charge < 0 && ++this.idle > 90) {
          this.stage = "wait";
          this.wait = 10;
          this.idle = 0;
        }
        return NO_INPUT;
    }
  }

  /** Twine: aim, hook, swing, let go; once down again, think afresh from there. */
  private swing(me: Chicken): Input {
    const s = this.swingPlan!;
    if (!me.rope && this.swingT === 0) {
      if (me.facing !== s.facing || Math.abs(me.aim - s.aim) > 0.001) return { ...NO_INPUT, aimAt: { elevation: s.aim, facing: s.facing } };
      this.swingT = 1;
      return { ...NO_INPUT, use: "twine" };
    }
    if (me.rope) {
      if (this.swingT++ < s.pump) return { ...NO_INPUT, move: s.facing };
      return { ...NO_INPUT, jump: true };
    }
    if (!me.grounded || me.vx !== 0) return NO_INPUT;
    this.stage = "wait";
    this.wait = 12;
    this.swingPlan = null;
    return NO_INPUT;
  }

  /** A moment's pause before the turn's thinking starts, with a nest put up or corn spent first if need be. */
  private waitThenThink(m: Match, me: Chicken): Input {
    if (--this.wait > 0) return NO_INPUT;
    if (this.decoyDir !== 0) {
      if (me.facing !== this.decoyDir) return { ...NO_INPUT, aimAt: { elevation: me.aim, facing: this.decoyDir } };
      this.decoyDir = 0;
      return { ...NO_INPUT, use: "decoy" };
    }
    // Hurt, with a nest to hand: put it up before anything else.
    if (me.items.nest > 0 && !me.shield && me.hp < me.maxHp * mind.nest) return { ...NO_INPUT, use: "nest" };
    // Corn to spend: shots if out of them, a nest if hurt.
    if (m.rules.corn) {
      const corn = m.corn[me.team];
      if (me.ammo === 0 && corn >= CORN_PRICE.ammo) return { ...NO_INPUT, buy: "ammo" };
      if (me.items.nest === 0 && !me.shield && me.hp < me.maxHp * 0.6 && corn >= CORN_PRICE.nest) return { ...NO_INPUT, buy: "nest" };
    }
    this.stage = "think";
    this.begin(m, me, "consider");
    return NO_INPUT;
  }

  /** Walking to where the throw will be better from, hopping anything in the way; then deciding the throw from there. */
  private walk(m: Match, me: Chicken): Input {
    if (this.job || this.away) {
      this.work();
      return NO_INPUT;
    }
    const there = this.walkTo !== undefined && Math.abs(me.x - this.walkTo) < 5;
    if (!there && this.walkLeft-- > 0 && m.stamina > 1 && safeAhead(m, me, this.walkDir) && !mineAhead(m, me, this.walkDir)) {
      // Not getting anywhere: something is in the way, so hop.
      this.stuck = Math.abs(me.x - this.lastX) < 0.2 ? this.stuck + 1 : 0;
      this.lastX = me.x;
      if (this.stuck > 3) {
        this.stuck = -20;
        return { ...NO_INPUT, move: this.walkDir, jump: true };
      }
      return { ...NO_INPUT, move: this.walkDir };
    }
    if (me.vx !== 0) return NO_INPUT;
    this.begin(m, me, "decide");
    return NO_INPUT;
  }

  /** Lining the throw up: shot, spin and fuse first, then the aim swung round in view, then the throw begins. */
  private aim(m: Match, me: Chicken): Input {
    const plan = this.plan!;
    if (m.weapon !== plan.weapon && !m.golf) return { ...NO_INPUT, weapon: plan.weapon };
    if ((plan.spin ?? 0) !== m.spin) return { ...NO_INPUT, spin: plan.spin ?? 0 };
    if (plan.fuse && m.fuse !== plan.fuse) return { ...NO_INPUT, fuse: plan.fuse };
    // Swing the aim round rather than snapping to it, so the player can see it coming.
    const gap = plan.aim - me.aim;
    if (me.facing !== plan.facing || Math.abs(gap) > 0.001) {
      const next = Math.abs(gap) < 0.03 ? plan.aim : me.aim + Math.sign(gap) * 0.03;
      return { ...NO_INPUT, aimAt: { elevation: next, facing: plan.facing } };
    }
    if (--this.wait > 0) return NO_INPUT;
    this.stage = "hold";
    return { ...NO_INPUT, fire: true };
  }
}
