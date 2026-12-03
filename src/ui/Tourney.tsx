import { useState } from "react";
import { DEFAULT_RULES, MAPS, ROSTER, chickenById, type ChickenDef } from "../game";
import { Battle } from "./Battle";
import { newSeed } from "./records";
import { nextN, type Route, type Shell } from "./shell";
import { TEAM_COLORS } from "../render/teams";
import { MapThumb } from "./MapThumb";
import { Portrait } from "./Portrait";

// A party tournament on one device: three to eight people, a knockout bracket, and the device
// passed round for each match. Byes go to the top seeds when the numbers don't fit.

interface Entrant {
  name: string;
  squad: string[];
}

export interface Tourney {
  players: Entrant[];
  /**
   * The bracket, round by round. Each round lists who is in each slot: a player's index, null
   * for nobody (a bye), or -1 while it is not yet known.
   */
  rounds: (number | null)[][];
  mapId: string;
}

const SQUAD = 3;

function deal(roster: ChickenDef[]): string[] {
  const pool = roster.map((c) => c.id);
  const out: string[] = [];
  while (out.length < SQUAD && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}

/** A new bracket for these players, in a random order, with byes filling it to a power of two. */
export function newTourney(players: Entrant[], mapId: string): Tourney {
  const order = players.map((_, i) => i).sort(() => Math.random() - 0.5);
  let size = 2;
  while (size < players.length) size *= 2;
  // Byes are spread out, one per match at most, so nobody meets a bye and then another bye.
  const first: (number | null)[] = new Array(size).fill(null);
  const byes = size - players.length;
  let k = 0;
  for (let m = 0; m < size / 2; m++) {
    first[m * 2] = order[k++] ?? null;
    first[m * 2 + 1] = m < size / 2 - byes ? (order[k++] ?? null) : null;
  }
  const rounds: (number | null)[][] = [first];
  for (let n = size / 2; n >= 1; n /= 2) rounds.push(new Array(n).fill(-1));
  return settle({ players, rounds, mapId });
}

/** Moves anyone with a bye straight through. */
function settle(t: Tourney): Tourney {
  const rounds = t.rounds.map((r) => [...r]);
  for (let r = 0; r < rounds.length - 1; r++) {
    for (let m = 0; m < rounds[r].length / 2; m++) {
      const a = rounds[r][m * 2];
      const b = rounds[r][m * 2 + 1];
      if (rounds[r + 1][m] !== -1) continue;
      if (a === -1 || b === -1) continue;
      if (a === null) rounds[r + 1][m] = b;
      else if (b === null) rounds[r + 1][m] = a;
    }
  }
  return { ...t, rounds };
}

/** The next match to play: its round, its number in the round, and the two players. Null once there is a champion. */
export function nextMatch(t: Tourney): { round: number; match: number; a: number; b: number } | null {
  for (let r = 0; r < t.rounds.length - 1; r++) {
    for (let m = 0; m < t.rounds[r].length / 2; m++) {
      const a = t.rounds[r][m * 2];
      const b = t.rounds[r][m * 2 + 1];
      if (t.rounds[r + 1][m] === -1 && a !== null && b !== null && a >= 0 && b >= 0) return { round: r, match: m, a, b };
    }
  }
  return null;
}

/** Records a match's winner (a player's index) and moves byes along. */
export function decide(t: Tourney, round: number, match: number, winner: number): Tourney {
  const rounds = t.rounds.map((r) => [...r]);
  rounds[round + 1][match] = winner;
  return settle({ ...t, rounds });
}

export const champion = (t: Tourney): number | null => {
  const last = t.rounds[t.rounds.length - 1][0];
  return last !== null && last >= 0 ? last : null;
};

const roundName = (r: number, total: number) => (r === total - 1 ? "Final" : r === total - 2 ? "Semi-finals" : r === total - 3 ? "Quarter-finals" : `Round ${r + 1}`);

interface Props {
  tourney: Tourney | null;
  extra: ChickenDef[];
  onStart(t: Tourney): void;
  onPlay(): void;
  onQuit(): void;
  onBack(): void;
}

export function TourneyScreen({ tourney, extra, onStart, onPlay, onQuit, onBack }: Props) {
  const roster = [...ROSTER, ...extra];
  const [entrants, setEntrants] = useState<Entrant[]>(() => [1, 2, 3, 4].map((n) => ({ name: `Player ${n}`, squad: deal(roster) })));
  const [mapId, setMapId] = useState("random");

  if (!tourney) {
    const set = (i: number, e: Partial<Entrant>) => setEntrants(entrants.map((x, k) => (k === i ? { ...x, ...e } : x)));
    return (
      <div className="setup">
        <header className="setup-head">
          <button className="link" onClick={onBack}>Back</button>
          <h2>Tournament</h2>
        </header>
        <div className="setup-body">
          <p>Three to eight people on one device. Everyone gets a squad, the bracket is drawn, and the device goes round for each match. Lose once and you are out.</p>
          <ol className="entrants">
            {entrants.map((e, i) => (
              <li key={i} style={{ "--team": TEAM_COLORS[i % 4] } as React.CSSProperties}>
                <input value={e.name} maxLength={16} aria-label={`Player ${i + 1}’s name`} onChange={(ev) => set(i, { name: ev.target.value })} />
                <span className="squad-row-mini">
                  {e.squad.map((id) => <Portrait key={id} def={chickenById(id)} size={36} />)}
                </span>
                <button className="link" onClick={() => set(i, { squad: deal(roster) })}>New birds</button>
                {entrants.length > 3 && <button className="link" aria-label={`Take ${e.name} out`} onClick={() => setEntrants(entrants.filter((_, k) => k !== i))}>✕</button>}
              </li>
            ))}
          </ol>
          {entrants.length < 8 && (
            <button className="chip" onClick={() => setEntrants([...entrants, { name: `Player ${entrants.length + 1}`, squad: deal(roster) }])}>Add a player</button>
          )}
          <h3>Every match is on</h3>
          <div className="maps compact">
            {[{ id: "random", name: "A different field each time" }, ...MAPS].map((m) => (
              <button key={m.id} className={`map ${mapId === m.id ? "on" : ""}`} aria-pressed={mapId === m.id} onClick={() => setMapId(m.id)}>
                {m.id === "random" ? <span className="lucky" aria-hidden="true">?</span> : <MapThumb mapId={m.id} width={120} />}
                <strong>{m.name}</strong>
              </button>
            ))}
          </div>
        </div>
        <footer className="setup-foot">
          <button className="big" onClick={() => onStart(newTourney(entrants.map((e, i) => ({ ...e, name: e.name.trim() || `Player ${i + 1}` })), mapId))}>Draw the bracket</button>
        </footer>
      </div>
    );
  }

  const next = nextMatch(tourney);
  const champ = champion(tourney);
  const P = tourney.players;
  return (
    <div className="setup">
      <header className="setup-head">
        <button className="link" onClick={onBack}>Back</button>
        <h2>Tournament</h2>
      </header>
      <div className="setup-body">
        {champ !== null ? (
          <div className="champion">
            <span className="squad-row-mini">{P[champ].squad.map((id) => <Portrait key={id} def={chickenById(id)} size={64} eye="happy" />)}</span>
            <h3>{P[champ].name} wins the tournament!</h3>
          </div>
        ) : next ? (
          <p className="connected">Next: {P[next.a].name} against {P[next.b].name}, in the {roundName(next.round, tourney.rounds.length - 1).toLowerCase()}.</p>
        ) : null}
        <div className="bracket">
          {tourney.rounds.slice(0, -1).map((round, r) => (
            <section key={r} className="bracket-round">
              <h3>{roundName(r, tourney.rounds.length - 1)}</h3>
              {Array.from({ length: round.length / 2 }, (_, m) => {
                const won = tourney.rounds[r + 1][m];
                return (
                  <div key={m} className={`bracket-match ${next && next.round === r && next.match === m ? "next" : ""}`}>
                    {[round[m * 2], round[m * 2 + 1]].map((p, k) => (
                      <span key={k} className={`${p !== null && p >= 0 && won === p ? "won" : ""} ${p !== null && p >= 0 && won !== -1 && won !== p ? "lost" : ""}`}>
                        {p === null ? <em>bye</em> : p < 0 ? <em>to be decided</em> : P[p].name}
                      </span>
                    ))}
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      </div>
      <footer className="setup-foot">
        <button className="big ghost" onClick={onQuit}>{champ !== null ? "New tournament" : "Call it off"}</button>
        {next && <button className="big" onClick={onPlay}>Play the next match</button>}
      </footer>
    </div>
  );
}

/** Starts the bracket's next match. */
export function playTourney(shell: Shell) {
  const t = shell.records.tourney;
  const m = t && nextMatch(t);
  if (!t || !m) return;
  const mapId = t.mapId === "random" ? MAPS[Math.floor(Math.random() * MAPS.length)].id : t.mapId;
  shell.go({
    at: "tourney-battle", n: nextN(), ...m,
    setup: { mapId, seed: newSeed(), teams: [t.players[m.a].squad, t.players[m.b].squad], rules: { ...DEFAULT_RULES, turnSeconds: shell.prefs.turnSeconds || 30 } },
  });
}

export function TourneyBattle({ shell, screen }: Route<"tourney-battle">) {
  const t = shell.records.tourney;
  if (!t) return null;
  const names = [t.players[screen.a].name, t.players[screen.b].name];
  const bracket = () => shell.go({ at: "tourney" });
  return (
    <Battle
      {...shell.battle}
      setup={screen.setup}
      players={["human", "human"]}
      names={names}
      skill="medium"
      mode="tourney"
      plainResult
      onReport={(rep) => {
        shell.report(rep);
        // A draw is played again; otherwise the winner goes through.
        if (rep.winner >= 0) shell.setRecords((r) => (r.tourney ? { ...r, tourney: decide(r.tourney, screen.round, screen.match, rep.winner === 0 ? screen.a : screen.b) } : r));
      }}
      resultNote={(winner) => (winner < 0 ? "A draw: this match will be played again." : `${names[winner]} goes through.`)}
      resultPrimary={() => ({ label: "Back to the bracket", onClick: bracket })}
      onRematch={() => shell.go({ ...screen, n: nextN(), setup: { ...screen.setup, seed: newSeed() } })}
      onExit={bracket}
    />
  );
}
