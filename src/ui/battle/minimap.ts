import type { Chicken, Match } from "../../game";
import { TEAM_COLORS } from "../../render/teams";
import { type Camera, type View } from "../../render/camera";

// The minimap: the whole field, small, at the top of a battle. The ground's outline, the water, every
// bird that can be seen (the one whose turn it is ringed), shots in flight, and a box for the view.
// It is drawn a few times a second, and the ground's outline is only worked out again when it changes.

/** Columns the ground's outline is sampled at. */
const COLS = 120;

export class Minimap {
  private ctx: CanvasRenderingContext2D | null;
  private tops = new Float32Array(COLS + 1);
  private dirty = true;
  /** The minimap shows the field from this height down: the sky above it is empty. */
  private top: number;

  constructor(private canvas: HTMLCanvasElement, fieldHeight: number) {
    this.ctx = canvas.getContext("2d");
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(canvas.clientWidth * dpr) || 240;
    canvas.height = Math.round(canvas.clientHeight * dpr) || 68;
    this.top = fieldHeight * 0.3;
  }

  /** The ground has been dug or built on: work its outline out again next time. */
  groundChanged() {
    this.dirty = true;
  }

  draw(m: Match, cam: Camera, view: View, seen: (b: Chicken) => boolean) {
    const g = this.ctx;
    if (!g) return;
    const t = m.terrain;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const sx = W / t.w;
    const sy = H / (t.h - this.top);
    const Y = (y: number) => (y - this.top) * sy;
    if (this.dirty) {
      this.dirty = false;
      for (let c = 0; c <= COLS; c++) {
        const x = Math.min(t.w - 1, Math.floor((c * t.w) / COLS));
        let y = Math.floor(this.top);
        while (y < t.h && !t.solid[y * t.w + x]) y += 3;
        this.tops[c] = y;
      }
    }
    g.clearRect(0, 0, W, H);
    g.fillStyle = "rgba(43,26,18,0.6)";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#9a7048";
    g.beginPath();
    g.moveTo(0, H);
    for (let c = 0; c <= COLS; c++) g.lineTo((c * W) / COLS, Y(this.tops[c]));
    g.lineTo(W, H);
    g.closePath();
    g.fill();
    g.fillStyle = "rgba(91,166,201,0.85)";
    g.fillRect(0, Y(m.waterY), W, H);
    // What the camera is showing.
    const vw = view.w / cam.zoom;
    const vh = view.h / cam.zoom;
    g.strokeStyle = "rgba(255,246,227,0.85)";
    g.lineWidth = Math.max(1, W / 160);
    g.strokeRect((cam.x - vw / 2) * sx, Y(cam.y - vh / 2), vw * sx, vh * sy);
    const r = Math.max(2, W / 70);
    for (const b of m.birds) {
      if (!b.alive || !seen(b)) continue;
      const x = b.x * sx;
      const y = Y(b.y - 10);
      g.fillStyle = TEAM_COLORS[b.team];
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      if (b.id === m.active && m.phase !== "over") {
        g.strokeStyle = "#fff6e3";
        g.lineWidth = Math.max(1, r / 2);
        g.beginPath();
        g.arc(x, y, r * 1.9, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.fillStyle = "#fff6e3";
    for (const s of m.shots) g.fillRect(s.x * sx - r / 2, Y(s.y) - r / 2, r, r);
  }
}
