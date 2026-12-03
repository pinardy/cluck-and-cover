import { ROSTER, RUSH_HEAL, RUSH_STAGES, chickenById, mapById, newRush, rushAfterWin, rushSetup, rushStage, type ChickenDef, type RushRun } from "../game";
import { TEAM_COLORS } from "../render/teams";
import { Battle } from "./Battle";
import { newSeed, type Records } from "./records";
import type { Saving } from "./SavedSquads";
import { nextN, type Route, type Shell } from "./shell";
import { SquadPicker, Survivors, useDraft } from "./squad";

// Boss rush: the hardest fight of each part of the campaign, one after another, with one squad.
// Between fights the squad rests a little, and sees who is next.

const FIGHTS = RUSH_STAGES.length;

/** Who is up next, by name. */
const foesOf = (run: RushRun) => {
  const setup = rushSetup(run);
  return setup.teams[setup.teams.length - 1].map((id) => chickenById(id).name).join(", ");
};

interface Props {
  records: Records;
  extra: ChickenDef[];
  saved?: Saving;
  onStart(squad: string[]): void;
  onFight(): void;
  onAbandon(): void;
  onBack(): void;
}

/** Picking a squad for a rush, or the rest between fights of one under way. */
export function RushStart({ records, extra, saved, onStart, onFight, onAbandon, onBack }: Props) {
  const pick = useDraft();
  const run = records.rush;
  const stage = run && rushStage(run);
  return (
    <div className="setup" style={{ "--team": TEAM_COLORS[0] } as React.CSSProperties}>
      <header className="setup-head">
        <button className="link" onClick={onBack}>Back</button>
        <h2>Boss rush</h2>
      </header>
      <div className="setup-body">
        {!run && (
          <p className="fine">
            The {FIGHTS} hardest fights in the campaign, one after another: {RUSH_STAGES.map((s) => s.name).join(", ")}. One squad of three for all of them. Wounds and items carry over, a bird that goes out stays out, and between fights everyone still standing gets a little breath back. One loss and the rush is over. Best so far: {records.rushBest} of {FIGHTS}.
          </p>
        )}
        {run && stage && (
          <section className="road-current">
            <h3>Fight {run.fight} of {FIGHTS}: {stage.name}</h3>
            <Survivors squad={run.squad} health={run.health} />
            <p className="fine">
              <em>“{stage.intro}”</em>
            </p>
            <p className="fine">
              On {mapById(stage.mapId).name.toLowerCase()}, against {foesOf(run)}{stage.partners ? `, with ${stage.partners.map((id) => chickenById(id).name).join(", ")} on your side` : ""}.
              {run.fight > 1 ? ` Everyone still standing got ${Math.round(RUSH_HEAL * 100)}% of their health back.` : ""}
            </p>
            <div className="row-buttons">
              <button className="big" onClick={onFight}>Fight</button>
              <button className="big ghost" onClick={() => window.confirm("Give up this rush? It will be lost.") && onAbandon()}>Give up this rush</button>
            </div>
          </section>
        )}
        {!run && <SquadPicker roster={[...ROSTER, ...extra]} pick={pick} saved={saved} />}
      </div>
      {!run && (
        <footer className="setup-foot">
          <p className="fine">{pick.note}</p>
          <button className="big" disabled={!pick.ready} onClick={() => onStart(pick.draft)}>Start the rush</button>
        </footer>
      )}
    </div>
  );
}

/** Starts a new rush with a squad, and shows who is first. */
export function startRush(shell: Shell, squad: string[]) {
  shell.setRecords((r) => ({ ...r, rush: newRush(squad, newSeed()) }));
  shell.go({ at: "rush" });
}

/** The rush's next fight. */
export function playRush(shell: Shell, run: RushRun) {
  const setup = rushSetup(run);
  const teams = setup.teams.map((team, t) => (t === 0 ? shell.dress([team])[0] : team));
  // Your birds' own perks.
  const perks = teams.map((team, t) => team.map((id) => (t === 0 ? shell.ownPerks(id) : [])));
  shell.go({ at: "rush-battle", n: nextN(), run, setup: { ...setup, teams, perks } });
}

export function RushBattle({ shell, screen }: Route<"rush-battle">) {
  const { run } = screen;
  const stage = rushStage(run);
  const last = run.fight >= FIGHTS;
  const won = run.fight - 1;
  // Against the Gobbler a partner squad fights on our side: their win is ours.
  const sides = screen.setup.rules.sides;
  const ours = (winner: number | null) => winner !== null && winner >= 0 && (winner === 0 || (!!sides && sides[winner] === sides[0]));
  return (
    <Battle
      {...shell.battle}
      {...shell.keeping(screen, `Boss rush, fight ${run.fight} of ${FIGHTS}`)}
      setup={screen.setup}
      players={screen.setup.teams.map((_, t) => (t === 0 ? "human" : "cpu"))}
      skill={stage.skill}
      mode="rush"
      badge={`Rush ${run.fight} of ${FIGHTS}`}
      plainResult
      onReport={(rep) => {
        const through = ours(rep.winner);
        const kept = through && !last ? rushAfterWin(run, rep.birds.filter((b) => b.team === 0)) : null;
        shell.setRecords((r) => ({ ...r, rush: kept }));
        shell.report({ ...rep, mode: "rush", rush: through ? run.fight : won });
      }}
      resultNote={(winner) =>
        ours(winner)
          ? last ? "Every boss beaten, one after another. Nobody does that!" : `${stage.name}: won. ${FIGHTS - run.fight} to go.`
          : `The rush ends after ${won} fight${won === 1 ? "" : "s"}. Best ever: ${Math.max(shell.records.rushBest, won)} of ${FIGHTS}.`}
      resultPrimary={() =>
        shell.records.rush ? { label: "Rest, then the next fight", onClick: () => shell.go({ at: "rush" }) } : { label: "Start a new rush", onClick: () => shell.go({ at: "rush" }) }}
      onRematch={() => playRush(shell, run)}
    />
  );
}
