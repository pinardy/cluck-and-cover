// Shots: throwing them, flying them, what they hit, and what happens when they go off.
import { mapById } from "./maps";
import { nextRandom } from "./rng";
import { bodyOf } from "./roster";
import { DIRT, HARD, MUD, carve, fillDisc, groundBelow, materialAt, normalAt, solidAt } from "./terrain";
import { type Chicken, type Match, type Shot, type WeaponDef } from "./types";
import { DRUM_BLAST, DUSTER, DUSTER_BOMB, GOLF_BALL, SEED, WEAPONS, WIND_PUSH, launchSpeed } from "./weapons";
import { BIRD_GRAVITY, DRUM_H, DRUM_R, MINE_REACH, RETREAT_WALK, birdAt, building, clamp, drumAt, fit, giant, hurt, muddy, muzzle, settle, shotGravity, addFury, allies, spot, signatureOf, superOf, unseat, weaponOf } from "./core";
import { DECOY_H, DECOY_R, decoyAt, hitDecoy, hitEgg, letOutBees, scareHawk } from "./farmyard";

/** How far out, as a share of a blast's reach, a miss still counts as a near one. */
const NEAR = 1.5;

/** Something goes off at (x, y): a hole (or a mound), and everyone near it is hurt and thrown. */
export function explode(m: Match, x: number, y: number, w0: WeaponDef, owner: number) {
  const t = m.terrain;
  const w = m.rules.giantBlasts ? giant(w0) : w0;
  if (w.fill) {
    fillDisc(t, x, y, w.fill, DIRT, true);
    m.events.push({ type: "fill", x, y, r: w.fill });
  } else if (w.blast > 0) {
    carve(t, x, y, w.blast);
    m.events.push({ type: "carve", x, y, r: w.blast });
  }
  m.events.push({ type: "boom", x, y, r: w.fill ?? w.blast, big: w.blast >= 44 });
  // Fog: a blast lights up whoever is near it.
  if (m.rules.weather === "fog") for (const b of m.birds) if (b.alive && Math.hypot(b.x - x, b.y - y) < (w.fill ?? w.blast) * 1.8 + 60) spot(m, b);
  const reach = w.fill ? w.fill * 0.8 : w.blast * 1.3;
  for (const b of m.birds) {
    if (!b.alive) continue;
    const cx = b.x;
    const cy = b.y - bodyOf(b).centre;
    const d = Math.hypot(cx - x, cy - y);
    const edge = Math.max(0, d - b.def.radius);
    if (edge < reach) {
      const f = 1 - edge / reach;
      // A nest takes the blast: no damage, and only half the shove. A braced bird is not shoved at all.
      const nest = b.shield;
      const push = b.braced ? 0 : w.knock * f * (nest ? (b.def.thickNest ? 0 : 0.5) : 1) * (b.def.heavy ?? 1);
      const dx = d < 1 ? 0 : (cx - x) / d;
      const dy = d < 1 ? -1 : (cy - y) / d;
      b.vx += dx * push;
      if (push > 0) b.vy += dy * push - 0.9 * f * Math.min(1, w.knock / 3) * (nest ? 0.5 : 1) * (b.def.heavy ?? 1);
      if (push > 0.8) {
        unseat(b, 1.5);
      }
      if (nest) {
        b.shield = false;
        m.events.push({ type: "shield", bird: b.id });
        if (b.id === m.active) m.retreat = 0;
      } else {
        const dmg = Math.round(w.damage * f * (b.braced ? 0.5 : 1));
        hurt(m, b, m.rules.oneHit && dmg > 0 ? Math.max(dmg, b.hp) : dmg, owner);
        // Honey sticks its feet for its next turn; a cold snap freezes it solid.
        if (b.alive && b.hp > 0 && !b.def.clearHead) {
          if (w.freeze) {
            b.dizzy = 1;
            b.frozen = true;
            b.sticky = 0;
            m.events.push({ type: "freeze", bird: b.id });
          } else if (w.sticky && !b.frozen && b.sticky === 0) {
            b.sticky = 1;
            m.events.push({ type: "stuck", bird: b.id });
          }
        }
      }
    }
    else if (!w.fill && w.damage > 0 && owner >= 0 && edge < reach * NEAR && !b.braced && !b.shield && m.birds[owner].alive && !allies(m, m.birds[owner].team, b.team)) {
      // A near miss: no damage, but a shove away from it, and a little fury for the thrower for getting so close.
      const f = 1 - (edge - reach) / (reach * (NEAR - 1));
      const push = w.knock * 0.35 * f * (b.def.heavy ?? 1);
      const dx = cx === x ? 0 : Math.sign(cx - x);
      b.vx += dx * push;
      if (b.grounded && push > 0.4) {
        b.vy -= push * 0.6;
        unseat(b, 1.5);
      }
      addFury(m, m.birds[owner], 4 + 4 * f);
      m.events.push({ type: "close", bird: b.id, by: owner });
    }
    if (w.fill) {
      // Anyone the dirt landed on is lifted to the top of the heap.
      for (let i = 0; i < 100 && solidAt(t, b.x, b.y - 1); i++) b.y--;
    }
  }
  if (!w.fill) m.crates = m.crates.filter((c) => Math.hypot(c.x - x, c.y - 8 - y) > w.blast + 14);
  // Round bales are knocked rolling; one caught right in the middle of it is blown apart.
  for (let i = m.bales.length - 1; i >= 0; i--) {
    const bl = m.bales[i];
    const d = Math.hypot(bl.x - x, bl.y - bl.r - y);
    if (d < (w.fill ? 0 : w.blast * 0.45)) {
      m.events.push({ type: "boom", x: bl.x, y: bl.y - bl.r, r: 18, big: false });
      m.bales.splice(i, 1);
      continue;
    }
    if (d < reach + bl.r && !w.fill) {
      const f = 1 - Math.max(0, d - bl.r) / reach;
      bl.vx += (bl.x === x ? (nextRandom(m) < 0.5 ? -1 : 1) : Math.sign(bl.x - x)) * w.knock * 1.6 * Math.max(0.35, f);
      bl.vy = Math.min(bl.vy, -1.5 * f);
      bl.rolling = true;
      bl.by = owner;
      m.events.push({ type: "baleRoll", x: bl.x, y: bl.y });
    }
  }
  // Scarecrows in the blast take it, and fall apart if they take enough.
  if (!w.fill) {
    for (const d of m.decoys) {
      const edge = Math.max(0, Math.hypot(d.x - x, d.y - DECOY_H / 2 - y) - DECOY_R);
      if (edge < reach) hitDecoy(m, d, Math.round(w.damage * (1 - edge / reach)));
    }
    m.decoys = m.decoys.filter((d) => d.hp > 0);
  }
  // A cold snap puts out whatever is burning near it.
  if (w.freeze && m.fires.length) m.fires = m.fires.filter((f) => Math.hypot(f.x - x, f.y - y) > reach + 10);
  // Eggs in the blast crack, and go if they crack enough.
  for (const e of m.eggs) {
    if (!e.alive) continue;
    const d = Math.max(0, Math.hypot(e.x - x, e.y - 12 - y) - 10);
    if (d >= reach || w.fill) continue;
    hitEgg(m, e, Math.round(w.damage * (1 - d / reach)));
  }
  // A blast in the orchard shakes apples loose.
  for (const f of m.fruit) {
    if (!f.falling && Math.hypot(f.x - x, f.y - y) < (w.fill ?? w.blast) + 55) {
      f.falling = true;
      f.by = owner;
      m.events.push({ type: "fruitFall", x: f.x, y: f.y });
    }
  }
  // A blast near the hawk makes it let go and fly off.
  if (m.hawk && !m.hawk.done && Math.hypot(m.hawk.x - x, m.hawk.y - y) < (w.fill ?? w.blast) + 60) scareHawk(m);
  // And scares off a fox.
  if (m.fox && !m.fox.done && Math.hypot(m.fox.x - x, m.fox.y - y) < (w.fill ?? w.blast) + 60) {
    m.fox.done = true;
    m.fox.dir = m.fox.x < x ? -1 : 1;
    m.events.push({ type: "foxOff", x: m.fox.x, y: m.fox.y });
  }
  for (const k of m.mines) {
    if (Math.hypot(k.x - x, k.y - y) < (w.fill ?? w.blast) + 12) k.trip = k.trip < 0 ? 6 : Math.min(k.trip, 6);
  }
  if (!w.fill) {
    for (const dr of m.drums) {
      if (dr.fuse < 0 && Math.hypot(dr.x - x, dr.y - DRUM_H / 2 - y) < reach + DRUM_R) {
        dr.fuse = 10;
        dr.by = owner;
      }
    }
  }
  if (w.burn && m.rules.weather !== "rain") {
    // Something hot came down here: the ground under it catches.
    const gy = groundBelow(t, x, y - 8, y + 50);
    if (gy >= 0 && gy < m.waterY) {
      const near = m.fires.find((f) => Math.abs(f.x - x) < 14 && Math.abs(f.y - gy) < 14);
      if (near) near.turns = Math.max(near.turns, w.burn);
      else {
        m.fires.push({ x, y: gy, turns: w.burn, owner });
        m.events.push({ type: "ignite", x, y: gy });
      }
    }
  }
}

/** What became of a shot this tick. `px, py` is the last place it was in the open. */
export interface Impact {
  at: "ground" | "bird" | "fuse" | "end" | "splash" | "gone";
  x: number;
  y: number;
  px: number;
  py: number;
  bird: number;
}

/**
 * Moves a shot on by one tick. Changes nothing but the shot itself, so the CPU can use it to
 * see where a shot would land. Returns what it hit, or null while it is still flying.
 */
export function advanceShot(m: Match, s: Shot, onBounce?: (x: number, y: number, kind?: "ricochet") => void): Impact | null {
  const t = m.terrain;
  const w = s.w;
  const done = (at: Impact["at"], px = s.x, py = s.y, bird = -1): Impact => ({ at, x: s.x, y: s.y, px, py, bird });
  s.age++;
  if (w.life && s.age > w.life) return done("end");
  if (w.bounce && --s.fuse <= 0) return done("fuse");

  if (s.dig >= 0) {
    // Underground: straight on, until it runs out of push or finds somebody.
    const speed = Math.hypot(s.vx, s.vy) || 1;
    s.x += (s.vx / speed) * 3;
    s.y += (s.vy / speed) * 3;
    s.dig -= 3;
    const bird = birdAt(m, s.x, s.y, w.size + 2, -1);
    if (bird >= 0) return done("bird", s.x, s.y, bird);
    if (s.dig <= 0 || s.x < 0 || s.x >= t.w || s.y >= m.waterY) return done("ground");
    return null;
  }

  // A bouncer that has come to rest stays put while there is something under it.
  if (w.bounce && s.vx === 0 && s.vy === 0 && solidAt(t, s.x, s.y + 3)) return null;

  s.vx += m.wind * WIND_PUSH * w.wind;
  // Topspin dips a shot, backspin holds it up.
  s.vy += shotGravity(m) * w.gravity * (1 + 0.16 * (s.spin ?? 0));
  // Through a windmill's sails: pushed round the way they turn.
  for (const mill of m.windmills) {
    const hx = mill.x;
    const hy = mill.y - mill.h;
    const dx = s.x - hx;
    const dy = s.y - hy;
    const d = Math.hypot(dx, dy);
    if (d < mill.r && d > 4) {
      const turn = millTurn(m);
      const k = 0.5 * (1 - d / mill.r) * Math.sign(turn || 1);
      s.vx += (-dy / d) * k;
      s.vy += (dx / d) * k;
    }
  }
  const speed = Math.hypot(s.vx, s.vy);
  const steps = Math.max(1, Math.ceil(speed / 2));
  for (let i = 0; i < steps; i++) {
    const px = s.x;
    const py = s.y;
    s.x += s.vx / steps;
    s.y += s.vy / steps;
    if (s.x < -300 || s.x > t.w + 300 || s.y > t.h + 40) return done("gone");
    if (s.y > m.waterY) {
      // Low and fast over the water: it skips.
      if (w.skims && s.skips < w.skims && s.vy > 0 && Math.abs(s.vx) > 2.4 && s.vy < Math.abs(s.vx) * 1.1) {
        s.skips++;
        s.y = m.waterY - 1;
        s.vy = -s.vy * 0.62;
        s.vx *= 0.86;
        onBounce?.(s.x, m.waterY);
        break;
      }
      return done("splash");
    }
    if (!w.bounce && s.age > s.shy) {
      const bird = birdAt(m, s.x, s.y, w.size, s.age < 16 ? s.owner : -1);
      if (bird >= 0) return done("bird", px, py, bird);
      if (m.drums.length && drumAt(m, s.x, s.y, w.size)) return done("ground", px, py);
      if (m.bales.length && m.bales.some((bl) => Math.hypot(bl.x - s.x, bl.y - bl.r - s.y) < bl.r + w.size)) return done("ground", px, py);
      if (m.eggs.length && m.eggs.some((e) => e.alive && Math.hypot(e.x - s.x, e.y - 12 - s.y) < 11 + w.size)) return done("ground", px, py);
      if (m.decoys.length && decoyAt(m, s.x, s.y, w.size)) return done("ground", px, py);
    }
    if (solidAt(t, s.x, s.y)) {
      if (w.bounce) {
        const n = normalAt(t, s.x, s.y);
        s.x = px;
        s.y = py;
        const into = s.vx * n.x + s.vy * n.y;
        if (n.x === 0 && n.y === 0) {
          s.vx *= -w.bounce.keep;
          s.vy *= -w.bounce.keep;
        } else if (into < 0) {
          // Lose most of the speed into the ground, and a little of the speed along it.
          const tx = s.vx - into * n.x;
          const ty = s.vy - into * n.y;
          // Topspin runs on along the ground; backspin bites and stops.
          const along = 0.82 + 0.15 * (s.spin ?? 0);
          s.vx = tx * along - into * n.x * w.bounce.keep;
          s.vy = ty * along - into * n.y * w.bounce.keep;
        }
        if (Math.hypot(s.vx, s.vy) < 0.6) {
          s.vx = 0;
          s.vy = 0;
        } else if (into < -1) onBounce?.(s.x, s.y);
        break;
      }
      if (w.drill) {
        s.dig = w.drill;
        return null;
      }
      // Steel: a shot glances off, twice at most, losing some speed each time.
      if (!w.fill && s.ricochets < 2 && materialAt(t, s.x, s.y) === HARD && mapById(m.mapId).steel) {
        const n = normalAt(t, s.x, s.y);
        s.x = px;
        s.y = py;
        const into = s.vx * n.x + s.vy * n.y;
        if (n.x === 0 && n.y === 0) {
          s.vx *= -0.6;
          s.vy *= -0.6;
        } else {
          s.vx = (s.vx - 2 * into * n.x) * 0.65;
          s.vy = (s.vy - 2 * into * n.y) * 0.65;
        }
        s.ricochets++;
        onBounce?.(s.x, s.y, "ricochet");
        break;
      }
      return done("ground", px, py);
    }
  }
  if (speed > 0.01) s.rot = Math.atan2(s.vy, s.vx);
  return null;
}

function newShot(w: WeaponDef, owner: number, x: number, y: number, vx: number, vy: number, delay: number): Shot {
  return { w, x, y, vx, vy, age: 0, owner, delay, fuse: w.bounce?.fuse ?? 0, dig: -1, rot: Math.atan2(vy, vx), shy: 0, skips: 0, ricochets: 0 };
}

/** The shot a bird would fire at this aim and power: the middle one of a volley. For the CPU to try out. */
export function trialShot(b: Chicken, weapon: 0 | 1, power: number, spin = 0, golf = false): Shot {
  const w = golf ? GOLF_BALL : weapon === 1 ? WEAPONS[signatureOf(b)] : WEAPONS.egg;
  const speed = launchSpeed(w, b.def.arm, power);
  const at = muzzle(b);
  const s = newShot(w, b.id, at.x, at.y, Math.cos(b.aim) * speed * b.facing, -Math.sin(b.aim) * speed, 0);
  s.spin = spin;
  return s;
}

/** How fast and which way the windmills turn: with the wind. */
export const millTurn = (m: Match) => 0.015 + m.wind * 0.07;

/** Where a crop duster called in at this power drops its middle bomb. */
export function dusterTarget(m: Match, b: Chicken, power: number): number {
  return clamp(b.x + b.facing * (110 + power * 880), 40, m.terrain.w - 40);
}

function callDuster(m: Match, b: Chicken, power: number) {
  const t = m.terrain;
  const tx = dusterTarget(m, b, power);
  const dir: 1 | -1 = b.facing;
  const drops = [-75, -45, -15, 15, 45, 75].map((d) => tx + d * dir);
  // High over the tallest ground along its run.
  let top = m.waterY;
  for (const x of drops) {
    const g = groundBelow(t, x, 0, m.waterY);
    if (g >= 0) top = Math.min(top, g);
  }
  m.plane = { x: dir > 0 ? -90 : t.w + 90, y: Math.max(40, top - 170), dir, drops, owner: b.id };
  m.events.push({ type: "plane", dir, x: tx });
}

export function movePlane(m: Match) {
  const p = m.plane!;
  p.x += p.dir * 7;
  while (p.drops.length && (p.dir > 0 ? p.x >= p.drops[0] : p.x <= p.drops[0])) {
    p.drops.shift();
    const bomb = newShot(DUSTER_BOMB, p.owner, p.x, p.y + 10, p.dir * 2.2, 0.5, 0);
    bomb.age = 20;
    m.shots.push(bomb);
    m.events.push({ type: "bombs", x: p.x, y: p.y });
  }
  if (!p.drops.length && (p.x < -120 || p.x > m.terrain.w + 120)) m.plane = null;
}

export function fire(m: Match, b: Chicken, power: number) {
  if (m.golf) m.golf.strokes[b.team]++;
  // Fog: the throw gives the thrower away.
  spot(m, b);
  // The crop duster: no throw, a plane.
  if (m.weapon === 2 && b.duster > 0) {
    if (!m.rules.practice) b.duster--;
    b.lastPower = power;
    callDuster(m, b, power);
    m.fired = true;
    m.charge = -1;
    m.volley = 0;
    m.spent += DUSTER.weight;
    m.phase = "flight";
    m.phaseT = 0;
    m.retreat = Math.round(m.rules.retreatSeconds * 60);
    if (m.retreat > 0) {
      m.stamina = Math.max(m.stamina, RETREAT_WALK);
      m.events.push({ type: "retreat", bird: b.id, ticks: m.retreat });
    }
    return;
  }
  // Full fury: the signature shot goes as a super one, and the fury is spent.
  const full = m.weapon === 1 && b.fury >= 100 && m.rules.fury !== false;
  const w = full ? superOf(weaponOf(m, b)) : weaponOf(m, b);
  if (full) b.fury = 0;
  // Mounds thrown while digging in are not counted as throws.
  if (building(m)) {
    /* not a throw */
  } else if (m.weapon === 1) b.stats.sigs++;
  else b.stats.eggs++;
  if (m.weapon === 1 && !m.rules.practice && !m.rules.endless) b.ammo--;
  b.lastPower = power;
  const speed = launchSpeed(w, b.def.arm, power);
  const count = w.count ?? 1;
  for (let i = 0; i < count; i++) {
    const a = b.aim + (w.spread ? (i - (count - 1) / 2) * w.spread : 0);
    const shot = newShot(w, b.id, b.x, b.y, Math.cos(a) * speed * b.facing, -Math.sin(a) * speed, 1 + i * (w.every ?? 0));
    if (w.bounce && m.fuse > 0 && !m.golf) shot.fuse = Math.round(m.fuse * 60);
    if (full) shot.super = true;
    shot.spin = m.spin;
    m.shots.push(shot);
  }
  m.fired = true;
  m.charge = -1;
  m.volley = 0;
  m.spent += w.weight;
  m.phase = "flight";
  m.phaseT = 0;
  // A few seconds to get to safety, with legs enough to do it.
  m.retreat = Math.round(m.rules.retreatSeconds * 60);
  if (m.retreat > 0) {
    m.stamina = Math.max(m.stamina, RETREAT_WALK);
    m.events.push({ type: "retreat", bird: b.id, ticks: m.retreat });
  }
}

export function moveShots(m: Match) {
  const live = m.shots;
  m.shots = [];
  for (const s of live) {
    const w = s.w;
    if (s.delay > 0) {
      if (--s.delay > 0) {
        m.shots.push(s);
        continue;
      }
      const owner = m.birds[s.owner];
      if (!owner.alive) continue;
      const at = muzzle(owner);
      s.x = at.x;
      s.y = at.y;
      m.events.push({ type: "fire", x: s.x, y: s.y, kind: w.kind, bird: s.owner });
    }
    const bx = s.x;
    const by = s.y;
    const hit = advanceShot(m, s, (x, y, kind) => m.events.push(kind === "ricochet" ? { type: "ricochet", x, y } : y === m.waterY ? { type: "skim", x, y } : { type: "bounce", x, y }));
    if (m.golf && w === GOLF_BALL) {
      const g = m.golf;
      const team = m.birds[s.owner].team;
      const inCup = Math.abs(s.x - g.hole.x) < 9 && s.y > g.hole.y - 14 && s.y < g.hole.y + 4;
      // Settled: stopped dead, or only rocking about in one spot for half a second.
      // (Wedged in a crack it can keep a speed without getting anywhere: how far it went counts.)
      const onGround = solidAt(m.terrain, s.x, s.y + 6) || solidAt(m.terrain, s.x - 6, s.y) || solidAt(m.terrain, s.x + 6, s.y);
      s.calm = onGround && Math.hypot(s.x - bx, s.y - by) < 1.6 ? (s.calm ?? 0) + 1 : 0;
      const still = (s.vx === 0 && s.vy === 0) || s.calm >= 30;
      if (!hit && !(still || (inCup && Math.hypot(s.vx, s.vy) < 1.5))) {
        m.shots.push(s);
        continue;
      }
      if (inCup && (!hit || hit.at === "fuse")) {
        g.holed[team] = true;
        m.events.push({ type: "holed", strokes: g.strokes[team], par: g.par, team });
      } else if (!hit || hit.at === "fuse") {
        g.ball[team] = { x: s.x, y: s.y };
        m.events.push({ type: "ballStop", x: s.x, y: s.y, team });
      } else {
        // In the drink, or off the field: a stroke's penalty, and play again from where it was.
        g.strokes[team]++;
        if (hit.at === "splash") m.events.push({ type: "splash", x: hit.x, y: m.waterY });
        m.events.push({ type: "penalty" });
      }
      continue;
    }
    if (!hit) {
      if (s.dig >= 0) {
        carve(m.terrain, s.x, s.y, 6);
        m.events.push({ type: "carve", x: s.x, y: s.y, r: 6 });
        if (s.age % 4 === 0) m.events.push({ type: "dig", x: s.x, y: s.y });
      }
      m.shots.push(s);
      continue;
    }
    if (hit.at === "gone" || hit.at === "end") continue;
    if (hit.at === "splash") {
      m.events.push({ type: "splash", x: hit.x, y: m.waterY });
      continue;
    }
    if (w.mine && hit.at === "ground") {
      m.mines.push({ x: hit.px, y: hit.py, vy: 0, arm: 120, trip: -1, owner: s.owner });
      m.events.push({ type: "mineSet", x: hit.px, y: hit.py });
      continue;
    }
    // Mud swallows a shot: a smaller blast, and a squelch.
    if (hit.at === "ground" && [materialAt(m.terrain, hit.x, hit.y), materialAt(m.terrain, hit.x, hit.y + 3)].includes(MUD)) {
      m.events.push({ type: "squelch", x: hit.x, y: hit.y });
      explode(m, hit.x, hit.y, muddy(w), s.owner);
      if (w.swap) swapAt(m, s.owner, hit, w.swap);
      continue;
    }
    explode(m, hit.x, hit.y, w, s.owner);
    if (w.swap) swapAt(m, s.owner, hit, w.swap);
    if (w.cluster) {
      m.events.push({ type: "split", x: hit.x, y: hit.y });
      for (let i = 0; i < w.cluster; i++) {
        const fan = (i - (w.cluster - 1) / 2) * 0.95 + (nextRandom(m) - 0.5) * 0.5;
        const seed = newShot(SEED, s.owner, hit.px, hit.py - 3, fan, -3.4 - nextRandom(m) * 1.4, 0);
        // Old enough to hit the bird that threw the chilli, but not anyone at all for a moment.
        seed.age = 16;
        seed.shy = 25;
        m.shots.push(seed);
      }
    }
  }
}

/** How far from where a swapping shot lands a bird can be and still be swapped. */
const SWAP_REACH = 70;

/** Puts a bird down here, in the air, to fall to whatever is below. */
function setDown(b: Chicken, x: number, y: number) {
  b.x = x;
  b.y = y;
  b.vx = 0;
  b.vy = 0;
  b.swim = -1;
  b.rope = null;
  unseat(b);
}

/**
 * The birds a swapping shot can move, nearest first: standing within reach of where it landed, and
 * not dug in (a braced bird stays put).
 */
export function swappable(m: Match, x: number, y: number, skip: number): Chicken[] {
  return m.birds
    .filter((b) => fit(b) && b.id !== skip && !b.braced && Math.hypot(b.x - x, b.y - bodyOf(b).centre - y) < SWAP_REACH + b.def.radius)
    .sort((a, b) => Math.hypot(a.x - x, a.y - bodyOf(a).centre - y) - Math.hypot(b.x - x, b.y - bodyOf(b).centre - y));
}

/** Where a swapping shot came down, birds change places. */
function swapAt(m: Match, owner: number, hit: Impact, mode: "swap" | "mix") {
  const me = m.birds[owner];
  if (!me || !fit(me)) return;
  const t = m.terrain;
  let a: Chicken | undefined;
  let b: Chicken | undefined;
  if (mode === "swap") {
    a = me;
    const near = swappable(m, hit.x, hit.y, me.id);
    b = (hit.at === "bird" && near.find((o) => o.id === hit.bird)) || near[0];
  } else {
    [a, b] = swappable(m, hit.x, hit.y, -1);
  }
  if (!a) return;
  if (b) {
    const ax = a.x;
    const ay = a.y;
    setDown(a, b.x, b.y - 1);
    setDown(b, ax, ay - 1);
    // Whoever threw it gets the credit for anyone it puts somewhere bad.
    if (a.id !== owner) a.lastHit = owner;
    if (b.id !== owner) b.lastHit = owner;
    spot(m, a);
    spot(m, b);
    m.events.push({ type: "swap", a: a.id, b: b.id, x: hit.x, y: hit.y });
  } else if (mode === "swap") {
    // Nobody to swap with: the thrower goes there itself, standing on whatever is below.
    const x = clamp(hit.px, 4, t.w - 4);
    const gy = groundBelow(t, x, hit.py - 4, m.waterY + 30);
    setDown(me, x, (gy >= 0 ? gy : hit.py) - 1);
    spot(m, me);
    m.events.push({ type: "swap", a: me.id, b: -1, x: hit.x, y: hit.y });
  } else return;
  // Moved: whatever retreat was left is over.
  if (a.id === m.active || b?.id === m.active) m.retreat = 0;
}

export function moveMines(m: Match) {
  const t = m.terrain;
  for (let i = m.mines.length - 1; i >= 0; i--) {
    const k = m.mines[i];
    settle(t, k);
    if (k.y > m.waterY) {
      m.events.push({ type: "splash", x: k.x, y: m.waterY });
      m.mines.splice(i, 1);
      continue;
    }
    if (k.arm > 0) k.arm--;
    else if (k.trip < 0 && m.birds.some((b) => fit(b) && Math.hypot(b.x - k.x, b.y - bodyOf(b).centre - k.y) < MINE_REACH + b.def.radius * 0.5)) {
      k.trip = 45;
      m.events.push({ type: "mineTrip", x: k.x, y: k.y });
    }
    if (k.trip >= 0 && --k.trip <= 0) {
      m.mines.splice(i, 1);
      explode(m, k.x, k.y - 3, WEAPONS.mine, k.owner);
    }
  }
}

export function moveDrums(m: Match) {
  const t = m.terrain;
  for (let i = m.drums.length - 1; i >= 0; i--) {
    const d = m.drums[i];
    // A drum stands as long as either edge has ground under it.
    if (solidAt(t, d.x - DRUM_R + 2, d.y + 1) || solidAt(t, d.x + DRUM_R - 2, d.y + 1)) d.vy = 0;
    else settle(t, d, BIRD_GRAVITY, 9);
    if (d.y > m.waterY + 10) {
      m.events.push({ type: "splash", x: d.x, y: m.waterY });
      m.drums.splice(i, 1);
      continue;
    }
    if (d.fuse >= 0 && --d.fuse <= 0) {
      // Taken out before it goes off, so its own blast cannot set it off again.
      m.drums.splice(i, 1);
      if (d.hive) {
        // A beehive does not go up: the bees come out.
        letOutBees(m, d.x, d.y - DRUM_H / 2, d.by);
        continue;
      }
      m.events.push({ type: "drum", x: d.x, y: d.y - DRUM_H / 2 });
      explode(m, d.x, d.y - DRUM_H / 2, DRUM_BLAST, d.by);
      // The list may have changed under us; start the count again from the end.
      i = m.drums.length;
    }
  }
}
