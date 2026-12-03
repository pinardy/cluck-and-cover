import { useMemo, useState } from "react";
import type { ReplayData } from "../game";
import { Battle } from "./Battle";
import { timelineOf } from "./replays";
import type { Prefs } from "./settings";

/** A whole recorded battle, with a timeline to jump about in. Jumping replays the recording from the start up to that point, out of sight. */
export function ReplayViewer({ data, prefs, onPrefs, onExit }: { data: ReplayData; prefs: Prefs; onPrefs(p: Prefs): void; onExit(): void }) {
  const line = useMemo(() => timelineOf(data), [data]);
  const [at, setAt] = useState({ from: 0, n: 0 });
  return (
    <Battle
      key={at.n}
      setup={data.setup}
      players={data.setup.teams.map(() => "replay" as const)}
      replay={{ runs: data.runs, who: data.who, from: at.from }}
      timeline={{ ...line, onSeek: (tick) => setAt({ from: Math.max(0, Math.min(line.total, tick)), n: at.n + 1 }) }}
      prefs={prefs}
      onPrefs={onPrefs}
      skill="easy"
      onRematch={() => setAt({ from: 0, n: at.n + 1 })}
      onExit={onExit}
    />
  );
}
