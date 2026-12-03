import { useEffect } from "react";

// Keeps the screen on while a battle is going: a CPU's turn, or a friend's on the same phone, can be
// long enough for the screen to dim and lock. Released when the battle ends or the page is hidden,
// and asked for again on coming back. Where the browser has no wake lock this does nothing.

interface Sentinel {
  release(): Promise<void>;
}

export function useWakeLock(on: boolean) {
  useEffect(() => {
    const api = (navigator as Navigator & { wakeLock?: { request(type: "screen"): Promise<Sentinel> } }).wakeLock;
    if (!on || !api) return;
    let held: Sentinel | null = null;
    let gone = false;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      api.request("screen").then(
        (s) => {
          if (gone) s.release().catch(() => {});
          else held = s;
        },
        () => {
          /* refused (low battery, or not allowed here): the screen behaves as usual */
        },
      );
    };
    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", ask);
      held?.release().catch(() => {});
    };
  }, [on]);
}
