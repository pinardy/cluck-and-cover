import { useState } from "react";
import { DEFAULT_RULES, MAPS, ROSTER, WEAPONS, type ChickenDef, type Setup as MatchSetup } from "../game";
import { Battle } from "./Battle";
import { nextN, type Route } from "./shell";
import { MapThumb } from "./MapThumb";
import { BirdButton } from "./squad";

// The practice range: one bird, a straw dummy, every shot as often as you like, and a line
// showing where each one will land.

interface Props {
  extra: ChickenDef[];
  bird: string;
  mapId: string;
  onStart(bird: string, mapId: string): void;
  onBack(): void;
}

export function Practice({ extra, bird: first, mapId: firstMap, onStart, onBack }: Props) {
  const [bird, setBird] = useState(first);
  const [mapId, setMapId] = useState(firstMap);
  const roster = [...ROSTER, ...extra];
  const chosen = roster.find((c) => c.id === bird) ?? roster[0];
  return (
    <div className="setup">
      <header className="setup-head">
        <button className="link" onClick={onBack}>Back</button>
        <h2>Practice range</h2>
      </header>
      <div className="setup-body">
        <p>
          Pick a bird and a field. Its signature shot never runs out here, the clock is off, and a dotted line shows where each throw will land at the power you are building up. Move the straw dummy wherever you like.
        </p>
        <div className="roster">
          {roster.map((c) => <BirdButton key={c.id} c={c} size={60} on={bird === c.id} onClick={() => setBird(c.id)} />)}
        </div>
        <p className="fine">
          <strong>{chosen.name}:</strong> {chosen.style} {WEAPONS[chosen.signature].blurb}
        </p>
        <div className="maps compact">
          {MAPS.map((m) => (
            <button key={m.id} className={`map ${mapId === m.id ? "on" : ""}`} aria-pressed={mapId === m.id} onClick={() => setMapId(m.id)}>
              <MapThumb mapId={m.id} width={120} />
              <strong>{m.name}</strong>
            </button>
          ))}
        </div>
      </div>
      <footer className="setup-foot">
        <button className="big" onClick={() => onStart(bird, mapId)}>Start practising</button>
      </footer>
    </div>
  );
}

export function PracticeBattle({ shell, screen }: Route<"practice-battle">) {
  const [setup] = useState((): MatchSetup => ({
    mapId: screen.mapId, seed: screen.n * 7919, teams: [shell.dress([[screen.bird]])[0], ["dummy"]], first: 0, items: [{ boost: 3, nest: 3, plank: 3, twine: 3, shovel: 3, decoy: 3 }, {}], dusters: [1, 0],
    rules: { ...DEFAULT_RULES, practice: true, turnSeconds: 0, crateEvery: 0, suddenDeath: 9999, retreatSeconds: 0 },
  }));
  return (
    <Battle
      {...shell.battle}
      setup={setup}
      players={["human", "dummy"]}
      skill="easy"
      mode="practice"
      onRematch={() => shell.go({ ...screen, n: nextN() })}
      onNewBattle={() => shell.go({ at: "practice" })}
    />
  );
}
