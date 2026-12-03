import { useEffect, useRef } from "react";
import { DIRT, HARD, lookOf, makeRandom, mapById } from "../game";
import { makeTerrain } from "../game/terrain";
import { buildBackdrop } from "../render/backdrop";
import { TINTS } from "./FieldThumb";
import { thumbnail } from "./thumbs";

// A small picture of a battlefield: its real backdrop, and ground built by the real recipe.

/** Paints a field, small, onto a canvas of any size: the part of it where the ground is. */
function paintMap(canvas: HTMLCanvasElement, mapId: string) {
  const W = canvas.width;
  const H = canvas.height;
  const map = mapById(mapId);
  const ctx = canvas.getContext("2d")!;
  const t = makeTerrain(map.w, map.h);
  map.build(t, makeRandom(7));
  // Show the part of the map where the ground is: the bottom five-ninths or so.
  const scale = W / map.w;
  const top = map.h - H / scale;
  const look = lookOf(mapId);
  const back = buildBackdrop(look, map.w, scale);
  ctx.fillStyle = back.art.top;
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(back.far, 0, (back.art.y0 - top) * scale, W, back.h * scale);
  ctx.drawImage(back.mid, 0, (back.art.y0 - top) * scale, W, back.h * scale);
  const [soil, turf, built] = TINTS[look] ?? TINTS.barnyard;
  const tint = (hex: string) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  const colours = [tint(soil), tint(turf), tint(built), tint(back.art.water[1])];
  const image = ctx.getImageData(0, 0, W, H);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= t.w || y >= t.h ? 0 : t.solid[y * t.w + x]);
  for (let py = 0; py < H; py++) {
    const wy = Math.round(top + py / scale);
    for (let px = 0; px < W; px++) {
      const wx = Math.round(px / scale);
      const material = at(wx, wy);
      let c: number[] | null = null;
      if (material) c = material === HARD ? colours[2] : material === DIRT ? colours[0] : at(wx, Math.round(wy - 5 / scale)) ? colours[0] : colours[1];
      else if (wy > map.waterY) c = colours[3];
      if (c) {
        const i = (py * W + px) * 4;
        image.data[i] = c[0];
        image.data[i + 1] = c[1];
        image.data[i + 2] = c[2];
        image.data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
}

export function MapThumb({ mapId, width = 200 }: { mapId: string; width?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const height = Math.round(width * 0.5);
  useEffect(() => {
    const canvas = ref.current!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    return thumbnail(`map-${mapId}`, canvas, (onto) => paintMap(onto, mapId));
  }, [mapId, width, height]);
  return <canvas ref={ref} className="map-thumb" style={{ width, height }} aria-hidden="true" />;
}
