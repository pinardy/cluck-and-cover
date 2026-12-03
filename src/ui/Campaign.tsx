import { useState } from "react";
import { BOSS, ENDING, FARM_ENDING, FARM_STAGES, GOBBLER, ROSTER, SPUR_ENDING, SPUR_STAGES, SQUAD_SIZE, STAGES, WEAPONS, chickenById, mapById, stageSetup, type ChickenDef, type Stage } from "../game";
import { Battle } from "./Battle";
import { TEAM_COLORS } from "../render/teams";
import { MapThumb } from "./MapThumb";
import { Portrait } from "./Portrait";
import { newSeed, type Records } from "./records";
import { nextN, type Route, type Shell } from "./shell";
import { ShotIcon } from "./ShotIcon";
import { SquadPicker, useDraft } from "./squad";

// The campaign: pick a squad of three, then climb the ladder of nine stages to Old Spur. Each
// stage opens once the one before it is won. Stars are kept, so a stage can be played again
// for a better score.

interface Props {
  records: Records;
  extra: ChickenDef[];
  onSquad(squad: string[]): void;
  onPlay(stage: number, ladder: Ladder): void;
  onBack(): void;
  /** Which ladder to show first. */
  ladder?: Ladder;
}

export type Ladder = "yard" | "spur" | "farm";

/** Old Spur's squad on his own ladder: him, and the first two of the campaign squad. */
function spurSquad(squad: string[]): string[] {
  const two = squad.filter((id) => id !== "spur" && id !== "oldspur").slice(0, 2);
  for (const c of ROSTER) if (two.length < 2 && !two.includes(c.id)) two.push(c.id);
  return ["spur", ...two];
}

const SKILL = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;

/** What a stage does differently, in words. */
function notes(stage: Stage): string[] {
  const map = mapById(stage.mapId);
  const out: string[] = [];
  if (map.twist) out.push(map.twist);
  if (stage.rules?.turnSeconds) out.push(`${stage.rules.turnSeconds} seconds a turn.`);
  if (stage.rules?.windScale && stage.rules.windScale > 1) out.push("Stronger wind than usual.");
  if (stage.rules?.turnOrder === "weight") out.push("Turns go by weight: whoever has done least goes next.");
  if (stage.rules?.weather === "rain") out.push("Rain: nothing burns, and the ground is slick.");
  if (stage.rules?.weather === "night") out.push("Night: you only see what is lit.");
  if (stage.rules?.weather === "fog") out.push("Fog: you only see birds near yours, or ones that give themselves away.");
  if (stage.rules?.weather === "snow") out.push("Snow: it settles a little every turn, filling holes.");
  if (stage.rules?.health && stage.rules.health > 1) out.push("Everybody is tougher than usual.");
  if (stage.extraSquads) out.push(`${stage.extraSquads.length + 2} squads, everybody against everybody.`);
  out.push(`CPU: ${SKILL[stage.skill]}.`);
  return out;
}

export function Campaign({ records, extra, onSquad, onPlay, onBack, ladder: firstLadder = "yard" }: Props) {
  const [ladder, setLadder] = useState<Ladder>(records.campaign.beaten ? firstLadder : "yard");
  const spur = ladder === "spur";
  const farm = ladder === "farm";
  const LIST = spur ? SPUR_STAGES : farm ? FARM_STAGES : STAGES;
  const squad = records.campaign.squad;
  const mine = spur ? spurSquad(squad) : squad;
  const [picking, setPicking] = useState(squad.length < SQUAD_SIZE);
  const pick = useDraft(squad, SQUAD_SIZE);
  const [open, setOpen] = useState<number | null>(null);
  const stars = records.campaign.stars;
  const reached = LIST.findIndex((s) => !(stars[s.id] > 0));
  const unlockedUpTo = reached < 0 ? LIST.length - 1 : reached;
  const total = LIST.reduce((sum, s) => sum + (stars[s.id] ?? 0), 0);

  if (picking) {
    return (
      <div className="setup" style={{ "--team": TEAM_COLORS[0] } as React.CSSProperties}>
        <header className="setup-head">
          <button className="link" onClick={() => (squad.length ? setPicking(false) : onBack())}>Back</button>
          <h2>Your squad for the campaign</h2>
        </header>
        <div className="setup-body">
          <p className="fine">Three birds, for the whole climb. You can change them between stages.</p>
          <SquadPicker roster={[...ROSTER, ...extra]} pick={pick} size={SQUAD_SIZE} />
        </div>
        <footer className="setup-foot">
          <p className="fine">{pick.note}</p>
          <button
            className="big"
            disabled={!pick.ready}
            onClick={() => {
              onSquad(pick.draft);
              setPicking(false);
            }}
          >
            To the ladder
          </button>
        </footer>
      </div>
    );
  }

  if (open !== null) {
    const stage = LIST[open];
    const last = !spur && open === STAGES.length - 1;
    return (
      <div className="setup">
        <header className="setup-head">
          <button className="link" onClick={() => setOpen(null)}>Back</button>
          <h2>
            {open + 1}. {stage.name}
          </h2>
        </header>
        <div className="setup-body stage-card">
          <div className="spur-says">
            <Portrait def={BOSS} size={84} flip />
            <blockquote>
              <p>{stage.intro}</p>
              <cite>{spur ? "Old Spur, to his squad" : "Old Spur, from the coop roof"}</cite>
            </blockquote>
          </div>
          <div className="stage-field">
            <MapThumb mapId={stage.mapId} width={260} />
            <div>
              <h3>{mapById(stage.mapId).name}</h3>
              <ul>
                {notes(stage).map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </div>
          </div>
          <section className="rival" aria-label="Up against">
            <h3>Up against</h3>
            <ul>
              {[...stage.foes, ...(stage.extraSquads ?? []).flat()].map((id) => {
                const c = chickenById(id);
                const w = WEAPONS[c.signature];
                return (
                  <li key={id}>
                    <Portrait def={c} size={52} flip />
                    <span>
                      <strong>{c.name}</strong>
                      <small>
                        <ShotIcon kind={w.kind} size={16} />
                        {w.name}
                      </small>
                    </span>
                  </li>
                );
              })}
            </ul>
            {last && <p className="fine">Old Spur has more than twice the health of anyone else, and gets serious at half of it.</p>}
          </section>
          <p className="fine">
            Stars: one for a win, two without losing a bird, three for that in {stage.par} turns or fewer.
            {stars[stage.id] ? ` Best so far: ${"★".repeat(stars[stage.id])}.` : ""}
          </p>
        </div>
        <footer className="setup-foot">
          <div className="squad-strip" aria-label="Your squad">
            {mine.map((id) => (
              <Portrait key={id} def={chickenById(id)} size={40} />
            ))}
          </div>
          <button className="big" onClick={() => onPlay(open, ladder)}>
            Start
          </button>
        </footer>
      </div>
    );
  }

  return (
    <div className="setup">
      <header className="setup-head">
        <button className="link" onClick={onBack}>Back</button>
        <h2>Campaign</h2>
      </header>
      <div className="setup-body">
        {records.campaign.beaten && (
          <div className="seg ladder-tabs" role="tablist" aria-label="Ladder">
            <button role="tab" className={`chip ${ladder === "yard" ? "on" : ""}`} aria-selected={ladder === "yard"} onClick={() => { setLadder("yard"); setOpen(null); }}>Up the yard</button>
            <button role="tab" className={`chip ${farm ? "on" : ""}`} aria-selected={farm} onClick={() => { setLadder("farm"); setOpen(null); }}>Beyond the yard</button>
            <button role="tab" className={`chip ${spur ? "on" : ""}`} aria-selected={spur} onClick={() => { setLadder("spur"); setOpen(null); }}>Old Spur’s ladder</button>
          </div>
        )}
        <div className="ladder-head">
          <Portrait def={farm ? GOBBLER : BOSS} size={72} flip={!spur} eye={spur ? "happy" : undefined} />
          <div>
            {farm ? (
              <p>
                Chapter two: <strong>beyond the yard</strong>, with Old Spur calling the battles. Tides, nest eggs, a hilltop, rolling hay and the silo, and at the end of it, whatever has been eating all the feed.
              </p>
            ) : spur ? (
              <p>
                Play as <strong>Old Spur</strong>, with {chickenById(mine[1]).name} and {chickenById(mine[2]).name}, against the yard’s best. Six battles, all on Hard.
                {records.spurDone ? " You have held the roof. Go again for the stars." : ""}
              </p>
            ) : (
              <p>
                Nine battles up the yard to <strong>Old Spur</strong>, top of the pecking order since before you hatched.
                {records.campaign.beaten ? " You have beaten him once. Now try his own ladder, as him." : " Beat him and he joins the roster."}
              </p>
            )}
            <p className="fine">
              {total} of {LIST.length * 3} stars ·{" "}
              <button className="link inline" onClick={() => { pick.setDraft(squad); setPicking(true); }}>
                Change squad
              </button>
            </p>
          </div>
        </div>
        <ol className="ladder">
          {LIST.map((s, i) => {
            const locked = i > unlockedUpTo;
            const got = stars[s.id] ?? 0;
            return (
              <li key={s.id}>
                <button className={`rung ${locked ? "locked" : ""} ${i === unlockedUpTo && !got ? "next" : ""}`} disabled={locked} onClick={() => setOpen(i)}>
                  <span className="num">{i + 1}</span>
                  <MapThumb mapId={s.mapId} width={96} />
                  <span className="rung-text">
                    <strong>{s.name}</strong>
                    <small>{locked ? "Win the stage before to open this one" : `${mapById(s.mapId).name} · ${s.foes.length + (s.extraSquads ?? []).flat().length} to beat`}</small>
                  </span>
                  <span className="rung-stars" aria-label={`${got} of 3 stars`}>
                    {[1, 2, 3].map((k) => (
                      <span key={k} className={k <= got ? "on" : ""} aria-hidden="true">★</span>
                    ))}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/** Shown once Old Spur has been beaten. */
export function Ending({ onDone, spur = false, farm = false }: { onDone(): void; spur?: boolean; farm?: boolean }) {
  return (
    <div className="setup ending">
      <div className="setup-body">
        <Portrait def={farm ? GOBBLER : BOSS} size={160} eye={farm ? "ko" : "happy"} />
        <h2>{farm ? "A winter’s worth of feed" : spur ? "Long live the king" : "The top of the pecking order"}</h2>
        <p>{farm ? FARM_ENDING : spur ? SPUR_ENDING : ENDING}</p>
        <button className="big" onClick={onDone}>
          Back to the yard
        </button>
      </div>
    </div>
  );
}

const ladderOf = (ladder: Ladder) => (ladder === "spur" ? SPUR_STAGES : ladder === "farm" ? FARM_STAGES : STAGES);

/** Starts a stage of a ladder with the player's campaign squad. */
export function playStage(shell: Shell, index: number, ladder: Ladder) {
  const { squad } = shell.records.campaign;
  const setup = stageSetup(ladderOf(ladder)[index], ladder === "spur" ? spurSquad(squad) : squad, newSeed());
  shell.go({ at: "stage", n: nextN(), index, ladder, setup: { ...setup, teams: shell.dress(setup.teams) } });
}

export function StageBattle({ shell, screen }: Route<"stage">) {
  const { index, ladder } = screen;
  const list = ladderOf(ladder);
  const stage = list[index];
  return (
    <Battle
      {...shell.battle}
      {...shell.keeping(screen, `Campaign: ${stage.name}`)}
      setup={screen.setup}
      players={screen.setup.teams.map((_, t) => (t === 0 ? "human" : "cpu"))}
      skill={stage.skill}
      mode="campaign"
      stage={stage}
      onReport={shell.report}
      onRematch={() => playStage(shell, index, ladder)}
      onPlay={() => (index === list.length - 1 ? shell.go({ at: "ending", spur: ladder === "spur", farm: ladder === "farm" }) : playStage(shell, index + 1, ladder))}
      onNewBattle={() => shell.go({ at: "campaign", ladder })}
    />
  );
}
