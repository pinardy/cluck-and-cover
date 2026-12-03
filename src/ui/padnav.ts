import { useEffect } from "react";

// Menus with a gamepad: the d-pad or left stick moves between buttons, A presses the one with
// focus, B goes back (or closes a sheet). Off while a battle is on, which reads the pad itself.

const FOCUSABLE = "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

function targets(): HTMLElement[] {
  // Inside an open sheet, only its own buttons.
  const sheets = document.querySelectorAll<HTMLElement>(".sheet");
  const root = sheets.length ? sheets[sheets.length - 1] : document.body;
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null && !el.closest(".title > .battle"));
}

/** Moves focus to the nearest button in that direction, as it is laid out on the screen. */
function move(dx: number, dy: number) {
  const list = targets();
  if (!list.length) return;
  const from = document.activeElement as HTMLElement;
  if (!list.includes(from)) {
    list[0].focus();
    list[0].scrollIntoView({ block: "nearest" });
    return;
  }
  const r = from.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  let best: HTMLElement | null = null;
  let score = Infinity;
  for (const el of list) {
    if (el === from) continue;
    const q = el.getBoundingClientRect();
    const x = q.left + q.width / 2 - cx;
    const y = q.top + q.height / 2 - cy;
    const along = x * dx + y * dy;
    if (along <= 4) continue;
    // Straight ahead counts for more than off to the side.
    const across = Math.abs(x * dy) + Math.abs(y * dx);
    const d = along + across * 2.5;
    if (d < score) {
      score = d;
      best = el;
    }
  }
  // Nothing that way: down and right go on through the list, up and left go back.
  if (!best) {
    const at = list.indexOf(from);
    const step = dx + dy > 0 ? 1 : -1;
    best = list[(at + step + list.length) % list.length];
  }
  best.focus();
  best.scrollIntoView({ block: "nearest" });
}

/**
 * One step back, as the phone's back button or a gamepad's B: close the top sheet, leave the
 * screen by its own Back link, or, in a battle, open or close the pause menu. Returns false
 * when there was nothing to go back from.
 */
function back(): boolean {
  const battle = document.querySelector(".battle:not(.title .battle)");
  if (battle) {
    // The result sheet stays: it has its own buttons, and nothing behind it to go back to.
    if (document.querySelector(".card.result")) return true;
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" }));
    return true;
  }
  const sheets = document.querySelectorAll<HTMLElement>(".sheet");
  const root = sheets.length ? sheets[sheets.length - 1] : document;
  const button = [...root.querySelectorAll<HTMLButtonElement>(".card-head .link, .setup-head .link")].find((b) => b.offsetParent !== null);
  if (button) {
    button.click();
    return true;
  }
  return sheets.length > 0;
}

/**
 * The phone's back button (and the browser's): one step back inside the game, rather than
 * leaving it. One extra history entry is kept as a guard; going back past it does a step
 * inside the game and puts the guard back. On the title screen with nothing open, it leaves.
 */
export function useBackButton() {
  useEffect(() => {
    if (!history.state?.cc) history.pushState({ cc: true }, "");
    const onPop = () => {
      // An invite link opened in this tab is not a step back: the app deals with it.
      if (location.hash.startsWith("#join=")) return;
      if (history.state?.cc) return;
      if (back()) history.pushState({ cc: true }, "");
      else history.back();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
}

export function usePadNav(on: boolean) {
  useEffect(() => {
    if (!on || !("getGamepads" in navigator)) return;
    let frame = 0;
    const was: Record<string, boolean> = {};
    let repeatAt = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const pad = [...navigator.getGamepads()].find((p) => p && p.connected);
      if (!pad) return;
      const b = (i: number) => !!pad.buttons[i]?.pressed;
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      const state: Record<string, boolean> = {
        up: b(12) || ay < -0.6,
        down: b(13) || ay > 0.6,
        left: b(14) || ax < -0.6,
        right: b(15) || ax > 0.6,
        a: b(0),
        b: b(1),
      };
      const pressed = (k: string) => state[k] && !was[k];
      const held = (k: string) => state[k] && was[k] && now > repeatAt;
      const dirs: [string, number, number][] = [["up", 0, -1], ["down", 0, 1], ["left", -1, 0], ["right", 1, 0]];
      for (const [k, dx, dy] of dirs) {
        if (pressed(k) || held(k)) {
          // A slider takes left and right itself.
          const el = document.activeElement as HTMLInputElement | null;
          if (dx && el?.type === "range") {
            const step = Number(el.step || 1) * dx;
            // Through the native setter, so React notices the change.
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, String(Number(el.value) + step));
            el.dispatchEvent(new Event("input", { bubbles: true }));
          } else move(dx, dy);
          repeatAt = now + (pressed(k) ? 420 : 140);
        }
      }
      if (pressed("a")) (document.activeElement as HTMLElement | null)?.click();
      if (pressed("b")) back();
      Object.assign(was, state);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [on]);
}
