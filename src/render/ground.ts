import { DIRT, HARD, HONEY, MUD, SNOW, type Terrain } from "../game";

// The ground is painted once, pixel by pixel, from the engine's bitmap: each pixel's colour
// comes from what it is made of and how far it is below the surface, so every ledge and tunnel
// floor gets its own strip of grass (or straw, or snow) without anybody placing it. After that
// the picture is only ever patched: a hole is rubbed out, a mound is painted in.

type RGB = number;
const rgb = (hex: string): RGB => parseInt(hex.slice(1), 16);
const mix = (a: RGB, b: RGB, t: number): RGB => {
  const ch = (shift: number) => Math.round(((a >> shift) & 255) + (((b >> shift) & 255) - ((a >> shift) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** Repeatable noise from a pixel's coordinates, 0 to 1. */
function hash(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Colour of one pixel: where it is, how many solid pixels are above it, and how tall the map is. */
type Texel = (x: number, y: number, depth: number, h: number) => RGB;

interface Earth {
  top: string;
  tuft: string;
  lip: string;
  from: string;
  to: string;
  speck: string;
  pebble: string;
  /** Thickness of the top strip. */
  turf: number;
}

function earth(e: Earth): Texel {
  const top = rgb(e.top);
  const tuft = rgb(e.tuft);
  const lip = rgb(e.lip);
  const from = rgb(e.from);
  const to = rgb(e.to);
  const speck = rgb(e.speck);
  const pebble = rgb(e.pebble);
  // Painted a column at a time, so what depends only on the column is worked out once per column,
  // and what depends only on the row once per row.
  let col = NaN;
  let turf = 0;
  let grass = 0;
  let wave = 0;
  let rowsOf = NaN;
  let bases: number[] = [];
  let seams: number[] = [];
  return (x, y, depth, h) => {
    if (x !== col) {
      col = x;
      turf = e.turf + (hash(x >> 2, 7) < 0.4 ? 2 : 0);
      grass = hash(x >> 1, 3) < 0.3 ? tuft : top;
      wave = Math.round(Math.sin(x / 70) * 9);
    }
    if (depth < turf) return grass;
    if (depth < turf + 3) return lip;
    if (h !== rowsOf) {
      rowsOf = h;
      bases = [];
      seams = [];
    }
    let base = bases[y];
    if (base === undefined) {
      base = bases[y] = mix(from, to, Math.min(1, y / h));
      seams[y] = mix(base, speck, 0.35);
    }
    // Faint wavy seams, a scatter of dark flecks, the odd pale stone.
    if ((y + wave) % 58 < 2) return seams[y];
    const n = hash(x >> 1, y >> 1);
    if (n < 0.014) return speck;
    if (n > 0.995) return pebble;
    return base;
  };
}

/** Hay bales: straw with strands in it, a seam every bale down, and two rounds of twine. */
function bale(seamEvery: number, seamAt: number): Texel {
  const straw = rgb("#c9a045");
  const strand = rgb("#a67f25");
  const light = rgb("#e6c668");
  const seam = rgb("#7d5a18");
  const twine = rgb("#7d2a22");
  return (x, _y, depth) => {
    const row = depth % 40;
    if (depth < 3) return light;
    if (row === 0 || row === 39 || (x - seamAt + 8000) % seamEvery < 2) return seam;
    if (row === 13 || row === 14 || row === 26 || row === 27) return twine;
    const n = hash(x, depth >> 3);
    return n < 0.22 ? strand : n > 0.9 ? light : straw;
  };
}

/** Sawn planks, laid lengthways. */
const PLANK = { top: rgb("#a87850"), gap: rgb("#4d2c1b"), board: rgb("#7d4d30"), other: rgb("#74472c") };
const plank: Texel = (x, _y, depth) => {
  const board = Math.floor(depth / 11);
  if (depth < 3) return PLANK.top;
  if (depth % 11 === 10) return PLANK.gap;
  if ((x + (board % 2) * 41 + board * 13) % 86 < 2) return PLANK.gap;
  return hash(x >> 3, board) < 0.5 ? PLANK.board : PLANK.other;
};

/** Rounded roof tiles in rows, each row half a tile along from the last. */
const TILES = { top: rgb("#d2594a"), gap: rgb("#7d2a22"), dark: rgb("#a53226"), red: rgb("#b5392c") };
const tile: Texel = (x, _y, depth) => {
  const row = Math.floor(depth / 8);
  const u = (x + (row % 2) * 9) % 18;
  if (depth < 2) return TILES.top;
  if (depth % 8 === 7 || u === 0) return TILES.gap;
  return hash(Math.floor((x + (row % 2) * 9) / 18), row) < 0.3 ? TILES.dark : TILES.red;
};

/** Weatherboard, for the walls under the roofs. Its colours depend only on the row, so they are worked out once a row. */
const SIDING = { from: rgb("#6b4658"), to: rgb("#3a2634") };
let sidingOf = NaN;
let sidingRows: [number, number, number][] = [];
const siding: Texel = (x, y, _depth, h) => {
  if (h !== sidingOf) {
    sidingOf = h;
    sidingRows = [];
  }
  let row = sidingRows[y];
  if (!row) {
    const base = mix(SIDING.from, SIDING.to, Math.min(1, y / h));
    row = sidingRows[y] = [base, mix(base, 0x000000, 0.3), mix(base, 0x000000, 0.14)];
  }
  if (y % 16 === 0) return row[1];
  if (hash(x >> 2, y >> 4) < 0.05) return row[2];
  return row[0];
};

const ICE = { top: rgb("#f4fbff"), streak: rgb("#e6f5fb"), body: rgb("#b9dcec") };
const ice: Texel = (x, y, depth) => {
  if (depth < 3) return ICE.top;
  return (x + y * 2) % 23 < 2 ? ICE.streak : ICE.body;
};

const PAD = { top: rgb("#7fbf78"), vein: rgb("#3f7f5a"), leaf: rgb("#4f8f61") };
const pad: Texel = (x, _y, depth) => {
  if (depth < 3) return PAD.top;
  return x % 16 < 1 ? PAD.vein : PAD.leaf;
};

/** Corrugated steel, for the silo. */
const STEEL = { top: rgb("#d9dee2"), groove: rgb("#8c969e"), ridge: rgb("#c3cad0"), seam: rgb("#7a848c"), sheet: rgb("#a9b2b9") };
const steel: Texel = (x, _y, depth) => {
  if (depth < 2) return STEEL.top;
  const ridge = x % 10;
  if (ridge < 2) return STEEL.groove;
  if (ridge < 5) return STEEL.ridge;
  return (depth % 120) < 2 ? STEEL.seam : STEEL.sheet;
};

/** Dry-stone wall: rough grey stones in courses, a darker gap between. */
const STONE = { top: rgb("#b5b0a2"), gap: rgb("#5d5a52"), light: rgb("#a39e90"), dark: rgb("#8a8578") };
const stone: Texel = (x, _y, depth) => {
  if (depth < 2) return STONE.top;
  const row = Math.floor(depth / 9);
  const u = (x + row * 11 + Math.floor(hash(row, 3) * 9)) % 17;
  if (depth % 9 === 8 || u === 0) return STONE.gap;
  return hash(Math.floor((x + row * 11) / 17), row) < 0.5 ? STONE.light : STONE.dark;
};

interface GroundStyle {
  soil: Texel;
  hard: Texel;
  /** Dirt thrown during the battle, and the darker flecks in it. */
  dirt: string;
  dirtFleck: string;
}

const lawn = earth({ top: "#4f9a5f", tuft: "#6ea86f", lip: "#2f6a48", from: "#a2744a", to: "#6a4829", speck: "#5a3b22", pebble: "#c9a25a", turf: 6 });
const trodden = earth({ top: "#b98a5c", tuft: "#c79a6a", lip: "#5a3421", from: "#6a4829", to: "#3f2316", speck: "#2f1a10", pebble: "#8d867e", turf: 4 });

const STYLES: Record<string, GroundStyle> = {
  barnyard: { soil: lawn, hard: bale(4000, 0), dirt: "#8a5f3a", dirtFleck: "#5a3b22" },
  cornfield: {
    soil: earth({ top: "#9a8a3a", tuft: "#c9a25a", lip: "#5a3d20", from: "#7c4f35", to: "#4f2e1e", speck: "#3f2316", pebble: "#b98a2c", turf: 5 }),
    hard: bale(4000, 0), dirt: "#6f452c", dirtFleck: "#3f2316",
  },
  henhouse: {
    soil: earth({ top: "#e6c668", tuft: "#f0d98a", lip: "#a67f25", from: "#c9a045", to: "#a67f25", speck: "#7d5a18", pebble: "#f0d98a", turf: 4 }),
    hard: plank, dirt: "#c9a045", dirtFleck: "#96701f",
  },
  rooftop: { soil: siding, hard: tile, dirt: "#7d4d30", dirtFleck: "#5a3421" },
  pond: {
    soil: earth({ top: "#5fa063", tuft: "#86b98c", lip: "#3a7050", from: "#8a6a45", to: "#57432d", speck: "#3f2f1f", pebble: "#b9b2a9", turf: 7 }),
    hard: pad, dirt: "#7a5a3a", dirtFleck: "#4a3524",
  },
  burrows: {
    // Grass on the lawn, trodden earth on the tunnel floors.
    soil: (x, y, depth, h) => (y < 190 ? lawn(x, y, depth, h * 0.5) : trodden(x, y, depth, h)),
    hard: plank, dirt: "#7a5233", dirtFleck: "#3f2316",
  },
  haystacks: {
    soil: earth({ top: "#8aa650", tuft: "#a9c070", lip: "#55682c", from: "#8a6a3a", to: "#5a4022", speck: "#3f2c16", pebble: "#c9a25a", turf: 5 }),
    hard: bale(80, 120), dirt: "#7a5a33", dirtFleck: "#4a351c",
  },
  meadow: {
    soil: earth({ top: "#6fae4f", tuft: "#e6b6d8", lip: "#3f7f3a", from: "#9a7448", to: "#62462a", speck: "#4a3520", pebble: "#f2e27a", turf: 7 }),
    hard: stone, dirt: "#8a6a40", dirtFleck: "#55402a",
  },
  orchard: { soil: lawn, hard: plank, dirt: "#8a5f3a", dirtFleck: "#5a3b22" },
  silo: { soil: lawn, hard: steel, dirt: "#8a5f3a", dirtFleck: "#5a3b22" },
  winter: {
    soil: earth({ top: "#ffffff", tuft: "#eef5fa", lip: "#b9cfdf", from: "#93a6ba", to: "#5d6f86", speck: "#4d5d72", pebble: "#dfe9f0", turf: 11 }),
    hard: ice, dirt: "#e9f1f6", dirtFleck: "#b9cfdf",
  },
};

/** Snow settled in the battle: white, with a faint blue sparkle here and there. */
function snowAt(x: number, y: number): RGB {
  const n = hash(x, y);
  return n < 0.08 ? 0xdbe8f2 : n > 0.97 ? 0xffffff : 0xf3f7fa;
}

/** Mud: dark and wet, shinier on top, with puddle glints. */
function mud(x: number, y: number, depth: number): number {
  if (depth < 2) return 0x8a6a48;
  const n = (x * 73856093) ^ (y * 19349663);
  if (depth < 6 && (n & 31) === 0) return 0xb39a78;
  return (n & 7) === 0 ? 0x4a3020 : 0x5c3d27;
}

/** Honey soaked into the ground: gold, glossy on top, darker underneath. */
function honey(x: number, y: number, depth: number): number {
  if (depth < 2) return 0xf7d77a;
  const n = (x * 73856093) ^ (y * 19349663);
  if (depth < 6 && (n & 15) === 0) return 0xfbe9a6;
  return depth > 9 ? 0xb37a1c : (n & 7) === 0 ? 0xc98a22 : 0xe0a83a;
}

export class Ground {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private style: GroundStyle;

  constructor(t: Terrain, mapId: string) {
    this.style = STYLES[mapId] ?? STYLES.barnyard;
    this.canvas = document.createElement("canvas");
    this.canvas.width = t.w;
    this.canvas.height = t.h;
    this.ctx = this.canvas.getContext("2d")!;
    const image = this.ctx.createImageData(t.w, t.h);
    const px = new Uint32Array(image.data.buffer);
    const { soil, hard } = this.style;
    const dirt = rgb(this.style.dirt);
    for (let x = 0; x < t.w; x++) {
      let depth = 0;
      for (let y = 0; y < t.h; y++) {
        const material = t.solid[y * t.w + x];
        if (material === 0) {
          depth = 0;
          continue;
        }
        // Ground that starts at the very top of the map has no surface to grow anything on.
        if (y === 0) depth = 40;
        const c = material === HARD ? hard(x, y, depth, t.h) : material === DIRT ? dirt : material === MUD ? mud(x, y, depth) : material === SNOW ? snowAt(x, y) : material === HONEY ? honey(x, y, depth) : soil(x, y, depth, t.h);
        // Canvas pixels are stored red first; the colours here are written 0xRRGGBB.
        px[y * t.w + x] = 0xff000000 | ((c & 255) << 16) | (c & 0xff00) | (c >> 16);
        depth++;
      }
    }
    this.ctx.putImageData(image, 0, 0);
  }

  /** Paints ground turned to mud: x, y and depth for each pixel. */
  mud(at: number[]) {
    const ctx = this.ctx;
    for (let i = 0; i < at.length; i += 3) {
      const c = mud(at[i], at[i + 1], at[i + 2]);
      ctx.fillStyle = `#${c.toString(16).padStart(6, "0")}`;
      ctx.fillRect(at[i], at[i + 1], 1, 1);
    }
  }

  /** Paints settled snow: one pixel at each x, y pair. */
  snow(at: number[]) {
    const ctx = this.ctx;
    for (let i = 0; i < at.length; i += 2) {
      const c = snowAt(at[i], at[i + 1]);
      ctx.fillStyle = `#${c.toString(16).padStart(6, "0")}`;
      ctx.fillRect(at[i], at[i + 1], 1, 1);
    }
  }

  /** Rubs a round hole out, leaving a scorched rim on whatever is left around it. */
  carve(x: number, y: number, r: number) {
    const ctx = this.ctx;
    if (r > 8) {
      ctx.globalCompositeOperation = "source-atop";
      ctx.fillStyle = "rgba(26,12,6,0.42)";
      ctx.beginPath();
      ctx.arc(x, y, r + 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(x, y, r + 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  }

  /** Paints a plank in behind what is already there, so it only shows where it filled air. */
  plank(x0: number, y0: number, x1: number, y1: number) {
    const ctx = this.ctx;
    // Drawn behind: with "destination-over" the first thing painted ends up in front.
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#6b4028";
    for (const x of [x0 + 6, x1 - 8]) {
      ctx.beginPath();
      ctx.arc(x, (y0 + y1) / 2, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#c9915e";
    ctx.fillRect(x0, y0, x1 - x0, 2);
    ctx.fillStyle = "#6b4028";
    ctx.fillRect(x0, y1 - 2, x1 - x0, 2);
    ctx.fillStyle = "#b07a4e";
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.globalCompositeOperation = "source-over";
  }

  /** Paints a mound of thrown dirt in behind what is already there. */
  fill(x: number, y: number, r: number) {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = "destination-over";
    const fleck = this.style.dirtFleck;
    ctx.fillStyle = fleck;
    for (let i = 0; i < 26; i++) {
      const a = hash(i, Math.round(x)) * Math.PI * 2;
      const d = Math.sqrt(hash(Math.round(y), i)) * (r - 3);
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.4 + hash(i, 5) * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = this.style.dirt;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  }
}
