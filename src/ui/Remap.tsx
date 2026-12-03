import { useEffect, useState } from "react";
import { ACTIONS, keyFor, keyName, padFor, padName, type Action } from "./controls";
import type { Prefs } from "./settings";

// Keys and gamepad buttons, changed by pressing the new one. A key already used elsewhere swaps over,
// so nothing is ever left without one. The arrows and Escape always work as well.

type Waiting = { action: Action; kind: "key" | "pad" } | null;

export function Remap({ prefs, onPrefs }: { prefs: Prefs; onPrefs(p: Prefs): void }) {
  const [open, setOpen] = useState(false);
  const [waiting, setWaiting] = useState<Waiting>(null);

  useEffect(() => {
    if (!waiting) return;
    const { action, kind } = waiting;
    if (kind === "key") {
      const press = (e: KeyboardEvent) => {
        // This key is for us, not for the battle behind the menu.
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.code !== "Escape") {
          const was = keyFor(prefs, action);
          const other = ACTIONS.find((a) => a.id !== action && keyFor(prefs, a.id) === e.code);
          onPrefs({ ...prefs, keys: { ...prefs.keys, [action]: e.code, ...(other ? { [other.id]: was } : {}) } });
        }
        setWaiting(null);
      };
      window.addEventListener("keydown", press, true);
      return () => window.removeEventListener("keydown", press, true);
    }
    // A gamepad: wait for a button that was not already down when we started.
    const down = (): boolean[] => {
      try {
        const p = Array.from(navigator.getGamepads?.() ?? []).find((g) => g?.connected);
        return p ? p.buttons.map((b) => b.pressed) : [];
      } catch {
        return [];
      }
    };
    const before = down();
    let frame = 0;
    const until = performance.now() + 8000;
    const look = () => {
      const now = down();
      const i = now.findIndex((p, k) => p && !before[k]);
      if (i >= 0) {
        const was = padFor(prefs, action);
        const other = ACTIONS.find((a) => a.id !== action && padFor(prefs, a.id) === i);
        onPrefs({ ...prefs, pad: { ...prefs.pad, [action]: i, ...(other ? { [other.id]: was } : {}) } });
        setWaiting(null);
        return;
      }
      if (performance.now() > until) {
        setWaiting(null);
        return;
      }
      frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [waiting, prefs, onPrefs]);

  const changed = Object.keys(prefs.keys ?? {}).length + Object.keys(prefs.pad ?? {}).length > 0;
  return (
    <li className="remap">
      <button className="switch" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>
          Keys and buttons
          <small>Change the keyboard keys and gamepad buttons for each thing you do.</small>
        </span>
        <b aria-hidden="true">{open ? "−" : "+"}</b>
      </button>
      {open && (
        <div className="remap-table">
          <p className="fine">Press a box, then the key or button you want. The arrow keys and Escape always work too.</p>
          <table>
            <thead>
              <tr><th scope="col">Action</th><th scope="col">Key</th><th scope="col">Gamepad</th></tr>
            </thead>
            <tbody>
              {ACTIONS.map((a) => (
                <tr key={a.id}>
                  <th scope="row">{a.label}</th>
                  <td>
                    <button className="bind" aria-label={`${a.label}: key ${keyName(keyFor(prefs, a.id))}. Press to change.`} onClick={() => setWaiting({ action: a.id, kind: "key" })}>
                      {waiting?.action === a.id && waiting.kind === "key" ? "Press a key…" : keyName(keyFor(prefs, a.id))}
                    </button>
                  </td>
                  <td>
                    {!["left", "right", "up", "down"].includes(a.id) ? (
                      <button className="bind" aria-label={`${a.label}: gamepad ${padName(padFor(prefs, a.id))}. Press to change.`} onClick={() => setWaiting({ action: a.id, kind: "pad" })}>
                        {waiting?.action === a.id && waiting.kind === "pad" ? "Press a button…" : padName(padFor(prefs, a.id))}
                      </button>
                    ) : (
                      <span className="fine">Stick and d-pad</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {changed && <button className="link" onClick={() => onPrefs({ ...prefs, keys: {}, pad: {} })}>Put them all back as they were</button>}
        </div>
      )}
    </li>
  );
}
