// Birds moving: walking, jumping, falling, swimming, swinging on twine, items, pecks and kicks.
import { mapById } from "./maps";
import { bodyOf } from "./roster";
import { HARD, HONEY, MUD, SOIL, carve, solidAt } from "./terrain";
import { type Chicken, type Input, type ItemId, type Match } from "./types";
import { placeDecoy } from "./farmyard";
import { CLIMB, DRUM_H, DRUM_R, FLAP_COST, GLIDE_FALL, JUMP_COST, KICK_COST, PECK_REACH, PLANK_LENGTH, RETREAT_WALK, SAFE_FALL, TWINE_REACH, birdGravity, clamp, fit, hurt, knockOut, muzzle, onIce, underfoot, unseat } from "./core";

/** Walks (or skids) a bird along the ground, up and down what slopes it can manage. Returns how far it got. */
export function stepAlong(m: Match, b: Chicken, dir: 1 | -1, dist: number): number {
  const t = m.terrain;
  const body = bodyOf(b);
  let done = 0;
  while (done < dist - 1e-6) {
    const d = Math.min(1, dist - done);
    const nx = b.x + dir * d;
    let k = 0;
    while (k <= CLIMB && solidAt(t, nx, b.y - 1 - k)) k++;
    if (k > CLIMB) break;
    let ny = b.y - k;
    if (k === 0 && !solidAt(t, nx, ny)) {
      let drop = 1;
      while (drop <= CLIMB + 1 && !solidAt(t, nx, ny + drop)) drop++;
      if (drop > CLIMB + 1) {
        // Off the edge.
        b.x = nx;
        b.grounded = false;
        b.vx = dir * Math.max(0.8, b.def.walk);
        b.vy = 0;
        b.fallSpeed = 0;
        done += d;
        break;
      }
      ny += drop;
    }
    if (solidAt(t, nx, ny - body.height + 6)) break;
    b.x = nx;
    b.y = ny;
    done += d;
  }
  b.stride += done;
  return done;
}

export function moveBird(m: Match, b: Chicken) {
  const t = m.terrain;
  const body = bodyOf(b);
  if (b.hurt > 0) b.hurt--;
  if (b.bump > 0) b.bump--;
  if (b.swim >= 0) {
    // Thrown hard enough, out of the water it comes; otherwise it bobs and paddles.
    if (b.vy < -2.5) {
      b.swim = -1;
      b.grounded = false;
      b.y = m.waterY;
    } else {
      swimAlong(m, b);
      return;
    }
  }

  if (b.rope) {
    swing(m, b);
  } else if (b.grounded) {
    if (!solidAt(t, b.x, b.y) && !solidAt(t, b.x, b.y + 1) && !solidAt(t, b.x, b.y + 2)) {
      b.grounded = false;
      b.vy = 0;
      b.fallSpeed = 0;
    } else {
      if (!solidAt(t, b.x, b.y)) b.y += solidAt(t, b.x, b.y + 1) ? 1 : 2;
      // On ice a bird keeps sliding long after it would have stopped anywhere else.
      const slick = onIce(m, b);
      if (Math.abs(b.vx) > (slick ? 0.03 : 0.25)) {
        const dir = b.vx > 0 ? 1 : -1;
        const speed = Math.abs(b.vx);
        const went = stepAlong(m, b, dir, speed);
        // Wet ground lets a thrown bird slide further.
        if (b.grounded) b.vx = went < speed - 0.01 ? 0 : b.vx * (slick ? 0.985 : m.rules.weather === "rain" ? 0.93 : 0.84);
        b.rest = 0;
      } else {
        b.vx = 0;
        b.rest++;
      }
    }
  }

  if (!b.grounded && !b.rope) {
    b.rest = 0;
    b.vy = Math.min(b.glide ? GLIDE_FALL : 14, b.vy + birdGravity(m));
    b.vx *= b.glide ? 0.998 : 0.992;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy))));
    for (let i = 0; i < steps; i++) {
      let nx = b.x + b.vx / steps;
      let ny = b.y + b.vy / steps;
      if (b.vx !== 0) {
        const side = nx + Math.sign(b.vx) * b.def.radius * 0.7;
        if (solidAt(t, side, ny - 11) || solidAt(t, side, ny - body.centre) || solidAt(t, side, ny - body.height * 0.8)) {
          // Thrown into a wall, it bounces off. At a jump's pace it only stops, so a bird standing
          // against a ledge can jump up past it and carry on over the top.
          if (Math.abs(b.vx) > 2.2 && !b.glide) b.vx *= -0.3;
          else b.vx = b.glide ? 0 : b.vx;
          nx = b.x;
        }
      }
      if (b.vy < 0 && solidAt(t, nx, ny - body.height)) {
        b.vy = 0;
        ny = b.y;
      }
      b.fallSpeed = Math.max(b.fallSpeed, b.vy);
      if (b.vy >= 0 && solidAt(t, nx, ny)) {
        for (let up = 0; up < 12 && solidAt(t, nx, ny - 1); up++) ny--;
        b.x = nx;
        b.y = ny;
        b.grounded = true;
        b.vy = 0;
        // Landing on ice keeps the slide going.
        b.vx *= onIce(m, b) ? 0.9 : 0.5;
        b.flaps = b.def.breed === "hen" ? 1 : 0;
        m.events.push({ type: "land", bird: b.id, hard: b.fallSpeed > 5 });
        if (b.fallSpeed > SAFE_FALL && !b.glide) hurt(m, b, Math.min(30, Math.round((b.fallSpeed - SAFE_FALL) * 6)), b.lastHit);
        b.fallSpeed = 0;
        b.glide = false;
        break;
      }
      b.x = nx;
      b.y = ny;
    }
  }

  if (b.y > m.waterY + 8) {
    m.events.push({ type: "splash", x: b.x, y: m.waterY });
    if (b.def.swims || m.rules.swim) {
      // In, but treading water: the turn it went in is kept, to know when it has had its chance.
      b.swim = m.turnNo;
      b.soaked = 2;
      b.rope = null;
      b.y = m.waterY + 4;
      b.vy = 0;
      b.vx *= 0.3;
      unseat(b);
      m.events.push({ type: "swim", bird: b.id });
    } else knockOut(m, b, "drink");
  } else if (b.x < -40 || b.x > t.w + 40 || b.y > t.h + 60) {
    knockOut(m, b, "fell");
  }
  // On a springboard: up it goes.
  if (b.alive && m.springs.length && (b.grounded || b.vy >= 0) && !b.rope) {
    const sp = m.springs.find((q) => q.cool === 0 && Math.abs(q.x - b.x) < 15 && b.y >= q.y - 6 && b.y <= q.y + 3);
    if (sp) {
      sp.cool = 45;
      unseat(b);
      b.y = sp.y - 6;
      b.vy = -10.5;
      b.vx = b.vx * 0.6 + (b.id === m.active && m.phase === "turn" ? b.facing * 1.5 : 0);
      m.events.push({ type: "spring", x: sp.x, y: sp.y });
    }
  }
}

/** On the twine: a pendulum from where it is hooked, stopped by anything solid in the way. */
function swing(m: Match, b: Chicken) {
  const t = m.terrain;
  const r = b.rope!;
  const body = bodyOf(b);
  b.rest = 0;
  b.grounded = false;
  b.fallSpeed = 0;
  b.vy += birdGravity(m);
  b.vx *= 0.996;
  b.vy *= 0.996;
  let nx = b.x + b.vx;
  let ny = b.y + b.vy;
  // Held at the twine's length from the hook (the bird's middle hangs from it).
  const dx = nx - r.x;
  const dy = ny - body.centre - r.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d > r.len) {
    const ux = dx / d;
    const uy = dy / d;
    nx = r.x + ux * r.len;
    ny = r.y + uy * r.len + body.centre;
    const out = b.vx * ux + b.vy * uy;
    if (out > 0) {
      b.vx -= out * ux;
      b.vy -= out * uy;
    }
  }
  if (solidAt(t, nx, ny) || solidAt(t, nx, ny - body.centre) || solidAt(t, nx, ny - body.height)) {
    // Bumped into something: a foot on the ground lands it, otherwise it just stops there.
    if (solidAt(t, nx, ny) && !solidAt(t, nx, ny - body.centre) && b.vy >= 0) {
      for (let up = 0; up < 12 && solidAt(t, nx, ny - 1); up++) ny--;
      b.x = nx;
      b.y = ny;
      b.rope = null;
      b.grounded = true;
      b.vx = 0;
      b.vy = 0;
      m.events.push({ type: "land", bird: b.id, hard: false });
      return;
    }
    b.vx *= -0.2;
    b.vy *= -0.2;
    return;
  }
  b.x = nx;
  b.y = ny;
}

/** Where twine thrown along the bird's aim would hook, or null if nothing is in reach. */
export function twineHook(m: Match, b: Chicken): { x: number; y: number } | null {
  const at = muzzle(b);
  const dx = Math.cos(b.aim) * b.facing;
  const dy = -Math.sin(b.aim);
  for (let d = 12; d < TWINE_REACH; d += 2) {
    const x = at.x + dx * d;
    const y = at.y + dy * d;
    if (solidAt(m.terrain, x, y)) return { x, y };
  }
  return null;
}

/** Hooks a length of twine into the ground the way the bird is aiming. False if there is nothing in reach. */
function throwTwine(m: Match, b: Chicken): boolean {
  const hook = twineHook(m, b);
  if (hook) {
    const { x, y } = hook;
    const centreY = b.y - bodyOf(b).centre;
    b.rope = { x, y, len: Math.max(24, Math.hypot(x - b.x, y - centreY) - 4) };
    b.grounded = false;
    b.y -= 1;
    b.glide = false;
    m.events.push({ type: "rope", bird: b.id, x, y });
    return true;
  }
  m.events.push({ type: "ropeMiss", bird: b.id });
  return false;
}

export function letGo(m: Match, b: Chicken) {
  if (!b.rope) return;
  b.rope = null;
  b.fallSpeed = 0;
  // A good swing carries the bird on, and it lands softly from it.
  b.glide = false;
  m.events.push({ type: "letGo", bird: b.id });
}

/** Lays a plank from just ahead of the bird's feet, as far as it reaches, filling only air. */
function layPlank(m: Match, b: Chicken) {
  const t = m.terrain;
  const x0 = b.facing > 0 ? b.x + b.def.radius * 0.6 : b.x - b.def.radius * 0.6 - PLANK_LENGTH;
  const x1 = x0 + PLANK_LENGTH;
  const y0 = Math.round(b.y);
  const y1 = y0 + 8;
  for (let y = Math.max(0, y0); y < Math.min(t.h, y1); y++) {
    for (let x = Math.max(0, Math.round(x0)); x < Math.min(t.w, Math.round(x1)); x++) {
      if (t.solid[y * t.w + x] === 0) t.solid[y * t.w + x] = HARD;
    }
  }
  m.events.push({ type: "plank", x0, y0, x1, y1 });
}

/** How deep a shovel digs. */
const SHOVEL_DEPTH = 34;

/** Digs a foxhole straight down where the bird stands; it drops in. */
function dig(m: Match, b: Chicken) {
  const r = b.def.radius + 4;
  for (let d = -6; d <= SHOVEL_DEPTH - r; d += 6) {
    const y = b.y + d;
    carve(m.terrain, b.x, y, r);
    m.events.push({ type: "carve", x: b.x, y, r });
  }
  m.events.push({ type: "shovel", bird: b.id, x: b.x, y: b.y });
  unseat(b);
}

function useItem(m: Match, b: Chicken, item: ItemId): boolean {
  if (b.items[item] <= 0) return false;
  if (item === "boost") {
    if (!b.grounded) return false;
    b.grounded = false;
    b.y -= 1;
    b.vy = -b.def.jump * 1.75;
    b.vx = b.facing * 3.4;
    b.fallSpeed = 0;
    b.glide = true;
  } else if (item === "nest") {
    if (b.shield) return false;
    b.shield = true;
  } else if (item === "twine") {
    if (b.rope || b.swim >= 0 || !throwTwine(m, b)) return false;
  } else if (item === "shovel") {
    if (!b.grounded || b.swim >= 0) return false;
    dig(m, b);
  } else if (item === "decoy") {
    if (!b.grounded || b.swim >= 0 || !placeDecoy(m, b)) return false;
  } else {
    if (!b.grounded) return false;
    layPlank(m, b);
  }
  b.items[item]--;
  m.spent += 15;
  m.events.push({ type: "item", bird: b.id, item });
  return true;
}

/** Walking, jumping and items: what a bird can do on its turn and while retreating. */
export function legs(m: Match, b: Chicken, inp: Input) {
  if (inp.use) useItem(m, b, inp.use);
  // On the twine: walk pumps the swing, jump lets go.
  if (b.rope) {
    if (inp.move) {
      b.facing = inp.move;
      b.vx += inp.move * 0.09;
    }
    if (inp.jump) letGo(m, b);
    return;
  }
  // In the water: paddle, slowly, towards a bank.
  if (b.swim >= 0) {
    if (inp.move && m.stamina > 0) {
      b.facing = inp.move;
      b.vx = inp.move * b.def.walk * 0.7;
      m.stamina = Math.max(0, m.stamina - b.def.walk * 0.7);
    }
    return;
  }
  if (inp.move && b.grounded) {
    if (onIce(m, b)) {
      // On ice, holding a direction pushes off: the bird speeds up, and keeps going after.
      b.facing = inp.move;
      if (m.stamina > 0) {
        b.vx = clamp(b.vx + inp.move * 0.07, -b.def.walk * 1.5, b.def.walk * 1.5);
        m.stamina = Math.max(0, m.stamina - Math.abs(b.vx));
        m.spent += Math.abs(b.vx) * 0.25;
        b.rest = 0;
      }
    } else if (b.vx === 0) {
      b.facing = inp.move;
      if (m.stamina > 0) {
        // Deep straw and mud take twice the legs, honey three times.
        const under = underfoot(m, b);
        const cost = under === HONEY ? 3 : (mapById(m.mapId).deep && under === SOIL) || under === MUD ? 2 : 1;
        const went = stepAlong(m, b, inp.move, Math.min(b.def.walk, m.stamina / cost));
        m.stamina = Math.max(0, m.stamina - went * cost);
        m.spent += went * 0.25;
        if (went > 0) b.rest = 0;
      }
    }
  }
  // Stuck in honey: no jumping or fluttering this turn.
  if (inp.jump && !(b.sticky === 2 && b.id === m.active)) {
    if (b.grounded && m.stamina >= JUMP_COST) {
      // Off honey, only a hop.
      const hop = underfoot(m, b) === HONEY ? 0.55 : 1;
      m.stamina -= JUMP_COST;
      b.grounded = false;
      b.y -= 1;
      b.vy = -b.def.jump * hop;
      b.vx = b.facing * 2 + (onIce(m, b) ? b.vx : 0);
      b.fallSpeed = 0;
      m.events.push({ type: "jump", bird: b.id });
    } else if (!b.grounded && b.flaps > 0 && m.stamina >= FLAP_COST) {
      m.stamina -= FLAP_COST;
      b.flaps--;
      b.vy = -b.def.jump * 0.86;
      b.vx = b.facing * 2;
      b.fallSpeed = 0;
      m.events.push({ type: "flap", bird: b.id });
    }
  }
}

/** The bird a peck would hit: the nearest one in front, within reach, on about the same level. -1 if none. */
export function peckTarget(m: Match, b: Chicken): number {
  let best = -1;
  let near = Infinity;
  for (const o of m.birds) {
    if (o.id === b.id || !fit(o)) continue;
    const dx = (o.x - b.x) * b.facing;
    const reach = b.def.radius + o.def.radius + PECK_REACH;
    if (dx < -2 || dx > reach || Math.abs(o.y - b.y) > 26) continue;
    if (dx < near) {
      near = dx;
      best = o.id;
    }
  }
  return best;
}

/** A peck: a hard shove to the bird in front, and the bird's attack for the turn. */
export function peck(m: Match, b: Chicken) {
  const target = peckTarget(m, b);
  if (target < 0) return;
  const o = m.birds[target];
  const nest = o.shield;
  if (!o.braced) {
    o.vx += b.facing * (nest ? 2.8 : 5.6);
    o.vy -= nest ? 1.6 : 3.2;
    unseat(o, 1.5);
  }
  m.events.push({ type: "peck", bird: b.id, target });
  if (nest) {
    o.shield = false;
    m.events.push({ type: "shield", bird: o.id });
  } else hurt(m, o, 10, b.id);
  // Pecking is the turn's attack: the same few seconds to step away afterwards as a throw.
  m.fired = true;
  m.volley = 0;
  m.spent += 30;
  m.phase = "flight";
  m.phaseT = 0;
  m.retreat = Math.round(m.rules.retreatSeconds * 60);
  if (m.retreat > 0) {
    m.stamina = Math.max(m.stamina, RETREAT_WALK);
    m.events.push({ type: "retreat", bird: b.id, ticks: m.retreat });
  }
}

/** A kick: digs a hole in the ground ahead, at foot height. Costs legs, not the turn. */
export function kick(m: Match, b: Chicken) {
  if (m.stamina < KICK_COST) return;
  m.stamina -= KICK_COST;
  m.spent += 10;
  const x = b.x + b.facing * (b.def.radius + 10);
  const y = b.y - 12;
  carve(m.terrain, x, y, 15);
  m.events.push({ type: "carve", x, y, r: 15 });
  m.events.push({ type: "kick", bird: b.id, x, y });
  // A drum or a mine kicked goes off.
  for (const d of m.drums) {
    if (d.fuse < 0 && Math.abs(d.x - x) < DRUM_R + 14 && Math.abs(d.y - DRUM_H / 2 - y) < DRUM_H) {
      d.fuse = 20;
      d.by = b.id;
    }
  }
  for (const k of m.mines) if (Math.hypot(k.x - x, k.y - y) < 22 && k.trip < 0) k.trip = 30;
}

/** A bird knocked flying into another bowls it over: they both take a knock, and the shove passes on. */
export function bowl(m: Match) {
  for (const b of m.birds) {
    if (!fit(b) || b.grounded || b.bump > 0 || b.swim >= 0) continue;
    if (b.id === m.active && b.hurt === 0) continue;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed < 3) continue;
    for (const o of m.birds) {
      if (o === b || !fit(o) || o.bump > 0) continue;
      const reach = (b.def.radius + o.def.radius) * 0.85;
      if (Math.abs(o.x - b.x) > reach || Math.abs(o.y - b.y) > reach * 1.3) continue;
      if (!o.braced) {
        o.vx += b.vx * 0.6;
        o.vy = Math.min(o.vy, b.vy * 0.3) - 2;
        unseat(o, o.swim < 0 ? 1.5 : 0);
      }
      b.vx *= 0.4;
      const knock = Math.min(15, Math.round(speed * 2));
      hurt(m, o, knock, b.lastHit);
      hurt(m, b, knock, b.lastHit);
      b.bump = o.bump = 20;
      m.events.push({ type: "bowl", a: b.id, b: o.id });
      break;
    }
  }
}

/** Treading water: bob on the surface, paddle along it, and climb out where the bank is low enough. */
function swimAlong(m: Match, b: Chicken) {
  const t = m.terrain;
  b.grounded = false;
  b.vy = 0;
  b.fallSpeed = 0;
  b.y = m.waterY + 4;
  // The tide went out from under it: it is on the ground again.
  if (solidAt(t, b.x, b.y)) {
    let top = b.y;
    while (top > b.y - 40 && solidAt(t, b.x, top)) top--;
    ashore(m, b, b.x, top + 1);
    return;
  }
  if (b.vx !== 0) {
    const nx = b.x + b.vx;
    if (solidAt(t, nx, b.y - 6)) {
      let top = b.y - 6;
      while (top > m.waterY - 34 && solidAt(t, nx, top)) top--;
      if (!solidAt(t, nx, top) && top > m.waterY - 34) {
        ashore(m, b, nx, top + 1);
        return;
      }
      b.vx = 0;
    } else b.x = nx;
    b.vx *= 0.9;
    if (Math.abs(b.vx) < 0.05) b.vx = 0;
  }
  if (b.x < -20 || b.x > t.w + 20) knockOut(m, b, "fell");
}

function ashore(m: Match, b: Chicken, x: number, y: number) {
  b.x = x;
  b.y = y;
  b.swim = -1;
  b.vx = 0;
  b.vy = 0;
  b.grounded = true;
  m.events.push({ type: "ashore", bird: b.id });
}
