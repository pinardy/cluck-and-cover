import { advanceShot, trialShot } from "./shots";
import { step } from "./step";
import { NO_INPUT, type Match } from "./types";
import { CHARGE_TICKS } from "./weapons";

// Proves a challenge can be won: tries throws from where the bird stands until one (or a run
// of them) puts every dummy out. Used by the tests, not by the game.

interface Throw {
  facing: 1 | -1;
  aim: number;
  /** Ticks to hold fire for; the power is that over CHARGE_TICKS. */
  hold: number;
  weapon: 0 | 1;
}

/** A copy of a match to play on. `ground`, if given, is a buffer the size of the field to copy the ground into rather than a new one. */
export function cloneMatch(m: Match, ground?: Uint8Array): Match {
  const solid = ground ? (ground.set(m.terrain.solid), ground) : m.terrain.solid.slice();
  return {
    ...m,
    rules: { ...m.rules },
    terrain: { ...m.terrain, solid },
    birds: m.birds.map((b) => ({ ...b, items: { ...b.items }, stats: { ...b.stats }, rope: b.rope ? { ...b.rope } : null })),
    windmills: m.windmills.map((w) => ({ ...w })),
    springs: m.springs.map((q) => ({ ...q })),
    plane: m.plane ? { ...m.plane, drops: [...m.plane.drops] } : null,
    score: [...m.score],
    golf: m.golf ? { ...m.golf, strokes: [...m.golf.strokes], holed: [...m.golf.holed], ball: m.golf.ball.map((b) => (b ? { ...b } : null)) } : null,
    shots: m.shots.map((s) => ({ ...s })),
    mines: m.mines.map((k) => ({ ...k })),
    crates: m.crates.map((c) => ({ ...c })),
    drums: m.drums.map((d) => ({ ...d })),
    fires: m.fires.map((f) => ({ ...f })),
    fox: m.fox ? { ...m.fox } : null,
    hawk: m.hawk ? { ...m.hawk } : null,
    decoys: m.decoys.map((d) => ({ ...d })),
    swarms: m.swarms.map((s) => ({ ...s })),
    fruit: m.fruit.map((f) => ({ ...f })),
    bales: m.bales.map((b) => ({ ...b })),
    eggs: m.eggs.map((e) => ({ ...e })),
    corn: [...m.corn],
    spotted: [...m.spotted],
    lastOf: [...m.lastOf] as [number, number],
    events: [],
  };
}

/** Plays a throw by the player's bird, and everything after it until the player is up again or the battle is over. */
function playThrow(m0: Match, th: Throw, ground?: Uint8Array): Match {
  const m = cloneMatch(m0, ground);
  const me = m.birds[m.active];
  me.facing = th.facing;
  me.aim = th.aim;
  if (th.weapon === 1 && me.ammo <= 0) return m;
  step(m, { ...NO_INPUT, weapon: th.weapon });
  for (let i = 0; i <= th.hold; i++) step(m, { ...NO_INPUT, fire: true });
  step(m, NO_INPUT);
  for (let i = 0; i < 60 * 30 && m.phase !== "over"; i++) {
    const up = m.birds[m.active];
    if (m.phase === "turn" && up.team === me.team && i > 5) break;
    step(m, m.phase === "turn" && up.team !== me.team ? { ...NO_INPUT, pass: true } : NO_INPUT);
  }
  return m;
}

const foesOut = (m: Match, team: number) => m.birds.filter((b) => b.team !== team && !b.alive).length;
const foeDamage = (m: Match, team: number) => m.birds.filter((b) => b.team !== team).reduce((s, b) => s + (b.maxHp - Math.max(0, b.hp)), 0);
const score = (m: Match, team: number) => foesOut(m, team) * 1000 + foeDamage(m, team);

/** Every throw worth simulating in full: those whose first shot lands somewhere near a target. */
function candidates(m: Match): Throw[] {
  const me = m.birds[m.active];
  const targets = [...m.birds.filter((b) => b.alive && b.team !== me.team).map((b) => ({ x: b.x, y: b.y - 14 })), ...m.drums.map((d) => ({ x: d.x, y: d.y - 12 }))];
  const out: Throw[] = [];
  const weapons: (0 | 1)[] = me.ammo > 0 ? [0, 1] : [0];
  for (const weapon of weapons) {
    for (const facing of [1, -1] as const) {
      for (let aim = -0.4; aim <= 1.56; aim += 0.02) {
        for (let hold = 6; hold <= CHARGE_TICKS; hold += 2) {
          const ghost = { ...me, facing, aim };
          const s = trialShot(ghost, weapon, hold / CHARGE_TICKS);
          let hit = null;
          for (let i = 0; i < 900 && !hit; i++) hit = advanceShot(m, s);
          if (!hit) continue;
          if (targets.some((t) => Math.hypot(t.x - hit!.x, t.y - hit!.y) < 150)) out.push({ facing, aim, hold, weapon });
        }
      }
    }
  }
  return out;
}

/** A run of up to `throws` throws that puts every foe out, or null. Tries the best `beam` at each step, and the best signature throws to different places. */
export function solve(m: Match, throws: number, beam = 4): Throw[] | null {
  const team = m.birds[m.active].team;
  const total = m.birds.filter((b) => b.team !== team).length;
  // Only the scores are kept: a whole battle for every throw tried would be a lot of ground to hold on to.
  const tried: { th: Throw; score: number; place: string; goes: boolean }[] = [];
  // So every throw tried is played on the same spare ground, not a new copy of the field each.
  const spare = new Uint8Array(m.terrain.solid.length);
  for (const th of candidates(m)) {
    const after = playThrow(m, th, spare);
    if (foesOut(after, team) === total) return [th];
    const b = after.birds[m.active];
    const up = after.birds[after.active];
    tried.push({ th, score: score(after, team), place: `${Math.round(b.x / 24)},${Math.round(b.y / 24)}`, goes: after.phase !== "over" && !!up && up.team === team });
  }
  if (throws <= 1) return null;
  tried.sort((a, b) => b.score - a.score);
  // The best few, and the best signature throws that leave the thrower in different places: a shot
  // that sets the next one up (a swap, say) scores nothing on its own.
  const looks = tried.slice(0, beam);
  const places = new Set<string>();
  for (const r of tried) {
    if (r.th.weapon !== 1 || places.size >= beam || places.has(r.place)) continue;
    places.add(r.place);
    if (!looks.includes(r)) looks.push(r);
  }
  for (const r of looks) {
    if (!r.goes) continue;
    const rest = solve(playThrow(m, r.th), throws - 1, beam);
    if (rest) return [r.th, ...rest];
  }
  return null;
}
