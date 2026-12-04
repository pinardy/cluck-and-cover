import { useEffect, useRef } from "react";
import { COLS, FIELD_H, FIELD_W, ROWS, decodeField } from "../game";
import { buildBackdrop } from "../render/backdrop";
import { thumbnail } from "./thumbs";

/** Flat colours for the ground in a small picture of a field, by its look: [soil, its top edge, built things]. */
export const TINTS: Record<string, [string, string, string]> = {
  barnyard: ["#8a5f3a", "#4f9a5f", "#c9a045"],
  cornfield: ["#6f452c", "#9a8a3a", "#c9a045"],
  henhouse: ["#c9a045", "#e6c668", "#7d4d30"],
  rooftop: ["#5b3a4a", "#5b3a4a", "#b5392c"],
  pond: ["#7a5a3a", "#5fa063", "#4f8f61"],
  burrows: ["#5a3b22", "#b98a5c", "#7d4d30"],
  haystacks: ["#7a5a33", "#8aa650", "#c9a045"],
  winter: ["#93a6ba", "#ffffff", "#b9dcec"],
  orchard: ["#8a5f3a", "#4f9a5f", "#7d4d30"],
  silo: ["#8a5f3a", "#4f9a5f", "#a9b2b9"],
  meadow: ["#9a7448", "#6fae4f", "#b5b0a2"],
};

/** Paints a hand-drawn field onto a canvas of any size: backdrop, ground, water. */
function paintField(canvas: HTMLCanvasElement, cells: Uint8Array, look: string, waterRow: number) {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext("2d")!;
  const scale = W / FIELD_W;
  const back = buildBackdrop(look, FIELD_W, scale);
  ctx.fillStyle = back.art.top;
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(back.far, 0, back.art.y0 * scale, W, back.h * scale);
  ctx.drawImage(back.mid, 0, back.art.y0 * scale, W, back.h * scale);
  const [soil, turf, built] = TINTS[look] ?? TINTS.barnyard;
  const cw = W / COLS;
  const ch = H / ROWS;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const v = cells[r * COLS + c];
      if (!v) continue;
      ctx.fillStyle = v === 2 ? built : r > 0 && cells[(r - 1) * COLS + c] ? soil : turf;
      ctx.fillRect(Math.floor(c * cw), Math.floor(r * ch), Math.ceil(cw), Math.ceil(ch));
    }
  }
  ctx.fillStyle = back.art.water[1];
  ctx.globalAlpha = 0.85;
  ctx.fillRect(0, waterRow * ch, W, H - waterRow * ch);
  ctx.globalAlpha = 1;
}

/** A hand-drawn field, small: the bottom half or so, where the ground is, at the same 2:1 as the other fields' pictures. */
export function FieldThumb({ code, width = 200 }: { code: string; width?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const height = Math.round(width / 2);
  useEffect(() => {
    const canvas = ref.current!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    return thumbnail(`field-${code}`, canvas, (onto) => {
      try {
        const f = decodeField(code);
        const full = document.createElement("canvas");
        full.width = onto.width;
        full.height = Math.round((onto.width * FIELD_H) / FIELD_W);
        paintField(full, f.cells, f.look, f.waterRow);
        onto.getContext("2d")!.drawImage(full, 0, onto.height - full.height);
      } catch {
        /* a broken code draws nothing */
      }
    });
  }, [code, width, height]);
  return <canvas ref={ref} className="map-thumb" style={{ width, height }} aria-hidden="true" />;
}
