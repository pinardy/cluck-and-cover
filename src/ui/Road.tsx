import { PERKS, ROAD_LENGTH, ROSTER, chickenById, mapById, roadAfterWin, roadSetup, roadSkill, type ChickenDef, type PerkId, type RoadRun } from "../game";
import { Battle } from "./Battle";
import { TEAM_COLORS } from "../render/teams";
import type { Records } from "./records";
import type { Saving } from "./SavedSquads";
import { nextN, type Route, type Shell } from "./shell";
import { SquadPicker, Survivors, useDraft } from "./squad";

// The long road: pick three, then field after field. After every win the squad picks one of
// three perks; one loss and the road ends.

interface Props {
  records: Records;
  extra: ChickenDef[];
  saved?: Saving;
  onStart(squad: string[]): void;
  onContinue(): void;
  onAbandon(): void;
  onBack(): void;
}

export function RoadStart({ records, extra, saved, onStart, onContinue, onAbandon, onBack }: Props) {
  const pick = useDraft();
  const run = records.road;
  return (
    <div className="setup" style={{ "--team": TEAM_COLORS[0] } as React.CSSProperties}>
      <header className="setup-head">
        <button className="link" onClick={onBack}>Back</button>
        <h2>The long road</h2>
      </header>
      <div className="setup-body">
        <p className="fine">
          {ROAD_LENGTH} battles, a different field each time, against squads that get tougher and pick up perks of their own. After every win, your squad picks one of three perks, and every bird keeps it for the rest of the road. Wounds carry over. One loss and the road ends. Best so far: {records.roadBest} of {ROAD_LENGTH}.
        </p>
        {run && (
          <section className="road-current">
            <h3>On the road</h3>
            <RoadSummary run={run} />
            <div className="row-buttons">
              <button className="big" onClick={onContinue}>{run.offers ? "Pick a perk" : `Battle ${run.stage}`}</button>
              <button className="big ghost" onClick={() => window.confirm("Give up this road? It will be lost.") && onAbandon()}>Give up this road</button>
            </div>
          </section>
        )}
        {!run && <SquadPicker roster={[...ROSTER, ...extra]} pick={pick} saved={saved} />}
      </div>
      {!run && (
        <footer className="setup-foot">
          <p className="fine">{pick.note}</p>
          <button className="big" disabled={!pick.ready} onClick={() => onStart(pick.draft)}>Set off</button>
        </footer>
      )}
    </div>
  );
}

/** Who is left on the road and how they are, and the perks picked so far. */
function RoadSummary({ run }: { run: RoadRun }) {
  const setup = roadSetup(run);
  return (
    <>
      <Survivors squad={run.squad} health={run.health} />
      <p className="fine">
        {run.perks.length ? <>Perks: {run.perks.map((p) => PERKS[p as PerkId]?.name ?? p).join(", ")}.</> : "No perks yet."}{" "}
        {!run.offers && <>Next: battle {run.stage} of {ROAD_LENGTH}, {mapById(setup.mapId).name.toLowerCase()}, against {setup.teams[1].map((id) => chickenById(id).name).join(", ")} ({roadSkill(run.stage)}).</>}
      </p>
    </>
  );
}

/** After a win on the road: three perks, pick one. */
export function RoadPerk({ run, onPick, onQuit }: { run: RoadRun; onPick(perk: string): void; onQuit(): void }) {
  const won = run.stage - 1;
  return (
    <div className="setup">
      <header className="setup-head">
        <h2>Battle {won} of {ROAD_LENGTH} won</h2>
      </header>
      <div className="setup-body">
        <RoadSummary run={{ ...run, offers: undefined }} />
        <h3>Pick a perk for the whole squad</h3>
        <div className="perk-pick wide" role="group" aria-label="Pick a perk">
          {(run.offers ?? []).map((p) => (
            <button key={p} className="perk-card" onClick={() => onPick(p)}>
              <strong>{PERKS[p as PerkId].name}</strong>
              <small>{PERKS[p as PerkId].blurb}</small>
              {run.perks.includes(p) && <em>You have it: this adds another</em>}
            </button>
          ))}
        </div>
      </div>
      <footer className="setup-foot">
        <button className="big ghost" onClick={onQuit}>Rest here (carry on later)</button>
      </footer>
    </div>
  );
}

/** Carries on down the road: a perk to pick if one is owed, otherwise the next battle. */
export function playRoad(shell: Shell, run: RoadRun) {
  shell.setRecords((r) => ({ ...r, road: run }));
  if (run.offers) {
    shell.go({ at: "road-perk", run });
    return;
  }
  const setup = roadSetup(run);
  const teams = [shell.dress([setup.teams[0]])[0], ...setup.teams.slice(1)];
  // Your birds' own perks, on top of the road's.
  const perks = setup.perks!.map((team, t) => team.map((p, i) => (t === 0 ? [...shell.ownPerks(setup.teams[0][i]), ...p] : p)));
  shell.go({ at: "road-battle", n: nextN(), run, setup: { ...setup, teams, perks } });
}

export function RoadBattle({ shell, screen }: Route<"road-battle">) {
  const { run } = screen;
  const { records } = shell;
  const last = run.stage >= ROAD_LENGTH;
  const won = run.stage - 1;
  return (
    <Battle
      {...shell.battle}
      {...shell.keeping(screen, `The long road, battle ${run.stage} of ${ROAD_LENGTH}`)}
      setup={screen.setup}
      players={["human", "cpu"]}
      skill={roadSkill(run.stage)}
      mode="road"
      badge={`Road ${run.stage} of ${ROAD_LENGTH}`}
      plainResult
      onReport={(rep) => {
        const through = rep.winner === 0;
        const kept = through && !last ? roadAfterWin(run, rep.birds.filter((b) => b.team === 0)) : null;
        shell.setRecords((r) => ({ ...r, road: kept }));
        shell.report({ ...rep, mode: "road", road: through ? run.stage : won });
      }}
      resultNote={(winner) =>
        winner === 0
          ? last ? "The end of the road: every battle won!" : `Battle ${run.stage} of ${ROAD_LENGTH} won. Pick a perk, then on to the next.`
          : `The road ends after ${won} win${won === 1 ? "" : "s"}. Best ever: ${Math.max(records.roadBest, won)}.`}
      resultPrimary={(winner) =>
        winner === 0 && !last
          ? { label: "Pick a perk", onClick: () => records.road && playRoad(shell, records.road) }
          : { label: "Start a new road", onClick: () => shell.go({ at: "road" }) }}
      onRematch={() => playRoad(shell, run)}
    />
  );
}
