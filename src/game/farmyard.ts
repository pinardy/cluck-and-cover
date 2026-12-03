// The farmyard: crates, fires, eggs, bales, springboards, foxes, fruit, farm events and the Gobbler's moves.
import { mapById } from "./maps";
import { nextRandom } from "./rng";
import { bodyOf } from "./roster";
import { DIRT, MUD, groundBelow, materialAt, solidAt } from "./terrain";
import { makeBird } from "./birds";
import { HATCHLING } from "./roster";
import { type Chicken, type Crate, type CrateKind, type Egg, type FarmEvent, type ItemId, type Match } from "./types";
import { ITEM_IDS, LIGHTNING } from "./weapons";
import { BIRD_GRAVITY, BURN, CORN_PRICE, FOX_BITE, FOX_SPEED, allies, clamp, endTurn, fit, hurt, settle, unseat } from "./core";
import { explode } from "./shots";

export function moveSprings(m: Match) {
  const t = m.terrain;
  for (let i = m.springs.length - 1; i >= 0; i--) {
    const sp = m.springs[i];
    if (sp.cool > 0) sp.cool--;
    settle(t, sp);
    if (sp.y > m.waterY + 4 || sp.y >= t.h - 1) {
      m.events.push({ type: "splash", x: sp.x, y: m.waterY });
      m.springs.splice(i, 1);
      continue;
    }
    // A rolling bale goes up too.
    for (const bl of m.bales) {
      if (sp.cool === 0 && bl.rolling && bl.vy >= 0 && Math.abs(bl.x - sp.x) < 12 && Math.abs(bl.y - sp.y) < 4) {
        bl.vy = -8;
        bl.y -= 2;
        sp.cool = 45;
        m.events.push({ type: "spring", x: sp.x, y: sp.y });
      }
    }
  }
}

function applyCrate(m: Match, b: Chicken, kind: CrateKind) {
  if (kind === "corn") {
    const gain = Math.min(30, Math.max(0, b.maxHp - b.hp));
    b.hp += gain;
    m.events.push({ type: "heal", bird: b.id, amount: gain });
  } else if (kind === "ammo") b.ammo += 2;
  else if (kind === "duster") b.duster++;
  else b.items[kind]++;
  m.events.push({ type: "pickup", bird: b.id, kind });
}

export function moveCrates(m: Match) {
  const t = m.terrain;
  for (let i = m.crates.length - 1; i >= 0; i--) {
    const c = m.crates[i];
    c.grounded = settle(t, c, 0.1, 1.8);
    if (c.y > m.waterY + 6) {
      m.events.push({ type: "splash", x: c.x, y: m.waterY });
      m.crates.splice(i, 1);
      continue;
    }
    const taker = m.birds.find((b) => fit(b) && Math.abs(b.x - c.x) < 17 && c.y - 8 > b.y - bodyOf(b).height - 8 && c.y - 8 < b.y + 10);
    if (taker) {
      applyCrate(m, taker, c.kind);
      m.crates.splice(i, 1);
    }
  }
}

/** What a crate holds: feed often, then an item, then shots. */
function crateKind(m: Match): CrateKind {
  const r = nextRandom(m);
  // Now and then, a rare one: a crop duster.
  if (r < 0.05) return "duster";
  if (r < 0.38) return "corn";
  if (r < 0.62) return "ammo";
  return ITEM_IDS[Math.floor(nextRandom(m) * ITEM_IDS.length)];
}

export function dropCrate(m: Match) {
  const t = m.terrain;
  for (let tries = 0; tries < 14; tries++) {
    const x = Math.round(90 + nextRandom(m) * (t.w - 180));
    // The highest place in this column with room to stand and nothing over it for a while.
    let open = 0;
    for (let y = 0; y < m.waterY - 20; y++) {
      if (!solidAt(t, x, y)) {
        open++;
        continue;
      }
      if (open >= 70) {
        const crate: Crate = { kind: crateKind(m), x, y: Math.max(y - open + 12, y - 190), vy: 0, grounded: false };
        m.crates.push(crate);
        m.events.push({ type: "crate", x, kind: crate.kind });
        return;
      }
      open = 0;
    }
  }
}

/** Fire burns whoever is standing in it, then dies down a little. */
export function burnFires(m: Match) {
  const t = m.terrain;
  if (m.fires.length === 0) return;
  for (const b of m.birds) {
    if (!fit(b)) continue;
    // Wet feathers do not catch.
    if (b.soaked > 0) continue;
    const f = m.fires.find((f) => Math.abs(b.x - f.x) < 20 && Math.abs(b.y - f.y) < 16);
    if (f) {
      hurt(m, b, BURN, f.owner);
      m.events.push({ type: "burn", bird: b.id });
    }
  }
  for (const f of m.fires) {
    f.turns--;
    // The ground under it may have gone; a fire with nothing to burn on goes out.
    const y = groundBelow(t, f.x, f.y - 6, f.y + 40);
    if (y < 0 || y >= m.waterY) f.turns = 0;
    else f.y = y;
  }
  m.fires = m.fires.filter((f) => f.turns > 0);
  // Fire runs downwind along the straw and grass; bare dirt, mud, water and rain stop it.
  const map = mapById(m.mapId);
  if (m.rules.weather === "rain" || map.ice || Math.abs(m.wind) < 0.15) return;
  const dir = m.wind > 0 ? 1 : -1;
  for (const f of m.fires.slice()) {
    if (f.turns < 2 || m.fires.length >= 14) continue;
    const x = f.x + dir * 24;
    const y = groundBelow(t, x, f.y - 20, f.y + 30);
    if (y < 0 || y >= m.waterY - 2) continue;
    const under = materialAt(t, x, y + 1);
    if (under === DIRT || under === MUD) continue;
    if (m.fires.some((o) => Math.abs(o.x - x) < 14 && Math.abs(o.y - y) < 20)) continue;
    m.fires.push({ x, y, turns: f.turns - 1, owner: f.owner });
    m.events.push({ type: "spread", x, y });
  }
}

/** Spends a squad's corn on an item, or on two more signature shots. */
export function buy(m: Match, b: Chicken, what: ItemId | "ammo") {
  if (!m.rules.corn || m.fired) return;
  const price = CORN_PRICE[what];
  if (price === undefined || m.corn[b.team] < price) return;
  m.corn[b.team] -= price;
  if (what === "ammo") b.ammo += 2;
  else b.items[what]++;
  m.events.push({ type: "buy", bird: b.id, what });
}

/** Henrietta lays: an egg behind her, which hatches into a chick in a couple of rounds. Ends the turn. */
export function layEgg(m: Match, b: Chicken) {
  b.laid = true;
  const x = clamp(b.x - b.facing * 16, 8, m.terrain.w - 8);
  const y = groundBelow(m.terrain, x, b.y - 20, b.y + 40);
  m.eggs.push({ kind: "hatch", team: b.team, x, y: y < 0 ? b.y : y, vy: 0, hp: 30, maxHp: 30, turns: 0, mother: b.id, alive: true });
  m.events.push({ type: "lay", bird: b.id });
  m.spent += 60;
  endTurn(m);
}

export function hatch(m: Match, e: Egg) {
  e.alive = false;
  const mother = m.birds[e.mother];
  const chick = makeBird(m.birds.length, HATCHLING, e.team, e.x, e.y, {
    hp: Math.round(HATCHLING.hp * m.rules.health), maxHp: Math.round(HATCHLING.hp * m.rules.health), ammo: HATCHLING.ammo,
    items: { boost: 0, nest: 0, plank: 0, twine: 0 }, facing: mother?.facing ?? 1, delay: mother ? mother.delay + 50 : 0,
  });
  m.birds.push(chick);
  m.events.push({ type: "hatch", bird: chick.id });
}

/** An egg takes a knock; enough, and it is gone. */
export function hitEgg(m: Match, e: Egg, amount: number) {
  if (!e.alive || amount <= 0) return;
  e.hp -= amount;
  if (e.hp > 0) {
    m.events.push({ type: "eggCrack", x: e.x, y: e.y });
    return;
  }
  e.alive = false;
  e.hp = 0;
  m.events.push({ type: "eggBroken", team: e.team, kind: e.kind, x: e.x, y: e.y });
}

/** Eggs fall when the ground under them goes, and sink in the water. */
export function moveEggs(m: Match) {
  const t = m.terrain;
  for (const e of m.eggs) {
    if (!e.alive) continue;
    // A long drop cracks it.
    const fell = e.vy;
    if (settle(t, e) && fell > 6) hitEgg(m, e, Math.round((fell - 6) * 10));
    if (e.y > m.waterY + 6 || e.y >= t.h - 1) {
      m.events.push({ type: "splash", x: e.x, y: m.waterY });
      e.alive = false;
      e.hp = 0;
      e.vy = 0;
      m.events.push({ type: "eggBroken", team: e.team, kind: e.kind, x: e.x, y: e.y });
    }
  }
}

/** Round bales, once knocked, roll: downhill faster, uphill slower, flattening whoever is in the way. */
export function moveBales(m: Match) {
  const t = m.terrain;
  for (let i = m.bales.length - 1; i >= 0; i--) {
    const bl = m.bales[i];
    if (!bl.rolling) continue;
    const onGround = solidAt(t, bl.x, bl.y + 1);
    if (!onGround || bl.vy < 0) {
      bl.vy = Math.min(9, bl.vy + BIRD_GRAVITY);
      if (bl.vy < 0) bl.y += bl.vy;
      else for (let n = Math.ceil(bl.vy); n > 0 && !solidAt(t, bl.x, bl.y + 1); n--) bl.y++;
    } else {
      bl.vy = 0;
      // The slope under it: ground a little ahead against a little behind.
      const ahead = groundBelow(t, bl.x + 6, bl.y - 12, bl.y + 14);
      const behind = groundBelow(t, bl.x - 6, bl.y - 12, bl.y + 14);
      if (ahead >= 0 && behind >= 0) bl.vx += ((ahead - behind) / 12) * 0.18;
      bl.vx *= 0.99;
    }
    if (bl.vx !== 0) {
      const nx = bl.x + bl.vx;
      let ny = bl.y;
      let climb = 0;
      while (solidAt(t, nx, ny) && climb <= 10) {
        ny--;
        climb++;
      }
      if (climb > 10) bl.vx *= -0.4;
      else {
        bl.x = nx;
        bl.y = ny;
        if (bl.vy === 0) for (let fall = 0; fall < 4 && !solidAt(t, bl.x, bl.y + 1); fall++) bl.y++;
      }
      bl.spin += bl.vx / bl.r;
    }
    // Into anyone in its path.
    if (Math.abs(bl.vx) > 1.2) {
      for (const b of m.birds) {
        if (!fit(b) || b.bump > 0) continue;
        if (Math.abs(b.x - bl.x) > bl.r + b.def.radius * 0.7 || b.y < bl.y - bl.r * 2 - 4 || b.y > bl.y + 6) continue;
        hurt(m, b, Math.min(30, Math.round(8 + Math.abs(bl.vx) * 4)), bl.by);
        if (!b.braced) {
          b.vx += Math.sign(bl.vx) * 3.5;
          b.vy -= 3;
          unseat(b);
        }
        b.bump = 20;
        bl.vx *= 0.7;
        m.events.push({ type: "baleHit", bird: b.id });
      }
    }
    if (bl.y > m.waterY + 6 || bl.x < -30 || bl.x > t.w + 30 || bl.y >= t.h - 1) {
      if (bl.y > m.waterY) m.events.push({ type: "splash", x: bl.x, y: m.waterY });
      m.bales.splice(i, 1);
      continue;
    }
    if (bl.vy === 0 && Math.abs(bl.vx) < 0.12) {
      const ahead = groundBelow(t, bl.x + 6, bl.y - 12, bl.y + 14);
      const behind = groundBelow(t, bl.x - 6, bl.y - 12, bl.y + 14);
      if (ahead < 0 || behind < 0 || Math.abs(ahead - behind) < 3) {
        bl.vx = 0;
        bl.rolling = false;
      }
    }
    // However it goes, it stops in the end.
    if (bl.rolling && m.phaseT > 60 * 12) bl.rolling = false;
  }
}

/** Practice: puts a bird (the dummy, by default) down on the ground at x. */
export function placeDummy(m: Match, x: number, who?: Chicken) {
  const b = who ?? m.birds.find((o) => o.team !== m.birds[m.active].team);
  if (!b) return;
  // The nearest place to x with ground above the water.
  let cx = clamp(Math.round(x), 20, m.terrain.w - 20);
  let y = groundBelow(m.terrain, cx, 0, m.waterY - 4);
  for (let d = 8; y < 0 && d < m.terrain.w; d += 8) {
    for (const side of [-1, 1]) {
      const tx = cx + side * d;
      if (tx < 20 || tx > m.terrain.w - 20) continue;
      const ty = groundBelow(m.terrain, tx, 0, m.waterY - 4);
      if (ty >= 0) {
        cx = tx;
        y = ty;
        break;
      }
    }
  }
  if (y < 0) return;
  b.x = cx;
  b.y = y;
  b.vx = 0;
  b.vy = 0;
  b.grounded = true;
  b.facing = cx < m.birds[m.active].x ? 1 : -1;
}

/** Every few turns, with the farm events rule on, the farm takes a hand. */
export function farmEvent(m: Match, up: Chicken) {
  const kinds: FarmEvent[] = ["gust", "fox", "storm", "bounty"];
  const kind = kinds[Math.floor(nextRandom(m) * kinds.length)];
  m.events.push({ type: "farm", kind });
  const t = m.terrain;
  if (kind === "gust") {
    // The wind turns right round, and blows its hardest.
    const most = Math.max(0.3, m.windMax * m.rules.windScale);
    m.wind = Math.round((m.wind > 0 ? -most : most) * 10) / 10;
    m.events.push({ type: "gust", wind: m.wind });
  } else if (kind === "bounty") {
    for (let i = 0; i < 2; i++) dropCrate(m);
  } else if (kind === "storm") {
    // Lightning finds the highest ground near a random spot.
    for (let tries = 0; tries < 10; tries++) {
      const x = Math.round(80 + nextRandom(m) * (t.w - 160));
      const y = groundBelow(t, x, 0, m.waterY - 4);
      if (y < 0) continue;
      // Never right on top of the bird whose turn it is.
      if (Math.abs(x - up.x) < 70) continue;
      m.events.push({ type: "strike", x, y });
      explode(m, x, y, LIGHTNING, -1);
      break;
    }
  } else {
    // A fox comes in from the nearer edge and goes for the closest bird that isn't up.
    const targets = m.birds.filter((b) => fit(b) && b.id !== up.id);
    if (!targets.length) return;
    const fromLeft = nextRandom(m) < 0.5;
    let x = fromLeft ? 4 : t.w - 5;
    let y = -1;
    for (; x > 0 && x < t.w - 1; x += fromLeft ? 4 : -4) {
      y = groundBelow(t, x, 0, m.waterY - 4);
      if (y >= 0) break;
    }
    if (y < 0) return;
    const target = targets.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
    m.fox = { x, y, dir: target.x > x ? 1 : -1, target: target.id, done: false, t: 0 };
  }
}

/** A raid boss stamps the ground: everyone near it on the ground is hurt and flung away. Ends the turn. */
export function stomp(m: Match, b: Chicken) {
  m.events.push({ type: "stomp", bird: b.id, x: b.x, y: b.y });
  for (const o of m.birds) {
    if (o === b || !fit(o) || allies(m, o.team, b.team)) continue;
    const dx = o.x - b.x;
    if (Math.abs(dx) > 190 || Math.abs(o.y - b.y) > 70 || (!o.grounded && o.swim < 0)) continue;
    const f = 1 - Math.abs(dx) / 190;
    hurt(m, o, m.rules.oneHit ? o.hp : Math.round(14 + 24 * f), b.id);
    if (!o.braced) {
      o.vx += Math.sign(dx || 1) * (2.5 + 4 * f) * (o.def.heavy ?? 1);
      o.vy -= 3 + 3 * f;
      o.y -= 1.5;
      unseat(o);
    }
  }
  m.spent += 80;
  endTurn(m);
}

/** A raid boss whistles: a fox runs in after the nearest of the other side. Ends the turn. */
export function whistle(m: Match, b: Chicken) {
  if (m.fox) {
    endTurn(m);
    return;
  }
  const foes = m.birds.filter((o) => fit(o) && !allies(m, o.team, b.team));
  if (foes.length) {
    const target = foes.reduce((a, o) => (Math.abs(o.x - b.x) < Math.abs(a.x - b.x) ? o : a));
    // From the edge nearer the target.
    const fromLeft = target.x < m.terrain.w / 2;
    let x = fromLeft ? 4 : m.terrain.w - 5;
    let y = -1;
    for (; x > 0 && x < m.terrain.w - 1; x += fromLeft ? 4 : -4) {
      y = groundBelow(m.terrain, x, 0, m.waterY - 4);
      if (y >= 0) break;
    }
    if (y >= 0) m.fox = { x, y, dir: target.x > x ? 1 : -1, target: target.id, done: false, t: 0 };
  }
  m.events.push({ type: "foxes", bird: b.id });
  m.spent += 60;
  endTurn(m);
}

export function moveFox(m: Match) {
  const f = m.fox!;
  const t = m.terrain;
  f.t++;
  if (!f.done) {
    const target = m.birds[f.target];
    if (!fit(target)) f.done = true;
    else {
      f.dir = target.x > f.x ? 1 : -1;
      if (Math.abs(target.x - f.x) < 14 && Math.abs(target.y - f.y) < 30) {
        hurt(m, target, FOX_BITE, -1);
        target.vx += f.dir * 3.5;
        target.vy -= 3;
        target.grounded = false;
        f.done = true;
        f.dir = f.dir === 1 ? -1 : 1;
        m.events.push({ type: "bite", bird: target.id });
      }
    }
  }
  // Along the ground: up small steps, down drops; a wall too tall to climb, and it jumps the other way home.
  const nx = f.x + f.dir * FOX_SPEED;
  let ny = f.y;
  let climb = 0;
  while (solidAt(t, nx, ny - 1) && climb < 14) {
    ny--;
    climb++;
  }
  if (climb >= 14) {
    if (!f.done) {
      f.done = true;
      m.events.push({ type: "foxOff", x: f.x, y: f.y });
    }
    f.dir = f.dir === 1 ? -1 : 1;
  } else {
    f.x = nx;
    for (let fall = 0; fall < 6 && !solidAt(t, f.x, ny); fall++) ny++;
    f.y = ny;
  }
  if (f.x < -30 || f.x > t.w + 30 || f.y >= m.waterY || f.t > 900 || (f.done && (f.x < 2 || f.x > t.w - 2))) {
    if (f.y >= m.waterY) m.events.push({ type: "splash", x: f.x, y: m.waterY });
    m.fox = null;
  }
}

export function moveFruit(m: Match) {
  const t = m.terrain;
  for (let i = m.fruit.length - 1; i >= 0; i--) {
    const f = m.fruit[i];
    if (!f.falling) continue;
    f.vy = Math.min(7, f.vy + 0.25);
    f.y += f.vy;
    const hit = m.birds.find((b) => fit(b) && Math.abs(b.x - f.x) < b.def.radius + 4 && f.y > b.y - bodyOf(b).height && f.y < b.y);
    if (hit) {
      hurt(m, hit, 12, f.by);
      m.events.push({ type: "bonk", bird: hit.id });
      m.fruit.splice(i, 1);
      continue;
    }
    if (f.y >= m.waterY) {
      m.events.push({ type: "splash", x: f.x, y: m.waterY });
      m.fruit.splice(i, 1);
      continue;
    }
    if (solidAt(t, f.x, f.y)) {
      // On the ground it is something to eat.
      m.crates.push({ kind: "corn", x: f.x, y: f.y - 1, vy: 0, grounded: false, apple: true });
      m.fruit.splice(i, 1);
    }
  }
}
