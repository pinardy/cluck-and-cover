import { useState, type ReactNode } from "react";
import { WEAPONS, chickenById, type ChickenDef } from "../game";
import { Portrait } from "./Portrait";
import { SavedSquads, type Saving } from "./SavedSquads";
import { ShotIcon } from "./ShotIcon";

// What the screens that pick birds, and the runs that carry a squad from battle to battle, share:
// a bird's button, a squad of three to pick, and the list of who is left and how they are.

interface BirdProps {
  c: ChickenDef;
  on: boolean;
  onClick(): void;
  /** Its place in the squad being picked, counted from 0. */
  place?: number;
  size?: number;
  /** The line under its name: its signature shot unless said otherwise. */
  note?: ReactNode;
}

/** One bird to pick. */
export function BirdButton({ c, on, onClick, place = -1, size = 68, note }: BirdProps) {
  return (
    <button className={`bird ${on ? "on" : ""}`} aria-pressed={on} onClick={onClick}>
      {place >= 0 && <b className="order">{place + 1}</b>}
      <Portrait def={c} size={size} />
      <strong>{c.name}</strong>
      <small>
        {note ?? (
          <>
            <ShotIcon kind={WEAPONS[c.signature].kind} size={size > 64 ? 18 : 16} />
            {WEAPONS[c.signature].name}
          </>
        )}
      </small>
    </button>
  );
}

/** A squad being picked from the roster, in order, and the saved squads to pick one from in a tap. */
export function useDraft(first: string[] = [], size = 3) {
  const [draft, setDraft] = useState<string[]>(first);
  const toggle = (id: string) => setDraft(draft.includes(id) ? draft.filter((x) => x !== id) : draft.length < size ? [...draft, id] : draft);
  const note = draft.length < size ? `Pick ${size - draft.length} more.` : "Ready.";
  return { draft, setDraft, toggle, note, ready: draft.length >= size };
}

export function SquadPicker({ roster, pick, saved, size = 3 }: { roster: ChickenDef[]; pick: ReturnType<typeof useDraft>; saved?: Saving; size?: number }) {
  return (
    <>
      {saved && <SavedSquads prefs={saved.prefs} onPrefs={saved.onPrefs} current={pick.draft} size={size} allowed={roster.map((c) => c.id)} onPick={pick.setDraft} />}
      <div className="roster">
        {roster.map((c) => {
          const place = pick.draft.indexOf(c.id);
          return <BirdButton key={c.id} c={c} on={place >= 0} place={place} onClick={() => pick.toggle(c.id)} />;
        })}
      </div>
    </>
  );
}

/** A run's squad: who is still standing and how they are. */
export function Survivors({ squad, health, more, action }: { squad: string[]; health: number[]; more?(i: number): ReactNode; action?(i: number): ReactNode }) {
  return (
    <ul className="survivors">
      {squad.map((id, i) => {
        const c = chickenById(id);
        const hp = health[i];
        return (
          <li key={id} className={hp > 0 ? "" : "gone"}>
            <Portrait def={c} size={56} eye={hp > 0 ? "open" : "ko"} />
            <span>
              <strong>{c.name}</strong>
              <span className="bar"><span style={{ transform: `scaleX(${hp})` }} /></span>
              <small>
                {hp > 0 ? `${Math.round(hp * 100)}% health` : "Out"}
                {more?.(i)}
              </small>
            </span>
            {action?.(i)}
          </li>
        );
      })}
    </ul>
  );
}
