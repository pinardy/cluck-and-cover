import { useRef, useState } from "react";
import { DEFAULT_RULES, MAPS, ROSTER, decodeField, mapById, type ChickenDef, type Setup as MatchSetup } from "../game";
import { golfWord } from "../render/effects";
import { Battle } from "./Battle";
import { FieldThumb } from "./FieldThumb";
import { MapThumb } from "./MapThumb";
import { BirdButton } from "./squad";
import type { BattleReport, Records } from "./records";
import { nextN, type Route, type Shell } from "./shell";

// Egg golf: one bird, one hole at the far end of a field, as few throws as possible.

interface Props {
  records: Records;
  extra: ChickenDef[];
  bird: string;
  mapId: string;
  onStart(bird: string, mapId: string, company: Company, field?: string): void;
  /** Nine holes in a row, with a scorecard. */
  onCourse(bird: string, company: Company): void;
  onBack(): void;
}

/** The fields golf is played on: all but the training yard. */
const GOLF_MAPS = MAPS.filter((m) => m.id !== "training");

export function Golf({ records, extra, bird: first, mapId: firstMap, onStart, onCourse, onBack }: Props) {
  const [bird, setBird] = useState(first);
  const [mapId, setMapId] = useState(GOLF_MAPS.some((m) => m.id === firstMap) ? firstMap : GOLF_MAPS[0].id);
  /** A hand-drawn field with a golf hole set on it, instead. */
  const [own, setOwn] = useState<string | null>(null);
  const holes = records.fields.filter((f) => {
    try {
      return decodeField(f.code).things?.some((t) => t.kind === "hole");
    } catch {
      return false;
    }
  });
  const roster = [...ROSTER, ...extra];
  const chosen = roster.find((c) => c.id === bird) ?? roster[0];
  /** Who else is playing: more people passing the device round, and a CPU golfer. */
  const [people, setPeople] = useState(1);
  const [cpu, setCpu] = useState(false);
  const company: Company = { people, cpu };
  return (
    <div className="setup">
      <header className="setup-head">
        <button className="link" onClick={onBack}>Back</button>
        <h2>Egg golf</h2>
      </header>
      <div className="setup-body">
        <p>
          One bird, and a hole with a flag in it near the far end of the field. The golf egg bounces and rolls and never goes off; your bird walks to wherever it stops and throws again. Put it in the hole in as few throws as you can. The wind still blows, and spin helps: backspin stops the egg dead, topspin runs it on.
        </p>
        <div className="roster">
          {roster.map((c) => (
            <BirdButton key={c.id} c={c} size={60} on={bird === c.id} onClick={() => setBird(c.id)} note={c.arm > 1.03 ? "Long hitter" : c.breed === "chick" ? "Short game" : "All-rounder"} />
          ))}
        </div>
        <div className="chips" role="group" aria-label="Players">
          <span className="chips-label">Players</span>
          {[1, 2, 3, 4].map((n) => (
            <button key={n} className={`chip ${people === n ? "on" : ""}`} aria-pressed={people === n} disabled={n + (cpu ? 1 : 0) > 4} onClick={() => setPeople(n)}>
              {n === 1 ? "Just me" : `${n} people`}
            </button>
          ))}
          <button className={`chip ${cpu ? "on" : ""}`} aria-pressed={cpu} disabled={!cpu && people >= 4} onClick={() => setCpu(!cpu)}>
            + a CPU golfer
          </button>
        </div>
        {people > 1 && <p className="fine">Pass the device round: everyone else gets a bird of their own, and turns go round the players still out on the hole.</p>}
        <p className="fine">
          <strong>{chosen.name}</strong> throws {chosen.arm > 1.03 ? "further than most" : chosen.arm < 0.99 ? "a little short" : "as far as most"}.
        </p>
        <div className="maps compact">
          {GOLF_MAPS.map((m) => (
            <button key={m.id} className={`map ${mapId === m.id && !own ? "on" : ""}`} aria-pressed={mapId === m.id && !own} onClick={() => { setMapId(m.id); setOwn(null); }}>
              <MapThumb mapId={m.id} width={120} />
              <strong>{m.name}</strong>
              <small>{records.golf[m.id] ? `Best: ${records.golf[m.id]}` : "Not played"}</small>
            </button>
          ))}
          {holes.map((f) => (
            <button key={f.code} className={`map ${own === f.code ? "on" : ""}`} aria-pressed={own === f.code} onClick={() => setOwn(f.code)}>
              <FieldThumb code={f.code} width={120} />
              <strong>{f.name}</strong>
              <small>Your own hole</small>
            </button>
          ))}
        </div>
        {holes.length === 0 && <p className="fine">Draw your own holes in the field editor: set a golf hole down on a field, save it, and it appears here.</p>}
      </div>
      <footer className="setup-foot">
        <p className="fine">{records.golfCourse !== undefined ? `Best nine holes: ${toPar(records.golfCourse)}.` : "Nine holes: one on each field, scored against par."}</p>
        <button className="big ghost" onClick={() => onCourse(bird, company)}>Play nine holes</button>
        <button className="big" onClick={() => onStart(bird, own ? "barnyard" : mapId, company, own ?? undefined)}>Play this hole</button>
      </footer>
    </div>
  );
}

/** A score against par, the way golfers write it: E, +3, -2. */
const toPar = (n: number) => (n === 0 ? "level par" : n > 0 ? `+${n}` : `${n}`);

/** Who is playing golf besides the first player. */
export interface Company {
  /** People passing the device round, the first player included. */
  people: number;
  cpu: boolean;
}

/** Every golfer's bird, the first player's first, then one each for the others, all different. */
function golfers(bird: string, company: Company): string[] {
  const rest = ROSTER.map((c) => c.id).filter((id) => id !== bird);
  return [bird, ...rest.slice(0, company.people - 1 + (company.cpu ? 1 : 0))];
}

/** Each field has its own hole, always the same, so a best score and a ghost mean something. */
export function holeSeed(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 0) % 60466176;
}

export interface Course {
  holes: { mapId: string; seed: number }[];
  /** The hole being played, from 0. */
  index: number;
  /** Par and every player's throws for each hole played so far. */
  card: { par: number; strokes: number[] }[];
  company?: Company;
}

/** Nine holes: one on each field, in a shuffled order. */
export function newCourse(company: Company): Course {
  const maps = [...GOLF_MAPS].sort(() => Math.random() - 0.5).slice(0, 9);
  return { holes: maps.map((m) => ({ mapId: m.id, seed: holeSeed(m.id) })), index: 0, card: [], company };
}

/** What to call each golfer on a scorecard. */
function golferNames(company: Company | undefined): string[] {
  const c = company ?? { people: 1, cpu: false };
  return [...Array.from({ length: c.people }, (_, i) => (c.people === 1 ? "You" : `Player ${i + 1}`)), ...(c.cpu ? ["CPU"] : [])];
}

/** The scorecard after nine holes. */
export function Scorecard({ course, best, onAgain, onBack }: { course: Course; best?: number; onAgain(): void; onBack(): void }) {
  const names = golferNames(course.company);
  const totals = names.map((_, k) => course.card.reduce((a, h) => a + (h.strokes[k] ?? 0), 0));
  const total = totals[0];
  const par = course.card.reduce((a, h) => a + h.par, 0);
  const low = Math.min(...totals);
  return (
    <div className="setup">
      <header className="setup-head">
        <button className="link" onClick={onBack}>Back</button>
        <h2>Scorecard</h2>
      </header>
      <div className="setup-body">
        <div className="scroll-x">
          <table className="scorecard">
            <thead>
              <tr><th scope="row">Hole</th>{course.card.map((_, i) => <th key={i} scope="col">{i + 1}</th>)}<th scope="col">Total</th></tr>
            </thead>
            <tbody>
              <tr><th scope="row">Par</th>{course.card.map((h, i) => <td key={i}>{h.par}</td>)}<td>{par}</td></tr>
              {names.map((name, k) => (
                <tr key={k}>
                  <th scope="row">{name}</th>
                  {course.card.map((h, i) => <td key={i} className={h.strokes[k] < h.par ? "under" : h.strokes[k] > h.par ? "over" : ""}>{h.strokes[k]}</td>)}
                  <td><strong>{totals[k]}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {names.length > 1 && <p className="course-total">{totals.filter((t) => t === low).length > 1 ? "A tie at the top" : `${names[totals.indexOf(low)]} ${names[totals.indexOf(low)] === "You" ? "win" : "wins"}`}, on {toPar(low - par)}.</p>}
        <p className="course-total">{names.length > 1 ? `${names[0]}: ` : ""}{total} throws: {toPar(total - par)}.{best !== undefined && best < total - par ? ` Your best round: ${toPar(best)}.` : best !== undefined ? " Your best round yet!" : ""}</p>
      </div>
      <footer className="setup-foot">
        <button className="big" onClick={onAgain}>Another nine holes</button>
      </footer>
    </div>
  );
}

const ALONE: Company = { people: 1, cpu: false };

/** Sets off on a hole of a course. */
export function playHole(shell: Shell, bird: string, course: Course) {
  const hole = course.holes[course.index];
  shell.go({ at: "golf-battle", n: nextN(), bird, mapId: hole.mapId, seed: hole.seed, course });
}

/** A hole being played, on its own or as part of a course. */
export function GolfBattle({ shell, screen }: Route<"golf-battle">) {
  const { records } = shell;
  const { course } = screen;
  const company = screen.company ?? course?.company ?? ALONE;
  const birds = golfers(screen.bird, company);
  const names = golferNames(company);
  /** What this hole's best and ghost are kept under: the field, or a hand-drawn one's code. */
  const key = screen.field ? `field-${holeSeed(screen.field)}` : screen.mapId;
  const solo = birds.length === 1;
  const [setup] = useState((): MatchSetup => ({
    mapId: screen.mapId, seed: screen.seed, teams: birds.map((id, k) => (k === 0 ? shell.dress([[id]])[0] : [id])), first: 0, field: screen.field,
    rules: { ...DEFAULT_RULES, golf: true, turnSeconds: 0, crateEvery: 0, suddenDeath: 9999, retreatSeconds: 0, fury: false },
  }));
  /** How the hole went, for its result sheet. */
  const after = useRef<{ golf?: BattleReport["golf"]; course?: Course }>({});
  return (
    <Battle
      {...shell.battle}
      {...shell.keeping(screen, course ? `Egg golf, hole ${course.index + 1} of ${course.holes.length}` : `Egg golf on ${mapById(screen.mapId).name.toLowerCase()}`)}
      setup={setup}
      players={birds.map((_, k) => (k < company.people ? "human" : "cpu"))}
      names={solo ? undefined : names}
      skill="medium"
      mode="golf"
      plainResult
      ghost={records.golfGhost?.[key]}
      badge={course ? `Hole ${course.index + 1} of ${course.holes.length}` : undefined}
      onReport={(rep) => {
        const g = rep.golf;
        after.current = { golf: g };
        if (course && g) {
          // Picked up counts as six over par.
          const strokes = (g.all ?? [g.strokes]).map((n, k) => ((g.down ?? [g.holed])[k] ? n : g.par + 6));
          const card = [...course.card, { par: g.par, strokes }];
          after.current.course = { ...course, card };
          const last = card.length === course.holes.length;
          shell.report({ ...rep, mapId: key, course: last ? card.reduce((a, h) => a + h.strokes[0] - h.par, 0) : undefined });
        } else shell.report({ ...rep, mapId: key });
      }}
      resultNote={(winner) => {
        const g = after.current.golf;
        const best = records.golf[key];
        if (!g) return undefined;
        if (!solo) {
          const line = names.map((n, k) => `${n} ${(g.down ?? [])[k] ? g.all?.[k] : "picked up"}`).join(", ");
          return `${winner !== null && winner >= 0 ? `${names[winner]} ${names[winner] === "You" ? "win" : "wins"} the hole.` : "Nobody wins it outright."} ${line}. Par ${g.par}.`;
        }
        if (!g.holed) return "Picked up: too many throws on this one. Try another hole.";
        return `${golfWord(g.strokes, g.par)} ${g.strokes} throw${g.strokes === 1 ? "" : "s"} on a par ${g.par}.${best && best < g.strokes ? ` Your best here: ${best}.` : ""}`;
      }}
      resultPrimary={() => {
        const c = after.current.course;
        if (c) {
          if (c.card.length >= c.holes.length) return { label: "See the scorecard", onClick: () => shell.go({ at: "golf-card", course: c, bird: screen.bird }) };
          return { label: `On to hole ${c.card.length + 1}`, onClick: () => playHole(shell, screen.bird, { ...c, index: c.card.length }) };
        }
        // A different field's hole.
        const others = GOLF_MAPS.filter((m) => m.id !== screen.mapId);
        const next = others[Math.floor(Math.random() * others.length)];
        return { label: "Another hole", onClick: () => shell.go({ at: "golf-battle", n: nextN(), bird: screen.bird, mapId: next.id, seed: holeSeed(next.id), company }) };
      }}
      onRematch={() => shell.go({ ...screen, n: nextN(), resume: undefined })}
      onNewBattle={() => shell.go({ at: "golf" })}
    />
  );
}
