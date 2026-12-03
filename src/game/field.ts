import type { MapDef } from "./maps";
import { AIR, HARD, MUD, SOIL } from "./terrain";

// Hand-drawn fields, from the editor. The ground is kept on a grid of 4-pixel cells, each air,
// soil or built, and run-length coded into a field code that can be pasted into a message.
// The code carries the whole field, so a battle (or a replay) on it needs nothing else.

const CELL = 4;
export const FIELD_W = 1400;
export const FIELD_H = 900;
export const COLS = FIELD_W / CELL;
export const ROWS = FIELD_H / CELL;

export interface CustomField {
  /** Which field's backdrop and textures to draw it with. */
  look: string;
  /** Row of cells where the water starts. */
  waterRow: number;
  /** One byte per cell, row by row: 0 air, 1 soil, 2 built, 3 mud. */
  cells: Uint8Array;
  /** Wind strength, 0 to 1. */
  wind: number;
  /** Things set on the field, each at an x position. */
  things?: FieldThing[];
}

export type ThingKind = "windmill" | "spring" | "bale" | "hill" | "hole";
export interface FieldThing {
  kind: ThingKind;
  x: number;
}
const THING_LETTERS: Record<ThingKind, string> = { windmill: "w", spring: "s", bale: "b", hill: "h", hole: "g" };

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function toB64(bytes: number[]): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += B64[n & 63];
  }
  return out;
}

function fromB64(text: string): number[] {
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const ch of text) {
    const v = B64.indexOf(ch);
    if (v < 0) throw new Error("not a field code");
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((acc >> bits) & 255);
    }
  }
  return out;
}

export function encodeField(f: CustomField): string {
  const bytes: number[] = [];
  let i = 0;
  while (i < f.cells.length) {
    const v = f.cells[i];
    let run = 1;
    while (i + run < f.cells.length && f.cells[i + run] === v) run++;
    // Each run as one number, value in the low two bits, written seven bits a byte.
    let n = run * 4 + v;
    while (n >= 128) {
      bytes.push((n & 127) | 128);
      n = Math.floor(n / 128);
    }
    bytes.push(n);
    i += run;
  }
  const things = (f.things ?? []).map((t) => `${THING_LETTERS[t.kind]}${Math.round(t.x)}`).join("-");
  return `F1.${f.look}.${f.waterRow}.${Math.round(f.wind * 10)}.${toB64(bytes)}${things ? `.${things}` : ""}`;
}

export function decodeField(code: string): CustomField {
  const parts = code.trim().split(".");
  if ((parts.length !== 5 && parts.length !== 6) || parts[0] !== "F1") throw new Error("not a field code");
  const [, look, water, wind, body, extra] = parts;
  const things: FieldThing[] = [];
  for (const t of extra ? extra.split("-") : []) {
    const kind = (Object.keys(THING_LETTERS) as ThingKind[]).find((k) => THING_LETTERS[k] === t[0]);
    const x = Number(t.slice(1));
    if (kind && x >= 0 && x <= FIELD_W) things.push({ kind, x });
  }
  const bytes = fromB64(body);
  const cells = new Uint8Array(COLS * ROWS);
  let at = 0;
  let n = 0;
  let shift = 1;
  for (const b of bytes) {
    n += (b & 127) * shift;
    if (b & 128) {
      shift *= 128;
      continue;
    }
    const v = n % 4;
    const run = Math.floor(n / 4);
    if (at + run > cells.length) throw new Error("not a field code");
    cells.fill(v, at, at + run);
    at += run;
    n = 0;
    shift = 1;
  }
  if (at !== cells.length) throw new Error("not a field code");
  return { look, waterRow: Math.max(40, Math.min(ROWS - 4, Number(water) || ROWS - 12)), cells, wind: Math.max(0, Math.min(1, (Number(wind) || 0) / 10)), things };
}

export function isFieldCode(code: string): boolean {
  try {
    decodeField(code);
    return true;
  } catch {
    return false;
  }
}

/** A map made from a hand-drawn field. */
export function fieldMap(f: CustomField): MapDef {
  return {
    id: `custom-${f.look}`,
    name: "A field of your own",
    blurb: "Drawn by hand.",
    w: FIELD_W,
    h: FIELD_H,
    waterY: f.waterRow * CELL,
    windMax: f.wind,
    drink: "the water",
    twist: "",
    look: f.look,
    place: {
      windmills: (f.things ?? []).filter((t) => t.kind === "windmill").map((t) => t.x),
      springs: (f.things ?? []).filter((t) => t.kind === "spring").map((t) => t.x),
      bales: (f.things ?? []).filter((t) => t.kind === "bale").map((t) => t.x),
      hill: f.things?.find((t) => t.kind === "hill")?.x,
      hole: f.things?.find((t) => t.kind === "hole")?.x,
    },
    build(t) {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const v = f.cells[r * COLS + c];
          if (v === 0) continue;
          const material = v === 2 ? HARD : v === 3 ? MUD : SOIL;
          for (let y = r * CELL; y < (r + 1) * CELL; y++) t.solid.fill(material, y * t.w + c * CELL, y * t.w + (c + 1) * CELL);
        }
      }
      void AIR;
    },
  };
}

/** A starting point for the editor: a gentle hill with the water below. */
export function blankField(look = "barnyard"): CustomField {
  const cells = new Uint8Array(COLS * ROWS);
  for (let c = 0; c < COLS; c++) {
    const edge = Math.min(c, COLS - 1 - c);
    const top = Math.round(160 - 14 * Math.sin((c / COLS) * Math.PI) + (edge < 15 ? (15 - edge) * 4 : 0));
    for (let r = Math.max(0, top); r < ROWS; r++) cells[r * COLS + c] = 1;
  }
  return { look, waterRow: ROWS - 12, cells, wind: 0.6 };
}
