import type { MutableRefObject } from "react";
import { bodyOf, ITEM_IDS, type ItemId, type Match } from "../../game";
import { screenToWorld, worldToScreen, type Camera, type View } from "../../render/camera";
import { unlockAudio } from "../../sounds";
import { keyMap, padFor, padMap, type Action } from "../controls";
import type { Prefs } from "../settings";
import type { Tutor } from "../tutorial";
import type { Held, Hud } from "./hud";

// How a person plays a battle: fingers and the mouse on the field, the keyboard, and a gamepad. Each
// turns what the person does into what the battle's loop reads (the keys held, a shot picked, a
// place aimed at) or into a move of the camera. None of them steps the battle itself.

/** What the input may read of the battle and ask of it. */
export interface Kit {
  m: Match;
  cam: Camera;
  view: View;
  held: MutableRefObject<Held>;
  prefsRef: MutableRefObject<Prefs | undefined>;
  tutor: Tutor | null;
  demo: boolean;
  /** The opening sweep is still going: any touch or key ends it. */
  introOn(): boolean;
  endIntro(): void;
  /** What the person can do on this turn: aim and throw, retreat, or nothing. */
  turnMode(): "turn" | "retreat" | null;
  human(): boolean;
  zoomAbout(sx: number, sy: number, by: number, byHand?: boolean): void;
  /** The person has moved the view: it stays where they put it a while. */
  takeOver(): void;
  /** The bird under a point on the screen, or -1. */
  birdUnder(sx: number, sy: number): number;
  /** Open a bird's card. */
  look(id: number): void;
  /** Does what a key or button is for, as the player has set them. */
  doAction(act: Action): void;
}

/** Actions that last as long as their key is held. */
const HELD = new Set<Action>(["left", "right", "up", "down", "fire"]);

/** How far back a full slingshot pull is, in screen pixels. */
const SLING_FULL = 150;

/**
 * The field itself: drag from the bird to aim, drag anywhere else to look around, pinch or wheel to
 * zoom, tap a bird to see its card. Practice can ask for the next tap to place the dummy.
 */
export function fieldInput(canvas: HTMLCanvasElement, k: Kit, placing: { on(): boolean; done(): void }) {
  const { m, cam, view, held, prefsRef, tutor, demo, human, zoomAbout, takeOver, birdUnder, look } = k;
  const pointers = new Map<number, { x: number; y: number; x0: number; y0: number; t0: number; aim: boolean; held?: boolean }>();
  let pinch = 0;
  const local = (e: PointerEvent | WheelEvent) => {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const aimAt = (sx: number, sy: number) => {
    const b = m.birds[m.active];
    const p = screenToWorld(cam, view, sx, sy);
    const dx = p.x - b.x;
    const dy = b.y - bodyOf(b).centre - p.y;
    if (Math.hypot(dx, dy) < 10) return;
    held.current.aimAt = { elevation: Math.atan2(dy, Math.abs(dx)), facing: dx >= 0 ? 1 : -1 };
  };
  const state = {
    /** Slingshot aiming: where the band is pulled back to (on the field), and how hard it would throw; null when not pulling. */
    sling: null as { x: number; y: number; power: number } | null,
    /** Whether a finger or the mouse is down on the field: the camera leaves it be meanwhile. */
    busy: () => pointers.size > 0,
    dispose,
  };
  const pull = (sx: number, sy: number) => {
    const b = m.birds[m.active];
    const at = worldToScreen(cam, view, b.x, b.y - bodyOf(b).centre);
    // The throw goes the other way from the pull.
    const dx = at.x - sx;
    const dy = at.y - sy;
    const length = Math.hypot(dx, dy);
    const power = Math.min(1, length / SLING_FULL);
    if (length > 10) held.current.aimAt = { elevation: Math.atan2(-dy, Math.abs(dx)), facing: dx >= 0 ? 1 : -1 };
    const p = screenToWorld(cam, view, sx, sy);
    state.sling = { x: p.x, y: p.y, power };
  };
  /** Holding a finger still on a bird opens its card. */
  let pressing = 0;
  const down = (e: PointerEvent) => {
    if (demo) return;
    unlockAudio();
    window.clearTimeout(pressing);
    const id0 = e.pointerId;
    pressing = window.setTimeout(() => {
      const w = pointers.get(id0);
      if (!w || pointers.size !== 1 || Math.hypot(w.x - w.x0, w.y - w.y0) > 8) return;
      const bird = birdUnder(w.x, w.y);
      if (bird < 0) return;
      w.aim = false;
      w.held = true;
      look(bird);
    }, 450);
    if (k.introOn()) {
      k.endIntro();
      return;
    }
    if (tutor && !tutor.lesson.allow.aim && pointers.size === 0) {
      // Before aiming has been taught, every drag on the field is a look around.
      canvas.setPointerCapture(e.pointerId);
      const at = local(e);
      pointers.set(e.pointerId, { ...at, x0: at.x, y0: at.y, t0: 0, aim: false });
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    const p = local(e);
    const b = m.birds[m.active];
    const at = worldToScreen(cam, view, b.x, b.y - bodyOf(b).centre);
    const aim = human() && m.charge < 0 && pointers.size === 0 && Math.hypot(p.x - at.x, p.y - at.y) < 84;
    pointers.set(e.pointerId, { ...p, x0: p.x, y0: p.y, t0: performance.now(), aim });
    if (pointers.size === 2) {
      const [a, c] = [...pointers.values()];
      pinch = Math.hypot(a.x - c.x, a.y - c.y);
      a.aim = c.aim = false;
    }
  };
  const move = (e: PointerEvent) => {
    const was = pointers.get(e.pointerId);
    if (!was) return;
    const p = local(e);
    if (pointers.size === 1) {
      if (was.aim) {
        if (human()) {
          if (prefsRef.current?.slingshot || tutor?.lesson.id === "sling") pull(p.x, p.y);
          else aimAt(p.x, p.y);
        }
      } else {
        cam.x -= (p.x - was.x) / cam.zoom;
        cam.y -= (p.y - was.y) / cam.zoom;
        if (Math.hypot(p.x - was.x0, p.y - was.y0) > 8) {
          takeOver();
          tutor?.sawAround(Math.hypot(p.x - was.x, p.y - was.y) / cam.zoom);
        }
      }
    }
    was.x = p.x;
    was.y = p.y;
    if (pointers.size === 2) {
      const [a, c] = [...pointers.values()];
      const apart = Math.hypot(a.x - c.x, a.y - c.y);
      if (pinch > 0 && apart > 0) zoomAbout((a.x + c.x) / 2, (a.y + c.y) / 2, apart / pinch);
      pinch = apart;
    }
  };
  const up = (e: PointerEvent) => {
    window.clearTimeout(pressing);
    const was = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (!was || was.held) return;
    // Slingshot: letting go throws, unless it was hardly pulled at all.
    if (was.aim && state.sling) {
      if (state.sling.power >= 0.08 && human() && m.charge < 0) {
        held.current.throwAt = state.sling.power;
        tutor?.notice("sling");
      }
      state.sling = null;
      return;
    }
    // A tap on the field aims at that spot.
    const tap = Math.hypot(was.x - was.x0, was.y - was.y0) < 8 && performance.now() - was.t0 < 320;
    // Practice: a tap while placing puts the dummy there.
    if (tap && placing.on()) {
      held.current.place = screenToWorld(cam, view, was.x, was.y).x;
      placing.done();
      return;
    }
    if (tap && !was.aim && human() && m.charge < 0) aimAt(was.x, was.y);
    // Not aiming: a tap on a bird opens its card.
    else if (tap && !(human() && m.charge < 0)) {
      const bird = birdUnder(was.x, was.y);
      if (bird >= 0) look(bird);
    }
  };
  const wheel = (e: WheelEvent) => {
    if (demo) return;
    e.preventDefault();
    const p = local(e);
    zoomAbout(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", wheel, { passive: false });
  function dispose() {
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    canvas.removeEventListener("wheel", wheel);
  }
  return state;
}

/** What only the keyboard does, beyond the actions a player can put on any key. */
interface KeyExtras {
  /** Keys belong to the Ready button while the device changes hands. */
  gated(): boolean;
  hud(): Hud | null;
  /** In a replay: the next turn, and back a turn. */
  nextTurn?(): void;
  backTurn?(): void;
  /** Speeds the CPU's turns up or back down, where there is a CPU. */
  toggleFast?(): void;
  /** The last thing used was the keyboard, or a finger. */
  usedKeys(): void;
  usedTouch(): void;
}

/** The keyboard: the player's own keys for every action, and a few fixed ones. */
export function keyInput(k: Kit, x: KeyExtras) {
  const { view, held, prefsRef, demo, turnMode, zoomAbout, doAction } = k;
  const keyDown = (e: KeyboardEvent) => {
    if (demo || e.metaKey || e.ctrlKey || e.altKey) return;
    unlockAudio();
    x.usedKeys();
    // While the device is changing hands, keys belong to the Ready button.
    if (x.gated()) return;
    if (k.introOn()) {
      e.preventDefault();
      k.endIntro();
      return;
    }
    const h = held.current;
    const act = keyMap(prefsRef.current)[e.code];
    if (act === "fire" && turnMode() === "retreat") {
      // Nothing to throw while retreating: the throw key ends the retreat instead.
      e.preventDefault();
      if (!e.repeat) h.pass = true;
    } else if (act && HELD.has(act)) {
      e.preventDefault();
      if (!e.repeat) (h[act as "left"] as boolean) = true;
    } else if (e.repeat) return;
    else if (act) {
      if (e.code === "Tab" || e.code === "Space") e.preventDefault();
      doAction(act);
    }
    else if (e.code === "Digit1") h.weapon = 0;
    else if (e.code === "Digit2") h.weapon = 1;
    else if (e.code === "KeyT") {
      // The fuse goes round 1 to 5 seconds.
      const now = x.hud()?.fuse ?? 3;
      h.fuse = (now % 5) + 1;
    }
    else if (e.code === "KeyN") x.nextTurn?.();
    else if (e.code === "KeyB") x.backTurn?.();
    else if (e.code === "KeyF") x.toggleFast?.();
    else if (e.code === "Equal" || e.code === "NumpadAdd") zoomAbout(view.w / 2, view.h / 2, 1.2, false);
    else if (e.code === "Minus" || e.code === "NumpadSubtract") zoomAbout(view.w / 2, view.h / 2, 1 / 1.2, false);
  };
  const keyUp = (e: KeyboardEvent) => {
    const act = keyMap(prefsRef.current)[e.code];
    if (act && HELD.has(act)) (held.current[act as "left"] as boolean) = false;
  };
  const finger = (e: PointerEvent) => {
    if (e.pointerType === "touch") x.usedTouch();
  };
  window.addEventListener("pointerdown", finger, true);
  window.addEventListener("keydown", keyDown);
  window.addEventListener("keyup", keyUp);
  return () => {
    window.removeEventListener("pointerdown", finger, true);
    window.removeEventListener("keydown", keyDown);
    window.removeEventListener("keyup", keyUp);
  };
}

/** What only the gamepad does. */
interface PadExtras {
  paused(): boolean;
  gated(): boolean;
  pause(on: boolean): void;
  /** The last thing used was the pad. */
  usedPad(): void;
  /** The item the right shoulder uses, picked with the left trigger. */
  pickItem(item: ItemId | null): void;
}

/**
 * Gamepads: sticks and the d-pad walk and aim, A jumps, X or the right trigger throws (held), B pecks,
 * Y kicks, the left shoulder swaps shot, the left trigger picks an item and the right shoulder uses it,
 * Back shows the whole field and Start pauses. Read once a frame.
 */
export function padInput(k: Kit, x: PadExtras) {
  const { m, held, prefsRef, turnMode, doAction } = k;
  const padHeld = { left: false, right: false, up: false, down: false, fire: false };
  let padWas: boolean[] = [];
  let padSel: ItemId | null = null;
  const poll = () => {
    let pads: Gamepad[] = [];
    try {
      pads = Array.from(navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p && p.connected);
    } catch {
      return;
    }
    const p = pads[0];
    if (!p) return;
    const b = (i: number) => !!p.buttons[i]?.pressed || (p.buttons[i]?.value ?? 0) > 0.5;
    const edge = (i: number) => b(i) && !padWas[i];
    const ax = p.axes[0] ?? 0;
    const ry = p.axes[3] ?? 0;
    padHeld.left = b(14) || ax < -0.45;
    padHeld.right = b(15) || ax > 0.45;
    padHeld.up = b(12) || ry < -0.45;
    padHeld.down = b(13) || ry > 0.45;
    const map = padMap(prefsRef.current);
    const fireButton = padFor(prefsRef.current, "fire");
    padHeld.fire = turnMode() === "turn" && ((fireButton !== undefined && b(fireButton)) || b(7));
    const h = held.current;
    if (p.buttons.some((x) => x.pressed) || p.axes.some((a) => Math.abs(a) > 0.5)) x.usedPad();
    const pauseButton = padFor(prefsRef.current, "pause");
    if (pauseButton !== undefined && edge(pauseButton)) x.pause(!x.paused());
    if (!x.paused() && !x.gated()) {
      for (const [i, act] of Object.entries(map)) {
        if (act === "fire" || act === "pause" || !edge(Number(i))) continue;
        if (act === "shot") h.weapon = m.weapon === 0 ? 1 : 0;
        else doAction(act);
      }
      // The shoulder and trigger buttons not given to anything else: one picks an item, the other uses it.
      if (!map[6] && edge(6)) {
        // Round the items this bird has.
        const have = ITEM_IDS.filter((i) => m.birds[m.active].items[i] > 0);
        padSel = have.length ? have[(have.indexOf(padSel as ItemId) + 1) % have.length] : null;
        x.pickItem(padSel);
      }
      if (!map[5] && edge(5)) {
        const have = ITEM_IDS.filter((i) => m.birds[m.active].items[i] > 0);
        const use = padSel && have.includes(padSel) ? padSel : have[0];
        if (use) h.use = use;
      }
      if (turnMode() === "retreat" && fireButton !== undefined && edge(fireButton)) h.pass = true;
    }
    padWas = p.buttons.map((x) => x.pressed);
  };
  return { held: padHeld, poll };
}
