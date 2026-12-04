// The basics every part of a turn leans on: constants, who is where, getting hurt, getting knocked out.
import { mapById } from "./maps";
import { bodyOf } from "./roster";
import { HARD, solidAt } from "./terrain";
import { type Chicken, type ItemId, type Match, type Terrain, type WeaponDef, type WeaponId } from "./types";
import { DUSTER, GOLF_BALL, MOUND, SHOT_GRAVITY, WEAPONS } from "./weapons";

export const BIRD_GRAVITY = 0.25;

/** Steepest step a bird can walk up, in pixels of rise per pixel forward. */
export const CLIMB = 3;

/** How fast the aim swings when tilted, in radians per tick. */
export const TILT = 0.014;

export const JUMP_COST = 22;

export const FLAP_COST = 12;

/** A fall faster than this hurts. */
export const SAFE_FALL = 7.5;

export const MINE_REACH = 30;

/** Legs a bird always has for its retreat, however far it walked before throwing. */
export const RETREAT_WALK = 70;

/** How fast a bird gliding after a wing boost may fall. */
export const GLIDE_FALL = 3.2;

/** Half the width and the height of a feed drum. */
export const DRUM_R = 11;

export const DRUM_H = 24;

/** Damage a patch of fire does to anyone standing in it at the end of a turn. */
export const BURN = 7;

export const PLANK_LENGTH = 110;

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** The bird's signature shot as things stand: a boss in its second phase has a different one. */
export function signatureOf(b: Chicken): WeaponId {
  return b.raging && b.def.rage ? b.def.rage.signature : b.def.signature;
}

export const weaponOf = (m: Match, b: Chicken): WeaponDef =>
  m.rules.golf ? GOLF_BALL : building(m) ? MOUND : m.weapon === 2 ? DUSTER : m.weapon === 1 ? WEAPONS[signatureOf(b)] : WEAPONS.egg;

/** Dig in first: rounds of building before the fighting starts. */
const DIG_ROUNDS = 2;

/** Turns of building at the start of a battle: none unless the battle digs in first. */
export const buildTurns = (m: Match) => (m.rules.digIn && !m.rules.golf ? DIG_ROUNDS * m.teams : 0);

/** Whether the squads are still digging in: every throw is a mound of dirt, and nobody can peck. */
export const building = (m: Match) => m.turnNo <= buildTurns(m);

/** Pull on birds and shots: less of it with the low-gravity mutator. */
export const birdGravity = (m: Match) => BIRD_GRAVITY * (m.rules.lowGravity ? 0.6 : 1);

/** Knocks a bird off its feet: in the air now, its glide and its fall so far forgotten. A standing bird is lifted clear of the ground first. */
export function unseat(b: Chicken, lift = 0) {
  if (lift && b.grounded) b.y -= lift;
  b.grounded = false;
  b.glide = false;
  b.fallSpeed = 0;
}

/** Something that rests on the ground falls when the ground under it goes. True while it has ground under it. */
export function settle(t: Terrain, o: { x: number; y: number; vy: number }, gravity = BIRD_GRAVITY, fastest = 8): boolean {
  if (solidAt(t, o.x, o.y + 1)) {
    o.vy = 0;
    return true;
  }
  o.vy = Math.min(fastest, o.vy + gravity);
  for (let n = Math.ceil(o.vy); n > 0 && !solidAt(t, o.x, o.y + 1); n--) o.y++;
  return false;
}

export const shotGravity = (m: Match) => SHOT_GRAVITY * (m.rules.lowGravity ? 0.55 : 1);

/** Where a shot leaves the bird: just past its beak, along the aim. */
export function muzzle(b: Chicken): { x: number; y: number } {
  const reach = b.def.radius + 9;
  return { x: b.x + Math.cos(b.aim) * reach * b.facing, y: b.y - bodyOf(b).centre - Math.sin(b.aim) * reach };
}

export const fit = (b: Chicken) => b.alive && b.hp > 0;

/** Whether two squads are on the same side: the same squad, or partners in a team battle. */
export const allies = (m: Match, a: number, b: number) => a === b || m.side[a] === m.side[b];

/** What the ground under a bird's feet is made of. */
export function underfoot(m: Match, b: Chicken): number {
  const t = m.terrain;
  for (const dy of [0, 1, 2]) {
    const x = Math.round(b.x);
    const y = Math.round(b.y + dy);
    if (x >= 0 && y >= 0 && x < t.w && y < t.h && t.solid[y * t.w + x]) return t.solid[y * t.w + x];
  }
  return 0;
}

export const onIce = (m: Match, b: Chicken) => b.grounded && !!mapById(m.mapId).ice && underfoot(m, b) === HARD;

/** Can this bird be moved by its player right now: aiming on its turn, or retreating after it. */
export function canMove(m: Match): "turn" | "retreat" | null {
  if (m.phase === "turn" && !m.fired) return "turn";
  if ((m.phase === "flight" || m.phase === "settle") && m.retreat > 0) return "retreat";
  return null;
}

/** The bird whose body is within `pad` of a point, or -1. */
export function birdAt(m: Match, x: number, y: number, pad: number, skip: number): number {
  for (const b of m.birds) {
    if (!b.alive || b.id === skip) continue;
    const r = b.def.radius + pad;
    const dx = b.x - x;
    const dy = b.y - bodyOf(b).centre - y;
    if (dx * dx + dy * dy < r * r) return b.id;
  }
  return -1;
}

/** Is there a feed drum at this point? */
export function drumAt(m: Match, x: number, y: number, pad: number): boolean {
  return m.drums.some((d) => d.fuse < 0 && Math.abs(d.x - x) < DRUM_R + pad && y > d.y - DRUM_H - pad && y < d.y + pad);
}

export function knockOut(m: Match, b: Chicken, by: "ko" | "drink" | "fell") {
  b.alive = false;
  b.hp = 0;
  b.outBy = by;
  const hitter = m.birds[b.lastHit];
  if (hitter && !allies(m, hitter.team, b.team)) hitter.stats.outs++;
  m.events.push({ type: "out", bird: b.id, by, x: b.x, y: b.y });
}

export function endTurn(m: Match) {
  m.phase = "settle";
  m.phaseT = 0;
  m.calm = 0;
  m.charge = -1;
}

/** Fog: how far a bird can see another, in map pixels. */
export const FOG_SIGHT = 240;

/** Fog: whether a bird can be seen by a squad (or its side). Without fog, always. */
export function visibleTo(m: Match, b: Chicken, team: number): boolean {
  if (m.rules.weather !== "fog" || allies(m, b.team, team) || b.id === m.active) return true;
  if ((m.spotted[b.id] ?? -1) >= m.turnNo) return true;
  return m.birds.some((o) => fit(o) && allies(m, o.team, team) && Math.hypot(o.x - b.x, o.y - b.y) < FOG_SIGHT);
}

/** Fog: a bird given away, by its own throw or a blast near it, can be seen by everyone for about a round. */
export function spot(m: Match, b: Chicken) {
  if (m.rules.weather === "fog") m.spotted[b.id] = m.turnNo + m.teams;
}

/** The least the water climbs each turn of sudden death. */
export const RISE = 14;
/** Turns of sudden death it should take the water to reach the birds, however high they stand. */
const RISE_TURNS = 10;

/** Sets how fast the water will climb, as sudden death begins: to the birds in about RISE_TURNS turns. */
export function paceRise(m: Match) {
  const ys = m.birds.filter(fit).map((b) => b.y).sort((a, b) => a - b);
  if (!ys.length) return;
  const middle = ys[Math.floor(ys.length / 2)];
  m.riseStep = clamp(Math.round((m.waterY - middle) / RISE_TURNS), RISE, 60);
}

/** Extra damage for a combo: a teammate hitting a bird that another of the squad hit within the last round. */
export const COMBO_BONUS = 0.25;

export function hurt(m: Match, b: Chicken, amount: number, by: number) {
  if (amount <= 0 || !b.alive) return;
  if (by >= 0 && !allies(m, m.birds[by].team, b.team)) {
    const hitter = m.birds[by];
    const mk = b.mark;
    // A combo: another bird of the hitter's squad hit this one on an earlier turn, no longer ago than one round.
    if (mk && mk.team === hitter.team && mk.bird !== hitter.id && mk.turn < m.turnNo && m.turnNo - mk.turn <= m.teams) {
      const bonus = Math.max(1, Math.round(amount * COMBO_BONUS));
      amount += bonus;
      if (!m.events.some((e) => e.type === "combo" && e.bird === b.id)) {
        m.events.push({ type: "combo", bird: b.id, by, bonus });
        addFury(m, hitter, 8);
      }
    }
    b.mark = { team: hitter.team, bird: hitter.id, turn: m.turnNo };
  }
  const dealt = Math.min(b.hp, amount);
  b.hp -= dealt;
  b.tally += amount;
  b.hurt = 34;
  b.stats.taken += dealt;
  if (by >= 0) {
    b.lastHit = by;
    const hitter = m.birds[by];
    if (!allies(m, hitter.team, b.team)) {
      hitter.stats.dealt += dealt;
      m.volley += dealt;
      addFury(m, hitter, dealt * 0.5);
      // Damage done earns corn for the squad, when corn is in the rules.
      if (m.rules.corn) m.corn[hitter.team] += dealt;
    }
  }
  addFury(m, b, dealt * 0.8);
  // A big hit leaves a bird seeing stars: it cannot walk or jump on its next turn.
  if (amount >= 35 && b.hp > 0 && b.dizzy === 0 && !b.def.clearHead && !b.def.script) {
    b.dizzy = 1;
    m.events.push({ type: "dizzy", bird: b.id });
  }
  m.events.push({ type: "hurt", bird: b.id, amount });
  // A boss below half health gets its second wind.
  if (b.def.rage && !b.raging && b.hp > 0 && b.hp <= b.maxHp / 2) {
    b.raging = true;
    b.ammo += b.def.rage.ammo;
    m.events.push({ type: "rage", bird: b.id, banner: b.def.rage.banner });
  }
  if (b.id === m.active) {
    // Getting hurt on your own turn ends it, and a retreat with it.
    if (m.phase === "turn") endTurn(m);
    m.retreat = 0;
  }
}

/** Fills a bird's fury; full, it says so. */
export function addFury(m: Match, b: Chicken, amount: number) {
  if (m.rules.fury === false || amount <= 0 || !b.alive) return;
  const was = b.fury;
  b.fury = Math.min(100, b.fury + amount);
  if (was < 100 && b.fury >= 100) m.events.push({ type: "fury", bird: b.id });
}

const giants = new Map<WeaponDef, WeaponDef>();

/** A shot with the giant-blasts mutator on. */
export function giant(w: WeaponDef): WeaponDef {
  let s = giants.get(w);
  if (!s) giants.set(w, (s = { ...w, blast: Math.round(w.blast * 1.7), fill: w.fill ? Math.round(w.fill * 1.5) : undefined, knock: w.knock * 1.25, damage: Math.round(w.damage * 1.15) }));
  return s;
}

const muds = new Map<WeaponDef, WeaponDef>();

/** A shot gone off in mud. */
export function muddy(w: WeaponDef): WeaponDef {
  let s = muds.get(w);
  if (!s) muds.set(w, (s = { ...w, blast: Math.round(w.blast * 0.6), damage: Math.round(w.damage * 0.75), knock: w.knock * 0.6, cluster: undefined }));
  return s;
}

const supers = new Map<string, WeaponDef>();

/** The super version of a shot, thrown with full fury: bigger, harder, and one more of them in a volley. */
export function superOf(w: WeaponDef): WeaponDef {
  let s = supers.get(w.id);
  if (!s) {
    s = {
      ...w, name: `Super ${w.name.toLowerCase()}`,
      damage: Math.round(w.damage * 1.4), blast: Math.round(w.blast * 1.25), knock: w.knock * 1.2,
      fill: w.fill ? Math.round(w.fill * 1.3) : undefined, count: w.count ? w.count + 1 : undefined, cluster: w.cluster ? w.cluster + 2 : undefined,
    };
    supers.set(w.id, s);
  }
  return s;
}

/** How far twine reaches. */
export const TWINE_REACH = 380;

/** How far a peck reaches beyond the two birds touching. */
export const PECK_REACH = 16;

export const KICK_COST = 30;

/** What the corn shop sells, and for how much corn. */
export const CORN_PRICE: Record<ItemId | "ammo", number> = { boost: 50, nest: 50, plank: 50, twine: 60, shovel: 40, decoy: 50, ammo: 80 };

/** How far above its usual line the water stands at high tide. */
export const TIDE_HIGH = 30;

/** The tide, turn by turn: how far above its usual line the water stands. */
export const TIDE = [0, 8, 18, TIDE_HIGH, TIDE_HIGH, 18, 8, 0];

/** Rounds an egg needs before it hatches. */
export const HATCH_TURNS = 2;

export const FOX_SPEED = 2.6;

export const FOX_BITE = 16;
