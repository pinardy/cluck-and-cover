import { WEAPONS, chickenById } from "../../game";
import { TEAM_COLORS, TEAM_NAMES } from "../../render/teams";
import { Portrait } from "../Portrait";
import type { Prefs } from "../settings";
import { ShotIcon } from "../ShotIcon";
import { TEAM_PLAY, dress, type TeamPlay } from "./squads";

/** Who the player is up against, or alongside: everybody in a free-for-all or team battle, the raid's boss, the hill's target, the CPU's squad. */
export function Opponents(p: {
  mode: string;
  prefs: Prefs;
  onPrefs(p: Prefs): void;
  /** The player's squad, and every other squad in a free-for-all. */
  mine: string[];
  others: string[][];
  /** Feathers the player's squad wears. */
  worn: string[];
  /** The CPU's squad, in a quick battle, on the hill or in the raid. */
  rival: string[];
  ffa: { squads: number; people: number };
  teamPlay: { id: TeamPlay; label: string; people: number[] };
  personAt(t: number): boolean;
  dealOthers(count: number): void;
  newRival(): void;
}) {
  const { mode, prefs, onPrefs, mine, others, worn, rival, ffa, teamPlay, personAt, dealOthers, newRival } = p;
  const teamMode = mode === "teams";
  const multi = mode === "ffa" || teamMode;
  const versus = mode === "cpu" || mode === "hill" || mode === "raid";
  return (
    <>

      {multi && (
        <section className="rival" aria-label="The squads">
          <div className="rival-head">
            <h3>{teamMode ? "Two sides, two squads each" : "Everyone in the yard"}</h3>
            <button className="link" onClick={() => dealOthers(ffa.squads)}>Shuffle the others</button>
          </div>
          {teamMode ? (
            <div className="chips" role="group" aria-label="Who plays">
              <span className="chips-label">Players</span>
              {TEAM_PLAY.map((p) => (
                <button key={p.id} className={`chip ${teamPlay.id === p.id ? "on" : ""}`} aria-pressed={teamPlay.id === p.id} onClick={() => onPrefs({ ...prefs, teamPlay: p.id })}>{p.label}</button>
              ))}
            </div>
          ) : (
          <div className="chips" role="group" aria-label="How many squads">
            <span className="chips-label">Squads</span>
            {[3, 4].map((n) => (
              <button key={n} className={`chip ${ffa.squads === n ? "on" : ""}`} aria-pressed={ffa.squads === n} onClick={() => { onPrefs({ ...prefs, ffa: { squads: n, people: Math.min(ffa.people, n) } }); dealOthers(n); }}>{n}</button>
            ))}
            <span className="chips-label">People</span>
            {Array.from({ length: ffa.squads }, (_, i) => i + 1).map((n) => (
              <button key={n} className={`chip ${ffa.people === n ? "on" : ""}`} aria-pressed={ffa.people === n} onClick={() => onPrefs({ ...prefs, ffa: { ...ffa, people: n } })}>{n}</button>
            ))}
          </div>
          )}
          <ul className="ffa-list">
            {dress([mine, ...others], worn).map((team, t) => (
              <li key={t} style={{ "--team": TEAM_COLORS[t] } as React.CSSProperties} data-side={teamMode ? t % 2 : undefined}>
                <b>
                  {teamMode && <small className="side-tag">{t % 2 === 0 ? "Side A" : "Side B"}</small>}
                  {personAt(t) ? (teamMode ? teamPlay.people.length === 1 : ffa.people === 1) ? "You" : `${TEAM_NAMES[t]} (a person)` : `${TEAM_NAMES[t]} (CPU)`}
                </b>
                <span>
                  {team.map((id) => (
                    <Portrait key={id} def={chickenById(id)} size={40} flip={t > 0} />
                  ))}
                </span>
              </li>
            ))}
          </ul>
          {teamMode && <p className="fine">Side A is Straw and Clover, side B is Slate and Rose. Partners start next to each other and win together; shots still hurt your partner, so mind where they land.</p>}
          {(teamMode ? teamPlay.people.length : ffa.people) > 1 && <p className="fine">People pass the device between them; each squad’s turn starts with a Ready card.</p>}
        </section>
      )}
      {mode === "raid" && (
        <section className="rival raid-boss" aria-label="The boss">
          <div className="rival-head">
            <h3>The boss</h3>
          </div>
          <ul>
            <li>
              <Portrait def={chickenById("gobbler")} size={64} flip />
              <span>
                <strong>{chickenById("gobbler").name}</strong>
                <small>{chickenById("gobbler").style} {chickenById("gobbler").hp} health.</small>
              </span>
            </li>
          </ul>
        </section>
      )}
      {mode === "hill" && (
        <div className="chips" role="group" aria-label="Points to win">
          <span className="chips-label">First to</span>
          {[3, 5, 8].map((n) => (
            <button key={n} className={`chip ${(prefs.hillTarget ?? 5) === n ? "on" : ""}`} aria-pressed={(prefs.hillTarget ?? 5) === n} onClick={() => onPrefs({ ...prefs, hillTarget: n })}>{n}</button>
          ))}
        </div>
      )}
      {versus && rival.length > 0 && (
        <section className="rival" aria-label="The CPU's squad">
          <div className="rival-head">
            <h3>{mode === "raid" ? "Your partner, a CPU squad" : "You are up against"}</h3>
            <button className="link" onClick={newRival}>Pick another squad</button>
          </div>
          <ul>
            {rival.map((id) => {
              const c = chickenById(id);
              return (
                <li key={id}>
                  <Portrait def={c} size={52} flip={mode !== "raid"} />
                  <span>
                    <strong>{c.name}</strong>
                    <small>
                      <ShotIcon kind={WEAPONS[c.signature].kind} size={16} />
                      {WEAPONS[c.signature].name}
                    </small>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
