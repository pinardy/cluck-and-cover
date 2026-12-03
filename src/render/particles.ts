import { CREAM, CREAM_DEEP, STRAW } from "../palette";
import { text } from "./text";

// Sparks, feathers, smoke, clods and splashes. The engine only says that something happened and
// where; what it looks like afterwards is decided here. Nothing in this file affects the battle,
// so it is free to use Math.random. The spark, feather, star and splat are Pecking Order's.

type Ctx = CanvasRenderingContext2D;
type Kind = "spark" | "ring" | "feather" | "dust" | "smoke" | "splat" | "star" | "word" | "clod" | "drop" | "shell" | "flash";

interface Particle {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  t: number;
  life: number;
  size: number;
  color: string;
  /** Pull downwards per tick. */
  g: number;
  /** For a "word": what it says. */
  text?: string;
}

const MAX = 420;
const rnd = Math.random;
const spread = (n: number) => (rnd() - 0.5) * 2 * n;

/** A filled star with `points` points. */
function burst(ctx: Ctx, points: number, outer: number, inner: number) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

function drawParticle(ctx: Ctx, p: Particle) {
  const u = p.t / p.life;
  ctx.save();
  ctx.translate(p.x, p.y);
  switch (p.kind) {
    case "word":
      ctx.globalAlpha = Math.min(1, p.t / 4, (p.life - p.t) / 14);
      text(ctx, p.text ?? "", 0, 0, p.size, p.color, "center", 700, 2);
      break;
    case "flash":
      ctx.globalAlpha = (1 - u) * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (0.7 + u * 0.4), 0, Math.PI * 2);
      ctx.fill();
      break;
    case "spark":
      ctx.rotate(p.rot);
      ctx.globalAlpha = 1 - u * u;
      ctx.fillStyle = STRAW;
      burst(ctx, 8, p.size * (0.5 + u * 0.9), p.size * (0.22 + u * 0.3));
      ctx.fillStyle = CREAM;
      burst(ctx, 8, p.size * (0.3 + u * 0.5), p.size * (0.12 + u * 0.16));
      break;
    case "ring":
      ctx.globalAlpha = 1 - u;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3.5 * (1 - u) + 1;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (0.35 + u * 0.75), 0, Math.PI * 2);
      ctx.stroke();
      break;
    case "feather":
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.min(1, (p.life - p.t) / 12);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(-p.size, 0);
      ctx.quadraticCurveTo(0, -p.size * 0.55, p.size, 0);
      ctx.quadraticCurveTo(0, p.size * 0.55, -p.size, 0);
      ctx.fill();
      break;
    case "star":
      ctx.rotate(p.rot);
      ctx.globalAlpha = 1 - u;
      ctx.fillStyle = p.color;
      burst(ctx, 4, p.size, p.size * 0.4);
      break;
    case "dust":
    case "smoke":
      ctx.globalAlpha = (p.kind === "smoke" ? 0.55 : 0.5) * (1 - u);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (0.6 + u), 0, Math.PI * 2);
      ctx.fill();
      break;
    case "clod":
    case "shell":
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.min(1, (p.life - p.t) / 8);
      ctx.fillStyle = p.color;
      if (p.kind === "clod") {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(-p.size, p.size * 0.5);
        ctx.lineTo(-p.size * 0.3, -p.size * 0.6);
        ctx.lineTo(p.size * 0.2, 0);
        ctx.lineTo(p.size, -p.size * 0.4);
        ctx.lineTo(p.size * 0.7, p.size * 0.6);
        ctx.closePath();
        ctx.fill();
      }
      break;
    case "drop":
      ctx.globalAlpha = Math.min(1, (p.life - p.t) / 8);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 0.7, p.size, Math.atan2(p.vx, -p.vy), 0, Math.PI * 2);
      ctx.fill();
      break;
    case "splat": {
      ctx.globalAlpha = Math.min(1, (p.life - p.t) / 14);
      const grow = Math.min(1, p.t / 4);
      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 1.5 * grow, p.size * 1.1 * grow, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = STRAW;
      ctx.beginPath();
      ctx.ellipse(p.size * 0.2, 0, p.size * 0.6 * grow, p.size * 0.5 * grow, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

export class Particles {
  private list: Particle[] = [];

  private add(kind: Kind, x: number, y: number, o: Partial<Particle>) {
    if (this.list.length > MAX) this.list.shift();
    this.list.push({ kind, x, y, vx: 0, vy: 0, rot: 0, vr: 0, t: 0, life: 12, size: 12, color: CREAM, g: 0, ...o });
  }

  /** Something went off: a flash, a ring, sparks, smoke, and bits of whatever the ground is made of. */
  boom(x: number, y: number, r: number, soil: string, egg = true) {
    this.add("flash", x, y, { size: r, life: 7, color: "#fff6e3" });
    this.add("ring", x, y, { size: r * 1.25, life: 16, color: CREAM });
    this.add("spark", x, y, { size: r * 0.55, life: 13, rot: rnd() * 6 });
    const bits = Math.round(6 + r / 4);
    for (let i = 0; i < bits; i++) {
      const a = -Math.PI * rnd();
      const v = 1.5 + rnd() * (2.5 + r / 14);
      this.add("clod", x + spread(r * 0.4), y + spread(r * 0.3), { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, g: 0.14, life: 40 + rnd() * 30, size: 1.6 + rnd() * 2.6, color: soil, vr: spread(0.3) });
    }
    for (let i = 0; i < Math.round(3 + r / 9); i++) {
      this.add("smoke", x + spread(r * 0.5), y + spread(r * 0.4), { vx: spread(0.5), vy: -0.3 - rnd() * 0.6, life: 34 + rnd() * 26, size: r * (0.22 + rnd() * 0.2), color: i % 2 ? "#5a4a40" : "#8d857c" });
    }
    if (egg) {
      this.add("splat", x, y, { size: Math.min(11, r * 0.24), life: 46 });
      for (let i = 0; i < 5; i++) this.add("shell", x, y, { vx: spread(3), vy: -1 - rnd() * 3, g: 0.16, life: 36 + rnd() * 20, size: 2.5 + rnd() * 2, color: i % 2 ? CREAM : CREAM_DEEP, vr: spread(0.4) });
    }
  }

  /** A puff of dirt landing rather than a bang. */
  thump(x: number, y: number, r: number, soil: string) {
    this.add("ring", x, y, { size: r, life: 14, color: soil });
    for (let i = 0; i < 12; i++) this.add("dust", x + spread(r * 0.8), y + spread(r * 0.5), { vx: spread(0.9), vy: -rnd() * 0.8, life: 26 + rnd() * 18, size: 5 + rnd() * 7, color: soil });
    for (let i = 0; i < 8; i++) this.add("clod", x + spread(r * 0.6), y - r * 0.4, { vx: spread(2.4), vy: -1 - rnd() * 2.4, g: 0.14, life: 40, size: 1.6 + rnd() * 2.4, color: soil });
  }

  feathers(x: number, y: number, color: string, count: number, force = 2.4) {
    for (let i = 0; i < count; i++) {
      this.add("feather", x + spread(6), y + spread(8), { vx: spread(force), vy: -rnd() * force - 0.4, g: 0.035, life: 60 + rnd() * 50, size: 3.5 + rnd() * 3, color, rot: rnd() * 6, vr: spread(0.2) });
    }
  }

  stars(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      this.add("star", x, y, { vx: Math.cos(a) * (1 + rnd() * 2), vy: Math.sin(a) * (1 + rnd() * 2), life: 20 + rnd() * 14, size: 3 + rnd() * 3, color, rot: rnd() * 6, vr: spread(0.3) });
    }
  }

  splash(x: number, y: number, color: string, foam: string) {
    this.add("ring", x, y, { size: 26, life: 18, color: foam });
    for (let i = 0; i < 16; i++) this.add("drop", x + spread(8), y, { vx: spread(2.2), vy: -2 - rnd() * 3.6, g: 0.2, life: 34 + rnd() * 16, size: 2 + rnd() * 2.4, color: i % 3 ? color : foam });
  }

  dust(x: number, y: number, color: string = CREAM_DEEP, count = 4) {
    for (let i = 0; i < count; i++) this.add("dust", x + spread(8), y - rnd() * 3, { vx: spread(0.7), vy: -rnd() * 0.4, life: 18 + rnd() * 12, size: 3 + rnd() * 4, color });
  }

  spark(x: number, y: number, size = 8) {
    this.add("spark", x, y, { size, life: 9, rot: rnd() * 6 });
  }

  /** A puff where a shot leaves the beak. */
  puff(x: number, y: number) {
    for (let i = 0; i < 4; i++) this.add("smoke", x, y, { vx: spread(0.8), vy: spread(0.8), life: 14 + rnd() * 8, size: 3 + rnd() * 3, color: CREAM });
  }

  word(x: number, y: number, s: string, color: string, size = 15) {
    this.add("word", x, y, { vy: -0.55, life: 80, size, color, text: s });
  }

  /** Call once a tick. `wind` leans the smoke and feathers. */
  step(wind: number) {
    const list = this.list;
    let keep = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (++p.t >= p.life) continue;
      p.vy += p.g;
      if (p.kind === "feather") {
        // Feathers rock from side to side as they come down.
        p.vx = p.vx * 0.94 + Math.sin(p.t * 0.16 + p.size) * 0.05 + wind * 0.03;
        p.vy = Math.min(p.vy, 0.7);
      } else if (p.kind === "smoke" || p.kind === "dust") {
        p.vx = p.vx * 0.95 + wind * 0.02;
        p.vy *= 0.96;
      } else if (p.kind === "word") p.vy *= 0.97;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      list[keep++] = p;
    }
    list.length = keep;
  }

  draw(ctx: Ctx) {
    for (const p of this.list) drawParticle(ctx, p);
  }
}
