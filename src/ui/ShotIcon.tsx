import { useEffect, useRef } from "react";
import type { ShotKind } from "../game";
import { drawShotKind } from "../render/things";

/** A shot, drawn small by the same code that draws it in the air. */
export function ShotIcon({ kind, size = 26 }: { kind: ShotKind; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = canvas.height = size * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);
    ctx.translate(size / 2, size / 2);
    const long = kind === "quill";
    ctx.rotate(long ? -0.5 : kind === "crow" || kind === "cheep" ? 0 : -0.35);
    drawShotKind(ctx, kind, long ? size * 0.14 : kind === "crow" || kind === "cheep" ? size * 0.3 : size * 0.28, 0);
  }, [kind, size]);
  return <canvas ref={ref} className="shot-icon" style={{ width: size, height: size }} aria-hidden="true" />;
}
