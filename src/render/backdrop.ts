import { BARN, BARN_DEEP, CARROT, CREAM, CREAM_DEEP, INK, LEAF, STRAW, STRAW_DEEP } from "../palette";

// What stands behind each battlefield. The barnyard, the cornfield, the henhouse and the coop
// roof are Pecking Order's arenas, painted by the same code; the other four are new, drawn the
// same way: flat shapes, no outlines. Each is painted once into two layers that slide past at
// different speeds as the camera moves.

/** The painters work in Pecking Order's stage units, 360 tall. A stage unit is this many world units unless the backdrop says otherwise. */
const VIEW_H = 360;
const SCALE = 1.5;

type Ctx = CanvasRenderingContext2D;

interface Backdrop {
  /** Colour of everything above the painted sky, and below the painted ground. */
  top: string;
  ground: string;
  /** World y of the top of the layers. */
  y0: number;
  /** World units per stage unit, where the usual size does not suit: the indoor maps need a wall that reaches the floor. */
  scale?: number;
  /** Fills the layer; drawn first. */
  sky(ctx: Ctx, w: number): void;
  far(ctx: Ctx, w: number): void;
  mid(ctx: Ctx, w: number): void;
  /** Drifting clouds: start (0 to 1 across the map), stage height, size, colour. */
  clouds?: [number, number, number, string][];
  /** Hanging lanterns, as fractions of the map's width, and the world y they hang from. */
  lanterns?: { at: number[]; y: number };
  /** The drink: its deep colour, its surface colour, and the line of foam on top. */
  water: [string, string, string];
  /** Drawn as a bank of mist rather than as water. */
  mist?: boolean;
  snow?: boolean;
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}

function blob(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function vGradient(ctx: Ctx, y0: number, y1: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

/** Cheap repeatable noise so scattered details stay put between repaints. */
function scatter(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function hills(ctx: Ctx, w: number, y: number, amp: number, period: number, phase: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, y - Math.sin(x / period + phase) * amp - Math.sin(x / (period * 0.37) + phase * 2) * amp * 0.3);
  ctx.lineTo(w + 8, VIEW_H);
  ctx.closePath();
  ctx.fill();
}

function cloud(ctx: Ctx, x: number, y: number, s: number, fill: string) {
  blob(ctx, x, y, 26 * s, 10 * s, fill);
  blob(ctx, x - 14 * s, y - 6 * s, 14 * s, 9 * s, fill);
  blob(ctx, x + 8 * s, y - 9 * s, 16 * s, 11 * s, fill);
}

function fence(ctx: Ctx, w: number, y: number, post: string, rail: string) {
  rect(ctx, 0, y + 8, w, 5, rail);
  rect(ctx, 0, y + 22, w, 5, rail);
  for (let x = 6; x < w; x += 34) {
    ctx.fillStyle = post;
    ctx.beginPath();
    ctx.moveTo(x, y + 40);
    ctx.lineTo(x, y + 4);
    ctx.lineTo(x + 4, y);
    ctx.lineTo(x + 8, y + 4);
    ctx.lineTo(x + 8, y + 40);
    ctx.closePath();
    ctx.fill();
  }
}

function pine(ctx: Ctx, x: number, y: number, s: number, fill: string, cap: string) {
  rect(ctx, x - 1.5 * s, y - 6 * s, 3 * s, 6 * s, "#5a3421");
  for (let i = 0; i < 3; i++) {
    const top = y - (30 - i * 8) * s;
    const half = (7 + i * 4) * s;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + half, top + 14 * s);
    ctx.lineTo(x - half, top + 14 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = cap;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + half * 0.45, top + 6 * s);
    ctx.lineTo(x - half * 0.45, top + 6 * s);
    ctx.closePath();
    ctx.fill();
  }
}

function windmill(ctx: Ctx, x: number, y: number, s: number, turn: number) {
  ctx.fillStyle = CREAM_DEEP;
  ctx.beginPath();
  ctx.moveTo(x - 7 * s, y);
  ctx.lineTo(x - 4 * s, y - 44 * s);
  ctx.lineTo(x + 4 * s, y - 44 * s);
  ctx.lineTo(x + 7 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = BARN_DEEP;
  ctx.beginPath();
  ctx.moveTo(x - 6 * s, y - 44 * s);
  ctx.lineTo(x, y - 54 * s);
  ctx.lineTo(x + 6 * s, y - 44 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 3 * s;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = turn + (i * Math.PI) / 2;
    ctx.moveTo(x, y - 46 * s);
    ctx.lineTo(x + Math.cos(a) * 26 * s, y - 46 * s + Math.sin(a) * 26 * s);
  }
  ctx.stroke();
}

const barnyard: Backdrop = {
  top: "#6fb3c9",
  ground: "#3f7f5a",
  y0: 262,
  water: ["#2d6f8c", "#4d9ab5", "#d7eef2"],
  clouds: [[0.1, 60, 1.2, CREAM], [0.45, 96, 0.8, "#eef5e6"], [0.8, 124, 1, CREAM]],
  sky(ctx, w) {
    rect(ctx, 0, 0, w, VIEW_H, "#000");
    ctx.fillStyle = vGradient(ctx, 0, 230, [[0, "#6fb3c9"], [1, "#bfe0d2"]]);
    ctx.fillRect(0, 0, w, VIEW_H);
    blob(ctx, w * 0.78, 58, 40, 40, "#f7dc8a");
    blob(ctx, w * 0.78, 58, 27, 27, CREAM);
  },
  far(ctx, w) {
    hills(ctx, w, 176, 16, 90, 0.4, "#6ea86f");
    hills(ctx, w, 196, 12, 60, 2.1, "#4f8f61");
    // A windmill on the ridge.
    const x = w * 0.3;
    rect(ctx, x - 3, 136, 6, 46, CREAM_DEEP);
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = 0.4 + (i * Math.PI) / 2;
      ctx.moveTo(x, 138);
      ctx.lineTo(x + Math.cos(a) * 20, 138 + Math.sin(a) * 20);
    }
    ctx.stroke();
    for (const tx of [0.08, 0.62, 0.7, 0.93]) {
      blob(ctx, w * tx, 178, 16, 20, "#2f7a55");
      rect(ctx, w * tx - 2, 186, 4, 16, "#5a3421");
    }
  },
  mid(ctx, w) {
    hills(ctx, w, 232, 5, 120, 1, "#3f7f5a");
    // The barn.
    const bx = w * 0.5 - 110;
    rect(ctx, bx, 120, 220, 150, BARN);
    ctx.fillStyle = BARN_DEEP;
    ctx.beginPath();
    ctx.moveTo(bx - 14, 124);
    ctx.lineTo(bx + 40, 70);
    ctx.lineTo(bx + 180, 70);
    ctx.lineTo(bx + 234, 124);
    ctx.closePath();
    ctx.fill();
    rect(ctx, bx, 120, 220, 6, CREAM);
    // Hayloft window and the big door.
    rect(ctx, bx + 94, 86, 32, 26, "#3f2316");
    rect(ctx, bx + 92, 84, 36, 3, CREAM);
    rect(ctx, bx + 70, 170, 80, 100, "#8f2c22");
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 4;
    ctx.strokeRect(bx + 70, 170, 80, 100);
    ctx.beginPath();
    ctx.moveTo(bx + 70, 170);
    ctx.lineTo(bx + 150, 270);
    ctx.moveTo(bx + 150, 170);
    ctx.lineTo(bx + 70, 270);
    ctx.stroke();
    // Silo.
    const sx = bx + 262;
    rect(ctx, sx, 110, 46, 160, "#9aa3a0");
    blob(ctx, sx + 23, 110, 23, 16, "#7c8684");
    for (let y = 136; y < 262; y += 26) rect(ctx, sx, y, 46, 3, "#7c8684");
    // (Pecking Order stacks hay bales here. In this game a bale is cover, so only real ones are drawn.)
    fence(ctx, w, 232, "#6b4028", "#7d4d30");
  },
};

const cornfield: Backdrop = {
  top: "#4a2f5a",
  ground: "#2c2030",
  y0: 312,
  water: ["#3b2a45", "#6a4560", "#f0914b"],
  clouds: [[0.05, 70, 1.3, "#7a4160"], [0.6, 110, 1, "#c7634f"]],
  sky(ctx, w) {
    ctx.fillStyle = vGradient(ctx, 0, 240, [[0, "#4a2f5a"], [0.45, "#b8514a"], [0.8, "#f0914b"], [1, "#f7c66b"]]);
    ctx.fillRect(0, 0, w, VIEW_H);
    blob(ctx, w * 0.5, 214, 64, 64, "#f9d27a");
    blob(ctx, w * 0.5, 214, 46, 46, "#fff0c2");
  },
  far(ctx, w) {
    hills(ctx, w, 206, 10, 110, 0.9, "#5b2f45");
    // Farmhouse and power line in silhouette.
    const x = w * 0.72;
    ctx.fillStyle = "#3d2136";
    ctx.fillRect(x, 176, 50, 34);
    ctx.beginPath();
    ctx.moveTo(x - 6, 178);
    ctx.lineTo(x + 25, 156);
    ctx.lineTo(x + 56, 178);
    ctx.closePath();
    ctx.fill();
    rect(ctx, x + 36, 158, 7, 16, "#3d2136");
    rect(ctx, x + 10, 188, 9, 9, "#f7c66b");
    ctx.strokeStyle = "#3d2136";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let px = 20; px < w; px += 120) {
      ctx.moveTo(px, 214);
      ctx.lineTo(px, 150);
      ctx.moveTo(px - 10, 158);
      ctx.lineTo(px + 10, 158);
      ctx.moveTo(px, 158);
      ctx.quadraticCurveTo(px + 60, 176, px + 120, 158);
    }
    ctx.stroke();
    hills(ctx, w, 222, 6, 70, 2.6, "#3d2136");
  },
  mid(ctx, w) {
    const r = scatter(23);
    // Two ranks of corn, the back one paler.
    for (const [yBase, tall, stalk, leaf] of [[262, 96, "#3b5a34", "#4c7040"], [272, 118, "#2c4729", "#39592f"]] as const) {
      for (let x = -6; x < w + 10; x += 15) {
        const h = tall * (0.82 + r() * 0.3);
        const lean = (r() - 0.5) * 8;
        ctx.strokeStyle = stalk;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(x, yBase);
        ctx.quadraticCurveTo(x + lean * 0.4, yBase - h * 0.5, x + lean, yBase - h);
        ctx.stroke();
        ctx.fillStyle = leaf;
        for (let k = 0; k < 4; k++) {
          const ly = yBase - h * (0.25 + k * 0.2);
          const side = k % 2 === 0 ? 1 : -1;
          ctx.beginPath();
          ctx.moveTo(x, ly);
          ctx.quadraticCurveTo(x + side * 12, ly - 12, x + side * 20, ly + 2);
          ctx.quadraticCurveTo(x + side * 10, ly - 4, x, ly + 3);
          ctx.fill();
        }
        if (r() < 0.45) blob(ctx, x + 4, yBase - h * 0.55, 3, 7, STRAW_DEEP);
      }
    }
    // Scarecrow.
    const sx = w * 0.3;
    rect(ctx, sx - 2, 150, 5, 122, "#5a3421");
    rect(ctx, sx - 34, 176, 70, 5, "#5a3421");
    ctx.fillStyle = "#8f3a2c";
    ctx.beginPath();
    ctx.moveTo(sx - 30, 172);
    ctx.lineTo(sx + 30, 172);
    ctx.lineTo(sx + 16, 226);
    ctx.lineTo(sx - 16, 226);
    ctx.closePath();
    ctx.fill();
    blob(ctx, sx, 160, 12, 12, "#d8b77a");
    ctx.fillStyle = "#3f2316";
    ctx.beginPath();
    ctx.moveTo(sx - 20, 152);
    ctx.lineTo(sx + 20, 152);
    ctx.lineTo(sx + 9, 150);
    ctx.lineTo(sx + 6, 134);
    ctx.lineTo(sx - 6, 134);
    ctx.lineTo(sx - 9, 150);
    ctx.closePath();
    ctx.fill();
    // Tractor.
    const tx = w * 0.74;
    rect(ctx, tx, 214, 66, 30, "#8f2c22");
    rect(ctx, tx + 34, 190, 30, 28, BARN_DEEP);
    rect(ctx, tx + 40, 196, 18, 14, "#f7c66b");
    rect(ctx, tx + 8, 198, 5, 18, "#3f2316");
    blob(ctx, tx + 50, 250, 22, 22, INK);
    blob(ctx, tx + 50, 250, 9, 9, STRAW_DEEP);
    blob(ctx, tx + 10, 258, 13, 13, INK);
    blob(ctx, tx + 10, 258, 5, 5, STRAW_DEEP);
  },
};

const henhouse: Backdrop = {
  top: "#3a2014",
  ground: "#2a160d",
  y0: 64,
  scale: 2,
  water: ["#3d3320", "#6a5a30", "#a89650"],
  lanterns: { at: [0.14, 0.38, 0.62, 0.86], y: 64 },
  sky(ctx, w) {
    rect(ctx, 0, 0, w, VIEW_H, "#3a2014");
  },
  far(ctx, w) {
    // Plank wall with two windows onto the night.
    rect(ctx, 0, 0, w, VIEW_H, "#4d2c1b");
    ctx.fillStyle = "#42251a";
    for (let x = 0; x < w; x += 44) ctx.fillRect(x, 0, 3, VIEW_H);
    const r = scatter(5);
    for (let i = 0; i < 20; i++) blob(ctx, r() * w, r() * 240, 3, 5, "#3f2316");
    for (const wx of [w * 0.22, w * 0.76]) {
      rect(ctx, wx - 44, 60, 88, 78, "#6b4028");
      rect(ctx, wx - 38, 66, 76, 66, "#1f3350");
      blob(ctx, wx + 14, 90, 13, 13, CREAM);
      blob(ctx, wx + 20, 86, 11, 11, "#1f3350");
      for (let i = 0; i < 7; i++) blob(ctx, wx - 34 + r() * 68, 70 + r() * 56, 1.2, 1.2, CREAM_DEEP);
      rect(ctx, wx - 2, 66, 4, 66, "#6b4028");
      rect(ctx, wx - 38, 97, 76, 4, "#6b4028");
    }
    // Rafters.
    rect(ctx, 0, 30, w, 10, "#3a2014");
    ctx.strokeStyle = "#3a2014";
    ctx.lineWidth = 8;
    ctx.beginPath();
    for (let x = -40; x < w; x += 150) {
      ctx.moveTo(x, 34);
      ctx.lineTo(x + 75, 0);
      ctx.moveTo(x + 150, 34);
      ctx.lineTo(x + 75, 0);
    }
    ctx.stroke();
  },
  mid() {
    // The shelves here are real ones, in the ground layer.
  },
};

const rooftop: Backdrop = {
  top: "#3d3a66",
  ground: "#f8d27a",
  y0: 430,
  water: ["#e9b98a", "#f6dcb0", "#fff3d8"],
  mist: true,
  clouds: [[0.2, 64, 1.1, "#d98a8a"], [0.7, 100, 0.9, "#e9a27a"]],
  sky(ctx, w) {
    ctx.fillStyle = vGradient(ctx, 0, 240, [[0, "#3d3a66"], [0.5, "#a8576b"], [0.85, "#f0a060"], [1, "#f8d27a"]]);
    ctx.fillRect(0, 0, w, VIEW_H);
    blob(ctx, w * 0.26, 216, 58, 58, "#fbd58a");
    blob(ctx, w * 0.26, 216, 42, 42, "#fff0c2");
  },
  far(ctx, w) {
    hills(ctx, w, 204, 12, 100, 0.2, "#5a3d62");
    // A water tower and a far barn against the sunrise.
    const x = w * 0.68;
    ctx.fillStyle = "#43304f";
    ctx.fillRect(x, 150, 34, 26);
    ctx.beginPath();
    ctx.moveTo(x - 3, 152);
    ctx.lineTo(x + 17, 138);
    ctx.lineTo(x + 37, 152);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x + 4, 176, 3, 34);
    ctx.fillRect(x + 27, 176, 3, 34);
    ctx.fillRect(x - 150, 186, 60, 26);
    ctx.beginPath();
    ctx.moveTo(x - 156, 188);
    ctx.lineTo(x - 120, 166);
    ctx.lineTo(x - 84, 188);
    ctx.closePath();
    ctx.fill();
    hills(ctx, w, 222, 6, 64, 1.7, "#43304f");
    for (const tx of [0.1, 0.4, 0.86]) blob(ctx, w * tx, 214, 20, 24, "#3a2c48");
  },
  mid(ctx, w) {
    // The next roof over and its chimney.
    ctx.fillStyle = BARN_DEEP;
    ctx.beginPath();
    ctx.moveTo(-10, 236);
    ctx.lineTo(w * 0.16, 150);
    ctx.lineTo(w * 0.36, 236);
    ctx.closePath();
    ctx.fill();
    rect(ctx, w * 0.2, 150, 22, 40, "#5a3421");
    rect(ctx, w * 0.2 - 3, 146, 28, 6, "#3f2316");
    // More roofs, further off, so the yard reads as a whole row of coops.
    for (const [at, peak, half] of [[0.48, 176, 70], [0.72, 160, 96], [0.93, 186, 64]] as const) {
      ctx.fillStyle = "#6b3340";
      ctx.beginPath();
      ctx.moveTo(w * at - half, 250);
      ctx.lineTo(w * at, peak);
      ctx.lineTo(w * at + half, 250);
      ctx.closePath();
      ctx.fill();
      rect(ctx, w * at - half + 10, 248, half * 2 - 20, 120, "#4a2a3a");
    }
    rect(ctx, -10, 234, w * 0.36 + 10, 130, "#5a2f33");
    // The weather vane stands on the nearest ridge.
    ctx.save();
    ctx.translate(w * 0.16 - w * 0.55, -64);
    // Weather vane.
    const vx = w * 0.55;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(vx, 214);
    ctx.lineTo(vx, 112);
    ctx.moveTo(vx - 30, 134);
    ctx.lineTo(vx + 34, 134);
    ctx.moveTo(vx + 34, 134);
    ctx.lineTo(vx + 25, 128);
    ctx.moveTo(vx + 34, 134);
    ctx.lineTo(vx + 25, 140);
    ctx.stroke();
    blob(ctx, vx - 2, 104, 13, 10, INK);
    blob(ctx, vx + 9, 93, 6, 6, INK);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(vx + 14, 93);
    ctx.lineTo(vx + 21, 95);
    ctx.lineTo(vx + 14, 97);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(vx - 12, 102);
    ctx.quadraticCurveTo(vx - 24, 96, vx - 24, 84);
    ctx.moveTo(vx - 12, 104);
    ctx.quadraticCurveTo(vx - 28, 104, vx - 31, 94);
    ctx.stroke();
    ctx.restore();
  },
};

const pond: Backdrop = {
  top: "#7fbfd0",
  ground: "#3f8fa8",
  y0: 300,
  water: ["#2b6f8f", "#4fa0bd", "#e3f4f6"],
  clouds: [[0.15, 52, 1.3, CREAM], [0.55, 88, 0.9, "#eef5e6"], [0.85, 70, 1.1, CREAM]],
  sky(ctx, w) {
    ctx.fillStyle = vGradient(ctx, 0, 240, [[0, "#7fbfd0"], [1, "#d7eedd"]]);
    ctx.fillRect(0, 0, w, VIEW_H);
    blob(ctx, w * 0.3, 70, 34, 34, "#f7e7a8");
    blob(ctx, w * 0.3, 70, 23, 23, CREAM);
  },
  far(ctx, w) {
    hills(ctx, w, 184, 14, 120, 1.3, "#86b98c");
    hills(ctx, w, 204, 9, 70, 0.2, "#5d9a74");
    // A far barn and a line of poplars.
    const x = w * 0.62;
    rect(ctx, x, 176, 44, 30, BARN);
    ctx.fillStyle = BARN_DEEP;
    ctx.beginPath();
    ctx.moveTo(x - 5, 178);
    ctx.lineTo(x + 22, 160);
    ctx.lineTo(x + 49, 178);
    ctx.closePath();
    ctx.fill();
    for (const tx of [0.06, 0.1, 0.14, 0.4, 0.44, 0.82, 0.86, 0.9]) blob(ctx, w * tx, 184, 7, 24, "#3f7f5a");
  },
  mid(ctx, w) {
    // The far bank, and the pond running back to it.
    hills(ctx, w, 238, 5, 150, 0.6, "#4f8f61");
    rect(ctx, 0, 252, w, VIEW_H, "#4d9ab5");
    ctx.fillStyle = "#6fb3c9";
    const r = scatter(61);
    for (let i = 0; i < 70; i++) ctx.fillRect(r() * w, 256 + r() * 100, 14 + r() * 30, 1.5);
    // A willow.
    for (const wx of [w * 0.2, w * 0.78]) {
      rect(ctx, wx - 4, 190, 8, 60, "#5a3421");
      blob(ctx, wx, 186, 40, 26, "#3f7f5a");
      ctx.strokeStyle = "#4f8f61";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let k = -4; k <= 4; k++) {
        ctx.moveTo(wx + k * 9, 190);
        ctx.quadraticCurveTo(wx + k * 11, 214, wx + k * 10, 232 - Math.abs(k) * 3);
      }
      ctx.stroke();
    }
    // Reeds along the water's edge.
    for (let x = 4; x < w; x += 9 + r() * 22) {
      const h = 16 + r() * 22;
      ctx.strokeStyle = "#2f6a48";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x, 256);
      ctx.quadraticCurveTo(x + 2, 256 - h * 0.5, x + (r() - 0.5) * 6, 256 - h);
      ctx.stroke();
      if (r() < 0.4) blob(ctx, x + 1, 256 - h, 2, 5, "#5a3421");
    }
    // A jetty, and a duck who is staying out of it.
    const jx = w * 0.5;
    rect(ctx, jx, 250, 70, 5, "#7d4d30");
    for (const px of [6, 34, 62]) rect(ctx, jx + px, 250, 4, 22, "#5a3421");
    const dx = w * 0.36;
    blob(ctx, dx, 268, 11, 6, CREAM);
    blob(ctx, dx + 9, 260, 5, 5, CREAM);
    ctx.fillStyle = CARROT;
    ctx.beginPath();
    ctx.moveTo(dx + 13, 259);
    ctx.lineTo(dx + 19, 261);
    ctx.lineTo(dx + 13, 263);
    ctx.closePath();
    ctx.fill();
    blob(ctx, dx + 10, 259, 1, 1, INK);
  },
};

const burrows: Backdrop = {
  top: "#6fb3c9",
  ground: "#24140c",
  y0: 0,
  scale: 2.5,
  water: ["#1f4a52", "#2f7078", "#8fd0c8"],
  lanterns: { at: [0.12, 0.31, 0.5, 0.69, 0.88], y: 252 },
  sky(ctx, w) {
    // A strip of daylight over the lawn, and the dark of the ground under it.
    ctx.fillStyle = vGradient(ctx, 0, 70, [[0, "#6fb3c9"], [1, "#bfe0d2"]]);
    ctx.fillRect(0, 0, w, 72);
    hills(ctx, w, 52, 5, 90, 0.8, "#6ea86f");
    fence(ctx, w, 28, "#6b4028", "#7d4d30");
    rect(ctx, 0, 66, w, VIEW_H, "#2f1b10");
  },
  far(ctx, w) {
    // Bands of older and older earth.
    const bands = ["#3a2114", "#2f1b10", "#38200f", "#2a170d", "#33200f"];
    for (let i = 0; i < bands.length; i++) hills(ctx, w, 80 + i * 58, 7, 130 + i * 20, i * 1.7, bands[i]);
    const r = scatter(71);
    for (let i = 0; i < 46; i++) blob(ctx, r() * w, 90 + r() * 260, 3 + r() * 6, 2 + r() * 4, r() < 0.5 ? "#4a3a30" : "#57483c");
    // Eggs somebody buried a very long time ago.
    for (let i = 0; i < 7; i++) {
      const x = r() * w;
      const y = 110 + r() * 220;
      blob(ctx, x, y, 6, 8, "#5d4a36");
      blob(ctx, x + 1, y + 2, 4, 5, "#4d3c2c");
    }
    // Roots.
    ctx.strokeStyle = "#4d2c1b";
    ctx.lineCap = "round";
    for (let x = 20; x < w; x += 50 + r() * 70) {
      ctx.lineWidth = 2 + r() * 2;
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.bezierCurveTo(x + 12, 90, x - 16, 104, x + (r() - 0.5) * 30, 120 + r() * 40);
      ctx.stroke();
    }
  },
  mid(ctx, w) {
    const r = scatter(83);
    // Carrots, seen from where a mole sees them.
    for (let x = 30; x < w; x += 36 + r() * 60) {
      const len = 16 + r() * 16;
      ctx.fillStyle = CARROT;
      ctx.beginPath();
      ctx.moveTo(x - 5, 62);
      ctx.lineTo(x + 5, 62);
      ctx.lineTo(x, 62 + len);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = LEAF;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const k of [-4, 0, 4]) {
        ctx.moveTo(x, 62);
        ctx.lineTo(x + k, 52);
      }
      ctx.stroke();
    }
    // Pit props holding the place up.
    for (let x = 60; x < w; x += 190) {
      for (const y of [112, 208, 304]) {
        rect(ctx, x, y, 6, 52, "#4d2c1b");
        rect(ctx, x + 70, y, 6, 52, "#4d2c1b");
        rect(ctx, x - 6, y - 4, 88, 7, "#5a3421");
      }
    }
  },
};

const haystacks: Backdrop = {
  top: "#58a8d4",
  ground: "#b98a2c",
  y0: 330,
  water: ["#4a3320", "#6f4f30", "#9a7448"],
  clouds: [[0.08, 40, 1.4, CREAM], [0.4, 78, 1, CREAM], [0.72, 54, 1.2, "#f4f8ee"]],
  sky(ctx, w) {
    ctx.fillStyle = vGradient(ctx, 0, 230, [[0, "#58a8d4"], [1, "#cfe9f2"]]);
    ctx.fillRect(0, 0, w, VIEW_H);
    blob(ctx, w * 0.55, 44, 36, 36, "#fbe9a6");
    blob(ctx, w * 0.55, 44, 25, 25, "#fffbe8");
  },
  far(ctx, w) {
    // Fields in strips, all the way back.
    hills(ctx, w, 176, 12, 150, 0.3, "#9cc070");
    hills(ctx, w, 192, 10, 100, 1.9, STRAW);
    hills(ctx, w, 208, 8, 80, 3.1, "#7fae5f");
    windmill(ctx, w * 0.22, 190, 1.1, 0.5);
    windmill(ctx, w * 0.8, 200, 0.8, 1.1);
    for (const tx of [0.05, 0.36, 0.6, 0.93]) {
      blob(ctx, w * tx, 196, 13, 16, "#3f7f5a");
      rect(ctx, w * tx - 2, 204, 4, 12, "#5a3421");
    }
  },
  mid(ctx, w) {
    hills(ctx, w, 232, 4, 140, 0.4, STRAW_DEEP);
    // Stubble in rows, and the round bales left out on it.
    ctx.fillStyle = "#b98a2c";
    for (let y = 244; y < VIEW_H; y += 9) ctx.fillRect(0, y, w, 2);
    const r = scatter(97);
    for (let i = 0; i < 9; i++) {
      const x = (w * (i + 0.5)) / 9 + (r() - 0.5) * 30;
      const y = 250 + r() * 14;
      blob(ctx, x, y - 12, 14, 13, STRAW);
      blob(ctx, x, y - 12, 9, 8, STRAW_DEEP);
      blob(ctx, x, y - 12, 4, 3.5, STRAW);
    }
    fence(ctx, w, 216, "#8a5a3a", "#96644a");
  },
};

const winter: Backdrop = {
  top: "#8fa6bd",
  ground: "#dfe9f0",
  y0: 276,
  water: ["#35607a", "#5f93ad", "#eaf6fb"],
  snow: true,
  clouds: [[0.1, 58, 1.5, "#d6e0ea"], [0.5, 90, 1.2, "#e3ecf2"], [0.8, 64, 1.3, "#d6e0ea"]],
  sky(ctx, w) {
    ctx.fillStyle = vGradient(ctx, 0, 230, [[0, "#8fa6bd"], [1, "#e3ecf2"]]);
    ctx.fillRect(0, 0, w, VIEW_H);
    blob(ctx, w * 0.7, 76, 26, 26, "#f4f8fb");
  },
  far(ctx, w) {
    hills(ctx, w, 178, 18, 110, 0.7, "#cfdde8");
    hills(ctx, w, 198, 12, 70, 2.4, "#e3ecf2");
    const r = scatter(53);
    for (let x = 14; x < w; x += 22 + r() * 46) pine(ctx, x, 208 + r() * 8, 0.7 + r() * 0.5, "#3f6a5a", "#f4f8fb");
  },
  mid(ctx, w) {
    hills(ctx, w, 236, 6, 130, 1.2, "#f4f8fb");
    // The barn, snowed in, with the stove going.
    const bx = w * 0.42;
    rect(ctx, bx, 176, 120, 80, BARN);
    ctx.fillStyle = "#f4f8fb";
    ctx.beginPath();
    ctx.moveTo(bx - 10, 180);
    ctx.lineTo(bx + 30, 146);
    ctx.lineTo(bx + 90, 146);
    ctx.lineTo(bx + 130, 180);
    ctx.closePath();
    ctx.fill();
    rect(ctx, bx + 46, 206, 28, 50, BARN_DEEP);
    rect(ctx, bx + 84, 132, 10, 20, "#5a3421");
    for (const [sx, sy, sr] of [[92, 122, 6], [99, 108, 8], [110, 92, 10]]) blob(ctx, bx + sx, sy, sr, sr * 0.8, "#e3ecf2");
    rect(ctx, bx + 12, 196, 16, 14, STRAW);
    // A snow hen, with a carrot for a beak.
    const sx = w * 0.72;
    blob(ctx, sx, 240, 17, 15, "#ffffff");
    blob(ctx, sx + 4, 219, 10, 10, "#ffffff");
    blob(ctx, sx + 3, 209, 5, 3, BARN);
    ctx.fillStyle = CARROT;
    ctx.beginPath();
    ctx.moveTo(sx + 12, 218);
    ctx.lineTo(sx + 22, 221);
    ctx.lineTo(sx + 12, 223);
    ctx.closePath();
    ctx.fill();
    blob(ctx, sx + 6, 217, 1.3, 1.3, INK);
    const r = scatter(59);
    for (let x = 30; x < w; x += 90 + r() * 120) pine(ctx, x, 250, 1.2 + r() * 0.4, "#2f5a4a", "#f4f8fb");
    fence(ctx, w, 226, "#6b4028", "#7d4d30");
    ctx.fillStyle = "#f4f8fb";
    for (let x = 6; x < w; x += 34) ctx.fillRect(x - 1, 224, 10, 3);
  },
};

const meadow: Backdrop = {
  top: "#7cc0de",
  ground: "#5f9f4a",
  y0: 300,
  water: ["#2f6f86", "#58a0b8", "#dff2f4"],
  clouds: [[0.15, 50, 1.1, CREAM], [0.5, 86, 0.9, "#f4f8ee"], [0.85, 62, 1.2, CREAM]],
  sky(ctx, w) {
    ctx.fillStyle = vGradient(ctx, 0, 230, [[0, "#7cc0de"], [1, "#e0f0dc"]]);
    ctx.fillRect(0, 0, w, VIEW_H);
    blob(ctx, w * 0.2, 52, 34, 34, "#fbe9a6");
    blob(ctx, w * 0.2, 52, 24, 24, "#fffbe8");
  },
  far(ctx, w) {
    hills(ctx, w, 180, 16, 120, 1.3, "#8cc46f");
    hills(ctx, w, 198, 10, 80, 0.2, "#76b25e");
    // Hedgerows, and the odd oak.
    const r = scatter(211);
    for (let i = 0; i < 6; i++) {
      const x = w * ((i + 0.3 + r() * 0.4) / 6);
      blob(ctx, x, 196, 15 + r() * 6, 18 + r() * 4, "#3f7f4a");
      rect(ctx, x - 2, 206, 4, 12, "#5a3421");
    }
  },
  mid(ctx, w) {
    hills(ctx, w, 232, 6, 110, 2.2, "#5f9f4a");
    // Wild flowers, scattered thick.
    const r = scatter(71);
    const colors = ["#f2c14e", "#e6b6d8", CREAM, "#c7b6e6", "#ee8f3b"];
    for (let i = 0; i < w / 3; i++) {
      const x = r() * w;
      const y = 238 + r() * (VIEW_H - 238);
      blob(ctx, x, y, 2.2, 2.2, colors[Math.floor(r() * colors.length)]);
    }
    // A row of hives on a bench, far off by the hedge.
    for (const at of [0.34, 0.37, 0.4, 0.71, 0.74]) {
      const x = w * at;
      rect(ctx, x - 10, 236, 20, 3, "#6b4028");
      blob(ctx, x, 236, 8, 11, "#c99a3e");
      rect(ctx, x - 8, 236, 16, 4, "#5f9f4a");
      rect(ctx, x - 1.5, 230, 3, 3, "#3f2316");
    }
  },
};

const BACKDROPS: Record<string, Backdrop> = { barnyard, cornfield, henhouse, rooftop, pond, burrows, haystacks, winter, meadow };

export interface BackdropLayers {
  art: Backdrop;
  /** Sky and the far distance, in one opaque layer. */
  far: HTMLCanvasElement;
  mid: HTMLCanvasElement;
  /** The lanterns' pool of light, painted once. */
  glow: HTMLCanvasElement | null;
  /** Width and height of the layers in world units, and world units per stage unit. */
  w: number;
  h: number;
  scale: number;
}

function paint(w: number, res: number, draw: (ctx: Ctx, w: number) => void): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.ceil(w * res);
  c.height = Math.ceil(VIEW_H * res);
  const ctx = c.getContext("2d")!;
  ctx.scale(res, res);
  draw(ctx, w);
  return c;
}

function paintGlow(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 220;
  c.height = 230;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(110, 110, 4, 110, 110, 110);
  g.addColorStop(0, "rgba(240,194,79,0.42)");
  g.addColorStop(1, "rgba(240,194,79,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 220, 230);
  return c;
}

/** Paints a map's backdrop for a world `worldW` wide. `sharp` is canvas pixels per world unit. */
export function buildBackdrop(mapId: string, worldW: number, sharp = 1): BackdropLayers {
  const art = BACKDROPS[mapId] ?? barnyard;
  const scale = art.scale ?? SCALE;
  const w = worldW / scale;
  const res = scale * sharp;
  return {
    art,
    far: paint(w, res, (ctx, lw) => {
      art.sky(ctx, lw);
      art.far(ctx, lw);
    }),
    mid: paint(w, res, art.mid),
    glow: art.lanterns ? paintGlow() : null,
    w: worldW,
    h: VIEW_H * scale,
    scale,
  };
}

/** A hanging lantern, drawn in world units from the point it hangs from. */
export function lantern(ctx: Ctx, x: number, y: number, swing: number, glow: HTMLCanvasElement) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(swing);
  ctx.drawImage(glow, -150, -10, 300, 310);
  rect(ctx, -1, -4, 2, 66, INK);
  rect(ctx, -9, 62, 18, 4, INK);
  ctx.fillStyle = "#f7dc8a";
  ctx.beginPath();
  ctx.roundRect(-7, 66, 14, 20, 3);
  ctx.fill();
  rect(ctx, -9, 86, 18, 4, INK);
  ctx.restore();
}

export { cloud };
