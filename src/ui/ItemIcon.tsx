import { useEffect, useRef } from "react";
import type { ItemId } from "../game";
import { drawItemIcon } from "../render/things";

/** An item, drawn small by the same code that draws it on crates. */
export function ItemIcon({ item, size = 22 }: { item: ItemId | "duster"; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = canvas.height = size * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);
    ctx.translate(size / 2, size / 2);
    drawItemIcon(ctx, item, size * 0.9);
  }, [item, size]);
  return <canvas ref={ref} className="item-icon" style={{ width: size, height: size }} aria-hidden="true" />;
}
