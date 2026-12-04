import type { Terrain } from "./types";

// The ground is a bitmap, one byte per pixel, so any shape can be blown out of it.
// The byte says what the pixel is made of; the renderer picks its texture from that.

export const AIR = 0;
/** Earth, straw, snow: whatever the map's soft ground is. */
export const SOIL = 1;
/** Built things: planks, roof tiles, hay bales, ice. */
export const HARD = 2;
/** Dirt thrown there during the battle. */
export const DIRT = 3;
/** Mud: swallows shots (a smaller blast) and is heavy going on foot. */
export const MUD = 4;
/** Snow that has settled during a battle: soft, like soil, and white. */
export const SNOW = 5;
/** Honey soaked into the ground (the meadow): heavy going on foot, and only a hop to jump off. */
export const HONEY = 6;

/** What the ground is made of at this point (AIR outside the bitmap). */
export function materialAt(t: Terrain, x: number, y: number): number {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= t.w || iy >= t.h) return AIR;
  return t.solid[iy * t.w + ix];
}

export function makeTerrain(w: number, h: number): Terrain {
  return { w, h, solid: new Uint8Array(w * h) };
}

/** Is there ground at this point? Everything outside the bitmap is air. */
export function solidAt(t: Terrain, x: number, y: number): boolean {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= t.w || iy >= t.h) return false;
  return t.solid[iy * t.w + ix] !== 0;
}

function disc(t: Terrain, cx: number, cy: number, r: number, value: number, onlyAir: boolean) {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(t.w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(t.h - 1, Math.ceil(cy + r));
  const rr = r * r;
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    const row = y * t.w;
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy > rr) continue;
      if (onlyAir && t.solid[row + x] !== 0) continue;
      t.solid[row + x] = value;
    }
  }
}

/** Blows a round hole. */
export function carve(t: Terrain, cx: number, cy: number, r: number) {
  disc(t, cx, cy, r, AIR, false);
}

/** Fills a round lump with a material. With `onlyAir`, what is already there keeps its material. */
export function fillDisc(t: Terrain, cx: number, cy: number, r: number, material: number, onlyAir = false) {
  disc(t, cx, cy, r, material, onlyAir);
}

export function fillRect(t: Terrain, x0: number, y0: number, x1: number, y1: number, material: number) {
  const ax = Math.max(0, Math.round(x0));
  const bx = Math.min(t.w, Math.round(x1));
  const ay = Math.max(0, Math.round(y0));
  const by = Math.min(t.h, Math.round(y1));
  for (let y = ay; y < by; y++) t.solid.fill(material, y * t.w + ax, y * t.w + bx);
}

/** Fills every column from its height down to the bottom. */
export function fillBelow(t: Terrain, height: (x: number) => number, material: number) {
  for (let x = 0; x < t.w; x++) {
    const top = Math.max(0, Math.round(height(x)));
    for (let y = top; y < t.h; y++) t.solid[y * t.w + x] = material;
  }
}

/** The first solid pixel at or below (x, y), or -1 if the column is empty from there down to `limit`. */
export function groundBelow(t: Terrain, x: number, y: number, limit = t.h): number {
  const ix = Math.round(x);
  if (ix < 0 || ix >= t.w) return -1;
  const end = Math.min(t.h, Math.round(limit));
  for (let iy = Math.max(0, Math.round(y)); iy < end; iy++) if (t.solid[iy * t.w + ix] !== 0) return iy;
  return -1;
}

/** Which way is out of the ground at this point: a unit vector, or (0, 0) deep inside or in the open. */
export function normalAt(t: Terrain, x: number, y: number): { x: number; y: number } {
  let nx = 0;
  let ny = 0;
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      if (dx * dx + dy * dy > 18) continue;
      if (solidAt(t, x + dx, y + dy)) {
        nx -= dx;
        ny -= dy;
      }
    }
  }
  const len = Math.hypot(nx, ny);
  return len < 0.001 ? { x: 0, y: 0 } : { x: nx / len, y: ny / len };
}
