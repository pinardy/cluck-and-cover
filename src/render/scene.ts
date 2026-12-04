import { bodyOf, DRUM_H, DRUM_R, HATCH_TURNS, dusterTarget, groundBelow, twineHook, advanceShot, lookOf, muzzle, trialShot, type Chicken, type GameEvent, type Match, type Shot, FOG_SIGHT, visibleTo } from "../game";
import { CARROT, CREAM, INK, STRAW } from "../palette";
import { buildBackdrop, cloud, lantern, type BackdropLayers } from "./backdrop";
import { worldToScreen, type Camera, type View } from "./camera";
import { drawChicken, flashPalette, mixHex } from "./chicken";
import { showEvents, type Fx } from "./effects";
import { Ground } from "./ground";
import { Particles } from "./particles";
import { poseOf } from "./pose";
import { TEAM_COLORS, TEAM_SHAPES } from "./teams";
import { text, fontOf, scaled } from "./text";
import { drawApple, drawBale, drawCrate, drawDecoy, drawDrum, drawEgg, drawFire, drawFlag, drawHawk, drawHive, drawPlane, drawSwarm, drawSpring, drawWindmill, drawFox, drawMine, drawNest, drawShot, drawTree } from "./things";

// Draws the battle. The engine's world is in its own units with y running downwards; the camera
// says which part of it is on screen and how big. A frame is drawn in layers, back to front: the sky
// and the backdrop, the field and what stands on it, the birds and what flies, the water in front,
// the aiming aids, the weather, and last the name tags, in screen pixels.

type Ctx = CanvasRenderingContext2D;

/** Size of a chicken in the world, against the size Pecking Order draws it. */
const BIRD_SCALE = 0.46;

/** What the ground throws up when something lands on it, per map. */
const SOIL: Record<string, string> = {
  barnyard: "#8a5f3a", cornfield: "#6f452c", henhouse: "#c9a045", rooftop: "#b5392c",
  pond: "#7a5a3a", burrows: "#6a4829", haystacks: "#c9a045", winter: "#f4f8fb",
  orchard: "#8a5f3a", silo: "#8a5f3a", meadow: "#9a7448",
};

interface DrawOptions {
  /** Show the aim line and the arrow over the bird whose turn it is. */
  aim: boolean;
  /** The CPU is working its shot out. */
  thinking: boolean;
  /** The tutorial's flag, standing at this spot. */
  flag?: { x: number; y: number };
  /** Ring the bird whose turn it is, to show where an aiming drag starts. */
  ring?: boolean;
  /** Jolt the screen when something goes off. */
  shake?: boolean;
  /** Screen pixels to keep clear at the left and right edges, where buttons sit. */
  edges?: { l: number; r: number };
  /** Close range: who a peck would hit (or -1), and whether to show where a kick would dig. */
  melee?: { peck: number; kick: boolean; focus: "peck" | "kick" | null };
  /** Practice: draw the whole path the shot would take at the power being built up (or the last power used). */
  predict?: boolean;
  /** The aim guide: the first stretch of the throw's path, wind and all, fading out. */
  guide?: boolean;
  /** Slingshot aiming: the band pulled back to this point on the field, for a throw this hard. */
  sling?: { x: number; y: number; power: number };
  /** Egg golf: your best round's egg, where it stopped after each throw. */
  ghost?: { x: number; y: number }[];
  /** The bird up has twine: where it would hook, faintly, or plainly while the pointer is on its button. */
  twine?: "faint" | "focus";
  /** Less motion. */
  calm?: boolean;
  /** Squads told apart by shapes as well as colours. */
  shapes?: boolean;
  /** Squads seen from this screen. At night only they glow; anyone else shows only when something lights them up. */
  own?: number[];
}

/** How far along its path the aim guide shows a throw, in map pixels. */
const GUIDE_LENGTH = 300;


/** What every layer of one frame needs to know: the zoom, the time, and the stretch of field on screen. */
interface Frame {
  z: number;
  t: number;
  left: number;
  top: number;
  /** The width and height of the view, in field units. */
  vw: number;
  vh: number;
  /** A little below the bottom of the view, for the water. */
  bottom: number;
}

export class Scene {
  readonly backdrop: BackdropLayers;
  readonly ground: Ground;
  readonly particles = new Particles();
  private shake = 0;
  private soil: string;
  /** Where each bird's stride stood last tick, to tell who is walking. */
  private strides: number[] = [];
  private moved: number[] = [];
  private tick = 0;
  /** The first shot of the throw in the air, being traced, and the points it has passed. */
  private tracing: { shot: Shot; points: number[] } | null = null;
  /** Light at night: where something has just lit the place up, and for how much longer. */
  private flashes: { x: number; y: number; r: number; life: number; age: number }[] = [];
  /** A lightning bolt, fading. */
  private bolt = 0;
  private boltAt = { x: 0, y: 0 };
  private dark: HTMLCanvasElement | null = null;
  /** At night, this frame's lights in world units: x, y, radius. */
  private lights: [number, number, number][] = [];
  /** Each bird's last throw, as x, y pairs, drawn faintly on its next turn. */
  private trails = new Map<number, number[]>();

  constructor(m: Match) {
    const look = lookOf(m.mapId);
    this.backdrop = buildBackdrop(look, m.terrain.w);
    this.ground = new Ground(m.terrain, look);
    this.soil = SOIL[look] ?? SOIL.barnyard;
  }

  /** Whether a bird can be seen by the people playing: in fog, only if one of their squads can see it. */
  seen(m: Match, b: Chicken, own?: number[]): boolean {
    return m.rules.weather !== "fog" || !own || own.some((team) => visibleTo(m, b, team));
  }

  /** Call after every engine tick with what happened in it. */
  update(m: Match, events: GameEvent[]) {
    this.tick++;
    const p = this.particles;
    const fx: Fx = {
      m, p, events,
      ground: this.ground,
      soil: this.soil,
      water: this.backdrop.art.water,
      shake: (n) => (this.shake = Math.max(this.shake, n)),
      flash: (x, y, r, life) => this.flashes.push({ x, y, r, life, age: 0 }),
      strike: (x, y) => {
        this.bolt = 16;
        this.boltAt = { x, y };
      },
      trace: (bird, x, y) => {
        // Trace the first shot of each throw, so the bird's next turn can show where it went.
        if (this.tracing && m.shots.includes(this.tracing.shot)) return;
        const shot = m.shots.find((s) => s.owner === bird && s.delay === 0 && s.age <= 1);
        if (shot) this.tracing = { shot, points: [x, y] };
      },
    };
    showEvents(fx);
    // A top-level bird's shots sparkle as they go.
    if (this.tick % 3 === 0) for (const s of m.shots) if (s.delay <= 0 && m.birds[s.owner]?.def.trail) p.stars(s.x, s.y, STRAW, 1);
    const tr = this.tracing;
    if (tr) {
      if (m.shots.includes(tr.shot)) {
        if (this.tick % 2 === 0) tr.points.push(tr.shot.x, tr.shot.y);
      } else {
        // Gone: it went off, or splashed, or flew away. Its last place is where the trail ends.
        tr.points.push(tr.shot.x, tr.shot.y);
        this.trails.set(tr.shot.owner, tr.points);
        this.tracing = null;
      }
    }
    p.step(m.wind);
    if (this.bolt > 0) this.bolt--;
    for (const f of this.flashes) f.age++;
    this.flashes = this.flashes.filter((f) => f.age < f.life);
    for (const e of events) if (e.type === "fire") this.flashes.push({ x: e.x, y: e.y, r: 90, life: 14, age: 0 });
    this.shake *= 0.86;
    if (this.shake < 0.3) this.shake = 0;
    for (const b of m.birds) {
      this.moved[b.id] = Math.abs(b.stride - (this.strides[b.id] ?? b.stride));
      this.strides[b.id] = b.stride;
    }
  }

  private waves(ctx: Ctx, m: Match, left: number, right: number, bottom: number, phase: number, lift: number) {
    const t = this.tick;
    ctx.beginPath();
    ctx.moveTo(left - 12, bottom);
    for (let x = left - 12; x <= right + 12; x += 12) {
      ctx.lineTo(x, m.waterY + lift + Math.sin(x * 0.035 + t * 0.05 + phase) * 2.5 + Math.sin(x * 0.011 - t * 0.03 + phase * 2) * 2);
    }
    ctx.lineTo(right + 12, bottom);
    ctx.closePath();
  }

  /**
   * Where a shot would go, at the power being built up (or the last power used), as a dotted line:
   * all the way to where it lands with a ring there, for practice; or, for the aim guide, only so far, fading out.
   */
  private predict(ctx: Ctx, b: Chicken, m: Match, z: number, only?: number, pulled?: number) {
    const power = pulled ?? (m.charge > 0 ? m.charge : b.lastPower > 0 ? b.lastPower : 0.75);
    const shot = trialShot(b, m.weapon === 1 ? 1 : 0, power, m.spin, !!m.golf);
    const pts: number[] = [shot.x, shot.y];
    let end: { x: number; y: number } | null = null;
    let along = 0;
    for (let i = 0; i < 900; i++) {
      const was = { x: shot.x, y: shot.y };
      const hit = advanceShot(m, shot);
      along += Math.hypot(shot.x - was.x, shot.y - was.y);
      if (i % 3 === 0) pts.push(shot.x, shot.y);
      if (only && along > only) break;
      if (hit) {
        end = only ? null : { x: hit.x, y: hit.y };
        break;
      }
    }
    ctx.save();
    if (only) {
      // The guide: straw-coloured, every sample, starting beyond the aim marker so the two are not confused.
      ctx.fillStyle = "#ffd36b";
      const n = pts.length / 2;
      for (let k = 1; k < n; k++) {
        const x = pts[k * 2];
        const y = pts[k * 2 + 1];
        if (Math.hypot(x - pts[0], y - pts[1]) < 70) continue;
        ctx.globalAlpha = 0.95 * (1 - k / n);
        ctx.beginPath();
        ctx.arc(x, y, 2.8 / z, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = "rgba(255,246,227,0.85)";
      for (let i = 4; i < pts.length; i += 4) {
        ctx.beginPath();
        ctx.arc(pts[i], pts[i + 1], 2.2 / z, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (end) {
      ctx.strokeStyle = "#ee8f3b";
      ctx.lineWidth = 3 / z;
      ctx.beginPath();
      ctx.arc(end.x, end.y, shot.w.blast || 16, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Slingshot aiming: two bands from the bird's shoulders back to the pull, warmer the harder it is pulled. */
  private band(ctx: Ctx, b: Chicken, s: { x: number; y: number; power: number }, z: number) {
    const cy = b.y - bodyOf(b).centre;
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = s.power >= 0.08 ? mixHex("#f0c24f", "#dc5038", s.power) : "rgba(255,246,227,0.5)";
    ctx.lineWidth = 3 / z;
    ctx.beginPath();
    ctx.moveTo(b.x - 7, cy - 4);
    ctx.lineTo(s.x, s.y);
    ctx.lineTo(b.x + 7, cy - 4);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 5 / z, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Close range: a bracket round whoever a peck would shove, and the hole a kick would dig. */
  private melee(ctx: Ctx, b: Match["birds"][number], m: Match, mel: NonNullable<DrawOptions["melee"]>, z: number, t: number) {
    ctx.save();
    ctx.lineCap = "round";
    if (mel.peck >= 0) {
      const o = m.birds[mel.peck];
      const cy = o.y - bodyOf(o).centre;
      const r = o.def.radius + 8;
      const strong = mel.focus === "peck";
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.15);
      ctx.strokeStyle = "#ee8f3b";
      ctx.globalAlpha = strong ? 1 : 0.55 + pulse * 0.35;
      ctx.lineWidth = (strong ? 3.5 : 2.5) / z;
      // Two brackets, and an arrow the way the shove goes.
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(o.x, cy, r, side < 0 ? Math.PI * 0.7 : -Math.PI * 0.3, side < 0 ? Math.PI * 1.3 : Math.PI * 0.3);
        ctx.stroke();
      }
      const ax = o.x + b.facing * (r + 6);
      ctx.beginPath();
      ctx.moveTo(ax, cy);
      ctx.lineTo(ax + b.facing * (strong ? 26 : 16), cy);
      ctx.moveTo(ax + b.facing * (strong ? 26 : 16), cy);
      ctx.lineTo(ax + b.facing * (strong ? 18 : 10), cy - 6);
      ctx.moveTo(ax + b.facing * (strong ? 26 : 16), cy);
      ctx.lineTo(ax + b.facing * (strong ? 18 : 10), cy + 6);
      ctx.stroke();
    }
    if (mel.kick && mel.focus === "kick") {
      const x = b.x + b.facing * (b.def.radius + 10);
      const y = b.y - 12;
      ctx.strokeStyle = CREAM;
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 2.5 / z;
      ctx.setLineDash([5 / z, 4 / z]);
      ctx.beginPath();
      ctx.arc(x, y, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  /** Night: everything dark except what is lit, by the birds' own small glow, shots, fires, blasts and lanterns. */
  /** Night: dark, with light only around your birds, whoever is up, shots, fires and lanterns. Fog: the same, grey, and seeing further. */
  private night(ctx: Ctx, m: Match, cam: Camera, view: View, own: number[] | undefined, fog = false) {
    const { w, h, dpr } = view;
    // Both are soft-edged, so they are drawn at a lower resolution and scaled up: night at half (its lit
    // patches are small), fog at a quarter (its clear patches are big). They look the same and cost far less.
    const k = fog ? dpr / 4 : dpr / 2;
    const W = Math.round(w * k);
    const H = Math.round(h * k);
    if (!this.dark || this.dark.width !== W || this.dark.height !== H) {
      this.dark = document.createElement("canvas");
      this.dark.width = W;
      this.dark.height = H;
    }
    const d = this.dark.getContext("2d")!;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.globalCompositeOperation = "source-over";
    d.clearRect(0, 0, W, H);
    d.fillStyle = fog ? "rgba(196, 202, 210, 0.82)" : "rgba(8, 12, 30, 0.86)";
    d.fillRect(0, 0, W, H);
    d.globalCompositeOperation = "destination-out";
    this.lights = [];
    const light = (x: number, y: number, r: number, strength = 1) => {
      if (strength > 0.25) this.lights.push([x, y, r * 0.75]);
      const at = worldToScreen(cam, view, x, y);
      const R = r * cam.zoom * k;
      if (at.x * k < -R || at.x * k > W + R || at.y * k < -R || at.y * k > H + R) return;
      const g = d.createRadialGradient(at.x * k, at.y * k, 0, at.x * k, at.y * k, R);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.55, `rgba(0,0,0,${strength * 0.7})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      d.fillStyle = g;
      d.fillRect(at.x * k - R, at.y * k - R, R * 2, R * 2);
    };
    // Your own birds glow; so does whoever is up, since everybody can see a throw coming.
    for (const b of m.birds) {
      if (!b.alive) continue;
      if (fog) {
        // In fog, your own birds see as far as they can; the rest only show where they can be seen.
        if (!own || own.includes(b.team)) light(b.x, b.y - bodyOf(b).centre, FOG_SIGHT, 1);
        else if (b.id === m.active || this.seen(m, b, own)) light(b.x, b.y - bodyOf(b).centre, 60, 0.9);
      } else if (b.id === m.active) light(b.x, b.y - bodyOf(b).centre, 150, 1);
      else if (!own || own.includes(b.team)) light(b.x, b.y - bodyOf(b).centre, 70, 0.8);
    }
    for (const s of m.shots) if (s.delay === 0) light(s.x, s.y, 70, 0.9);
    for (const f of m.fires) light(f.x, f.y - 10, 110, 0.95);
    for (const k of m.mines) light(k.x, k.y - 4, 26, 0.6);
    for (const f of this.flashes) light(f.x, f.y, f.r, Math.max(0, 1 - f.age / f.life));
    const art = this.backdrop.art;
    if (art.lanterns) for (const at of art.lanterns.at) light(at * this.backdrop.w, art.lanterns.y + 80, 230, 0.9);
    ctx.drawImage(this.dark, 0, 0, w, h);
  }

  /** Rain: streaks slanting with the wind, and the light a little greyer. */
  private rain(ctx: Ctx, m: Match, cam: Camera, view: View) {
    const { w, h } = view;
    const t = this.tick;
    ctx.fillStyle = "rgba(60, 72, 96, 0.18)";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#d8e6f2";
    ctx.lineWidth = 1.2;
    const lean = m.wind * 7;
    for (let i = 0; i < 110; i++) {
      const fall = 9 + (i % 4) * 2.5;
      const x = (((i * 97.7 + t * lean * 0.6 - cam.x * cam.zoom * 0.3) % (w + 40)) + w + 40) % (w + 40) - 20;
      const y = (((i * 53.9 + t * fall - cam.y * cam.zoom * 0.3) % (h + 30)) + h + 30) % (h + 30) - 15;
      ctx.globalAlpha = 0.25 + (i % 3) * 0.12;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - lean * 1.6, y - 13);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private bird(ctx: Ctx, b: Chicken, m: Match) {
    // Full of fury: a warm glow behind it, pulsing.
    if (b.fury >= 100 && m.rules.fury !== false) {
      const cy = b.y - bodyOf(b).centre;
      const pulse = 0.5 + 0.5 * Math.sin(this.tick * 0.15);
      const g = ctx.createRadialGradient(b.x, cy, 4, b.x, cy, 30 + pulse * 6);
      g.addColorStop(0, "rgba(255,150,60,0.55)");
      g.addColorStop(1, "rgba(255,90,40,0)");
      ctx.fillStyle = g;
      ctx.fillRect(b.x - 40, cy - 40, 80, 80);
    }
    if (b.sticky > 0) {
      // Stuck in honey: a golden puddle round its feet, and a drip or two.
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = "#e8a92e";
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 1, b.def.radius + 6, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f6cf5f";
      const k = (this.tick * 0.4 + b.id * 9) % 24;
      ctx.beginPath();
      ctx.ellipse(b.x + 5, b.y - bodyOf(b).centre + k * 0.6, 1.6, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (b.braced) {
      // Dug in: a little heap of earth over its feet.
      ctx.fillStyle = this.soil;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 1, b.def.radius + 5, 6, 0, Math.PI, 0);
      ctx.fill();
    }
    ctx.save();
    // Treading water: bobbing, and a little lower.
    ctx.translate(b.x, b.y + 1.5 + (b.swim >= 0 ? 3 + Math.sin(this.tick * 0.12 + b.id) * 1.6 : 0));
    const big = b.def.scale ?? 1;
    ctx.scale(b.facing * BIRD_SCALE * big, BIRD_SCALE * big);
    drawChicken(ctx, b.def, poseOf(b, m, this.tick, this.moved[b.id] ?? 0), b.hurt > 27 ? flashPalette(b.def) : undefined);
    ctx.restore();
    const top = b.y - bodyOf(b).height;
    if (b.frozen) {
      // Frozen solid: a block of ice round it, with a glint.
      const h = bodyOf(b).height + 4;
      const r = b.def.radius * (b.def.scale ?? 1) + 5;
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = "#bfe6f8";
      ctx.fillRect(b.x - r, b.y - h, r * 2, h + 2);
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = "#eaf8ff";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(b.x - r, b.y - h, r * 2, h + 2);
      ctx.beginPath();
      ctx.moveTo(b.x - r + 4, b.y - h + 10);
      ctx.lineTo(b.x - r + 10, b.y - h + 4);
      ctx.stroke();
      ctx.restore();
    }
    // Seeing stars: three little ones round its head.
    if (b.dizzy > 0 && !b.frozen) {
      for (let i = 0; i < 3; i++) {
        const a = this.tick * 0.08 + (i * Math.PI * 2) / 3;
        star(ctx, b.x + Math.cos(a) * 12, top - 4 + Math.sin(a) * 4, 3.2, STRAW);
      }
    }
    // Wet through: drips.
    if (b.soaked > 0 && b.swim < 0) {
      ctx.fillStyle = "#8fc6e8";
      for (let i = 0; i < 2; i++) {
        const k = (this.tick * 0.6 + i * 23 + b.id * 7) % 30;
        ctx.globalAlpha = 1 - k / 30;
        ctx.beginPath();
        ctx.arc(b.x - 6 + i * 12, top + 8 + k * 0.7, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  private aim(ctx: Ctx, b: Chicken, m: Match) {
    const color = TEAM_COLORS[b.team];
    const cx = b.x;
    const cy = b.y - bodyOf(b).centre;
    const dx = Math.cos(b.aim) * b.facing;
    const dy = -Math.sin(b.aim);
    const near = b.def.radius + 13;
    const far = near + 58;
    ctx.lineCap = "round";
    // A dotted line out to a little target.
    for (const [width, style] of [[5.5, INK], [3, color]] as const) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.setLineDash([0.1, 9]);
      ctx.beginPath();
      ctx.moveTo(cx + dx * near, cy + dy * near);
      ctx.lineTo(cx + dx * (far - 10), cy + dy * (far - 10));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = width - 1.5;
      ctx.beginPath();
      ctx.arc(cx + dx * far, cy + dy * far, 6, 0, Math.PI * 2);
      ctx.moveTo(cx + dx * far - 10, cy + dy * far);
      ctx.lineTo(cx + dx * far + 10, cy + dy * far);
      ctx.moveTo(cx + dx * far, cy + dy * far - 10);
      ctx.lineTo(cx + dx * far, cy + dy * far + 10);
      ctx.stroke();
    }
    if (m.charge >= 0) {
      // The wind-up, as a wedge growing along the aim.
      const reach = near + 6 + m.charge * 52;
      const a = Math.atan2(dy, dx);
      const grad = ctx.createLinearGradient(cx + dx * near, cy + dy * near, cx + dx * (near + 58), cy + dy * (near + 58));
      grad.addColorStop(0, STRAW);
      grad.addColorStop(0.6, CARROT);
      grad.addColorStop(1, "#dc5038");
      ctx.fillStyle = grad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + dx * near, cy + dy * near);
      ctx.arc(cx, cy, reach, a - 0.16, a + 0.16);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
    }
  }

  draw(ctx: Ctx, m: Match, cam: Camera, view: View, o: DrawOptions) {

    // Less motion: the screen never shakes, and lightning does not flash.
    if (o.calm) {
      this.shake = 0;
      this.bolt = Math.min(this.bolt, 4);
    }
    const { w, h, dpr } = view;
    const z = cam.zoom;
    const vw = w / z;
    const vh = h / z;
    const left = cam.x - vw / 2;
    const top = cam.y - vh / 2;
    const f: Frame = { z, t: this.tick, left, top, vw, vh, bottom: top + vh + 30 };
    const jolt = o.shake === false ? 0 : this.shake;
    const jx = jolt ? (Math.random() - 0.5) * jolt : 0;
    const jy = jolt ? (Math.random() - 0.5) * jolt : 0;
    this.sky(ctx, m, cam, view, f, jx, jy);
    this.field(ctx, m, f, o);
    this.flock(ctx, m, f, o);
    this.water(ctx, m, f);
    const active = m.birds[m.active];
    const canAim = o.aim && m.phase === "turn" && !m.fired && active.alive && active.grounded;
    if (o.aim && m.phase === "turn" && !m.fired) this.lastThrow(ctx, active, z);
    if (canAim) this.aiming(ctx, m, f, o);

    // From here on, in screen pixels: weather, snow, then the name tags, which stay one size at any zoom.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.weather(ctx, m, cam, view, f, o);
    this.tags(ctx, m, cam, view, o, canAim);
  }


  /** The sky, the backdrop behind the field, and the far water. */
  private sky(ctx: Ctx, m: Match, cam: Camera, view: View, f: Frame, jx: number, jy: number) {
    const { w, h, dpr } = view;
    const { z, t, left, top, vw, vh, bottom } = f;
    const art = this.backdrop.art;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = art.top;
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (w / 2 - cam.x * z + jx), dpr * (h / 2 - cam.y * z + jy));

    // The backdrop: two layers that lag behind the camera by different amounts.
    const B = this.backdrop;
    ctx.fillStyle = art.ground;
    ctx.fillRect(left - 20, art.y0 + B.h - 2, vw + 40, Math.max(0, top + vh - art.y0 - B.h) + 40);
    const farX = left * 0.85;
    ctx.drawImage(B.far, farX, art.y0, B.w, B.h);
    for (const [start, y, size, color] of art.clouds ?? []) {
      const span = B.w + 300;
      const drift = (((start * span + t * (0.06 + m.wind * 0.22) * size) % span) + span) % span;
      ctx.save();
      ctx.translate(farX * 0.8 + drift - 150, art.y0 + y * B.scale);
      ctx.scale(B.scale, B.scale);
      cloud(ctx, 0, 0, size, color);
      ctx.restore();
    }
    ctx.drawImage(B.mid, left * 0.55, art.y0, B.w, B.h);
    // A thin haze over all of it, so nothing back there is mistaken for something to stand on.
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = art.top;
    ctx.fillRect(left - 20, top - 20, vw + 40, vh + 60);
    ctx.globalAlpha = 1;
    if (art.lanterns && B.glow) {
      art.lanterns.at.forEach((at, i) => lantern(ctx, at * B.w, art.lanterns!.y, Math.sin(t * 0.03 + i * 2) * 0.05 + (this.shake / 13) * Math.sin(t * 0.5 + i) * 0.12, B.glow!));
    }

    if (!art.mist) {
      ctx.fillStyle = art.water[0];
      this.waves(ctx, m, left, left + vw, bottom, 1.7, -4);
      ctx.fill();
    }
  }

  /** The field, and everything that stands on it or sits in it. */
  private field(ctx: Ctx, m: Match, f: Frame, o: DrawOptions) {
    const { t } = f;
    for (const tr of m.trees) drawTree(ctx, tr.x, tr.y, tr.h, t);
    for (const f of m.fruit) drawApple(ctx, f.x, f.y);
    ctx.drawImage(this.ground.canvas, 0, 0);
    if (this.bolt > 0) {
      // Lightning: a jagged white line from the sky to where it struck.
      const { x, y } = this.boltAt;
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.bolt / 8);
      ctx.strokeStyle = "#fffbe6";
      ctx.lineWidth = 4;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(x + 40, y - 700);
      for (let i = 1; i <= 8; i++) ctx.lineTo(x + (i % 2 ? -18 : 18) * (1 - i / 8) + (8 - i) * 5, y - 700 + (700 * i) / 8);
      ctx.stroke();
      ctx.restore();
    }
    if (o.flag) {
      // A pennant on a pole, stirring a little.
      const { x, y } = o.flag;
      ctx.fillStyle = INK;
      ctx.fillRect(x - 1.5, y - 58, 3, 60);
      const wave = Math.sin(t * 0.12) * 3;
      ctx.fillStyle = "#dc5038";
      ctx.beginPath();
      ctx.moveTo(x + 1.5, y - 58);
      ctx.quadraticCurveTo(x + 16, y - 54 + wave, x + 30, y - 47);
      ctx.quadraticCurveTo(x + 16, y - 42 + wave, x + 1.5, y - 38);
      ctx.closePath();
      ctx.fill();
    }
    for (const f of m.fires) drawFire(ctx, f, t);
    for (const d of m.drums) (d.hive ? drawHive : drawDrum)(ctx, d, t, DRUM_R, DRUM_H);
    for (const w of m.windmills) drawWindmill(ctx, w);
    for (const sp of m.springs) drawSpring(ctx, sp);
    if (m.hill) {
      // The hilltop: a ring on the ground in the colour of whoever holds it, and a flag.
      const h = m.hill;
      const holders = new Set(m.birds.filter((b) => b.alive && b.hp > 0 && Math.abs(b.x - h.x) < h.r && Math.abs(b.y - h.y) < 40).map((b) => b.team));
      const color = holders.size === 1 ? TEAM_COLORS[[...holders][0]] : CREAM;
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 0.06);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(h.x, h.y, h.r, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawFlag(ctx, h.x, h.y, holders.size === 1 ? color : CREAM, t, 70);
    }
    if (m.golf) drawFlag(ctx, m.golf.hole.x, m.golf.hole.y, "#f0c24f", t, 64);
    if (m.golf && o.ghost?.length) {
      // Your best round, as faint numbered eggs where it came to rest after each throw.
      ctx.save();
      ctx.globalAlpha = 0.45;
      ctx.font = "700 11px Fredoka, sans-serif";
      ctx.textAlign = "center";
      o.ghost.forEach((p, i) => {
        ctx.fillStyle = CREAM;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y - 5, 4.5, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = CREAM;
        ctx.fillText(String(i + 1), p.x, p.y - 15);
      });
      ctx.restore();
    }
    for (const e of m.eggs) if (e.alive) drawEgg(ctx, e, TEAM_COLORS[e.team], t, HATCH_TURNS * m.teams);
    for (const bl of m.bales) drawBale(ctx, bl);
    // Scarecrows: in fog, hidden like a bird would be, or they would give the game away.
    for (const d of m.decoys) {
      const shown = m.rules.weather !== "fog" || !o.own || o.own.includes(d.team) || m.birds.some((b) => b.alive && b.hp > 0 && o.own!.includes(b.team) && Math.hypot(b.x - d.x, b.y - d.y) < FOG_SIGHT);
      if (shown) drawDecoy(ctx, d, TEAM_COLORS[d.team]);
    }
    for (const c of m.crates) drawCrate(ctx, c);
    for (const k of m.mines) drawMine(ctx, k, t);
    if (m.fox) drawFox(ctx, m.fox.x, m.fox.y, m.fox.dir, t, m.fox.done);
  }

  /** The birds, and what is flying about. */
  private flock(ctx: Ctx, m: Match, f: Frame, o: DrawOptions) {
    const { t } = f;
    // Fog: a bird nobody of yours can see is not drawn at all.
    const shown = (b: Chicken) => b.alive && this.seen(m, b, o.own);
    for (const b of m.birds) if (shown(b) && b.id !== m.active) this.bird(ctx, b, m);
    const active = m.birds[m.active];
    if (active.alive) this.bird(ctx, active, m);
    for (const b of m.birds) if (shown(b) && b.shield) drawNest(ctx, b.x, b.y + 1.5, b.def.radius, t);
    // Twine: from the hook to the bird hanging on it.
    for (const b of m.birds) {
      if (!b.rope || !b.alive) continue;
      ctx.strokeStyle = "#d9b77a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.rope.x, b.rope.y);
      ctx.lineTo(b.x, b.y - bodyOf(b).centre);
      ctx.stroke();
      ctx.fillStyle = "#c9ced6";
      ctx.beginPath();
      ctx.arc(b.rope.x, b.rope.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (m.hawk) drawHawk(ctx, m.hawk.x, m.hawk.y, m.hawk.dir, t, m.hawk.carry);
    for (const s of m.swarms) drawSwarm(ctx, s.x, s.y, t);
    for (const s of m.shots) drawShot(ctx, s, t);
    if (m.plane) drawPlane(ctx, m.plane.x, m.plane.y, m.plane.dir, t);
    this.particles.draw(ctx);
  }

  /** The water in front, or the mist where there is none. */
  private water(ctx: Ctx, m: Match, f: Frame) {
    const { t, left, vw, bottom } = f;
    const art = this.backdrop.art;
    if (art.mist) {
      // A long way down, and nothing to see of it.
      const g = ctx.createLinearGradient(0, m.waterY - 70, 0, m.waterY + 30);
      g.addColorStop(0, "rgba(246,220,176,0)");
      g.addColorStop(1, art.water[1]);
      ctx.fillStyle = g;
      ctx.fillRect(left - 20, m.waterY - 70, vw + 40, bottom - m.waterY + 70);
    } else {
      ctx.globalAlpha = 0.74;
      ctx.fillStyle = art.water[1];
      this.waves(ctx, m, left, left + vw, bottom, 0, 0);
      ctx.fill();
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = art.water[2];
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = left - 12; x <= left + vw + 12; x += 12) {
        ctx.lineTo(x, m.waterY + Math.sin(x * 0.035 + t * 0.05) * 2.5 + Math.sin(x * 0.011 - t * 0.03) * 2);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  /** Where this bird's last throw went: faint dots, fading towards the end. */
  private lastThrow(ctx: Ctx, active: Chicken, z: number) {
    const trail = this.trails.get(active.id);
    if (!trail) return;
    ctx.fillStyle = TEAM_COLORS[active.team];
    const n = trail.length / 2;
    for (let i = 0; i < n; i += 2) {
      ctx.globalAlpha = 0.8 - (0.4 * i) / n;
      ctx.beginPath();
      ctx.arc(trail[i * 2], trail[i * 2 + 1], 3 / Math.min(1, z), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = TEAM_COLORS[active.team];
    ctx.lineWidth = 2 / Math.min(1, z);
    const ex = trail[trail.length - 2];
    const ey = trail[trail.length - 1];
    ctx.beginPath();
    ctx.moveTo(ex - 6, ey - 6);
    ctx.lineTo(ex + 6, ey + 6);
    ctx.moveTo(ex + 6, ey - 6);
    ctx.lineTo(ex - 6, ey + 6);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** What helps the bird that is up take aim. */
  private aiming(ctx: Ctx, m: Match, f: Frame, o: DrawOptions) {
    const { z, t } = f;
    const active = m.birds[m.active];
    if (o.ring) {
      // "Start your drag in here."
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.1);
      ctx.strokeStyle = CREAM;
      ctx.globalAlpha = 0.45 + pulse * 0.4;
      ctx.lineWidth = 2.5 / z;
      ctx.setLineDash([7 / z, 7 / z]);
      ctx.beginPath();
      ctx.arc(active.x, active.y - bodyOf(active).centre, (70 + pulse * 6) / z, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    if (m.weapon === 2) this.dusterLine(ctx, m, active, z);
    if (o.twine) this.twineMark(ctx, m, active, o.twine === "focus", z, t);
    this.aim(ctx, active, m);
    if (o.melee) this.melee(ctx, active, m, o.melee, z, t);
    if (o.sling) this.band(ctx, active, o.sling, z);
    if (o.predict && m.weapon !== 2) this.predict(ctx, active, m, z, undefined, o.sling?.power);
    else if (o.guide && m.weapon !== 2) this.predict(ctx, active, m, z, GUIDE_LENGTH, o.sling?.power);
  }

  /** The crop duster's line: six marks along the ground, sliding out as the power builds. */
  private dusterLine(ctx: Ctx, m: Match, active: Chicken, z: number) {
    const tx = dusterTarget(m, active, m.charge >= 0 ? m.charge : 0.5);
    ctx.save();
    ctx.globalAlpha = m.charge >= 0 ? 0.95 : 0.5;
    ctx.strokeStyle = "#dc5038";
    ctx.lineWidth = 3 / Math.min(1, z);
    for (const d of [-75, -45, -15, 15, 45, 75]) {
      const x = tx + d * active.facing;
      const y = groundBelow(m.terrain, x, 0, m.waterY);
      if (y < 0) continue;
      ctx.beginPath();
      ctx.moveTo(x - 6, y - 14);
      ctx.lineTo(x, y - 6);
      ctx.lineTo(x + 6, y - 14);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Where the twine would hook: a little hook on the ground, or a dashed line to it while its button is pointed at. */
  private twineMark(ctx: Ctx, m: Match, active: Chicken, focus: boolean, z: number, t: number) {
    const hook = twineHook(m, active);
    ctx.save();
    if (hook) {
      const cx = active.x;
      const cy = active.y - bodyOf(active).centre;
      if (focus) {
        ctx.strokeStyle = "#d9b77a";
        ctx.lineWidth = 2 / Math.min(1, z);
        ctx.setLineDash([6 / z, 6 / z]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(hook.x, hook.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = focus ? 1 : 0.6 + 0.2 * Math.sin(t * 0.1);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5 / Math.min(1, z);
      ctx.lineCap = "round";
      const hookPath = () => {
        ctx.beginPath();
        ctx.moveTo(hook.x, hook.y + 8);
        ctx.lineTo(hook.x, hook.y - 2);
        ctx.arc(hook.x - 4, hook.y - 2, 4, 0, Math.PI, true);
        ctx.stroke();
      };
      hookPath();
      ctx.strokeStyle = "#c9ced6";
      ctx.lineWidth = 2.2 / Math.min(1, z);
      hookPath();
    } else if (focus) {
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = CREAM;
      ctx.font = `700 ${13 / Math.min(1, z)}px Fredoka, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("Out of reach", active.x, active.y - bodyOf(active).height - 40);
    }
    ctx.restore();
  }

  /** Night, fog, rain, snow and the wind, over everything, in screen pixels. */
  private weather(ctx: Ctx, m: Match, cam: Camera, view: View, f: Frame, o: DrawOptions) {
    const { w, h } = view;
    const { z, t } = f;
    const art = this.backdrop.art;
    if (m.rules.weather === "night") this.night(ctx, m, cam, view, o.own);
    else if (m.rules.weather === "fog") this.night(ctx, m, cam, view, o.own, true);
    else this.lights = [];
    if (m.rules.weather === "rain") this.rain(ctx, m, cam, view);
    if (art.snow) {
      ctx.fillStyle = "#ffffff";
      for (let i = 0; i < 70; i++) {
        const fall = 0.5 + (i % 5) * 0.16;
        const x = (((i * 137.5 + t * (0.3 + m.wind * 1.6) * fall - cam.x * z * 0.4) % w) + w) % w;
        const y = (((i * 71.3 + t * fall * 1.3 - cam.y * z * 0.4) % h) + h) % h;
        ctx.globalAlpha = 0.5 + (i % 3) * 0.2;
        ctx.beginPath();
        ctx.arc(x, y, 1.2 + (i % 4) * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    if (o.aim && Math.abs(m.wind) >= 0.05) {
      // Streaks drifting with the wind, faster the harder it blows.
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      const dir = Math.sign(m.wind);
      const len = 14 + Math.abs(m.wind) * 26;
      for (let i = 0; i < 12; i++) {
        const speed = (1.5 + Math.abs(m.wind) * 9) * (0.7 + (i % 4) * 0.15);
        const x = (((i * 211.7 + t * speed * dir - cam.x * z * 0.3) % (w + 80)) + w + 80) % (w + 80) - 40;
        const y = view.padTop + 20 + ((i * 97.3) % Math.max(40, h - view.padTop - view.padBottom - 40));
        ctx.globalAlpha = 0.1 + 0.18 * Math.abs(m.wind);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - dir * len, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  /** At night or in fog: whether this bird can be seen at all from here. */
  private canSee(m: Match, b: Chicken, own?: number[]): boolean {
    return (
      this.seen(m, b, own) &&
      (m.rules.weather !== "night" || !own || own.includes(b.team) || b.id === m.active ||
        this.lights.some(([x, y, r]) => Math.hypot(b.x - x, b.y - bodyOf(b).centre - y) < r))
    );
  }

  /** Name tags and health over the birds, arrows at the edges to those off screen, and what goes with whoever is up. */
  private tags(ctx: Ctx, m: Match, cam: Camera, view: View, o: DrawOptions, canAim: boolean) {
    const { w, h } = view;
    const z = cam.zoom;
    const t = this.tick;
    const edge = { l: 26 + (o.edges?.l ?? 0), r: w - 26 - (o.edges?.r ?? 0), t: view.padTop + 26, b: h - view.padBottom - 26 };
    for (const b of m.birds) {
      if (!b.alive || !this.canSee(m, b, o.own)) continue;
      const at = worldToScreen(cam, view, b.x, b.y - bodyOf(b).height - 7);
      const mid = worldToScreen(cam, view, b.x, b.y - bodyOf(b).centre);
      if (o.aim && (mid.x < 0 || mid.x > w || mid.y < view.padTop || mid.y > h - view.padBottom)) {
        this.offscreen(ctx, b, mid, edge, o.shapes);
        continue;
      }
      if (at.x < -60 || at.x > w + 60 || at.y < -30 || at.y > h + 60) continue;
      const mine = b.id === m.active && m.phase !== "over";
      const color = TEAM_COLORS[b.team];
      const label = `${o.shapes ? `${TEAM_SHAPES[b.team]} ` : ""}${Math.max(0, b.hp)}`;
      ctx.font = fontOf(700, 13);
      const half = ctx.measureText(label).width / 2 + 7;
      const tall = scaled(17);
      ctx.fillStyle = "rgba(43,26,18,0.72)";
      ctx.beginPath();
      ctx.roundRect(at.x - half, at.y + 1 - tall, half * 2, tall, tall / 2);
      ctx.fill();
      text(ctx, label, at.x, at.y - 3, 13, color, "center", 700, 0);
      if (mine && o.aim && m.phase === "turn" && Math.abs(m.wind) >= 0.1) this.windMark(ctx, m, at, half);
      if (mine || z >= 0.8) text(ctx, b.def.name, at.x, at.y - 21, 12, mine ? CREAM : color, "center", 600, 1.5);
      if (mine && o.aim && m.phase === "turn") this.upArrow(ctx, at, color, t, o.thinking);
      if (canAim && mine) {
        // The angle, beside the target.
        const tip = muzzle(b);
        const far = worldToScreen(cam, view, tip.x + Math.cos(b.aim) * b.facing * 62, tip.y - Math.sin(b.aim) * 62);
        text(ctx, `${Math.round((b.aim * 180) / Math.PI)}°`, far.x + b.facing * 20, far.y - 12, 13, CREAM, "center", 600, 1.5);
      }
    }
  }

  /** A bird off the screen: an arrow at the edge pointing to it, with its health. */
  private offscreen(ctx: Ctx, b: Chicken, mid: { x: number; y: number }, edge: { l: number; r: number; t: number; b: number }, shapes?: boolean) {
    const cx = Math.max(edge.l, Math.min(edge.r, mid.x));
    const cy = Math.max(edge.t, Math.min(edge.b, mid.y));
    const a = Math.atan2(mid.y - cy, mid.x - cx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = "rgba(43,26,18,0.82)";
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(a);
    ctx.fillStyle = TEAM_COLORS[b.team];
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(13, -7);
    ctx.lineTo(13, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    text(ctx, `${shapes ? TEAM_SHAPES[b.team] : ""}${Math.max(0, b.hp)}`, cx, cy + 4.5, 11, TEAM_COLORS[b.team], "center", 700, 0);
  }

  /** The wind, right beside whoever is aiming: one chevron per two points of strength. */
  private windMark(ctx: Ctx, m: Match, at: { x: number; y: number }, half: number) {
    const dir = Math.sign(m.wind);
    const n = Math.max(1, Math.round(Math.abs(m.wind) * 5));
    const x0 = at.x + half + 7;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [lw, style] of [[4.5, INK], [2.2, CREAM]] as const) {
      ctx.strokeStyle = style;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const x = x0 + i * 7 + (dir < 0 ? 4 : 0);
        ctx.moveTo(x, at.y - 12);
        ctx.lineTo(x + dir * 4, at.y - 7.5);
        ctx.lineTo(x, at.y - 3);
      }
      ctx.stroke();
    }
  }

  /** An arrow bobbing over whoever is up, and dots while the CPU thinks. */
  private upArrow(ctx: Ctx, at: { x: number; y: number }, color: string, t: number, thinking: boolean) {
    const bob = Math.sin(t * 0.12) * 3;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(at.x - 8, at.y - 47 + bob);
    ctx.lineTo(at.x + 8, at.y - 47 + bob);
    ctx.lineTo(at.x, at.y - 35 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(at.x - 6, at.y - 48 + bob);
    ctx.lineTo(at.x + 6, at.y - 48 + bob);
    ctx.lineTo(at.x, at.y - 39 + bob);
    ctx.closePath();
    ctx.fill();
    if (thinking) {
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.35 + 0.65 * Math.max(0, Math.sin(t * 0.15 - i * 0.9));
        ctx.fillStyle = CREAM;
        ctx.beginPath();
        ctx.arc(at.x - 8 + i * 8, at.y - 60, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

}

/** A five-pointed star, for a dizzy bird. */
function star(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.closePath();
  ctx.fill();
}
