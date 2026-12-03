import { chickenById } from "../game";
import { Portrait } from "./Portrait";
import type { Prefs } from "./settings";

// Favourite line-ups, saved with a name, to pick with one tap wherever a squad is chosen.

/** What a squad picker needs to offer saved squads. */
export interface Saving {
  prefs: Prefs;
  onPrefs(prefs: Prefs): void;
}

/** At most this many are kept; saving one more drops the oldest. */
const KEEP = 8;

interface Props {
  prefs: Prefs;
  onPrefs(prefs: Prefs): void;
  /** The squad as picked so far. */
  current: string[];
  /** How many birds make a full squad here. */
  size: number;
  /** Birds that can be picked here; a saved squad with any other is left out. */
  allowed: string[];
  onPick(squad: string[]): void;
}

export function SavedSquads({ prefs, onPrefs, current, size, allowed, onPick }: Props) {
  const saved = prefs.savedSquads.filter((s) => s.birds.length === size && s.birds.every((id) => allowed.includes(id)));
  const full = current.length === size;
  const already = prefs.savedSquads.some((s) => s.birds.join() === current.join());
  const save = () => {
    const suggested = current.map((id) => chickenById(id).name).join(", ");
    const name = window.prompt("A name for this squad", suggested)?.trim();
    if (!name) return;
    onPrefs({ ...prefs, savedSquads: [{ name, birds: current }, ...prefs.savedSquads.filter((s) => s.name !== name)].slice(0, KEEP) });
  };
  const forget = (name: string) => onPrefs({ ...prefs, savedSquads: prefs.savedSquads.filter((s) => s.name !== name) });
  if (!saved.length && !full) return null;
  return (
    <div className="saved-squads" role="group" aria-label="Saved squads">
      <span className="chips-label">Saved</span>
      {saved.map((s) => {
        const on = s.birds.join() === current.join();
        return (
          <span key={s.name} className={`saved ${on ? "on" : ""}`}>
            <button className="pick" aria-pressed={on} onClick={() => onPick(s.birds)} title={s.birds.map((id) => chickenById(id).name).join(", ")}>
              <span className="faces" aria-hidden="true">{s.birds.map((id) => <Portrait key={id} def={chickenById(id)} size={24} />)}</span>
              {s.name}
            </button>
            <button className="forget" aria-label={`Forget ${s.name}`} onClick={() => forget(s.name)}>×</button>
          </span>
        );
      })}
      {full && !already && <button className="link" onClick={save}>Save this squad</button>}
    </div>
  );
}
