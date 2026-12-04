import { AIR, HARD, SOIL, carve, fillBelow, fillDisc, fillRect, groundBelow } from "./terrain";
import type { Terrain } from "./types";

// The battlefields. Each one is a recipe rather than a picture: given a seed it builds its
// own kind of ground, so the cornfield always has its ridge and the burrows always have their
// tunnels, but no two battles are fought over quite the same shape.

export interface MapDef {
  id: string;
  name: string;
  blurb: string;
  w: number;
  h: number;
  /** Everything below this line is the drink. */
  waterY: number;
  /** Strongest the wind blows here, 0 to 1. */
  windMax: number;
  /** What is at the bottom, for the messages: "the pond", "the muck". */
  drink: string;
  /** What makes this field play differently, in a line for the field picker. Empty for none. */
  twist: string;
  /** Built things (the HARD material) are ice: birds slide on them. */
  ice?: boolean;
  /** The wind shifts every couple of seconds while a bird is aiming. */
  gusts?: boolean;
  /** Feed drums standing about, that go up when a blast reaches them. */
  drums?: number;
  /** Walking through the soft ground (deep straw) costs twice as much. */
  deep?: boolean;
  /** Sudden death starts this much sooner (or later) here than the rules say. */
  suddenDeathScale?: number;
  /** Drawn with another field's backdrop and ground. */
  look?: string;
  /** Apple trees standing about, this many. */
  orchard?: number;
  /** The water comes and goes every few turns here, whatever the rules say. */
  tides?: boolean;
  /** Round bales standing about, this many, ready to roll. */
  bales?: number;
  /** Built things are steel: shots glance off them instead of going off. */
  steel?: boolean;
  /** Patches of mud on the surface, this many. */
  mud?: number;
  /** Patches of honey-soaked ground on the surface, this many: heavy going, and only a hop to jump off. */
  honey?: number;
  /** Beehives standing about, this many: a blast lets the bees out, and they sting the nearest bird. */
  hives?: number;
  /** A hand-drawn field's things, where the editor put them (x positions). */
  place?: { windmills?: number[]; springs?: number[]; bales?: number[]; hill?: number; hole?: number };
  /** Windmills whose sails push passing shots, this many. */
  windmills?: number;
  /** Springboards that throw whatever lands on them high in the air, this many. */
  springs?: number;
  build(t: Terrain, rnd: () => number): void;
}

const TAU = Math.PI * 2;
const gauss = (u: number) => Math.exp(-u * u);
const smooth = (u: number) => {
  const c = Math.max(0, Math.min(1, u));
  return c * c * (3 - 2 * c);
};

/** A wavy line made of a few sine waves: [wavelength, height] each, with random phases. */
function waves(rnd: () => number, parts: [number, number][]) {
  const phase = parts.map(() => rnd() * TAU);
  return (x: number) => parts.reduce((sum, [length, amp], i) => sum + Math.sin((x / length) * TAU + phase[i]) * amp, 0);
}

/** How far the ground sinks towards the edges of the map, so every battlefield is an island. */
function shore(x: number, w: number, margin = 110) {
  const s = 1 - smooth(Math.min(x, w - 1 - x) / margin);
  return s * s * 420;
}

/** Height of the ground at a column, looking down from the top. */
const top = (t: Terrain, x: number) => {
  const y = groundBelow(t, x, 0);
  return y < 0 ? t.h : y;
};

const barnyard: MapDef = {
  id: "barnyard",
  springs: 2,
  mud: 2,
  bales: 2,
  name: "The barnyard",
  blurb: "Rolling ground with a pond in the middle. A fair fight.",
  w: 1600,
  h: 900,
  waterY: 838,
  windMax: 0.7,
  drink: "the pond",
  twist: "Feed drums stand about the yard. Hit one and it goes up.",
  drums: 3,
  build(t, rnd) {
    const n = waves(rnd, [[620, 55], [230, 26], [90, 8]]);
    const pond = t.w * (0.44 + rnd() * 0.12);
    fillBelow(t, (x) => 600 + n(x) + 330 * gauss((x - pond) / 88) + shore(x, t.w), SOIL);
    // A hay bale on each side to duck behind.
    for (const at of [0.2 + rnd() * 0.1, 0.7 + rnd() * 0.1]) {
      const x = t.w * at;
      const y = Math.min(top(t, x - 34), top(t, x + 34));
      fillRect(t, x - 36, y - 38, x + 36, y + 14, HARD);
    }
  },
};

const cornfield: MapDef = {
  id: "cornfield",
  windmills: 1, springs: 1,
  bales: 2,
  name: "Cornfield at dusk",
  blurb: "A great ridge stands between the squads. Lob over it, or dig through.",
  w: 1600,
  h: 900,
  waterY: 846,
  windMax: 0.75,
  drink: "the ditch",
  twist: "Two feed drums, somewhere on the slopes.",
  drums: 2,
  build(t, rnd) {
    const n = waves(rnd, [[500, 24], [140, 9]]);
    const ridge = t.w * (0.47 + rnd() * 0.06);
    const tall = 270 + rnd() * 60;
    const wide = 135 + rnd() * 40;
    fillBelow(t, (x) => 655 + n(x) + 2.5 * Math.sin(x / 5.5) - tall * gauss((x - ridge) / wide) + shore(x, t.w), SOIL);
    // Most evenings a mole has already been through the bottom of it.
    if (rnd() < 0.65) {
      const y = 628 + rnd() * 14;
      for (let x = ridge - wide * 1.5; x <= ridge + wide * 1.5; x += 6) carve(t, x, y + Math.sin(x / 40) * 6, 27);
    }
  },
};

const henhouse: MapDef = {
  id: "henhouse",
  // Battles here ran long: the water starts sooner.
  suddenDeathScale: 0.8,
  name: "The henhouse, after dark",
  blurb: "Shelves, a low roof, and two trapdoors over the muck.",
  w: 1500,
  h: 900,
  waterY: 852,
  windMax: 0.25,
  drink: "the muck",
  twist: "Deep straw: walking through it uses up twice the legs.",
  deep: true,
  build(t, rnd) {
    const W = t.w;
    const wall = 46;
    const floor = 736;
    fillRect(t, 0, 0, W, 64, HARD);
    fillRect(t, 0, 0, wall, 800, HARD);
    fillRect(t, W - wall, 0, W, 800, HARD);
    fillRect(t, 0, floor, W, 800, HARD);
    const shelves: [number, number, number][] = [
      [wall, 300 + rnd() * 60, 592],
      [W - 300 - rnd() * 60, W - wall, 592],
      [W / 2 - 200 - rnd() * 50, W / 2 + 200 + rnd() * 50, 456],
      [150 + rnd() * 30, 410 + rnd() * 50, 322],
      [W - 410 - rnd() * 50, W - 150 - rnd() * 30, 322],
    ];
    for (const [x0, x1, y] of shelves) {
      fillRect(t, x0, y, x1, y + 20, HARD);
      // Straw nests along each shelf.
      for (let x = x0 + 34 + rnd() * 30; x < x1 - 30; x += 78 + rnd() * 50) fillDisc(t, x, y + 9, 25 + rnd() * 5, SOIL, true);
    }
    // Straw drifted over the floor.
    const drift = waves(rnd, [[210, 9], [64, 4]]);
    for (let x = wall; x < W - wall; x++) fillRect(t, x, floor - Math.max(0, 9 + drift(x)), x + 1, floor, SOIL);
    // Two trapdoors, left open.
    for (const at of [0.33, 0.67]) {
      const x = W * at + (rnd() - 0.5) * 90;
      fillRect(t, x - 42, floor - 30, x + 42, 800, AIR);
    }
  },
};

const rooftop: MapDef = {
  id: "rooftop",
  // Battles here ran long: the water starts sooner.
  suddenDeathScale: 0.8,
  springs: 2,
  name: "The coop roof at dawn",
  blurb: "Roof to roof with a long drop between, and a stiff wind up here.",
  w: 1700,
  h: 900,
  waterY: 860,
  windMax: 1,
  drink: "the mist",
  twist: "Gusts: the wind shifts every couple of seconds while you aim.",
  gusts: true,
  build(t, rnd) {
    const W = t.w;
    let x = 56 + rnd() * 30;
    while (x < W - 190) {
      const far = Math.min(W - 56, x + 190 + rnd() * 120);
      const wide = far - x;
      const eave = 505 + rnd() * 125;
      const kind = Math.floor(rnd() * 3);
      const lean = rnd() < 0.5;
      const roofAt = (px: number) => {
        const u = (px - x) / wide;
        if (kind === 0) return eave - (1 - Math.abs(2 * u - 1)) * wide * 0.3;
        if (kind === 1) return eave - (lean ? u : 1 - u) * wide * 0.3;
        return eave - 34 - (u < 0.07 || u > 0.93 ? 12 : 0);
      };
      for (let px = Math.round(x); px < far; px++) {
        const y = roofAt(px);
        fillRect(t, px, y, px + 1, y + 24, HARD);
        fillRect(t, px, y + 24, px + 1, t.h, SOIL);
      }
      if (rnd() < 0.7) {
        // A chimney to hide behind.
        const cx = x + wide * (rnd() < 0.5 ? 0.27 : 0.7);
        const y = Math.min(roofAt(cx - 13), roofAt(cx + 13));
        fillRect(t, cx - 13, y - 44, cx + 13, y + 26, HARD);
      }
      x = far + 46 + rnd() * 26;
    }
  },
};

const pond: MapDef = {
  id: "pond",
  mud: 3,
  tides: true,
  name: "The duck pond",
  blurb: "Six small islands. Most shots that miss make a splash. So do most chickens.",
  w: 1800,
  h: 900,
  waterY: 800,
  windMax: 0.8,
  drink: "the pond",
  twist: "",
  build(t, rnd) {
    const count = 6;
    const n = waves(rnd, [[120, 7], [47, 3]]);
    const centres: number[] = [];
    for (let i = 0; i < count; i++) {
      const cx = (t.w * (i + 0.5)) / count + (rnd() - 0.5) * 60;
      const half = 98 + rnd() * 44;
      const peak = 596 + rnd() * 100;
      centres.push(cx);
      for (let px = Math.round(cx - half); px <= cx + half; px++) {
        const u = Math.abs(px - cx) / half;
        fillRect(t, px, peak + Math.pow(u, 2.6) * (t.h - peak) + n(px), px + 1, t.h, SOIL);
      }
    }
    // Lily pads to hop across, here and there.
    for (let i = 0; i + 1 < count; i++) {
      if (rnd() < 0.7) {
        const x = (centres[i] + centres[i + 1]) / 2;
        fillRect(t, x - 32, this.waterY - 17, x + 32, this.waterY - 6, HARD);
      }
    }
  },
};

const burrows: MapDef = {
  id: "burrows",
  name: "The mole burrows",
  blurb: "Tunnels under the yard, and a few shafts of daylight down into them. Dig if you must.",
  w: 1300,
  h: 900,
  waterY: 868,
  windMax: 0.2,
  drink: "the groundwater",
  twist: "The groundwater starts rising sooner down here.",
  suddenDeathScale: 0.7,
  build(t, rnd) {
    const W = t.w;
    const lawn = waves(rnd, [[480, 12], [130, 4]]);
    fillBelow(t, (x) => 118 + lawn(x), SOIL);
    const levels = [292 + rnd() * 20, 484 + rnd() * 20, 676 + rnd() * 16];
    const paths = levels.map((y) => {
      const wobble = waves(rnd, [[420, 20], [150, 7]]);
      return (x: number) => y + wobble(x);
    });
    paths.forEach((path, i) => {
      // Each tunnel has a stretch or two that nobody has dug through yet.
      const plugs = [0, 1].map(() => ({ at: 220 + rnd() * (W - 440), wide: i === 1 ? 0 : 26 + rnd() * 26 }));
      const pulse = rnd() * TAU;
      for (let x = 96; x <= W - 96; x += 6) {
        if (plugs.some((p) => Math.abs(x - p.at) < p.wide / 2)) continue;
        carve(t, x, path(x), 40 + 7 * Math.sin(x / 53 + pulse));
      }
      // A couple of rooms.
      for (let k = 0; k < 2; k++) {
        const x = 170 + rnd() * (W - 340);
        carve(t, x, path(x) - 12, 62 + rnd() * 14);
        carve(t, x + 40, path(x + 40) - 6, 52);
      }
    });
    const shaft = (x: number, y0: number, y1: number, r: number) => {
      const lean = (rnd() - 0.5) * 60;
      for (let y = y0; y <= y1; y += 7) carve(t, x + (lean * (y - y0)) / Math.max(1, y1 - y0) + Math.sin(y / 30) * 5, y, r);
    };
    // Ways between the levels, and two holes up to the lawn.
    for (let i = 0; i + 1 < paths.length; i++) {
      for (const at of [0.18 + rnd() * 0.2, 0.62 + rnd() * 0.2]) {
        const x = W * at;
        shaft(x, paths[i](x), paths[i + 1](x), 30);
      }
    }
    for (const at of [0.3 + rnd() * 0.12, 0.6 + rnd() * 0.12]) {
      const x = W * at;
      shaft(x, 90, paths[0](x), 32);
    }
    // Skylights: wide, straight holes from the lawn right down to the bottom tunnel, so a
    // lobbed shot can drop in from above.
    for (const at of [0.16 + rnd() * 0.08, 0.46 + rnd() * 0.08, 0.76 + rnd() * 0.08]) {
      const x = W * at;
      for (let y = 90; y <= paths[2](x); y += 6) carve(t, x, y, 38);
    }
  },
};

const haystacks: MapDef = {
  id: "haystacks",
  windmills: 1,
  bales: 3,
  name: "Haystack heights",
  blurb: "Towers of bales, and a long way down between them.",
  w: 1600,
  h: 900,
  waterY: 872,
  windMax: 0.85,
  drink: "the mud",
  twist: "Feed drums on the bales. Mind where they fall.",
  drums: 3,
  build(t, rnd) {
    const n = waves(rnd, [[700, 12], [160, 4]]);
    fillBelow(t, (x) => 806 + n(x) + shore(x, t.w, 80), SOIL);
    const wide = 80;
    const tall = 40;
    const cols = Math.floor((t.w - 220) / wide);
    const x0 = (t.w - cols * wide) / 2;
    const phase = rnd() * TAU;
    const gap = 0.4 + rnd() * 0.2;
    for (let i = 0; i < cols; i++) {
      const u = i / (cols - 1);
      const k = Math.max(0, Math.min(6, Math.round(2.4 + 2.5 * Math.sin(u * Math.PI * 3 + phase) + (rnd() - 0.5) * 2.6 - 3.4 * gauss((u - gap) / 0.08))));
      if (k === 0) continue;
      const left = x0 + i * wide;
      let base = t.h;
      for (let x = left; x < left + wide; x += 8) base = Math.min(base, top(t, x));
      fillRect(t, left, base - k * tall, left + wide, base + 14, HARD);
    }
  },
};

const winter: MapDef = {
  id: "winter",
  windmills: 1,
  name: "The yard in winter",
  blurb: "Deep drifts and two frozen ponds. The ice does not hold for long.",
  w: 1600,
  h: 900,
  waterY: 842,
  windMax: 0.9,
  drink: "the icy pond",
  twist: "Ice: birds slide on it, and slide a long way when thrown.",
  ice: true,
  build(t, rnd) {
    const n = waves(rnd, [[540, 46], [200, 22], [70, 6]]);
    const ponds = [t.w * (0.29 + rnd() * 0.08), t.w * (0.63 + rnd() * 0.08)];
    const height = (x: number) => 612 + n(x) + ponds.reduce((sum, p) => sum + 320 * gauss((x - p) / 78), 0) + shore(x, t.w);
    fillBelow(t, height, SOIL);
    for (const p of ponds) {
      let x0 = p;
      let x1 = p;
      while (x0 > 0 && height(x0) > this.waterY - 26) x0--;
      while (x1 < t.w && height(x1) > this.waterY - 26) x1++;
      fillRect(t, x0 - 5, this.waterY - 30, x1 + 5, this.waterY - 19, HARD);
    }
    // Frozen puddles on top of the drifts.
    for (let i = 0; i < 4; i++) {
      const cx = 140 + rnd() * (t.w - 280);
      const half = 40 + rnd() * 50;
      for (let x = Math.round(cx - half); x < cx + half; x++) {
        const y = top(t, x);
        if (y < this.waterY - 40) fillRect(t, x, y, x + 1, y + 6, HARD);
      }
    }
  },
};

const orchard: MapDef = {
  id: "orchard",
  mud: 1,
  name: "The orchard",
  blurb: "Rows of apple trees on gentle terraces, and a ditch at the bottom.",
  w: 1600,
  h: 900,
  waterY: 858,
  windMax: 0.6,
  drink: "the ditch",
  twist: "Apple trees: a blast shakes the apples down on whoever is under them. Fallen apples are food.",
  orchard: 7,
  build(t, rnd) {
    const n = waves(rnd, [[620, 34], [260, 14], [90, 3]]);
    // Terraces: the ground steps down from the middle, each step with a low retaining wall.
    const step = 150 + rnd() * 40;
    const terrace = (x: number) => Math.floor(Math.abs(x - t.w / 2) / step) * 22;
    fillBelow(t, (x) => 590 + n(x) * 0.5 + terrace(x) + shore(x, t.w), SOIL);
    for (let k = 1; k * step < t.w / 2 - 60; k++) {
      for (const x of [t.w / 2 - k * step, t.w / 2 + k * step]) {
        const y = Math.min(top(t, x - 6), top(t, x + 6));
        if (y < this.waterY - 40) fillRect(t, x - 6, y - 8, x + 6, y + 30, HARD);
      }
    }
  },
};

const silo: MapDef = {
  id: "silo",
  // Battles here ran long: the water starts sooner.
  suddenDeathScale: 0.75,
  steel: true,
  name: "The grain silo",
  blurb: "A steel silo in the middle of the yard, far taller than anything else.",
  w: 1500,
  h: 900,
  waterY: 852,
  windMax: 0.8,
  drink: "the trough",
  twist: "The silo is steel: only a direct hit dents it. Lob over it, or dig under its feet.",
  build(t, rnd) {
    const n = waves(rnd, [[480, 28], [160, 9]]);
    fillBelow(t, (x) => 640 + n(x) + shore(x, t.w), SOIL);
    const cx = t.w / 2 + (rnd() - 0.5) * 60;
    const half = 52;
    const roof = 170 + rnd() * 40;
    // The body, then a cone of a roof.
    let base = t.h;
    for (let x = cx - half; x <= cx + half; x += 4) base = Math.min(base, top(t, x));
    fillRect(t, cx - half, roof, cx + half, base + 40, HARD);
    for (let i = 0; i < 40; i++) fillRect(t, cx - half + i * 1.3, roof - i, cx + half - i * 1.3, roof - i + 1, HARD);
    // Catwalks part way up each side, to stand on.
    for (const side of [-1, 1]) {
      const y = roof + 150 + rnd() * 120;
      const x0 = side < 0 ? cx - half - 60 : cx + half;
      fillRect(t, x0, y, x0 + 60, y + 7, HARD);
    }
    // Bales and a trough by the walls.
    for (let i = 0; i < 3; i++) {
      const x = 140 + rnd() * (t.w - 280);
      if (Math.abs(x - cx) < half + 80) continue;
      const y = top(t, x);
      fillRect(t, x - 30, y - 28, x + 30, y + 6, HARD);
    }
  },
};

const meadow: MapDef = {
  id: "meadow",
  honey: 4,
  hives: 3,
  name: "The beehive meadow",
  blurb: "Long grass and wild flowers over two low hills, with a stream between.",
  w: 1600,
  h: 900,
  waterY: 850,
  windMax: 0.65,
  drink: "the stream",
  twist: "Beehives: a blast lets the bees out, and they sting whoever is nearest. Honey on the ground is heavy going.",
  build(t, rnd) {
    const n = waves(rnd, [[560, 30], [190, 12], [70, 3]]);
    const hills = [t.w * (0.24 + rnd() * 0.08), t.w * (0.68 + rnd() * 0.08)];
    const stream = (hills[0] + hills[1]) / 2 + (rnd() - 0.5) * 60;
    fillBelow(t, (x) => 660 + n(x) - hills.reduce((sum, h) => sum + 110 * gauss((x - h) / 150), 0) + 230 * gauss((x - stream) / 60) + shore(x, t.w), SOIL);
    // A stone wall along one of the hills, to hide behind.
    const x = hills[rnd() < 0.5 ? 0 : 1] + (rnd() - 0.5) * 120;
    const y = Math.min(top(t, x - 40), top(t, x + 40));
    fillRect(t, x - 42, y - 30, x + 42, y + 12, HARD);
  },
};

export const MAPS: readonly MapDef[] = [barnyard, cornfield, henhouse, rooftop, pond, burrows, haystacks, winter, orchard, silo, meadow];

/** Where things stand in the training yard: the learner, the flag to walk to, the bale to jump, and the scarecrow. */
export const TRAINING_MARKS = { start: 250, flag: 335, bale: [380, 420] as const, target: 930 };

/** The tutorial's yard: flat, dry, and always the same. It borrows the barnyard's looks and is not on the list of fields. */
export const TRAINING: MapDef = {
  id: "training",
  name: "The training yard",
  blurb: "A flat yard, a hay bale and a scarecrow.",
  w: 1400,
  h: 900,
  waterY: 850,
  windMax: 0.6,
  drink: "the pond",
  twist: "",
  look: "barnyard",
  build(t) {
    const { bale, target } = TRAINING_MARKS;
    // The scarecrow stands on a low rise, so it can be seen from across the yard.
    fillBelow(t, (x) => 640 + 4 * Math.sin(x / 90) - 44 * gauss((x - target) / 120) + shore(x, t.w), SOIL);
    const y = Math.min(top(t, bale[0] + 4), top(t, bale[1] - 4));
    fillRect(t, bale[0], y - 22, bale[1], y + 10, HARD);
  },
};

/** Fields that are not on the list: the training yard and the challenges' little stages. */
const EXTRA = new Map<string, MapDef>([[TRAINING.id, TRAINING]]);

export function registerMap(def: MapDef) {
  EXTRA.set(def.id, def);
}

export function mapById(id: string): MapDef {
  return EXTRA.get(id) ?? MAPS.find((m) => m.id === id) ?? MAPS[0];
}

/** Which field's backdrop and ground to draw this one with. */
export const lookOf = (id: string) => mapById(id).look ?? id;
