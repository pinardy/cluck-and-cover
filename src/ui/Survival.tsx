import { useRef, useState } from "react";
import { ITEMS, ITEM_IDS, ROSTER, WAVE_HEAL, chickenById, mapById, waveSetup, waveSkill, type ChickenDef, type ItemId, type SurvivalRun } from "../game";
import { Battle } from "./Battle";
import { TEAM_COLORS } from "../render/teams";
import { ItemIcon } from "./ItemIcon";
import { Portrait } from "./Portrait";
import type { Records } from "./records";
import type { Saving } from "./SavedSquads";
import { nextN, type Route, type Shell } from "./shell";
import { SquadPicker, Survivors, useDraft } from "./squad";

// Survival: pick three, then wave after wave. Between waves the squad gets some health back and
// a crate to share out; wounds, items and losses all carry over.

export function SurvivalPick({ records, extra, saved, onStart, onBack }: { records: Records; extra: ChickenDef[]; saved?: Saving; onStart(squad: string[]): void; onBack(): void }) {
  const pick = useDraft();
  return (
    <div className="setup" style={{ "--team": TEAM_COLORS[0] } as React.CSSProperties}>
      <header className="setup-head">
        <button className="link" onClick={onBack}>Back</button>
        <h2>Survival</h2>
      </header>
      <div className="setup-body">
        <p className="fine">
          Three birds against wave after wave, each bigger and better than the last. Wounds carry over; so do the fallen. Best so far: {records.survivalBest} wave{records.survivalBest === 1 ? "" : "s"}.
        </p>
        <SquadPicker roster={[...ROSTER, ...extra]} pick={pick} saved={saved} />
      </div>
      <footer className="setup-foot">
        <p className="fine">{pick.note}</p>
        <button className="big" disabled={!pick.ready} onClick={() => onStart(pick.draft)}>
          Wave 1
        </button>
      </footer>
    </div>
  );
}

/** Between waves: who is left and how they are, and a crate to share out. */
export function Interlude({ run, crate, onGive, onNext, onQuit }: { run: SurvivalRun; crate: ItemId[]; onGive(bird: number, item: ItemId): void; onNext(): void; onQuit(): void }) {
  const [picked, setPicked] = useState<ItemId | null>(crate[0] ?? null);
  const done = run.wave - 1;
  return (
    <div className="setup">
      <header className="setup-head">
        <h2>Wave {done} cleared</h2>
      </header>
      <div className="setup-body">
        <p>Everyone still standing has caught their breath: a quarter of their health back. A crate came down too.</p>
        {crate.length > 0 && (
          <section className="rival">
            <h3>The crate: pick an item, then the bird to give it to</h3>
            <div className="chips" role="group" aria-label="Item">
              {crate.map((item, i) => (
                <button key={i} className={`chip ${picked === item ? "on" : ""}`} aria-pressed={picked === item} onClick={() => setPicked(item)}>
                  <ItemIcon item={item} size={18} /> {ITEMS[item].name}
                </button>
              ))}
            </div>
          </section>
        )}
        <Survivors
          squad={run.squad}
          health={run.health}
          more={(i) => ITEM_IDS.filter((x) => (run.items[i][x] ?? 0) > 0).map((x) => ` · ${ITEMS[x].name} ×${run.items[i][x]}`)}
          action={(i) =>
            run.health[i] > 0 && picked && crate.length > 0 && (
              <button className="chip" onClick={() => { onGive(i, picked); setPicked(null); }}>Give it to {chickenById(run.squad[i]).name}</button>
            )}
        />
        <section className="rival" aria-label="The next wave">
          <h3>Wave {run.wave}: CPU on {waveSkill(run.wave)[0].toUpperCase() + waveSkill(run.wave).slice(1)}, each bird {Math.round(6 * (run.wave - 1))}% tougher</h3>
          <ul>
            {waveSetup(run).teams[1].map((id, i) => {
              const c = chickenById(id);
              return (
                <li key={i}>
                  <Portrait def={c} size={44} flip />
                  <span><strong>{c.name}</strong></span>
                </li>
              );
            })}
          </ul>
          <p className="fine">On {mapById(waveSetup(run).mapId).name.toLowerCase()}.</p>
        </section>
      </div>
      <footer className="setup-foot">
        <button className="big ghost" onClick={onQuit}>Save and stop</button>
        <button className="big" onClick={onNext}>Wave {run.wave}</button>
      </footer>
    </div>
  );
}

/** Starts a run's next wave. The run is kept until it ends, so closing the app mid-wave can pick up from this wave. */
export function playWave(shell: Shell, run: SurvivalRun) {
  shell.setRecords((r) => ({ ...r, survivalRun: run }));
  const setup = waveSetup(run);
  shell.go({ at: "wave", n: nextN(), run, setup: { ...setup, teams: [shell.dress([setup.teams[0]])[0], ...setup.teams.slice(1)] } });
}

export function WaveBattle({ shell, screen }: Route<"wave">) {
  const { run } = screen;
  const won = run.wave - 1;
  /** The run as it stands after a wave is cleared. */
  const next = useRef<SurvivalRun | null>(null);
  return (
    <Battle
      {...shell.battle}
      {...shell.keeping(screen, `Survival, wave ${run.wave}`)}
      setup={screen.setup}
      players={["human", "cpu"]}
      skill={waveSkill(run.wave)}
      mode="survival"
      badge={`Wave ${run.wave}`}
      plainResult
      onReport={(rep) => {
        next.current = null;
        if (rep.winner === 0) {
          // Wounds and items carry over, and everyone standing catches their breath.
          const mine = rep.birds.filter((b) => b.team === 0);
          const alive = run.squad.map((_, i) => i).filter((i) => run.health[i] > 0);
          const health = run.health.map(() => 0);
          const items = run.items.map((x) => ({ ...x }));
          alive.forEach((i, k) => {
            const b = mine[k];
            health[i] = b && b.fit ? Math.min(1, (b.health ?? 0) + WAVE_HEAL) : 0;
            if (b?.items) items[i] = { ...b.items };
          });
          next.current = { ...run, wave: run.wave + 1, health, items };
        }
        const kept = next.current;
        shell.setRecords((r) => ({ ...r, survivalRun: kept }));
        shell.report({ ...rep, mode: "survival", waves: kept ? run.wave : won });
      }}
      resultNote={(winner) =>
        winner === 0 ? `Wave ${run.wave} cleared.` : `The run ends after ${won} wave${won === 1 ? "" : "s"}. Best ever: ${Math.max(shell.records.survivalBest, won)}.`}
      resultPrimary={(winner) =>
        winner === 0
          ? {
              label: `On to wave ${run.wave + 1}`,
              onClick: () => {
                const kept = next.current;
                if (!kept) return;
                // A crate to share out between waves, two every third wave.
                const crate = Array.from({ length: kept.wave % 3 === 0 ? 2 : 1 }, () => ITEM_IDS[Math.floor(Math.random() * ITEM_IDS.length)]);
                shell.go({ at: "interlude", run: kept, crate });
              },
            }
          : { label: "Start a new run", onClick: () => shell.go({ at: "survival" }) }}
      onRematch={() => playWave(shell, run)}
    />
  );
}
