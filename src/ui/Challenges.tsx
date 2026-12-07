import { useState } from "react";
import { CHALLENGES, WEAPONS, challengeById, challengeSetup, chickenById, decodePuzzle, puzzleChallenge, puzzleSetup, showMe, targetOf, withPerks } from "../game";
import { Battle } from "./Battle";
import { FieldThumb } from "./FieldThumb";
import { MapThumb } from "./MapThumb";
import { Portrait } from "./Portrait";
import type { Records } from "./records";
import { nextN, type Route, type Screen, type Shell } from "./shell";
import { ShotIcon } from "./ShotIcon";

// The challenges, as a list: what each asks, with which bird, and whether it has been done.

interface Props {
  records: Records;
  onPlay(id: string): void;
  /** Watch a challenge's way through. */
  onShowMe(id: string): void;
  /** Play a puzzle from its code. */
  onPuzzle(code: string): void;
  /** Make a puzzle in the editor, or change one. */
  onMake(code?: string): void;
  onForget(code: string): void;
  onBack(): void;
}

export function Challenges({ records, onPlay, onShowMe, onPuzzle, onMake, onForget, onBack }: Props) {
  const [paste, setPaste] = useState("");
  const [error, setError] = useState("");
  const tryCode = () => {
    try {
      decodePuzzle(paste);
      setError("");
      onPuzzle(paste.trim());
    } catch {
      setError("That doesn’t look like a puzzle code. They start with P1.");
    }
  };
  const done = CHALLENGES.filter((c) => records.challenges[c.id] !== undefined).length;
  return (
    <div className="setup">
      <header className="setup-head">
        <button className="link" onClick={onBack}>Back</button>
        <h2>Challenges</h2>
      </header>
      <div className="setup-body">
        <p className="fine">
          Short puzzles: one bird, a few throws. {done} of {CHALLENGES.length} done.
        </p>
        <ul className="trials">
          {CHALLENGES.map((c, i) => {
            const bird = withPerks(chickenById(c.bird), c.perks);
            const best = records.challenges[c.id];
            const shot = c.ammo > 0 ? WEAPONS[bird.signature] : WEAPONS.egg;
            const target = targetOf(c);
            return (
              <li key={c.id}>
                <button className={`trial-card ${best !== undefined ? "done" : ""}`} onClick={() => onPlay(c.id)}>
                  <MapThumb mapId={c.map.id} width={150} />
                  <span className="trial-text">
                    <strong>
                      {i + 1}. {c.name}
                      {best !== undefined && <span className="tick" aria-label="Done"> ✓</span>}
                    </strong>
                    <small>{c.brief}</small>
                    <span className="trial-meta">
                      <Portrait def={bird} size={30} />
                      {bird.name}
                      <ShotIcon kind={shot.kind} size={16} />
                      {c.ammo > 0 ? `${shot.name} ×${c.ammo}` : "Eggs only"}
                      {best !== undefined && <em>Best: {best} throw{best === 1 ? "" : "s"}</em>}
                      {target < c.throws && (
                        <em title={`It can be done in ${target} throw${target === 1 ? "" : "s"}, fewer than the ${c.throws} allowed.`}>
                          Target: {target}
                          {best !== undefined && best <= target && " 🎯"}
                        </em>
                      )}
                    </span>
                  </span>
                </button>
                {c.way && (
                  <span className="trial-actions">
                    <button className="link" onClick={() => onShowMe(c.id)} title="Watch a way through. It gives the answer away.">Show me</button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>

        <h3>Puzzles people have made</h3>
        <p className="fine">Make your own in the field editor: draw the ground, put down a bird, dummies and feed drums, and set the throws. Then send the code.</p>
        <div className="seg">
          <button className="chip on" onClick={() => onMake()}>Make a puzzle</button>
        </div>
        <label className="code-entry">
          <span>Have a puzzle code?</span>
          <textarea className="code-box" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste a puzzle code" spellCheck={false} />
        </label>
        <button className="big ghost" disabled={paste.trim().length < 10} onClick={tryCode}>Play it</button>
        {error && <p className="error">{error}</p>}
        {records.puzzles.length > 0 && (
          <ul className="trials">
            {records.puzzles.map((p) => {
              let info: ReturnType<typeof decodePuzzle> | null = null;
              try {
                info = decodePuzzle(p.code);
              } catch {
                return null;
              }
              const bird = chickenById(info.bird);
              return (
                <li key={p.code}>
                  <button className={`trial-card ${p.best !== undefined ? "done" : ""}`} onClick={() => onPuzzle(p.code)}>
                    <FieldThumb code={info.field} width={150} />
                    <span className="trial-text">
                      <strong>
                        {info.name}
                        {p.best !== undefined && <span className="tick" aria-label="Done"> ✓</span>}
                      </strong>
                      <small>{info.brief || `${info.dummies.length} dumm${info.dummies.length === 1 ? "y" : "ies"}, ${info.throws} throw${info.throws === 1 ? "" : "s"}.`}</small>
                      <span className="trial-meta">
                        <Portrait def={bird} size={30} />
                        {bird.name}
                        {p.mine && <em>Yours</em>}
                        {p.best !== undefined && <em>Best: {p.best} throw{p.best === 1 ? "" : "s"}</em>}
                      </span>
                    </span>
                  </button>
                  <span className="trial-actions">
                    {p.mine && <button className="link" onClick={() => onMake(p.code)}>Change it</button>}
                    <button className="link" onClick={() => onForget(p.code)}>Remove</button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export function ChallengeBattle({ shell, screen }: Route<"challenge">) {
  const c = challengeById(screen.id)!;
  const next = CHALLENGES[CHALLENGES.indexOf(c) + 1];
  const [setup] = useState(() => challengeSetup(c));
  return (
    <Battle
      {...shell.battle}
      setup={setup}
      players={["human", "dummy"]}
      skill="easy"
      mode="challenge"
      challenge={c}
      onReport={shell.report}
      onShowMe={c.way ? () => showChallenge(shell, c.id, { at: "challenge", n: nextN(), id: c.id }) : undefined}
      onRematch={() => shell.go({ at: "challenge", n: nextN(), id: c.id })}
      onPlay={next ? () => shell.go({ at: "challenge", n: nextN(), id: next.id }) : undefined}
      onExit={() => shell.go({ at: "challenges" })}
    />
  );
}

/** Shows a challenge's way through as a replay; closing it goes `back`. */
export function showChallenge(shell: Shell, id: string, back: Screen) {
  const data = showMe(challengeById(id)!);
  if (data) shell.go({ at: "replay", n: nextN(), data, back });
}

/** Plays a puzzle from its code, and keeps it on the challenges list. */
export function playPuzzle(shell: Shell, code: string, mine = false) {
  shell.setRecords((r) => {
    if (r.puzzles.some((p) => p.code === code)) return mine ? { ...r, puzzles: r.puzzles.map((p) => (p.code === code ? { ...p, mine: true } : p)) } : r;
    try {
      return { ...r, puzzles: [{ name: decodePuzzle(code).name, code, mine }, ...r.puzzles].slice(0, 40) };
    } catch {
      return r;
    }
  });
  shell.go({ at: "puzzle", n: nextN(), code });
}

export function PuzzleBattle({ shell, screen }: Route<"puzzle">) {
  const [made] = useState(() => {
    try {
      const p = decodePuzzle(screen.code);
      const challenge = puzzleChallenge(p, screen.code);
      return { challenge, setup: puzzleSetup(challenge, p) };
    } catch {
      return null;
    }
  });
  if (!made) return null;
  const mine = shell.records.puzzles.find((x) => x.code === screen.code)?.mine;
  return (
    <Battle
      {...shell.battle}
      setup={made.setup}
      players={["human", "dummy"]}
      skill="easy"
      mode="challenge"
      challenge={made.challenge}
      onReport={shell.report}
      onRematch={() => shell.go({ ...screen, n: nextN() })}
      onExit={() => shell.go(mine ? { at: "editor", start: null, puzzle: screen.code } : { at: "challenges" })}
    />
  );
}
