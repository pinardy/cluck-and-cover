import { ALT_SIGNATURE, BREED_TRAIT, WEAPONS, baseId, chickenById } from "../../game";
import { hatsEarned } from "../hats";
import { Portrait } from "../Portrait";
import { ALT_LEVEL, PERK_MODES, levelOf, type Records } from "../records";
import type { Prefs } from "../settings";
import { ShotIcon } from "../ShotIcon";

/** The bird last tapped, told about in full: what it is like, its shots, and its feathers and hat to pick. */
export function BirdCard({ shown, mode, prefs, onPrefs, records }: { shown: string; mode: string; prefs: Prefs; onPrefs(p: Prefs): void; records: Records }) {
  const about = chickenById(shown);
  /** Its second signature shot, if it has one, whether it has earned it, and whether it is picked. */
  const altId = ALT_SIGNATURE[baseId(shown)];
  const altEarned = levelOf(records.flock[baseId(shown)]?.xp ?? 0) >= ALT_LEVEL;
  const altOn = !!altId && altEarned && prefs.alts.includes(baseId(shown));
  const shot = WEAPONS[altOn && altId ? altId : about.signature];
  const featherable = records.feathers.includes(baseId(shown));
  const earnedHats = hatsEarned(records);
  const hatsWorn = Object.fromEntries(Object.entries(prefs.hats).filter(([, h]) => earnedHats.some((x) => x.id === h)));
  const hatOn = hatsWorn[baseId(shown)] ?? "";
  const wearing = prefs.feathers.includes(baseId(shown));
  return (
    <aside className="about" aria-live="polite">
      <div className="about-head">
        <Portrait def={chickenById(`${wearing && featherable ? `${baseId(shown)}*` : baseId(shown)}${hatOn ? `^${hatOn}` : ""}`)} size={96} />
        <div>
          <h3>{about.name}</h3>
          <p className="fine">{about.tagline}</p>
        </div>
      </div>
      <p>{about.style}</p>
      <dl>
        <div><dt>Health</dt><dd>{about.hp}</dd></div>
        <div><dt>Walks</dt><dd>{about.stamina}</dd></div>
        <div><dt>Signature shots</dt><dd>{about.ammo}</dd></div>
      </dl>
      <p className="shotline">
        <ShotIcon kind={shot.kind} size={30} />
        <span><strong>{shot.name}.</strong> {shot.blurb}</span>
      </p>
      {altId && PERK_MODES.has(mode) && (
        <div className="feathers-pick" role="radiogroup" aria-label={`${about.name}’s signature shot`}>
          {[false, true].map((alt) => {
            const on = alt ? altOn : !altOn;
            const w = WEAPONS[alt ? altId : about.signature];
            return (
              <button
                key={String(alt)}
                role="radio"
                aria-checked={on}
                className={`chip ${on ? "on" : ""}`}
                disabled={alt && !altEarned}
                title={alt && !altEarned ? `Reach level ${ALT_LEVEL} with ${about.name} in Your flock` : w.blurb}
                onClick={() => onPrefs({ ...prefs, alts: alt ? [...prefs.alts.filter((x) => x !== baseId(shown)), baseId(shown)] : prefs.alts.filter((x) => x !== baseId(shown)) })}
              >
                {w.name}{alt && !altEarned ? ` · level ${ALT_LEVEL}` : ""}
              </button>
            );
          })}
        </div>
      )}
      <p className="fine">{BREED_TRAIT[about.breed]}</p>
      <div className="feathers-pick" role="radiogroup" aria-label={`${about.name}’s feathers`}>
        {[false, true].map((alt) => {
          const on = alt ? wearing && featherable : !(wearing && featherable);
          const locked = alt && !featherable;
          return (
            <button
              key={String(alt)}
              role="radio"
              aria-checked={on}
              className={`feather-swatch ${on ? "on" : ""} ${locked ? "locked" : ""}`}
              disabled={locked}
              onClick={() => onPrefs({ ...prefs, feathers: alt ? [...prefs.feathers.filter((x) => x !== baseId(shown)), baseId(shown)] : prefs.feathers.filter((x) => x !== baseId(shown)) })}
            >
              <Portrait def={chickenById(alt ? `${baseId(shown)}*` : baseId(shown))} size={52} />
              <small>{alt ? (locked ? "Locked" : "Other feathers") : "Usual feathers"}</small>
            </button>
          );
        })}
      </div>
      {!featherable && <p className="fine">Win a campaign stage with {about.name} in your squad to earn the other feathers.</p>}
      {mode !== "pass" && <div className="hat-pick" role="radiogroup" aria-label={`${about.name}’s hat`}>
        <button role="radio" aria-checked={!hatOn} className={`chip ${!hatOn ? "on" : ""}`} onClick={() => onPrefs({ ...prefs, hats: { ...prefs.hats, [baseId(shown)]: "" } })}>No hat</button>
        {earnedHats.map((h) => (
          <button key={h.id} role="radio" aria-checked={hatOn === h.id} className={`chip ${hatOn === h.id ? "on" : ""}`} onClick={() => onPrefs({ ...prefs, hats: { ...prefs.hats, [baseId(shown)]: h.id } })}>
            {h.name}
          </button>
        ))}
      </div>}
      {mode !== "pass" && earnedHats.length === 0 && <p className="fine">Hats come with achievements: win a battle for the first one.</p>}
    </aside>
  );
}
