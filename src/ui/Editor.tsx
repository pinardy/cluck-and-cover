import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { COLS, FIELD_H, FIELD_W, MAPS, ROWS, WEAPONS, blankField, decodeField, decodePuzzle, encodeField, encodePuzzle, fieldRoom, puzzleChallenge, puzzleSetup, showMe, type Check, type ChickenDef, type CustomField, type FieldThing, type Puzzle, type ReplayData, type ThingKind, type Way } from "../game";
import { checkElsewhere, type Checking } from "./checker";
import { buildBackdrop } from "../render/backdrop";
import { TINTS } from "./FieldThumb";

// The field editor: paint ground and built things onto a grid, set the water line and the
// wind, pick which field's look to wear, and get a field code to keep, send or play.

type Brush = 1 | 2 | 3 | 0;
const BRUSHES: { v: Brush; label: string }[] = [
  { v: 1, label: "Ground" },
  { v: 2, label: "Built" },
  { v: 3, label: "Mud" },
  { v: 0, label: "Rubber" },
];
/** Things that can be set on a field, each with how many it may have. */
const THINGS: { kind: ThingKind; label: string; most: number; mark: string; color: string }[] = [
  { kind: "windmill", label: "Windmill", most: 3, mark: "W", color: "#8a6440" },
  { kind: "spring", label: "Springboard", most: 4, mark: "S", color: "#dc5038" },
  { kind: "bale", label: "Round bale", most: 5, mark: "B", color: "#f0c24f" },
  { kind: "hill", label: "Hill flag", most: 1, mark: "H", color: "#fff6e3" },
  { kind: "hole", label: "Golf hole", most: 1, mark: "G", color: "#7fd0a0" },
];

/** One step of undo: the ground and the things on it. */
interface Snap {
  cells: Uint8Array;
  things: FieldThing[];
}

const SIZES = [
  { r: 3, label: "Fine" },
  { r: 7, label: "Medium" },
  { r: 14, label: "Broad" },
];

/** Starting shapes. */
function starter(kind: "hill" | "flat" | "islands" | "empty", look: string): CustomField {
  const f = blankField(look);
  if (kind === "hill") return f;
  f.cells.fill(0);
  for (let c = 0; c < COLS; c++) {
    let top = ROWS;
    if (kind === "flat") top = 165;
    if (kind === "islands") {
      const k = (c / COLS) * 4;
      const near = Math.abs(k - Math.floor(k) - 0.5);
      top = near < 0.34 ? Math.round(150 + near * 60) : ROWS;
    }
    for (let r = top; r < ROWS; r++) f.cells[r * COLS + c] = 1;
  }
  return f;
}

interface Props {
  /** A field to open, or null for a new one. */
  start: { name: string; code: string } | null;
  /** Fields saved before, to open one. */
  saved: { name: string; code: string }[];
  onSave(name: string, code: string, was: string | null): void;
  onDelete(code: string): void;
  /** Try the field out: as a battle, as king of the hill (it has a hill flag), or as a golf hole (it has a hole). */
  onPlay(code: string, name: string, how: "battle" | "hill" | "golf"): void;
  /** Play a puzzle made here, and keep it. */
  onPuzzle(code: string): void;
  /** Watch a way through a puzzle made here, then come back to it. */
  onWatch(data: ReplayData, code: string): void;
  /** A puzzle to open for editing. */
  puzzle?: string;
  /** Birds that can be picked for a puzzle. */
  birds: ChickenDef[];
  onBack(): void;
}

type Place = "bird" | "dummy" | "drum";
const PLACES: { v: Place; label: string }[] = [
  { v: "bird", label: "Your bird" },
  { v: "dummy", label: "Dummy" },
  { v: "drum", label: "Feed drum" },
];

/** How long "Check it" looks for a way through before giving up. */
const CHECK_SECONDS = 30;

type CheckState = { code: string } & ({ state: "looking" } | { state: "done"; check: Check } | { state: "failed" });

export function Editor({ start, saved: list, onSave, onDelete, onPlay, onPuzzle, onWatch, puzzle: openPuzzle, birds, onBack }: Props) {
  const firstPuzzle = (() => {
    try {
      return openPuzzle ? decodePuzzle(openPuzzle) : null;
    } catch {
      return null;
    }
  })();
  /** Drawing the ground, or setting a puzzle on it. */
  const [mode, setMode] = useState<"field" | "puzzle">(openPuzzle !== undefined ? "puzzle" : "field");
  const [pz, setPz] = useState<Omit<Puzzle, "field">>(
    firstPuzzle ?? { name: "", brief: "", bird: "henrietta", ammo: 1, throws: 2, wind: 0, at: 300, dummies: [1000], dummyHp: 50, drums: [] },
  );
  const [place, setPlace] = useState<Place>("dummy");
  const [field, setField] = useState<CustomField>(() => {
    if (firstPuzzle) return decodeField(firstPuzzle.field);
    if (start) {
      try {
        return decodeField(start.code);
      } catch {
        /* fall through to a fresh field */
      }
    }
    return blankField("barnyard");
  });
  const [name, setName] = useState(start?.name ?? "");
  const [brush, setBrush] = useState<Brush>(1);
  /** A thing to set down instead of painting. */
  const [thing, setThing] = useState<ThingKind | null>(null);
  const [size, setSize] = useState(7);
  const [version, setVersion] = useState(0);
  const [room, setRoom] = useState<{ left: number; right: number; spots: { x: number; y: number }[] } | null>(null);
  /** Under the pointer, in cells, for the brush's outline. */
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  /** How far in: 1 shows the whole field; 2 and 3 scroll, with the Move tool to get about. */
  const [zoom, setZoom] = useState(1);
  const [panning, setPanning] = useState(false);
  const redoRef = useRef<Snap[]>([]);
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState(start?.code ?? null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const groundRef = useRef<HTMLCanvasElement | null>(null);
  const backRef = useRef<{ look: string; canvas: HTMLCanvasElement } | null>(null);
  const undoRef = useRef<Snap[]>([]);
  /** The field as it is now, cells and things, for undo. */
  const snap = (): Snap => ({ cells: field.cells.slice(), things: [...(field.things ?? [])] });
  const drawing = useRef<{ x: number; y: number } | null>(null);

  const code = encodeField(field);

  // The picture: backdrop for the look, then the ground cells, then the water.
  const paint = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = canvas.width;
    const H = canvas.height;
    const ctx = canvas.getContext("2d")!;
    if (!backRef.current || backRef.current.look !== field.look) {
      const scale = W / FIELD_W;
      const back = buildBackdrop(field.look, FIELD_W, scale);
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const b = c.getContext("2d")!;
      b.fillStyle = back.art.top;
      b.fillRect(0, 0, W, H);
      b.drawImage(back.far, 0, back.art.y0 * scale, W, back.h * scale);
      b.drawImage(back.mid, 0, back.art.y0 * scale, W, back.h * scale);
      backRef.current = { look: field.look, canvas: c };
      (backRef.current as unknown as { water: string }).water = back.art.water[1];
    }
    ctx.drawImage(backRef.current.canvas, 0, 0);

    const g = (groundRef.current ??= document.createElement("canvas"));
    g.width = COLS;
    g.height = ROWS;
    const gx = g.getContext("2d")!;
    const img = gx.createImageData(COLS, ROWS);
    const [soil, turf, built] = (TINTS[field.look] ?? TINTS.barnyard).map(hex);
    for (let i = 0; i < field.cells.length; i++) {
      const v = field.cells[i];
      if (!v) continue;
      const rgb = v === 2 ? built : v === 3 ? [92, 61, 39] : i >= COLS && field.cells[i - COLS] ? soil : turf;
      img.data[i * 4] = rgb[0];
      img.data[i * 4 + 1] = rgb[1];
      img.data[i * 4 + 2] = rgb[2];
      img.data[i * 4 + 3] = 255;
    }
    gx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(g, 0, 0, W, H);

    const wy = (field.waterRow / ROWS) * H;
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = (backRef.current as unknown as { water: string }).water ?? "#4f8fb0";
    ctx.fillRect(0, wy, W, H - wy);
    ctx.globalAlpha = 1;
    // The middle, where the two squads' halves meet.
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, wy);
    ctx.stroke();
    ctx.setLineDash([]);

    // Where birds could stand: small markers, so a field can be checked by eye.
    const sx = W / FIELD_W;
    const sy = H / FIELD_H;
    for (const p of room?.spots ?? []) {
      ctx.fillStyle = "rgba(255,246,227,0.9)";
      ctx.strokeStyle = "rgba(43,26,18,0.9)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x * sx, p.y * sy - 2);
      ctx.lineTo(p.x * sx - 5, p.y * sy - 11);
      ctx.lineTo(p.x * sx + 5, p.y * sy - 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // The puzzle: the bird, the dummies and the drums, where they will stand.
    if (mode === "puzzle") {
      const ground = (x: number) => {
        const c = Math.max(0, Math.min(COLS - 1, Math.floor(x / (FIELD_W / COLS))));
        for (let r = 0; r < ROWS; r++) if (field.cells[r * COLS + c]) return (r * FIELD_H) / ROWS;
        return FIELD_H;
      };
      const mark = (x: number, color: string, label: string, r: number) => {
        const y = ground(x) * sy;
        ctx.fillStyle = color;
        ctx.strokeStyle = "#2b1a12";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x * sx, y - r, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#2b1a12";
        ctx.font = `700 ${Math.round(r * 1.1)}px Fredoka, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, x * sx, y - r + 1);
      };
      const r = Math.max(8, W / 90);
      for (const x of pz.drums) mark(x, "#4f8fb0", "D", r * 0.85);
      pz.dummies.forEach((x) => mark(x, pz.foe === "bully" ? "#3f6a8c" : pz.foe === "lobber" ? "#6a8c3f" : "#d8b77a", pz.foe === "bully" ? "!" : pz.foe === "lobber" ? "◠" : "×", r));
      mark(pz.at, "#f0c33c", "★", r * 1.1);
    }

    // Things set on the field: a lettered marker on the ground at each.
    if (mode === "field") {
      const ground = (x: number) => {
        const c = Math.max(0, Math.min(COLS - 1, Math.floor(x / (FIELD_W / COLS))));
        for (let r = 0; r < ROWS; r++) if (field.cells[r * COLS + c]) return (r * FIELD_H) / ROWS;
        return FIELD_H;
      };
      const r = Math.max(7, W / 100);
      for (const t of field.things ?? []) {
        const def = THINGS.find((d) => d.kind === t.kind)!;
        const y = ground(t.x) * sy;
        ctx.fillStyle = def.color;
        ctx.strokeStyle = "#2b1a12";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(t.x * sx - r, y - r * 2.2, r * 2, r * 2, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#2b1a12";
        ctx.font = `700 ${Math.round(r * 1.2)}px Fredoka, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(def.mark, t.x * sx, y - r * 1.2);
      }
    }

    // The brush, under the pointer.
    if (cursor && !panning && mode === "field" && !thing) {
      const cw = W / COLS;
      ctx.strokeStyle = brush === 0 ? "#ffb4a6" : "#fff6e3";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(cursor.x * cw, cursor.y * cw, size * cw, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  };

  // Size the canvas to its box, at the field's own shape.
  useEffect(() => {
    const canvas = canvasRef.current!;
    const fit = () => {
      const w = canvas.clientWidth;
      // Zoomed in, the cells are big already: keep the canvas from growing huge.
      const dpr = Math.min(2, window.devicePixelRatio || 1, 2400 / Math.max(1, w));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(((w * FIELD_H) / FIELD_W) * dpr);
      backRef.current = null;
      paint();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(paint);

  // Check there is room to stand a little after each change.
  useEffect(() => {
    const t = window.setTimeout(() => setRoom(fieldRoom(code)), 250);
    return () => window.clearTimeout(t);
  }, [code]);

  const change = (fn: (f: CustomField) => CustomField) => setField((f) => fn(f));

  const cellAt = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * COLS, y: ((e.clientY - rect.top) / rect.height) * ROWS };
  };

  const dab = (cells: Uint8Array, cx: number, cy: number) => {
    const r = size;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(ROWS - 1, Math.ceil(cy + r)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(COLS - 1, Math.ceil(cx + r)); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) cells[y * COLS + x] = brush;
      }
    }
  };

  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    change((f) => {
      const cells = f.cells.slice();
      const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / Math.max(1, size / 2)));
      for (let i = 0; i <= steps; i++) dab(cells, from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
      return { ...f, cells };
    });
  };

  /** Moving about a zoomed field with a mouse (fingers scroll it by themselves). */
  const pan = useRef<{ x: number; y: number; sl: number; st: number } | null>(null);
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (panning) {
      if (e.pointerType === "mouse") {
        const box = e.currentTarget.parentElement!;
        pan.current = { x: e.clientX, y: e.clientY, sl: box.scrollLeft, st: box.scrollTop };
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      return;
    }
    if (mode === "puzzle") {
      // A tap puts the chosen piece down where it was tapped (or takes away a dummy or drum tapped on).
      const x = Math.round((cellAt(e).x * FIELD_W) / COLS);
      const near = (list: number[]) => list.findIndex((d) => Math.abs(d - x) < 24);
      setPz((p) => {
        if (place === "bird") return { ...p, at: x };
        if (place === "dummy") {
          const i = near(p.dummies);
          if (i >= 0) return p.dummies.length > 1 ? { ...p, dummies: p.dummies.filter((_, k) => k !== i) } : p;
          return p.dummies.length < 6 ? { ...p, dummies: [...p.dummies, x] } : p;
        }
        const i = near(p.drums);
        if (i >= 0) return { ...p, drums: p.drums.filter((_, k) => k !== i) };
        return p.drums.length < 6 ? { ...p, drums: [...p.drums, x] } : p;
      });
      return;
    }
    if (thing) {
      // A tap sets the chosen thing down, or takes away one tapped on; a one-of-a-kind thing moves.
      const x = Math.round((cellAt(e).x * FIELD_W) / COLS);
      const def = THINGS.find((d) => d.kind === thing)!;
      undoRef.current = [...undoRef.current.slice(-19), snap()];
      redoRef.current = [];
      change((f) => {
        const list = f.things ?? [];
        const near = list.findIndex((t) => t.kind === thing && Math.abs(t.x - x) < 24);
        if (near >= 0) return { ...f, things: list.filter((_, k) => k !== near) };
        const same = list.filter((t) => t.kind === thing);
        if (def.most === 1) return { ...f, things: [...list.filter((t) => t.kind !== thing), { kind: thing, x }] };
        return same.length < def.most ? { ...f, things: [...list, { kind: thing, x }] } : f;
      });
      setVersion((v) => v + 1);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    undoRef.current = [...undoRef.current.slice(-19), snap()];
    redoRef.current = [];
    const at = cellAt(e);
    drawing.current = at;
    stroke(at, at);
  };
  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pan.current) {
      const box = e.currentTarget.parentElement!;
      box.scrollLeft = pan.current.sl - (e.clientX - pan.current.x);
      box.scrollTop = pan.current.st - (e.clientY - pan.current.y);
      return;
    }
    const at = cellAt(e);
    setCursor(at);
    if (!drawing.current) return;
    stroke(drawing.current, at);
    drawing.current = at;
  };
  const up = () => {
    pan.current = null;
    drawing.current = null;
    setVersion((v) => v + 1);
  };

  const undo = () => {
    const last = undoRef.current.pop();
    if (last) {
      redoRef.current.push(snap());
      change((f) => ({ ...f, cells: last.cells, things: last.things }));
    }
    setVersion((v) => v + 1);
  };
  const redo = () => {
    const next = redoRef.current.pop();
    if (next) {
      undoRef.current.push(snap());
      change((f) => ({ ...f, cells: next.cells, things: next.things }));
    }
    setVersion((v) => v + 1);
  };

  // Ctrl+Z and Ctrl+Shift+Z (or Ctrl+Y), for a keyboard.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).tagName === "INPUT") return;
      if (e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const reset = (kind: "hill" | "flat" | "islands" | "empty") => {
    undoRef.current = [...undoRef.current.slice(-19), snap()];
    setField((f) => ({ ...starter(kind, f.look), waterRow: f.waterRow, wind: f.wind }));
  };

  const fits = room ? room.left >= 4 && room.right >= 4 : true;
  const title = name.trim() || "Untitled field";

  const save = () => {
    onSave(title, code, saved);
    setSaved(code);
    setNote("Saved. It is on the field list for quick battles and free-for-alls.");
  };

  const copy = () => {
    navigator.clipboard?.writeText(code).then(
      () => setNote("Field code copied. Anyone can paste it into “Have a field code?” to play it."),
      () => setNote("Copying was blocked. Select the code below and copy it by hand."),
    );
  };

  void version;

  const puzzleCode = encodePuzzle({ ...pz, name: pz.name.trim() || "Untitled puzzle", field: code });
  const copyPuzzle = () => {
    navigator.clipboard?.writeText(puzzleCode).then(
      () => setNote("Puzzle code copied. Anyone can paste it under Challenges to play it."),
      () => setNote("Copying was blocked."),
    );
  };

  // Check it: a search for a way through, on a thread of its own. Its answer is for the puzzle as it
  // was when asked; change the puzzle and the answer goes, and so does a search still running.
  const [check, setCheck] = useState<CheckState | null>(null);
  const checking = useRef<Checking | null>(null);
  const stopChecking = () => {
    checking.current?.cancel();
    checking.current = null;
  };
  useEffect(() => stopChecking, []);
  useEffect(() => {
    if (check && check.code !== puzzleCode) {
      stopChecking();
      setCheck(null);
    }
  }, [puzzleCode, check]);
  const startCheck = () => {
    stopChecking();
    const asked = puzzleCode;
    const job = checkElsewhere(decodePuzzle(asked), asked, CHECK_SECONDS * 1000);
    checking.current = job;
    setCheck({ code: asked, state: "looking" });
    job.result.then(
      (found) => checking.current === job && setCheck({ code: asked, state: "done", check: found }),
      () => checking.current === job && setCheck({ code: asked, state: "failed" }),
    );
  };
  const watch = (way: Way) => {
    const p = decodePuzzle(puzzleCode);
    const c = { ...puzzleChallenge(p, puzzleCode), way };
    const data = showMe(c, puzzleSetup(c, p));
    if (data) onWatch(data, puzzleCode);
  };

  return (
    <div className="setup editor">
      <header className="setup-head">
        <button className="link" onClick={onBack}>Back</button>
        <h2>Field editor</h2>
      </header>
      <div className="setup-body">
        <div className="editor-canvas" data-zoom={zoom} data-pan={panning ? "" : undefined}>
          <canvas
            ref={canvasRef}
            style={{ width: `${zoom * 100}%` }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onPointerLeave={() => setCursor(null)}
            aria-label="The field. Drag to paint with the brush chosen below."
          />
        </div>
        <p className={`fine room ${fits ? "" : "error"}`} role="status">
          {!room ? "Checking for room to stand…"
            : fits ? `Room to stand: ${room.left} places on the left, ${room.right} on the right.`
            : `Not enough level ground: each half needs at least 4 places to stand, above the water (left ${room.left}, right ${room.right}).`}
        </p>
        <div className="seg editor-mode" role="tablist" aria-label="What to edit">
          <button role="tab" className={`chip ${mode === "field" ? "on" : ""}`} aria-selected={mode === "field"} onClick={() => setMode("field")}>Draw the ground</button>
          <button role="tab" className={`chip ${mode === "puzzle" ? "on" : ""}`} aria-selected={mode === "puzzle"} onClick={() => setMode("puzzle")}>Make a puzzle</button>
        </div>
        {mode === "puzzle" ? (
          <div className="puzzle-panel">
            <p className="fine">Tap the field to put things down: your bird (★), straw dummies (×, or ! for bullies and ◠ for lobbers; tap one again to take it away) and feed drums (D). The player has to put every dummy down, or in the water. Check it looks for a way through.</p>
            <div className="seg" role="group" aria-label="What to put down">
              {PLACES.map((p) => (
                <button key={p.v} className={`chip ${place === p.v ? "on" : ""}`} aria-pressed={place === p.v} onClick={() => setPlace(p.v)}>{p.label}</button>
              ))}
            </div>
            <div className="editor-rows">
              <label>
                <span>The bird</span>
                <select value={pz.bird} onChange={(e) => setPz({ ...pz, bird: e.target.value })}>
                  {birds.map((b) => <option key={b.id} value={b.id}>{b.name} ({WEAPONS[b.signature].name})</option>)}
                </select>
              </label>
              <label>
                <span>Throws: {pz.throws}</span>
                <input type="range" min={1} max={6} value={pz.throws} onChange={(e) => setPz({ ...pz, throws: Number(e.target.value) })} />
              </label>
              <label>
                <span>Signature shots: {pz.ammo}</span>
                <input type="range" min={0} max={4} value={pz.ammo} onChange={(e) => setPz({ ...pz, ammo: Number(e.target.value) })} />
              </label>
              <label>
                <span>Wind: {pz.wind === 0 ? "none" : `${Math.abs(Math.round(pz.wind * 10))} to the ${pz.wind < 0 ? "left" : "right"}`}</span>
                <input type="range" min={-10} max={10} value={Math.round(pz.wind * 10)} onChange={(e) => setPz({ ...pz, wind: Number(e.target.value) / 10 })} />
              </label>
              <div className="seg wide" role="group" aria-label="What the dummies do">
                <button className={`chip ${!pz.foe ? "on" : ""}`} aria-pressed={!pz.foe} onClick={() => setPz({ ...pz, foe: undefined })}>Dummies stand still</button>
                <button className={`chip ${pz.foe === "bully" ? "on" : ""}`} aria-pressed={pz.foe === "bully"} onClick={() => setPz({ ...pz, foe: "bully" })} title="Straw bullies walk at the bird on their turn and peck it. Too heavy to knock far, never dizzy; honey and frost still stop them.">Straw bullies fight back</button>
                <button className={`chip ${pz.foe === "lobber" ? "on" : ""}`} aria-pressed={pz.foe === "lobber"} onClick={() => setPz({ ...pz, foe: "lobber" })} title="Straw lobbers stay put and lob an egg at the bird on their turn: high, and allowing for the wind. A roof over the bird catches it.">Straw lobbers throw back</button>
              </div>
              <label>
                <span>{pz.foe === "bully" ? "Bully" : pz.foe === "lobber" ? "Lobber" : "Dummy"} health: {pz.dummyHp}</span>
                <input type="range" min={20} max={150} step={10} value={pz.dummyHp} onChange={(e) => setPz({ ...pz, dummyHp: Number(e.target.value) })} />
              </label>
              <label>
                <span>Puzzle name</span>
                <input value={pz.name} maxLength={40} placeholder="Untitled puzzle" onChange={(e) => setPz({ ...pz, name: e.target.value })} />
              </label>
              <label className="wide">
                <span>What to do (optional)</span>
                <input value={pz.brief} maxLength={200} placeholder="Say how many dummies, and any clue" onChange={(e) => setPz({ ...pz, brief: e.target.value })} />
              </label>
            </div>
            <CheckNote check={check} throws={pz.throws} onCancel={() => { stopChecking(); setCheck(null); }} onWatch={watch} />
          </div>
        ) : (
        <>
        <div className="editor-tools">
          <div className="seg" role="group" aria-label="Brush">
            {BRUSHES.map((b) => (
              <button key={b.v} className={`chip ${brush === b.v && !thing ? "on" : ""}`} aria-pressed={brush === b.v && !thing} onClick={() => { setBrush(b.v); setThing(null); }}>
                {b.label}
              </button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="Things to set down">
            {THINGS.map((t) => (
              <button key={t.kind} className={`chip ${thing === t.kind ? "on" : ""}`} aria-pressed={thing === t.kind} title={`Tap the field to set a ${t.label.toLowerCase()} down (at most ${t.most}); tap one to take it away.`} onClick={() => setThing(thing === t.kind ? null : t.kind)}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="Brush size">
            {SIZES.map((s) => (
              <button key={s.r} className={`chip ${size === s.r ? "on" : ""}`} aria-pressed={size === s.r} onClick={() => setSize(s.r)}>
                {s.label}
              </button>
            ))}
          </div>
          <button className="chip" onClick={undo} disabled={!undoRef.current.length}>Undo</button>
          <button className="chip" onClick={redo} disabled={!redoRef.current.length}>Redo</button>
          <div className="seg" role="group" aria-label="Zoom">
            {[1, 2, 3].map((z) => (
              <button key={z} className={`chip ${zoom === z ? "on" : ""}`} aria-pressed={zoom === z} onClick={() => { setZoom(z); if (z === 1) setPanning(false); }}>
                {z}×
              </button>
            ))}
            {zoom > 1 && (
              <button className={`chip ${panning ? "on" : ""}`} aria-pressed={panning} onClick={() => setPanning(!panning)} title="Drag to move about instead of painting">
                Move
              </button>
            )}
          </div>
        </div>
        <p className="fine">Ground can be dug out by shots; built things (planks, stone, roofing) stand up to everything but a direct hit.</p>
        <div className="editor-rows">
          <label>
            <span>Water line</span>
            <input type="range" min={120} max={ROWS - 4} value={field.waterRow} onChange={(e) => change((f) => ({ ...f, waterRow: Number(e.target.value) }))} />
          </label>
          <label>
            <span>Wind</span>
            <input type="range" min={0} max={10} value={Math.round(field.wind * 10)} onChange={(e) => change((f) => ({ ...f, wind: Number(e.target.value) / 10 }))} />
          </label>
          <label>
            <span>Look</span>
            <select value={field.look} onChange={(e) => change((f) => ({ ...f, look: e.target.value }))}>
              {MAPS.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Start again from</span>
            <select value="" onChange={(e) => e.target.value && reset(e.target.value as "hill")}>
              <option value="">Choose…</option>
              <option value="hill">A gentle hill</option>
              <option value="flat">Flat ground</option>
              <option value="islands">Four islands</option>
              <option value="empty">Nothing at all</option>
            </select>
          </label>
          {list.length > 0 && (
            <label>
              <span>Open a saved field</span>
              <select
                value=""
                onChange={(e) => {
                  const f = list[Number(e.target.value)];
                  if (!f) return;
                  try {
                    undoRef.current = [];
                    setField(decodeField(f.code));
                    setName(f.name);
                    setSaved(f.code);
                    setNote("");
                  } catch {
                    setNote("That saved field could not be read.");
                  }
                }}
              >
                <option value="">Choose…</option>
                {list.map((f, i) => (
                  <option key={i} value={i}>{f.name}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            <span>Name</span>
            <input value={name} maxLength={24} placeholder="Untitled field" onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
        {saved && list.some((f) => f.code === saved) && (
          <p className="fine">
            Saved as “{list.find((f) => f.code === saved)!.name}”.{" "}
            <button
              className="link inline"
              onClick={() => {
                if (!window.confirm("Delete this field from your saved fields? Its code still works if you have it.")) return;
                onDelete(saved);
                setSaved(null);
                setNote("Deleted from your saved fields.");
              }}
            >
              Delete it
            </button>
          </p>
        )}
        </>
        )}
        <details className="code-details">
          <summary>Field code</summary>
          <textarea className="code-box" readOnly value={code} onFocus={(e) => e.currentTarget.select()} />
        </details>
        {note && <p className="fine" role="status">{note}</p>}
      </div>
      {mode === "puzzle" ? (
        <footer className="setup-foot">
          <button className="big ghost" onClick={copyPuzzle}>Copy the puzzle code</button>
          <button className="big ghost" onClick={startCheck} disabled={check?.state === "looking"} title={`Looks for a way through, for up to ${CHECK_SECONDS} seconds`}>Check it</button>
          <button className="big" onClick={() => onPuzzle(puzzleCode)}>Try the puzzle</button>
        </footer>
      ) : (
      <footer className="setup-foot">
        <button className="big ghost" onClick={copy}>Copy the code</button>
        <button className="big ghost" onClick={save}>Save</button>
        {field.things?.some((t) => t.kind === "hole") && (
          <button className="big ghost" onClick={() => { save(); onPlay(code, title, "golf"); }}>Play the hole</button>
        )}
        {field.things?.some((t) => t.kind === "hill") && (
          <button className="big ghost" disabled={!fits} onClick={() => { save(); onPlay(code, title, "hill"); }}>King of the hill</button>
        )}
        <button className="big" disabled={!fits} onClick={() => { save(); onPlay(code, title, "battle"); }}>Play it</button>
      </footer>
      )}
    </div>
  );
}

/** What Check it has to say: still looking, a way through to watch, or none found (and why that may not be the last word). */
function CheckNote({ check, throws, onCancel, onWatch }: { check: CheckState | null; throws: number; onCancel(): void; onWatch(way: Way): void }) {
  if (!check) return null;
  if (check.state === "looking") {
    return (
      <p className="fine check-note" role="status">
        Looking for a way through (up to {CHECK_SECONDS} seconds)…{" "}
        <button className="link" onClick={onCancel}>Stop</button>
      </p>
    );
  }
  if (check.state === "failed") return <p className="fine check-note error" role="status">This browser would not run the check. The puzzle can still be tried by hand.</p>;
  const { way, stopped } = check.check;
  if (way) {
    const n = way.length;
    const walks = way.some((w) => w[4]);
    return (
      <p className="fine check-note" role="status">
        ✓ There is a way through in {n} throw{n === 1 ? "" : "s"}{walks ? ", with a walk first" : ""}
        {n < throws ? `, fewer than the ${throws} allowed` : ""}.{" "}
        <button className="link" onClick={() => onWatch(way)}>Show me</button>
      </p>
    );
  }
  return (
    <p className="fine check-note" role="status">
      {stopped
        ? `No way through found in ${CHECK_SECONDS} seconds of looking. It may still be possible: the search gives up on hard ones.`
        : "No way through found. The search tries every throw from where the bird stands, with or without a walk first, but not items, spin, jumps or tricks with time, so there may be a way it missed."}
    </p>
  );
}

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
