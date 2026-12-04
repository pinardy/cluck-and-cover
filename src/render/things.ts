import type { Bale, Crate, Decoy, Drum, Egg, Fire, ItemId, Mine, Shot, ShotKind, Spring, Windmill } from "../game";
import { BARN, BARN_DEEP, CARROT, CREAM, CREAM_DEEP, INK, LEAF, STRAW, STRAW_DEEP } from "../palette";

// Everything on the battlefield that is not a chicken or the ground: shots in the air, mines
// lying in wait, and crates. The egg and the crow are drawn as they are in Pecking Order.

type Ctx = CanvasRenderingContext2D;

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fill();
}

const GRIT = [[-0.5, -0.2, 0.34], [0.3, -0.4, 0.3], [0.1, 0.3, 0.4], [-0.3, 0.4, 0.26], [0.6, 0.1, 0.24]];

/** Draws one kind of shot at the origin, heading right. `t` animates it; `z` is its size. */
export function drawShotKind(ctx: Ctx, kind: ShotKind, z: number, t: number) {
  switch (kind) {
    case "egg":
      ctx.rotate(t * 0.3);
      oval(ctx, 0, 0, z * 1.0, z * 1.3, CREAM);
      oval(ctx, z * 0.15, z * 0.5, z * 0.62, z * 0.48, CREAM_DEEP);
      break;
    case "golden":
      ctx.rotate(t * 0.25);
      oval(ctx, 0, 0, z * 1.0, z * 1.3, STRAW);
      oval(ctx, z * 0.15, z * 0.5, z * 0.62, z * 0.48, STRAW_DEEP);
      oval(ctx, -z * 0.35, -z * 0.5, z * 0.22, z * 0.34, "#fff3c2", -0.4);
      break;
    case "crow":
    case "cheep": {
      // Sound, drawn as a stack of arcs opening forwards.
      const arcs = kind === "cheep" ? 2 : 3;
      ctx.lineCap = "round";
      for (let i = 0; i < arcs; i++) {
        const r = z * (0.6 + i * 0.5) * (1 + Math.sin(t * 0.6 + i) * 0.06);
        ctx.globalAlpha = 1 - i * 0.2;
        ctx.strokeStyle = i % 2 === 0 ? STRAW : CREAM;
        ctx.lineWidth = Math.max(2, z * 0.34);
        ctx.beginPath();
        ctx.arc(-z * 0.9 + i * z * 0.4, 0, r, -0.95, 0.95);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case "clod":
      ctx.rotate(t * 0.2);
      oval(ctx, 0, 0, z * 1.1, z * 0.95, "#7a5233");
      for (const [gx, gy, gr] of GRIT) oval(ctx, gx * z, gy * z, gr * z * 0.6, gr * z * 0.6, gr > 0.3 ? "#5a3b22" : "#96701f");
      break;
    case "shard":
      // Half an eggshell, jagged edge up.
      ctx.rotate(t * 0.35);
      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.arc(0, 0, z * 1.2, 0, Math.PI);
      for (let i = 0; i <= 4; i++) ctx.lineTo(-z * 1.2 + i * z * 0.6, i % 2 === 0 ? 0 : -z * 0.6);
      ctx.closePath();
      ctx.fill();
      break;
    case "ball":
      oval(ctx, 0, 0, z, z, "#4b5670");
      oval(ctx, z * 0.12, z * 0.2, z * 0.74, z * 0.66, "#374058");
      oval(ctx, -z * 0.34, -z * 0.36, z * 0.3, z * 0.2, "#aab3c8", -0.6);
      break;
    case "quill":
      // A feather thrown like a dart: a stiff shaft with the vane swept back.
      ctx.strokeStyle = CREAM;
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-z * 3.4, 0);
      ctx.lineTo(z * 2, 0);
      ctx.stroke();
      ctx.fillStyle = BARN;
      ctx.beginPath();
      ctx.moveTo(-z * 3.4, 0);
      ctx.quadraticCurveTo(-z * 2, -z * 1.5, 0, 0);
      ctx.quadraticCurveTo(-z * 2, z * 1.5, -z * 3.4, 0);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.moveTo(z * 2.6, 0);
      ctx.lineTo(z * 1.4, -z * 0.5);
      ctx.lineTo(z * 1.4, z * 0.5);
      ctx.closePath();
      ctx.fill();
      break;
    case "chilli":
      ctx.rotate(t * 0.28);
      ctx.fillStyle = "#dc5038";
      ctx.beginPath();
      ctx.moveTo(-z * 1.2, -z * 0.5);
      ctx.quadraticCurveTo(z * 0.4, -z * 1.1, z * 1.5, z * 0.5);
      ctx.quadraticCurveTo(z * 0.2, z * 0.6, -z * 1.2, z * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = LEAF;
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-z * 1.2, 0);
      ctx.lineTo(-z * 1.9, -z * 0.6);
      ctx.stroke();
      break;
    case "seed":
      oval(ctx, 0, 0, z * 1.2, z * 0.8, t % 6 < 3 ? "#f7c66b" : CARROT);
      break;
    case "skim":
      // A flat grey pebble, spinning.
      ctx.rotate(t * 0.4);
      oval(ctx, 0, 0, z * 1.35, z * 0.75, "#8d867e");
      oval(ctx, -z * 0.2, -z * 0.15, z * 0.9, z * 0.42, "#b2aba3");
      break;
    case "honey":
      // A little pot of honey, dripping.
      ctx.rotate(t * 0.18);
      oval(ctx, 0, z * 0.15, z * 1.05, z * 0.95, "#c98a2a");
      oval(ctx, 0, -z * 0.15, z * 0.95, z * 0.55, "#f0b840");
      ctx.fillStyle = "#8a5a22";
      ctx.fillRect(-z * 0.75, -z * 0.95, z * 1.5, z * 0.35);
      oval(ctx, z * 0.55, z * 0.95, z * 0.22, z * 0.36, "#f0b840");
      break;
    case "frost":
      // An egg rimed with ice, glinting.
      ctx.rotate(t * 0.3);
      oval(ctx, 0, 0, z * 1.0, z * 1.3, "#dff1fb");
      oval(ctx, z * 0.15, z * 0.5, z * 0.62, z * 0.48, "#a9d4ec");
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(1, z * 0.18);
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        ctx.moveTo(-z * 0.3 + Math.cos(a) * z * 0.45, -z * 0.35 + Math.sin(a) * z * 0.45);
        ctx.lineTo(-z * 0.3 - Math.cos(a) * z * 0.45, -z * 0.35 - Math.sin(a) * z * 0.45);
      }
      ctx.stroke();
      break;
    case "swap":
      // A speckled egg with a swirl round it.
      ctx.rotate(t * 0.35);
      oval(ctx, 0, 0, z * 1.0, z * 1.3, "#c7b6e6");
      oval(ctx, z * 0.15, z * 0.5, z * 0.62, z * 0.48, "#a493cc");
      for (const [gx, gy] of [[-0.4, -0.4], [0.3, -0.7], [0.4, 0.2], [-0.2, 0.6]]) oval(ctx, gx * z, gy * z, z * 0.15, z * 0.15, "#6f5c99");
      ctx.strokeStyle = CREAM;
      ctx.lineWidth = Math.max(1, z * 0.2);
      ctx.beginPath();
      ctx.arc(0, 0, z * 1.6, 0.2, 1.9);
      ctx.moveTo(-z * 1.6, 0);
      ctx.arc(0, 0, z * 1.6, Math.PI + 0.2, Math.PI + 1.9);
      ctx.stroke();
      break;
    case "pumpkin":
      // A big orange pumpkin with a stalk, tumbling slowly.
      ctx.rotate(t * 0.08);
      oval(ctx, -z * 0.45, 0, z * 0.7, z * 0.92, "#d9792a");
      oval(ctx, z * 0.45, 0, z * 0.7, z * 0.92, "#d9792a");
      oval(ctx, 0, 0, z * 0.62, z * 0.98, "#ee8f3b");
      ctx.fillStyle = "#5a7a2a";
      ctx.fillRect(-z * 0.14, -z * 1.25, z * 0.28, z * 0.45);
      break;
  }
}

/** An apple tree in the orchard: a trunk, a round crown, behind the birds. */
export function drawTree(ctx: Ctx, x: number, y: number, h: number, t: number) {
  const sway = Math.sin(t * 0.02 + x) * 1.5;
  ctx.fillStyle = "#6a4829";
  ctx.beginPath();
  ctx.moveTo(x - 5, y + 2);
  ctx.lineTo(x - 3, y - h + 20);
  ctx.lineTo(x + 3, y - h + 20);
  ctx.lineTo(x + 5, y + 2);
  ctx.fill();
  for (const [dx, dy, r, c] of [[-24, -h + 22, 26, "#3f8a50"], [22, -h + 24, 25, "#3f8a50"], [0, -h + 4, 32, "#4f9a5f"], [-8, -h + 16, 22, "#5fa865"]] as [number, number, number, string][]) {
    oval(ctx, x + dx + sway, y + dy, r, r * 0.86, c);
  }
}

/** An apple, hanging or falling. */
export function drawApple(ctx: Ctx, x: number, y: number) {
  oval(ctx, x, y, 5.5, 5, "#d23a2c");
  oval(ctx, x - 1.6, y - 1.6, 1.6, 1.2, "#f08a7a");
  ctx.strokeStyle = "#5a3421";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x, y - 4.5);
  ctx.lineTo(x + 1, y - 7.5);
  ctx.stroke();
}

/** The fox: low, quick, with a white-tipped brush of a tail. */
export function drawFox(ctx: Ctx, x: number, y: number, dir: 1 | -1, t: number, fleeing: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  const run = Math.sin(t * 0.6) * 3;
  ctx.strokeStyle = "#3f2316";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const [lx, ph] of [[-8, 0], [7, Math.PI]] as [number, number][]) {
    ctx.moveTo(lx, -6);
    ctx.lineTo(lx + Math.sin(t * 0.6 + ph) * 3, 0);
  }
  ctx.stroke();
  // Tail, body, head, ears, the white tip and chin.
  oval(ctx, -17, -11 - run * 0.3, 9, 4.5, "#d9662a", -0.35);
  oval(ctx, -23, -13 - run * 0.3, 3.5, 3, CREAM, -0.35);
  oval(ctx, 0, -9, 12, 5.5, "#e2742f");
  oval(ctx, 12, -13, 6, 5, "#e2742f");
  ctx.fillStyle = "#e2742f";
  ctx.beginPath();
  ctx.moveTo(9, -16);
  ctx.lineTo(10, -23);
  ctx.lineTo(13, -17);
  ctx.moveTo(13, -16);
  ctx.lineTo(15, -22);
  ctx.lineTo(16.5, -15);
  ctx.fill();
  oval(ctx, 17, -11, 4, 2.4, CREAM);
  oval(ctx, 20.5, -11.5, 1.3, 1.3, INK);
  oval(ctx, 13.5, -14.5, 1.1, fleeing ? 1.6 : 1.1, INK);
  ctx.restore();
}

export function drawShot(ctx: Ctx, s: Shot, tick: number) {
  if (s.delay > 0) return;
  ctx.save();
  ctx.translate(s.x, s.y);
  const pointed = s.w.kind === "quill" || s.w.kind === "crow" || s.w.kind === "cheep";
  if (pointed) ctx.rotate(s.rot);
  drawShotKind(ctx, s.w.kind, s.w.size, pointed ? tick : s.age * (s.vx >= 0 ? 1 : -1));
  ctx.restore();
  // The golf egg has no fuse to show: it never goes off.
  if (s.w.bounce && s.w.damage > 0) {
    // The fuse, counted down over its head.
    const left = Math.ceil(s.fuse / 60);
    ctx.fillStyle = INK;
    ctx.font = '700 11px "Fredoka", sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(String(left), s.x + 0.5, s.y - 12.5);
    ctx.fillStyle = s.fuse < 60 && tick % 10 < 5 ? "#ff8a6a" : CREAM;
    ctx.fillText(String(left), s.x, s.y - 13);
  }
}

export function drawMine(ctx: Ctx, k: Mine, tick: number) {
  ctx.save();
  ctx.translate(k.x, k.y);
  ctx.fillStyle = CREAM;
  ctx.beginPath();
  ctx.arc(0, -1, 7, 0, Math.PI);
  for (let i = 0; i <= 4; i++) ctx.lineTo(-7 + i * 3.5, i % 2 === 0 ? -1 : -5);
  ctx.closePath();
  ctx.fill();
  oval(ctx, 1.5, 2.5, 3.6, 1.8, CREAM_DEEP);
  // Its light: off while arming, a slow blink while it waits, frantic once tripped.
  const lit = k.trip >= 0 ? tick % 6 < 3 : k.arm === 0 && tick % 50 < 8;
  oval(ctx, 0, -5.5, 2.2, 2.2, lit ? "#ff5a3a" : BARN_DEEP);
  if (lit) {
    ctx.globalAlpha = 0.3;
    oval(ctx, 0, -5.5, 5.5, 5.5, "#ff5a3a");
  }
  ctx.restore();
}

export function drawCrate(ctx: Ctx, c: Crate) {
  ctx.save();
  ctx.translate(c.x, c.y);
  if (!c.grounded) {
    // Coming down under a handkerchief.
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (const dx of [-15, 0, 15]) {
      ctx.moveTo(dx * 0.4, -18);
      ctx.lineTo(dx, -36);
    }
    ctx.stroke();
    ctx.fillStyle = BARN;
    ctx.beginPath();
    ctx.moveTo(-17, -36);
    ctx.quadraticCurveTo(0, -56, 17, -36);
    ctx.quadraticCurveTo(8, -40, 0, -36);
    ctx.quadraticCurveTo(-8, -40, -17, -36);
    ctx.fill();
  }
  if (c.apple) {
    drawApple(ctx, 0, -5);
  } else if (c.kind === "corn") {
    // A feed sack.
    ctx.fillStyle = "#c9b48a";
    ctx.beginPath();
    ctx.roundRect(-10, -18, 20, 18, 5);
    ctx.fill();
    ctx.fillStyle = BARN;
    ctx.fillRect(-7, -12, 14, 5);
    oval(ctx, -3, -19, 2.2, 3, STRAW);
    oval(ctx, 2, -20, 2.2, 3, STRAW);
  } else if (c.kind === "ammo") {
    // An egg box.
    ctx.fillStyle = "#8d9aa6";
    ctx.beginPath();
    ctx.roundRect(-11, -11, 22, 11, 3);
    ctx.fill();
    for (const dx of [-6, 0, 6]) oval(ctx, dx, -12, 3, 4, CREAM);
    ctx.fillStyle = "#6f7c88";
    ctx.fillRect(-11, -6, 22, 2);
  } else {
    // A wooden crate with the item painted on the front.
    ctx.fillStyle = "#9a6a42";
    ctx.beginPath();
    ctx.roundRect(-11, -20, 22, 20, 3);
    ctx.fill();
    ctx.strokeStyle = "#6b4028";
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-9, -18, 18, 16);
    ctx.save();
    ctx.translate(0, -10);
    drawItemIcon(ctx, c.kind, 13);
    ctx.restore();
  }
  ctx.restore();
}

/** An item, drawn to fit a box `size` across, centred on the origin. Used on crates and buttons. */
export function drawItemIcon(ctx: Ctx, item: ItemId | "duster", size: number) {
  const z = size / 20;
  ctx.save();
  ctx.scale(z, z);
  if (item === "boost") {
    // A wing, swept up.
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.moveTo(-8, 7);
    ctx.quadraticCurveTo(-9, -6, 8, -9);
    ctx.quadraticCurveTo(3, -3, 6, -2);
    ctx.quadraticCurveTo(1, 1, 4, 3);
    ctx.quadraticCurveTo(-1, 5, -8, 7);
    ctx.fill();
    ctx.strokeStyle = STRAW;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-6, 9);
    ctx.lineTo(-2, 2);
    ctx.stroke();
  } else if (item === "nest") {
    // A nest with an egg in it.
    oval(ctx, 0, -1, 4, 5, CREAM);
    ctx.fillStyle = STRAW_DEEP;
    ctx.beginPath();
    ctx.ellipse(0, 3, 9.5, 5.5, 0, 0, Math.PI);
    ctx.lineTo(-9.5, 1);
    ctx.lineTo(9.5, 1);
    ctx.fill();
    ctx.strokeStyle = STRAW;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (const y of [2.5, 5]) {
      ctx.moveTo(-8.5, y);
      ctx.quadraticCurveTo(0, y + 2.5, 8.5, y);
    }
    ctx.stroke();
  } else if (item === "twine") {
    // A coil of twine with a hook on the end.
    ctx.strokeStyle = "#d9b77a";
    ctx.lineWidth = 2.4;
    for (const r of [7, 4.2]) {
      ctx.beginPath();
      ctx.arc(-2, 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = "#c9ced6";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(4, -3);
    ctx.lineTo(8, -8);
    ctx.arc(6, -8, 2.2, 0, Math.PI, true);
    ctx.stroke();
  } else if (item === "duster") {
    drawPlaneShape(ctx, 0.8);
  } else if (item === "shovel") {
    // A spade, handle up.
    ctx.save();
    ctx.rotate(0.5);
    ctx.fillStyle = "#8a5a32";
    ctx.fillRect(-1.2, -10, 2.4, 12);
    ctx.fillRect(-3.5, -10, 7, 2);
    ctx.fillStyle = "#c9ced6";
    ctx.beginPath();
    ctx.moveTo(-5, 1);
    ctx.lineTo(5, 1);
    ctx.lineTo(4, 8);
    ctx.quadraticCurveTo(0, 11, -4, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (item === "decoy") {
    drawScarecrow(ctx, 0, 9, CREAM, 0.48);
  } else {
    // Two planks.
    ctx.fillStyle = "#b07a4e";
    ctx.save();
    ctx.rotate(-0.35);
    ctx.fillRect(-10, -6, 20, 5);
    ctx.fillRect(-10, 1.5, 20, 5);
    ctx.fillStyle = "#6b4028";
    for (const y of [-3.5, 4]) {
      oval(ctx, -7, y, 0.9, 0.9, "#6b4028");
      oval(ctx, 7, y, 0.9, 0.9, "#6b4028");
    }
    ctx.restore();
  }
  ctx.restore();
}

/**
 * A scarecrow at (x, y), feet on the ground: a post, a crossbar of arms, a sack head under a straw hat,
 * and a sash in its squad's colour. `z` scales it from its full height (about 44).
 */
function drawScarecrow(ctx: Ctx, x: number, y: number, sash: string, z = 1, lean = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(z, z);
  ctx.rotate(lean);
  ctx.fillStyle = "#6b4028";
  ctx.fillRect(-1.6, -30, 3.2, 30);
  // Arms: a crossbar with a ragged sleeve.
  ctx.fillRect(-15, -27, 30, 3);
  ctx.fillStyle = "#8f3a2c";
  ctx.beginPath();
  ctx.moveTo(-9, -29);
  ctx.lineTo(9, -29);
  ctx.lineTo(7, -12);
  ctx.lineTo(-7, -12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = sash;
  ctx.beginPath();
  ctx.moveTo(-8, -27);
  ctx.lineTo(-5, -27);
  ctx.lineTo(7, -15);
  ctx.lineTo(4, -15);
  ctx.closePath();
  ctx.fill();
  // Straw out of the cuffs.
  ctx.strokeStyle = STRAW;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (const s of [-1, 1]) for (const dy of [-2, 0, 2]) {
    ctx.moveTo(s * 15, -25.5);
    ctx.lineTo(s * 18.5, -25.5 + dy);
  }
  ctx.stroke();
  oval(ctx, 0, -35, 5.5, 6, "#d8b77a");
  oval(ctx, -2, -36, 0.9, 0.9, INK);
  oval(ctx, 2, -36, 0.9, 0.9, INK);
  ctx.fillStyle = STRAW_DEEP;
  ctx.fillRect(-9, -41.5, 18, 2.2);
  ctx.beginPath();
  ctx.moveTo(-5, -41);
  ctx.lineTo(0, -46);
  ctx.lineTo(5, -41);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawDecoy(ctx: Ctx, d: Decoy, sash: string) {
  // It leans further the more it has taken.
  drawScarecrow(ctx, d.x, d.y + 1, sash, 1, (1 - d.hp / 40) * 0.25 * (d.x % 2 < 1 ? 1 : -1));
}

/** The hawk: broad wings beating, a hooked beak, talons out when it has something. */
export function drawHawk(ctx: Ctx, x: number, y: number, dir: 1 | -1, t: number, carrying: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  const beat = Math.sin(t * (carrying ? 0.35 : 0.22));
  for (const s of [-1, 1]) {
    ctx.fillStyle = s < 0 ? "#5b3a22" : "#6f4a2c";
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.quadraticCurveTo(-10, -14 * beat * s - 6 * s, -30, -18 * beat * s - 2);
    ctx.quadraticCurveTo(-14, -4 * s, 6, 0);
    ctx.closePath();
    ctx.fill();
  }
  oval(ctx, 0, 0, 13, 6, "#7a5030");
  oval(ctx, 2, 2, 9, 3.5, "#e8d8b8");
  ctx.fillStyle = "#5b3a22";
  ctx.beginPath();
  ctx.moveTo(-12, -2);
  ctx.lineTo(-22, -5);
  ctx.lineTo(-22, 4);
  ctx.closePath();
  ctx.fill();
  oval(ctx, 12, -3, 5, 4.5, "#7a5030");
  oval(ctx, 13.5, -4, 1.2, 1.2, INK);
  ctx.fillStyle = STRAW_DEEP;
  ctx.beginPath();
  ctx.moveTo(16, -4);
  ctx.quadraticCurveTo(21, -3, 18, 1);
  ctx.lineTo(16, -1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = STRAW_DEEP;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const lx of [-2, 3]) {
    ctx.moveTo(lx, 4);
    ctx.lineTo(lx + (carrying ? 0 : -3), carrying ? 12 : 8);
  }
  ctx.stroke();
  ctx.restore();
}

/** A drum of chicken feed: a squat metal barrel with two bands. It blinks red once a blast has caught it. */
export function drawDrum(ctx: Ctx, d: Drum, tick: number, w: number, h: number) {
  ctx.save();
  ctx.translate(d.x, d.y);
  const hot = d.fuse >= 0 && tick % 4 < 2;
  ctx.fillStyle = hot ? "#e8573d" : "#5f7f6e";
  ctx.beginPath();
  ctx.roundRect(-w, -h, w * 2, h, 3);
  ctx.fill();
  ctx.fillStyle = hot ? "#f7a47a" : "#7fa08c";
  ctx.fillRect(-w + 3, -h + 2, 3, h - 4);
  ctx.fillStyle = "#3f5a4d";
  ctx.fillRect(-w, -h + 5, w * 2, 2.5);
  ctx.fillRect(-w, -8, w * 2, 2.5);
  oval(ctx, 0, -h, w, 3, hot ? "#f7a47a" : "#89a896");
  // A corn cob stencilled on the front, so it reads as feed and not fuel.
  oval(ctx, 0, -h / 2 - 1, 2.6, 4.6, STRAW);
  ctx.restore();
}

/** A beehive: a straw skep, banded, with a dark doorway at its foot and a bee or two about. It shakes once a blast has caught it. */
export function drawHive(ctx: Ctx, d: Drum, tick: number, w: number, h: number) {
  ctx.save();
  ctx.translate(d.x + (d.fuse >= 0 ? Math.sin(tick * 2.1) * 1.5 : 0), d.y);
  ctx.fillStyle = "#c99a3e";
  ctx.beginPath();
  ctx.moveTo(-w - 2, 0);
  ctx.bezierCurveTo(-w - 2, -h * 1.2, w + 2, -h * 1.2, w + 2, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#8f6a25";
  ctx.lineWidth = 1.6;
  for (let k = 1; k <= 4; k++) {
    const y = -k * (h / 5);
    const half = (w + 2) * Math.sqrt(1 - (k / 5.4) ** 2);
    ctx.beginPath();
    ctx.moveTo(-half, y);
    ctx.lineTo(half, y);
    ctx.stroke();
  }
  oval(ctx, 0, -3, 3.6, 3, "#3f2316");
  ctx.restore();
  drawSwarm(ctx, d.x, d.y - h * 0.6, tick, 2, 14);
}

/** Bees: little striped gold dots darting about a point, with a faint haze. `n` of them, within about `r`. */
export function drawSwarm(ctx: Ctx, x: number, y: number, tick: number, n = 12, r = 13) {
  if (n > 4) oval(ctx, x, y, r * 1.3, r, "rgba(242,193,78,0.16)");
  for (let i = 0; i < n; i++) {
    const a = tick * (0.21 + (i % 4) * 0.05) + i * 2.4;
    const bx = x + Math.cos(a) * r * (0.4 + ((i * 37) % 10) / 16);
    const by = y + Math.sin(a * 1.3) * r * 0.7;
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillRect(bx - 1, by - 2.6, 2, 1.4);
    ctx.fillStyle = "#f2c14e";
    ctx.fillRect(bx - 2, by - 1.4, 4, 2.8);
    ctx.fillStyle = "#3f2316";
    ctx.fillRect(bx - 0.4, by - 1.4, 1, 2.8);
  }
}

/** A patch of fire: three flames that flicker, over a glow. */
export function drawFire(ctx: Ctx, f: Fire, tick: number) {
  ctx.save();
  ctx.translate(f.x, f.y);
  const g = ctx.createRadialGradient(0, -4, 1, 0, -4, 22);
  g.addColorStop(0, "rgba(255,170,60,0.45)");
  g.addColorStop(1, "rgba(255,120,40,0)");
  ctx.fillStyle = g;
  ctx.fillRect(-24, -28, 48, 30);
  for (const [dx, s, ph] of [[-8, 0.8, 0], [0, 1.1, 2], [8, 0.75, 4]] as const) {
    const flick = 1 + Math.sin(tick * 0.35 + ph) * 0.15;
    const h = 13 * s * flick;
    for (const [color, k] of [["#dc5038", 1], ["#f2a03d", 0.7], ["#fbe9a6", 0.4]] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(dx - 5 * s * k, 0);
      ctx.quadraticCurveTo(dx - 5 * s * k, -h * k * 0.6, dx + Math.sin(tick * 0.2 + ph) * 2, -h * k);
      ctx.quadraticCurveTo(dx + 5 * s * k, -h * k * 0.6, dx + 5 * s * k, 0);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

/** A nest around a bird's feet: the front rim, drawn after the bird. */
export function drawNest(ctx: Ctx, x: number, y: number, r: number, tick: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.25 + 0.1 * Math.sin(tick * 0.1);
  ctx.strokeStyle = STRAW;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -r * 1.2, r * 1.9, r * 2, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = STRAW_DEEP;
  ctx.beginPath();
  ctx.ellipse(0, -2, r * 1.5, r * 0.55, 0, 0, Math.PI);
  ctx.lineTo(-r * 1.5, -4);
  ctx.lineTo(r * 1.5, -4);
  ctx.fill();
  ctx.strokeStyle = STRAW;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const yy of [-3, 0]) {
    ctx.moveTo(-r * 1.4, yy);
    ctx.quadraticCurveTo(0, yy + 4, r * 1.4, yy);
  }
  ctx.stroke();
  ctx.restore();
}

/** A round bale of straw, rolled on its side: a disc with a spiral of twine, turning as it rolls. */
export function drawBale(ctx: Ctx, b: Bale) {
  ctx.save();
  ctx.translate(b.x, b.y - b.r);
  ctx.rotate(b.spin);
  oval(ctx, 0, 0, b.r, b.r, STRAW_DEEP);
  oval(ctx, 0, 0, b.r - 2.5, b.r - 2.5, STRAW);
  ctx.strokeStyle = "#b98a3a";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let a = 0; a < Math.PI * 6; a += 0.3) {
    const r = 2 + (a / (Math.PI * 6)) * (b.r - 5);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.stroke();
  // Twine round the outside, so the turning shows.
  ctx.strokeStyle = BARN_DEEP;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-b.r + 1, 0);
  ctx.lineTo(b.r - 1, 0);
  ctx.stroke();
  ctx.restore();
}

/**
 * An egg on the ground. A nest egg sits in a little nest with its squad's colour on a ribbon and
 * a bar for what it has left; a laid egg wobbles as it gets near to hatching.
 */
export function drawEgg(ctx: Ctx, e: Egg, color: string, tick: number, hatchAt: number) {
  ctx.save();
  ctx.translate(e.x, e.y);
  const nest = e.kind === "nest";
  if (nest) {
    oval(ctx, 0, -2, 15, 5, STRAW_DEEP);
    ctx.strokeStyle = "#a57a35";
    ctx.lineWidth = 1.2;
    for (let i = -12; i <= 12; i += 4) {
      ctx.beginPath();
      ctx.moveTo(i - 2, -5);
      ctx.lineTo(i + 3, 1);
      ctx.stroke();
    }
  }
  const near = !nest && e.turns >= hatchAt - 1;
  const wobble = near ? Math.sin(tick * 0.3) * 0.18 : 0;
  ctx.rotate(wobble);
  const s = nest ? 1.25 : 0.9;
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.ellipse(0, -11 * s, 8.5 * s, 11 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = nest ? "#fff7e6" : CREAM;
  ctx.beginPath();
  ctx.ellipse(0, -11 * s, 7 * s, 9.6 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  oval(ctx, -2.4 * s, -15 * s, 2 * s, 3 * s, "rgba(255,255,255,0.8)", -0.4);
  if (nest) {
    // The squad's ribbon round the middle.
    ctx.fillStyle = color;
    ctx.fillRect(-7 * s, -11 * s, 14 * s, 3);
  } else {
    oval(ctx, 2.5, -8, 1.3, 1.6, "#d8c49a");
    oval(ctx, -2, -13, 1.1, 1.3, "#d8c49a");
  }
  // Cracks, more of them the more it has taken.
  const hurt = 1 - e.hp / e.maxHp;
  if (hurt > 0.05) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-6 * s, -12 * s);
    ctx.lineTo(-2 * s, -9 * s);
    ctx.lineTo(1 * s, -13 * s);
    if (hurt > 0.45) {
      ctx.lineTo(4 * s, -9 * s);
      ctx.lineTo(6 * s, -12 * s);
    }
    ctx.stroke();
  }
  ctx.rotate(-wobble);
  if (nest) {
    // What it has left.
    ctx.fillStyle = INK;
    ctx.fillRect(-13, -37, 26, 5);
    ctx.fillStyle = color;
    ctx.fillRect(-12, -36, 24 * (e.hp / e.maxHp), 3);
  }
  ctx.restore();
}

/** A little biplane, nose to the right, centred on the origin. */
function drawPlaneShape(ctx: Ctx, z: number) {
  ctx.save();
  ctx.scale(z, z);
  ctx.fillStyle = "#c94b38";
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e9d7a8";
  ctx.fillRect(-3, -8, 5, 16);
  ctx.fillStyle = "#c94b38";
  ctx.beginPath();
  ctx.moveTo(-9, -1);
  ctx.lineTo(-13, -6);
  ctx.lineTo(-10, 1);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.fillRect(11, -4, 1.6, 8);
  ctx.restore();
}

/** The crop duster in the sky, with a trail of dust behind it. */
export function drawPlane(ctx: Ctx, x: number, y: number, dir: number, tick: number) {
  ctx.save();
  ctx.translate(x, y + Math.sin(tick * 0.08) * 3);
  ctx.scale(dir, 1);
  ctx.globalAlpha = 0.35;
  for (let i = 1; i < 6; i++) oval(ctx, -14 - i * 12, 3 + Math.sin(tick * 0.3 + i) * 2, 4 + i, 3 + i * 0.6, CREAM);
  ctx.globalAlpha = 1;
  drawPlaneShape(ctx, 2.2);
  ctx.restore();
}

/** A windmill: a timber tower and four sails turning with the wind. */
export function drawWindmill(ctx: Ctx, w: Windmill) {
  ctx.save();
  ctx.translate(w.x, w.y);
  ctx.fillStyle = "#8a6440";
  ctx.beginPath();
  ctx.moveTo(-14, 2);
  ctx.lineTo(-6, -w.h);
  ctx.lineTo(6, -w.h);
  ctx.lineTo(14, 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#5d4231";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let y = -16; y > -w.h; y -= 18) {
    ctx.moveTo(-13 + (-y / w.h) * 6, y);
    ctx.lineTo(13 - (-y / w.h) * 6, y);
  }
  ctx.stroke();
  ctx.translate(0, -w.h);
  ctx.rotate(w.angle);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = "#5d4231";
    ctx.fillRect(-1.2, 0, 2.4, w.r);
    ctx.fillStyle = "rgba(255,246,227,0.85)";
    ctx.fillRect(1.2, w.r * 0.22, 9, w.r * 0.76);
    ctx.strokeStyle = "#5d4231";
    ctx.lineWidth = 0.8;
    ctx.strokeRect(1.2, w.r * 0.22, 9, w.r * 0.76);
  }
  oval(ctx, 0, 0, 4.5, 4.5, INK);
  ctx.restore();
}

/** A springboard: a red board on a coil. Squashed for a moment after it throws. */
export function drawSpring(ctx: Ctx, s: Spring) {
  ctx.save();
  ctx.translate(s.x, s.y);
  const squash = s.cool > 30 ? 0.4 : 1;
  ctx.strokeStyle = "#9aa3ad";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) ctx.lineTo(i % 2 ? 5 : -5, -i * 1.4 * squash);
  ctx.stroke();
  ctx.fillStyle = "#dc5038";
  ctx.beginPath();
  ctx.roundRect(-14, -12 * squash - 4, 28, 5, 2);
  ctx.fill();
  ctx.fillStyle = "#5a5f66";
  ctx.fillRect(-9, -1, 18, 2);
  ctx.restore();
}

/** A flag on a pole: the hilltop's, or the golf hole's. */
export function drawFlag(ctx: Ctx, x: number, y: number, color: string, tick: number, h = 60) {
  ctx.fillStyle = INK;
  ctx.fillRect(x - 1.5, y - h, 3, h + 2);
  const wave = Math.sin(tick * 0.12) * 3;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + 1.5, y - h);
  ctx.quadraticCurveTo(x + 15, y - h + 4 + wave, x + 28, y - h + 10);
  ctx.quadraticCurveTo(x + 15, y - h + 15 + wave, x + 1.5, y - h + 20);
  ctx.closePath();
  ctx.fill();
}
