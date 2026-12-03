import { useState } from "react";
import type { Skill } from "../../game";
import type { Records } from "../records";
import { RulePicker } from "../RulePicker";
import type { Prefs } from "../settings";

const SKILLS: [Skill | "adaptive", string][] = [["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"], ["adaptive", "Adapts to you"]];


/** The adaptive CPU's level, in words. */
function levelWords(level: number): string {
  if (level <= 0.15) return "as easy as it gets";
  if (level >= 1.85) return "as hard as it gets";
  const [lo, hi] = level < 1 ? ["easy", "medium"] : ["medium", "hard"];
  const k = level < 1 ? level : level - 1;
  return k < 0.2 ? `about ${lo}` : k > 0.8 ? `about ${hi}` : `between ${lo} and ${hi}`;
}
const CLOCKS: [number, string][] = [[20, "20 seconds"], [30, "30 seconds"], [45, "45 seconds"], [0, "No clock"]];

/** How the battle is played: how good the CPU is (where there is one), the clock, and the rules. */
export function Options({ prefs, onPrefs, records, cpu }: { prefs: Prefs; onPrefs(p: Prefs): void; records: Records; /** Whether a CPU plays a squad. */ cpu: boolean }) {
  const [more, setMore] = useState(false);
  return (
    <div className="options">
      {cpu && (
        <div className="chips" role="group" aria-label="How good the CPU is">
          <span className="chips-label">CPU</span>
          {SKILLS.map(([id, label]) => (
            <button key={id} className={`chip ${prefs.skill === id ? "on" : ""}`} aria-pressed={prefs.skill === id} onClick={() => onPrefs({ ...prefs, skill: id })}>{label}</button>
          ))}
        </div>
      )}
      {prefs.skill === "adaptive" && cpu && (
        <p className="fine">The CPU plays a little better after each battle you win against it, and eases off after each one you lose. Right now it is {levelWords(records.adapt)}.</p>
      )}
      <div className="chips" role="group" aria-label="Time for each turn">
        <span className="chips-label">Each turn</span>
        {CLOCKS.map(([secs, label]) => (
          <button key={secs} className={`chip ${prefs.turnSeconds === secs ? "on" : ""}`} aria-pressed={prefs.turnSeconds === secs} onClick={() => onPrefs({ ...prefs, turnSeconds: secs })}>{label}</button>
        ))}
      </div>
      <button className="link more" aria-expanded={more} onClick={() => setMore(!more)}>
        {more ? "Fewer rules" : "More rules"}
      </button>
      {more && (
        <>
          <RulePicker rules={prefs.rules} onChange={(change) => onPrefs({ ...prefs, rules: { ...prefs.rules, ...change } })} />
          <p className="fine">
            By weight: every turn pushes a bird’s next one back, and heavy shots, long walks and items push it back further. Whoever has done least goes next, so a squad can get two turns in a row.
          </p>
        </>
      )}
    </div>
  );
}
