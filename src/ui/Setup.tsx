import { useRef, useState } from "react";
import { DEFAULT_RULES, MAPS, ROSTER, WEAPONS, adaptAfter, chickenById, isFieldCode, mapById, skillAt, type ChickenDef, type Rules, type Skill } from "../game";
import { Battle, type Player } from "./Battle";
import { hatsEarned } from "./hats";
import { PERK_MODES, newSeed, readFieldCode, type Records } from "./records";
import { nextN, type Route, type Shell } from "./shell";
import { TEAM_COLORS, TEAM_NAMES } from "../render/teams";
import { Portrait } from "./Portrait";
import { SavedSquads } from "./SavedSquads";
import type { Prefs } from "./settings";
import { ShotIcon } from "./ShotIcon";
import { BirdCard } from "./setup/BirdCard";
import { FieldPicker } from "./setup/FieldPicker";
import { Opponents } from "./setup/Opponents";
import { Options } from "./setup/Options";
import { TEAM_PLAY, dress, fill } from "./setup/squads";

// Setting up a battle against the CPU or between people on one device: the squads first, then the
// field, who else is in it, and how it is played. The parts of each step are in setup/.

export type SetupMode = "cpu" | "pass" | "ffa" | "teams" | "hill" | "raid";

interface BattlePlan {
  mode: SetupMode;
  teams: string[][];
  players: Player[];
  /** A hand-drawn field's code, instead of one of the eight. */
  field?: string;
  /** A map id, or "random". */
  mapId: string;
  /** A particular field, from a field code. */
  seed?: number;
  skill: Skill;
  /** Against the adaptive CPU: its level now. */
  level?: number;
  rules: Partial<Rules>;
}

interface Props {
  mode: SetupMode;
  records: Records;
  prefs: Prefs;
  onPrefs(p: Prefs): void;
  onStart(plan: BattlePlan): void;
  onBack(): void;
  /** Birds earned beyond the usual nine (Old Spur, once beaten). */
  extra?: ChickenDef[];
  /** A field code to start with, from the editor. */
  field?: string;
}

export function Setup({ mode, records, prefs, onPrefs, onStart, onBack, extra = [], field: startField }: Props) {
  const roster = [...ROSTER, ...extra];
  const [code, setCode] = useState(startField ?? "");
  const field = readFieldCode(code);
  const custom = isFieldCode(code) ? code.trim() : null;
  /** Free-for-all: the other squads, picked ahead so the player can see them. */
  const [others, setOthers] = useState<string[][]>([]);
  const teamMode = mode === "teams";
  const ffa = teamMode ? { squads: 4, people: 1 } : prefs.ffa;
  const teamPlay = TEAM_PLAY.find((p) => p.id === prefs.teamPlay) ?? TEAM_PLAY[0];
  /** Which squads are people's: the first few in a free-for-all, or as the team setting says. */
  const personAt = (t: number) => (teamMode ? teamPlay.people.includes(t) : t < ffa.people);
  const multi = mode === "ffa" || teamMode;
  /** King of the hill and the boss raid pick their other squad the way a quick battle does. */
  const versus = mode === "cpu" || mode === "hill" || mode === "raid";
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [squads, setSquads] = useState<[string[], string[]]>([prefs.squad.slice(0, prefs.size), []]);
  const [shown, setShown] = useState(prefs.squad[0] ?? "henrietta");
  /** The CPU's squad, picked before the battle so the player can see who they are up against. */
  const [rival, setRival] = useState<string[]>([]);
  const size = prefs.size;
  /** Two players, drafting: they take turns from one pool, round and back, and nobody gets the same bird. */
  const drafting = mode === "pass" && !!prefs.draft && step === 0;
  const picked = squads[0].length + squads[1].length;
  const draftTurn = Math.floor(picked / 2) % 2 === 0 ? picked % 2 : 1 - (picked % 2);
  const draftLog = useRef<number[]>([]);
  const picking = drafting ? draftTurn : step === 1 ? 1 : 0;
  const squad = squads[picking];

  const setSquad = (next: string[]) => setSquads(picking === 0 ? [next, squads[1]] : [squads[0], next]);
  const toggle = (id: string) => {
    setShown(id);
    if (drafting) {
      if (squads[0].includes(id) || squads[1].includes(id) || picked >= size * 2) return;
      draftLog.current.push(draftTurn);
      setSquads(draftTurn === 0 ? [[...squads[0], id], squads[1]] : [squads[0], [...squads[1], id]]);
      return;
    }
    if (squad.includes(id)) setSquad(squad.filter((x) => x !== id));
    else if (squad.length < size) setSquad([...squad, id]);
  };
  const resize = (n: number) => {
    onPrefs({ ...prefs, size: n });
    setSquads([squads[0].slice(0, n), squads[1].slice(0, n)]);
  };
  const back = () => {
    if (step === 0) onBack();
    else if (step === 2 && (mode !== "pass" || prefs.draft)) setStep(0);
    else setStep((step - 1) as 0 | 1);
  };
  /** Squads for everybody else in a free-for-all. Birds may turn up twice; their feathers tell them apart. */
  const dealOthers = (count: number) => {
    const ids = roster.map((c) => c.id);
    const out: string[][] = [];
    const used = new Set(squads[0]);
    for (let t = 1; t < count; t++) {
      const pool = ids.filter((id) => !used.has(id));
      const team = fill([], size, [], pool.length >= size ? pool : ids);
      team.forEach((id) => used.add(id));
      out.push(team);
    }
    setOthers(out);
  };
  const undoPick = () => {
    const who = draftLog.current.pop();
    if (who === undefined) return;
    setSquads(who === 0 ? [squads[0].slice(0, -1), squads[1]] : [squads[0], squads[1].slice(0, -1)]);
  };
  const next = () => {
    if (drafting) {
      setStep(2);
      return;
    }
    if (step === 0) onPrefs({ ...prefs, squad: squads[0] });
    if (versus) setRival(fill([], size, squads[0], roster.map((c) => c.id)));
    if (multi) dealOthers(ffa.squads);
    setStep(step === 0 && mode === "pass" ? 1 : 2);
  };
  const start = () => {
    const teams =
      multi ? [squads[0], ...others]
      : mode === "raid" ? [squads[0], rival.length === size ? rival : fill([], size, squads[0]), ["gobbler"]]
      : versus ? [squads[0], rival.length === size ? rival : fill([], size, squads[0])]
      : [squads[0], squads[1]];
    const players: Player[] =
      multi ? teams.map((_, t) => (personAt(t) ? "human" : "cpu"))
      : mode === "raid" ? ["human", "cpu", "cpu"]
      : versus ? ["human", "cpu"]
      : ["human", "human"];
    onStart({
      mode, teams: dress(teams, mode === "pass" ? [] : worn, mode === "pass" ? {} : hatsWorn), players, mapId: custom ? "barnyard" : (field?.mapId ?? prefs.mapId),
      seed: field?.seed, field: custom ?? undefined,
      ...(prefs.skill === "adaptive" ? { skill: skillAt(records.adapt), level: records.adapt } : { skill: prefs.skill }),
      rules: {
        ...prefs.rules, turnSeconds: prefs.turnSeconds, ...(teamMode ? { sides: [0, 1, 0, 1] } : {}),
        ...(mode === "hill" ? { hill: true, hillTarget: prefs.hillTarget ?? 5 } : {}),
        ...(mode === "raid" ? { sides: [0, 0, 1] } : {}),
      },
    });
  };
  /** Feathers chosen and earned. */
  const worn = prefs.feathers.filter((id) => records.feathers.includes(id));
  /** Hats chosen and earned. */
  const earnedHats = hatsEarned(records);
  const hatsWorn = Object.fromEntries(Object.entries(prefs.hats).filter(([, h]) => earnedHats.some((x) => x.id === h)));

  if (step === 2) {
    return (
      <div className="setup">
        <header className="setup-head">
          <button className="link" onClick={back}>Back</button>
          <h2>Pick the field</h2>
        </header>
        <div className="setup-body">
          <FieldPicker prefs={prefs} onPrefs={onPrefs} records={records} code={code} setCode={setCode} field={field} custom={custom} />
          <Opponents
            mode={mode} prefs={prefs} onPrefs={onPrefs} mine={squads[0]} others={others} worn={worn} rival={rival} ffa={ffa} teamPlay={teamPlay}
            personAt={personAt} dealOthers={dealOthers} newRival={() => setRival(fill([], size, squads[0], roster.map((c) => c.id)))}
          />
          <Options prefs={prefs} onPrefs={onPrefs} records={records} cpu={versus || (mode === "ffa" && ffa.people < ffa.squads) || (teamMode && teamPlay.people.length < 4)} />
        </div>
        <footer className="setup-foot">
          <button className="big" onClick={start}>Start the battle</button>
        </footer>
      </div>
    );
  }


  const short = drafting ? size * 2 - picked : size - squad.length;
  return (
    <div className="setup" style={{ "--team": TEAM_COLORS[picking] } as React.CSSProperties}>
      <header className="setup-head">
        <button className="link" onClick={back}>Back</button>
        <h2>{drafting ? (short > 0 ? `${TEAM_NAMES[picking]}: your pick` : "The draft is done") : mode === "pass" ? `${TEAM_NAMES[picking]}: pick your birds` : mode === "ffa" ? "Free-for-all: pick your squad" : teamMode ? "Team battle: pick your squad" : mode === "hill" ? "King of the hill: pick your squad" : mode === "raid" ? "Boss raid: pick your squad" : "Pick your squad"}</h2>
      </header>
      <div className="setup-body">
        <div className="chips" role="group" aria-label="Birds in each squad">
          <span className="chips-label">Birds a side</span>
          {[2, 3, 4].map((n) => (
            <button key={n} className={`chip ${size === n ? "on" : ""}`} aria-pressed={size === n} disabled={step === 1 || (drafting && picked > 0)} onClick={() => resize(n)}>{n}</button>
          ))}
          {mode === "pass" && step === 0 && (
            <>
              <span className="chips-label">Picking</span>
              <button className={`chip ${!prefs.draft ? "on" : ""}`} aria-pressed={!prefs.draft} onClick={() => { onPrefs({ ...prefs, draft: false }); setSquads([squads[0], []]); draftLog.current = []; }}>Each picks a squad</button>
              <button className={`chip ${prefs.draft ? "on" : ""}`} aria-pressed={!!prefs.draft} onClick={() => { onPrefs({ ...prefs, draft: true }); setSquads([[], []]); draftLog.current = []; }}>Draft</button>
            </>
          )}
        </div>
        {drafting && (
          <div className="draft-board">
            {[0, 1].map((t) => (
              <div key={t} className={`draft-side ${draftTurn === t && short > 0 ? "up" : ""}`} style={{ "--team": TEAM_COLORS[t] } as React.CSSProperties}>
                <strong>{TEAM_NAMES[t]}</strong>
                <span className="squad-row-mini">
                  {Array.from({ length: size }, (_, i) => squads[t][i]).map((id, i) => (id ? <Portrait key={i} def={chickenById(id)} size={36} flip={t === 1} /> : <i key={i} className="empty-slot" />))}
                </span>
              </div>
            ))}
            <p className="fine">Take turns: one pick each, then two each, round and back. A bird picked is gone for the other side.</p>
          </div>
        )}
        {!drafting && (
          <SavedSquads
            prefs={prefs}
            onPrefs={onPrefs}
            current={squad}
            size={size}
            allowed={roster.map((c) => c.id)}
            onPick={(birds) => setSquad(birds.filter((id) => !squads[picking === 0 ? 1 : 0].includes(id)))}
          />
        )}
        <div className="picker">
          <div className="roster">
            {roster.map((c) => {
              const owner = drafting ? (squads[0].includes(c.id) ? 0 : squads[1].includes(c.id) ? 1 : -1) : -1;
              const place = drafting ? (owner >= 0 ? squads[owner === 1 ? 1 : 0].indexOf(c.id) : -1) : squad.indexOf(c.id);
              return (
                <button
                  key={c.id}
                  className={`bird ${place >= 0 ? "on" : ""} ${shown === c.id ? "shown" : ""} ${owner >= 0 ? "taken" : ""}`}
                  aria-pressed={place >= 0}
                  onClick={() => toggle(c.id)}
                  style={owner >= 0 ? ({ "--team": TEAM_COLORS[Math.max(0, owner)] } as React.CSSProperties) : undefined}
                >
                  {place >= 0 && <b className="order">{drafting ? Math.max(0, owner) + 1 : place + 1}</b>}
                  <Portrait def={chickenById(prefs.feathers.includes(c.id) && records.feathers.includes(c.id) ? `${c.id}*` : c.id)} size={68} />
                  <strong>{c.name}</strong>
                  <small>
                    <ShotIcon kind={WEAPONS[c.signature].kind} size={18} />
                    {WEAPONS[c.signature].name}
                  </small>
                </button>
              );
            })}
          </div>
          <BirdCard shown={shown} mode={mode} prefs={prefs} onPrefs={onPrefs} records={records} />
        </div>
      </div>
      <footer className="setup-foot">
        {drafting ? (
          <>
            <p className="fine">{short > 0 ? `${short} picks to go.` : "Both squads are full."}</p>
            <button className="big ghost" onClick={undoPick} disabled={picked === 0}>Undo the last pick</button>
          </>
        ) : (
          <>
            <p className="fine">{short > 0 ? `Pick ${short} more. They take their turns in the order you pick them.` : "Tap a bird to take it out again."}</p>
            <button className="big ghost" onClick={() => setSquad(fill(squad, size, squads[picking === 0 ? 1 : 0], roster.map((c) => c.id)))} disabled={short === 0}>Fill the rest for me</button>
          </>
        )}
        <button className="big" disabled={short > 0} onClick={next}>{step === 0 && mode === "pass" && !drafting ? "Next squad" : "Pick the field"}</button>
      </footer>
    </div>
  );
}

const MODE_NAMES: Record<SetupMode, string> = { cpu: "Quick battle", pass: "Two players", ffa: "Free-for-all", teams: "Team battle", hill: "King of the hill", raid: "Boss raid" };

/** Starts the battle a setup screen has planned. */
export function startBattle(shell: Shell, plan: BattlePlan) {
  const mapId = plan.mapId === "random" ? MAPS[Math.floor(Math.random() * MAPS.length)].id : plan.mapId;
  // Your own birds' perks, in the battles that use them; nobody else's.
  const perks = PERK_MODES.has(plan.mode) ? { perks: plan.teams.map((team, t) => team.map((id) => (t === 0 ? shell.ownPerks(id) : []))) } : {};
  shell.go({
    at: "battle", n: nextN(), mode: plan.mode, skill: plan.skill, level: plan.level, players: plan.players,
    setup: { mapId, seed: plan.seed ?? newSeed(), teams: plan.teams, field: plan.field, rules: { ...DEFAULT_RULES, ...plan.rules }, ...perks },
  });
}

export function PlannedBattle({ shell, screen }: Route<"battle">) {
  const { setup, mode } = screen;
  const kept = shell.keeping(screen, `${MODE_NAMES[mode] ?? "Battle"} on ${mapById(setup.mapId).name.toLowerCase()}`);
  return (
    <Battle
      {...shell.battle}
      {...kept}
      setup={setup}
      players={screen.players}
      skill={screen.skill}
      level={screen.level}
      mode={mode}
      onReport={(rep) => {
        shell.report(rep);
        // Against the adaptive CPU, with one person playing: it moves with the result.
        if (screen.level !== undefined && screen.players.filter((p) => p === "human").length === 1) {
          const won = rep.winners ? rep.winners.includes(0) : rep.winner === 0;
          shell.setRecords((r) => ({ ...r, adapt: adaptAfter(r.adapt, rep.winner < 0 ? null : won) }));
        }
      }}
      onRematch={() => {
        kept.onSave(null);
        // Against the adaptive CPU, at the level the last battle left it.
        const level = screen.level === undefined ? {} : { level: shell.records.adapt, skill: skillAt(shell.records.adapt) };
        shell.go({ ...screen, ...level, n: nextN(), resume: undefined, setup: { ...setup, seed: newSeed() } });
      }}
      onReplay={() => shell.go({ ...screen, n: nextN(), resume: undefined })}
      onNewBattle={() => shell.go({ at: "setup", mode })}
    />
  );
}
