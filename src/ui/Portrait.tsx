import { useEffect, useRef } from "react";
import type { ChickenDef } from "../game";
import { REST, drawChicken, type Eye } from "../render/chicken";

/** A chicken standing still, drawn by the same code that draws it in the battle. */
export function Portrait({ def, size = 72, eye = "open", flip = false }: { def: ChickenDef; size?: number; eye?: Eye; flip?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = canvas.height = size * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);
    // Every breed is drawn to the same scale, so a chick looks like a chick beside a rooster.
    const scale = (size * 0.9) / 124;
    ctx.translate(size / 2 - (flip ? -1 : 1) * 4 * scale, size * 0.96);
    ctx.scale(flip ? -scale : scale, scale);
    drawChicken(ctx, def, { ...REST, eye });
  }, [def, size, eye, flip]);
  return <canvas ref={ref} style={{ width: size, height: size }} aria-hidden="true" />;
}
