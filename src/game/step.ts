import { mapById } from "./maps";
import { nextRandom } from "./rng";
import { bodyOf } from "./roster";
import { SNOW, groundBelow, solidAt } from "./terrain";
import { NO_INPUT, type Chicken, type Input, type Match } from "./types";
import { AIM_MAX, AIM_MIN, CHARGE_TICKS, WEAPONS, WIND_PUSH, launchSpeed } from "./weapons";
import { HATCH_TURNS, TIDE, TILT, allies, shotGravity, buildTurns, building, clamp, endTurn, fit, hurt, knockOut, paceRise } from "./core";
import { fire, millTurn, moveDrums, moveMines, movePlane, moveShots } from "./shots";
import { bowl, kick, legs, letGo, moveBird, peck, peckTarget } from "./moves";
import { burnFires, buy, dropCrate, farmEvent, hatch, layEgg, moveBales, moveCrates, moveDecoys, moveSwarms, moveEggs, moveFox, moveFruit, moveHawk, moveSprings, placeDummy, stomp, whistle } from "./farmyard";

// One tick of the battle, sixty times a second. A turn goes: move and aim ("turn"), the shot
// flies ("flight") while the bird has a few seconds to walk to safety, the dust settles and
// anyone knocked out leaves ("settle"), then the next bird is up.
//
// This file has the controls, whose turn it is, when a turn is over, and the tick itself.
// The rest lives in core, shots, moves and farmyard; this file also gathers their public parts.

function control(m: Match, b: Chicken, inp: Input) {
  if (!fit(b)) {
    endTurn(m);
    return;
  }
  if (m.rules.turnSeconds > 0) {
    m.clock--;
    if (m.clock > 0 && m.clock <= 300 && m.clock % 60 === 0) m.events.push({ type: "tick", left: m.clock / 60 });
    if (m.clock <= 0) {
      if (m.charge >= 0.05 && b.grounded) fire(m, b, m.charge);
      else endTurn(m);
      return;
    }
  }
  // Gusts: on the roofs the wind changes while you aim.
  if (mapById(m.mapId).gusts && m.rules.fixedWind === undefined && m.phaseT % 130 === 0) {
    const most = m.windMax * m.rules.windScale;
    const next = clamp(Math.round((m.wind + (nextRandom(m) - 0.5) * 0.7) * 10) / 10, -most, most);
    if (next !== m.wind) {
      m.wind = next;
      m.events.push({ type: "gust", wind: next });
    }
  }
  if (m.charge >= 0) {
    if (!b.grounded) m.charge = -1;
    else if (inp.fire) {
      m.charge = Math.min(1, m.charge + 1 / CHARGE_TICKS);
      if (m.charge >= 1) fire(m, b, 1);
    } else if (m.charge < 0.05) m.charge = -1; // a stray tap is not a shot
    else fire(m, b, m.charge);
    return;
  }
  if (inp.pass) {
    endTurn(m);
    return;
  }
  if (inp.place !== undefined && m.rules.practice) placeDummy(m, inp.place);
  if (inp.fuse !== undefined) m.fuse = clamp(Math.round(inp.fuse), 1, 5);
  if (inp.buy) buy(m, b, inp.buy);
  if (inp.brace && b.grounded && b.swim < 0) {
    b.braced = true;
    m.events.push({ type: "brace", bird: b.id });
    m.spent += 40;
    endTurn(m);
    return;
  }
  if (inp.lay && b.def.lays && !b.laid && b.grounded && b.swim < 0) {
    layEgg(m, b);
    return;
  }
  if (inp.spin !== undefined) m.spin = inp.spin;
  if (inp.special && b.def.specials && b.grounded) {
    if (inp.special === "stomp") stomp(m, b);
    else whistle(m, b);
    return;
  }
  if (inp.weapon !== undefined && !m.rules.golf && !building(m) && (inp.weapon === 0 || (inp.weapon === 1 && b.ammo > 0) || (inp.weapon === 2 && b.duster > 0))) m.weapon = inp.weapon;
  if (b.rope && inp.tilt) {
    // Climbing up or letting out the twine.
    b.rope.len = clamp(b.rope.len - inp.tilt * 1.6, 20, 400);
  } else if (inp.aimAt) {
    b.aim = clamp(inp.aimAt.elevation, AIM_MIN, AIM_MAX);
    if (b.grounded) b.facing = inp.aimAt.facing;
  } else if (inp.tilt) {
    b.aim = clamp(b.aim + inp.tilt * TILT, AIM_MIN, AIM_MAX);
  }
  legs(m, b, inp);
  // While digging in, nobody pecks: kicking (digging) is fine.
  if (inp.melee && b.grounded && b.vx === 0 && !(inp.melee === "peck" && building(m))) {
    if (inp.melee === "peck") peck(m, b);
    else kick(m, b);
    return;
  }
  if (inp.throwAt !== undefined && b.grounded && b.vx === 0) {
    fire(m, b, clamp(inp.throwAt, 0.05, 1));
    return;
  }
  if (inp.fire && b.grounded && b.vx === 0) m.charge = 0;
}

/** After the throw: walk, jump or use an item to get clear. Passing ends the retreat early. */
function retreatControl(m: Match, b: Chicken, inp: Input) {
  if (!fit(b) || inp.pass) {
    m.retreat = 0;
    return;
  }
  legs(m, b, inp);
}

/** Starts a turn for this bird. */
export function startTurn(m: Match, next: Chicken) {
  next.braced = false;
  // Whoever was stuck last turn has come unstuck.
  for (const b of m.birds) if (b.sticky === 2) b.sticky = 0;
  m.fuse = 0;
  m.spin = 0;
  for (const b of m.birds) b.rope = null;
  if (next.soaked > 0 && next.swim < 0) next.soaked--;
  m.active = next.id;
  m.lastOf[next.team] = next.id;
  m.turnNo++;
  // Once the water is rising, the wind blows harder too.
  const storm = suddenDeath(m) ? STORM_WIND : 1;
  m.wind = m.rules.fixedWind ?? Math.round((nextRandom(m) * 2 - 1) * m.windMax * m.rules.windScale * storm * 10) / 10;
  m.stamina = next.def.stamina;
  m.weapon = 0;
  m.charge = -1;
  m.fired = false;
  m.retreat = 0;
  m.spent = 0;
  m.clock = m.rules.turnSeconds * 60;
  m.phase = "turn";
  m.phaseT = 0;
  m.calm = 0;
  for (const b of m.birds) b.hurt = 0;
  next.flaps = next.def.breed === "hen" ? 1 : 0;
  m.events.push({ type: "turn", bird: next.id });
  // Stuck in honey: half the walk, and no jumping, this turn.
  if (next.sticky === 1) {
    next.sticky = 2;
    m.stamina = Math.round(m.stamina / 2);
    m.events.push({ type: "stuck", bird: next.id });
  }
  // Seeing stars (or frozen solid): no walking or jumping this turn.
  if (next.dizzy > 0) {
    m.events.push(next.frozen ? { type: "freeze", bird: next.id } : { type: "dizzy", bird: next.id });
    next.dizzy = 0;
    next.frozen = false;
    m.stamina = 0;
  }
  // Dig in first: say how the building is going, and when the fighting starts.
  const build = buildTurns(m);
  if (build > 0 && m.turnNo <= build) m.events.push({ type: "build", left: Math.ceil((build - m.turnNo + 1) / m.teams) - 1 });
  else if (build > 0 && m.turnNo === build + 1) m.events.push({ type: "fight" });
  if (m.golf) {
    // Golf: no crates, no rising water, no farm.
    return;
  }
  if (m.rules.weather === "snow") snowfall(m);
  // Rain puts out whatever is burning.
  if (m.rules.weather === "rain" && m.fires.length) {
    m.fires = [];
    m.events.push({ type: "douse" });
  }
  // While the squads dig in, the farm leaves them be: no events and no crates.
  const fight = m.turnNo - buildTurns(m);
  if (m.rules.events && fight > 3 && fight % 3 === 1) farmEvent(m, next);
  const late = suddenDeath(m);
  // Once the water is rising, crates come down more often: something to scramble for at the end.
  const every = late && m.rules.crateEvery > 0 ? Math.min(m.rules.crateEvery, 2) : m.rules.crateEvery;
  if (every > 0 && fight > 2 && fight % every === 0 && m.crates.length < (late ? 4 : 3)) dropCrate(m);
  if (late) {
    const first = m.turnNo === suddenDeathTurn(m) + 1;
    if (first) paceRise(m);
    m.waterBase -= m.riseStep;
    m.waterY -= m.riseStep;
    m.events.push({ type: "rise", level: m.waterY, first });
  }
  // Tides: up a little each turn to high water, then back down.
  if (m.rules.tides || mapById(m.mapId).tides) {
    const level = m.waterBase - TIDE[m.turnNo % TIDE.length];
    if (level !== m.waterY) {
      m.events.push({ type: "tide", level, rising: level < m.waterY });
      m.waterY = level;
    }
  }
  // Eggs that have been sat on long enough hatch.
  for (const e of m.eggs) {
    if (!e.alive || e.kind !== "hatch") continue;
    e.turns++;
    if (e.turns > HATCH_TURNS * m.teams) hatch(m, e);
  }
}

/**
 * Snow: a pixel settles on top of the ground in every open column, each turn, so holes slowly fill
 * and the ground slowly rises. Birds and everything else lying about are lifted clear of it.
 */
function snowfall(m: Match) {
  const t = m.terrain;
  const at: number[] = [];
  for (let x = 0; x < t.w; x++) {
    let y = 0;
    while (y < t.h && !t.solid[y * t.w + x]) y++;
    // Not on water, not off the bottom, not over the top.
    if (y <= 1 || y >= t.h || y > m.waterY) continue;
    t.solid[(y - 1) * t.w + x] = SNOW;
    at.push(x, y - 1);
  }
  for (const o of [...m.birds.filter((b) => b.alive), ...m.crates, ...m.mines, ...m.eggs, ...m.drums, ...m.springs, ...m.bales]) {
    for (let k = 0; k < 3 && solidAt(t, o.x, o.y); k++) o.y--;
  }
  if (at.length) m.events.push({ type: "snow", at });
}

/** The last turn before the water starts to rise. */
const suddenDeathTurn = (m: Match) => Math.round(m.rules.suddenDeath * (mapById(m.mapId).suddenDeathScale ?? 1)) + buildTurns(m);

/** Whether the water is rising yet. */
const suddenDeath = (m: Match) => m.turnNo > suddenDeathTurn(m);

/** Health a born swimmer loses each turn it is in the water once the water is rising. */
const SWIM_CHILL = 10;

/** How much harder the wind blows once the water is rising. */
const STORM_WIND = 1.5;

/** Sends out the next bird of a team. Returns false if the team has nobody left. */
export function beginTurn(m: Match, team: number): boolean {
  const squad = m.birds.filter((b) => b.team === team && fit(b));
  if (squad.length === 0) return false;
  // A bird treading water goes first: it has one turn to get out.
  startTurn(m, squad.find((b) => b.swim >= 0 && !b.def.swims) ?? squad.find((b) => b.id > m.lastOf[team]) ?? squad[0]);
  return true;
}

/** Who goes next when squads take turns in order: the next squad round, and its next bird. */
export function roundQueue(m: Match, count = 6): number[] {
  const lastOf = [...m.lastOf];
  let team = m.birds[m.active]?.team ?? 0;
  const out: number[] = [m.active];
  for (let guard = 0; out.length < count && guard < m.teams * count; guard++) {
    team = (team + 1) % m.teams;
    const squad = m.birds.filter((b) => b.team === team && fit(b));
    if (!squad.length) continue;
    const next = (out.length === 1 && squad.find((b) => b.swim >= 0 && !b.def.swims)) || squad.find((b) => b.id > lastOf[team]) || squad[0];
    lastOf[team] = next.id;
    out.push(next.id);
    if (m.birds.filter(fit).every((b) => b.team === team)) break;
  }
  return out;
}

/** Under the weight rule: who goes next, and in what order after that. Lowest delay first; ties go to the squad that went less recently. */
export function turnQueue(m: Match, count = 6): number[] {
  const last = m.birds[m.active]?.team ?? 0;
  const live = m.birds.filter(fit).map((b) => ({ id: b.id, team: b.team, delay: b.delay }));
  const out: number[] = [];
  for (let i = 0; i < count && live.length; i++) {
    live.sort((a, b) => a.delay - b.delay || (a.team === last ? 1 : 0) - (b.team === last ? 1 : 0) || a.id - b.id);
    const next = live[0];
    out.push(next.id);
    // A typical turn's worth, to see past it.
    next.delay += 130;
  }
  return out;
}

function settled(m: Match): boolean {
  return (
    m.retreat === 0 &&
    m.shots.length === 0 &&
    m.birds.every((b) => !b.alive || ((b.grounded || b.swim >= 0) && b.vx === 0)) &&
    m.bales.every((bl) => !bl.rolling) &&
    m.plane === null &&
    m.springs.every((q) => q.vy === 0) &&
    m.birds.every((b) => !b.rope) &&
    m.eggs.every((e) => !e.alive || e.vy === 0) &&
    m.mines.every((k) => k.arm === 0 && k.trip < 0 && k.vy === 0) &&
    m.drums.every((d) => d.fuse < 0 && d.vy === 0) &&
    m.crates.every((c) => c.grounded) &&
    m.fox === null &&
    m.hawk === null &&
    m.decoys.every((d) => d.vy === 0) &&
    m.swarms.length === 0 &&
    m.fruit.every((f) => !f.falling)
  );
}

function afterTurn(m: Match) {
  if (!m.burnt) {
    // Fire burns once a turn, before the damage is totted up.
    m.burnt = true;
    burnFires(m);
    if (m.events.some((e) => e.type === "burn")) {
      m.calm = -20;
      return;
    }
  }
  for (const b of m.birds) {
    if (b.tally > 0) {
      if (b.alive) m.events.push({ type: "number", bird: b.id, amount: b.tally });
      b.tally = 0;
    }
  }
  const shooter = m.birds[m.active];
  // Treading water is tiring, and a swimmer's own turn is its one chance to get out.
  if (!m.swum) {
    m.swum = true;
    for (const b of m.birds) {
      if (!b.alive || b.swim < 0) continue;
      // A born swimmer never tires, but once the water is rising it is cold out there: a little health a turn,
      // so a swimmer cannot simply tread water while the flood takes everyone else.
      if (b.def.swims) {
        if (suddenDeath(m)) hurt(m, b, SWIM_CHILL, b.lastHit);
        continue;
      }
      if (b.id === shooter.id && b.swim < m.turnNo) {
        m.events.push({ type: "splash", x: b.x, y: m.waterY });
        knockOut(m, b, "drink");
      } else hurt(m, b, 6, b.lastHit);
    }
  }
  // A squad whose nest egg is smashed is out, every bird of it.
  for (const e of m.eggs) {
    if (e.kind !== "nest" || e.alive) continue;
    for (const b of m.birds) if (b.team === e.team && b.alive) knockOut(m, b, "ko");
  }
  if (m.volley > 0) {
    shooter.stats.best = Math.max(shooter.stats.best, m.volley);
    m.volley = 0;
  }
  // Anyone out of health leaves now, and the world gets a moment to take that in.
  const spent = m.birds.filter((b) => b.alive && b.hp <= 0);
  if (spent.length > 0) {
    for (const b of spent) knockOut(m, b, "ko");
    m.calm = -40;
    return;
  }
  // Golf: the bird walks to where its ball stopped, and the next player still out on the hole is up.
  if (m.golf) {
    const g = m.golf;
    const t = shooter.team;
    const ball = g.ball[t];
    if (ball) {
      const x = clamp(ball.x, 20, m.terrain.w - 20);
      const y = groundBelow(m.terrain, x, ball.y - 30, m.waterY);
      if (y >= 0) {
        shooter.x = x;
        shooter.y = y;
        shooter.vx = shooter.vy = 0;
        shooter.grounded = true;
      }
      g.ball[t] = null;
    }
    shooter.hp = shooter.maxHp;
    // Out on the hole: not down yet, and not past picking up (six over par).
    const out = (k: number) => !g.holed[k] && g.strokes[k] < g.par + 6 && m.birds.some((b) => b.team === k && b.alive);
    const n = m.teams;
    let next = -1;
    for (let k = 1; k <= n; k++) if (out((t + k) % n)) {
      next = (t + k) % n;
      break;
    }
    if (next < 0) {
      // Everyone is down or picked up: fewest throws wins, among those who holed out.
      const scores = g.strokes.map((s, k) => (g.holed[k] ? s : Infinity));
      const best = Math.min(...scores);
      const winners = scores.filter((s) => s === best);
      m.phase = "over";
      m.phaseT = 0;
      m.winner = best === Infinity || winners.length > 1 ? -1 : scores.indexOf(best);
      m.events.push({ type: "over", winner: m.winner });
      return;
    }
    startTurn(m, m.birds.find((b) => b.team === next)!);
    return;
  }
  // King of the hill: one side alone on the hilltop scores, once a turn.
  if (m.hill && !m.scored) {
    m.scored = true;
    const h = m.hill;
    const up = m.birds.filter((b) => fit(b) && b.grounded && Math.abs(b.x - h.x) < h.r && Math.abs(b.y - h.y) < 40);
    const sides = new Set(up.map((b) => m.side[b.team]));
    if (sides.size === 1) {
      const target = m.rules.hillTarget ?? 5;
      for (const team of new Set(up.map((b) => b.team))) {
        m.score[team]++;
        m.events.push({ type: "hillScore", team, score: m.score[team] });
        if (m.score[team] >= target) {
          m.phase = "over";
          m.phaseT = 0;
          m.winner = team;
          m.events.push({ type: "over", winner: team });
          return;
        }
      }
    }
  }
  // Practice: the same bird goes again, for as long as it likes. A dummy knocked out gets up again.
  if (m.rules.practice) {
    m.burnt = false;
    for (const b of m.birds) {
      if (b.team !== shooter.team && !fit(b)) {
        b.alive = true;
        b.hp = b.maxHp;
        b.outBy = "";
        placeDummy(m, b.x < 0 || b.x > m.terrain.w ? m.terrain.w * 0.7 : b.x, b);
      }
    }
    startTurn(m, shooter.alive ? shooter : (() => {
      shooter.alive = true;
      shooter.hp = shooter.maxHp;
      shooter.outBy = "";
      placeDummy(m, m.terrain.w * 0.25, shooter);
      return shooter;
    })());
    return;
  }
  const standing = Array.from({ length: m.teams }, (_, team) => team).filter((team) => m.birds.some((b) => b.team === team && fit(b)));
  const sidesLeft = new Set(standing.map((t) => m.side[t]));
  if (sidesLeft.size <= 1) {
    m.phase = "over";
    m.phaseT = 0;
    m.winner = standing.length >= 1 ? standing[0] : -1;
    m.events.push({ type: "over", winner: m.winner });
    return;
  }
  m.burnt = false;
  m.swum = false;
  m.scored = false;
  if (m.rules.turnOrder === "weight") {
    // Every turn costs something; heavy shots and long walks cost more.
    shooter.delay += 100 + m.spent;
    startTurn(m, m.birds[turnQueue(m, 1)[0]]);
  } else {
    // Round the squads in order, skipping any with nobody left.
    for (let k = 1; k <= m.teams; k++) if (beginTurn(m, (shooter.team + k) % m.teams)) break;
  }
}

/**
 * A bird that plays its own turns. The bully turns to face the nearest bird on the other side,
 * walks at it (hopping up anything in the way), and pecks it once in reach. Out of legs, frozen,
 * or getting nowhere, it gives the turn up. The lobber stays where it is and lobs an egg at that bird.
 */
function scripted(m: Match, b: Chicken): Input {
  const pass = { ...NO_INPUT, pass: true };
  const foes = m.birds.filter((o) => fit(o) && !allies(m, o.team, b.team));
  if (!foes.length || m.phaseT > 480) return pass;
  const t = foes.reduce((a, o) => (Math.abs(o.x - b.x) < Math.abs(a.x - b.x) ? o : a));
  const dir: 1 | -1 = t.x > b.x ? 1 : -1;
  if (!b.grounded) return NO_INPUT;
  if (b.def.script === "lobber") return b.vx === 0 ? lob(m, b, t, dir) : NO_INPUT;
  if (b.facing === dir && peckTarget(m, b) >= 0) return { ...NO_INPUT, melee: "peck" };
  if (m.stamina <= 0) return pass;
  // A wall or a step just ahead, or a while trying without getting a step anywhere (sat in a
  // crater, say): hop, unless that would carry it clean over its bird.
  const ahead = b.x + dir * (b.def.radius + 4);
  const stuck = m.phaseT > 20 && b.rest > 20;
  const blocked = (stuck || solidAt(m.terrain, ahead, b.y - 6)) && b.vx === 0;
  return { ...NO_INPUT, move: dir, jump: blocked && b.facing === dir && Math.abs(t.x - b.x) > 120 };
}

/** How steeply the lobber throws: high, so what is in between seldom matters. */
const LOB = 1.0;

/**
 * The lobber's throw: an egg at `LOB`, at whatever power brings it down closest to the bird's middle, the wind
 * allowed for. It reckons the flight in the open, so a bank or a roof in the way can still catch the egg.
 */
function lob(m: Match, b: Chicken, t: Chicken, dir: 1 | -1): Input {
  const reach = b.def.radius + 9;
  const x0 = b.x + Math.cos(LOB) * reach * dir;
  const y0 = b.y - bodyOf(b).centre - Math.sin(LOB) * reach;
  const tx = t.x;
  const ty = t.y - bodyOf(t).centre;
  const w = WEAPONS.egg;
  const g = shotGravity(m) * w.gravity;
  const push = m.wind * WIND_PUSH * w.wind;
  // Where an egg thrown at this power comes down to the bird's height, on its way down.
  const fall = (power: number) => {
    const speed = launchSpeed(w, b.def.arm, power);
    let x = x0, y = y0, vx = Math.cos(LOB) * speed * dir, vy = -Math.sin(LOB) * speed;
    for (let i = 0; i < 900; i++) {
      vx += push;
      vy += g;
      x += vx;
      y += vy;
      if (vy > 0 && y >= ty) return x;
    }
    return x;
  };
  let best = 1, miss = Infinity;
  for (let k = 0; k <= 190; k++) {
    const power = 0.05 + k * 0.005;
    const d = Math.abs(fall(power) - tx);
    if (d < miss) [best, miss] = [power, d];
  }
  return { ...NO_INPUT, aimAt: { elevation: LOB, facing: dir }, throwAt: best };
}

export function step(m: Match, input: Input = NO_INPUT) {
  m.events = [];
  m.tick++;
  m.phaseT++;
  if (m.phase === "turn") {
    const up = m.birds[m.active];
    control(m, up, up.def.script ? scripted(m, up) : input);
  }
  else if ((m.phase === "flight" || m.phase === "settle") && m.retreat > 0) {
    m.retreat--;
    retreatControl(m, m.birds[m.active], input);
  }
  // The twine comes away once the turn and the retreat are over.
  if (m.phase !== "turn" && m.retreat === 0) for (const b of m.birds) if (b.rope) letGo(m, b);
  // A bird in the hawk's talons goes where the hawk goes.
  for (const b of m.birds) if (b.alive && !(m.hawk?.carry && m.hawk.target === b.id)) moveBird(m, b);
  if (m.plane) movePlane(m);
  for (const mill of m.windmills) mill.angle += millTurn(m);
  if (m.springs.length) moveSprings(m);
  moveShots(m);
  moveMines(m);
  moveDrums(m);
  moveCrates(m);
  bowl(m);
  if (m.bales.length) moveBales(m);
  if (m.eggs.length) moveEggs(m);
  if (m.fox) moveFox(m);
  if (m.hawk) moveHawk(m);
  if (m.decoys.length) moveDecoys(m);
  if (m.swarms.length) moveSwarms(m);
  if (m.fruit.length) moveFruit(m);
  if (m.phase === "turn" && !fit(m.birds[m.active])) endTurn(m);
  if (m.phase === "flight" && m.shots.length === 0) endTurn(m);
  if (m.phase === "settle") {
    m.calm = settled(m) ? m.calm + 1 : Math.min(m.calm, 0);
    // Ten seconds is long enough for anything to stop rolling.
    if (m.calm >= 36 || m.phaseT > 600) afterTurn(m);
  }
}

