import { useState } from "react";
import { SPUR_STAGES, STAGES, starsFor, type ChickenDef, type Stage } from "../game";
import { TEAM_COLORS, TEAM_NAMES } from "../render/teams";
import type { Player } from "./Battle";
import { Portrait } from "./Portrait";

export interface Summary {
  /** 0 or 1, or -1 if the last birds went together. */
  winner: number;
  turns: number;
  /** In a team battle, every squad on the winning side. */
  winners?: number[];
  birds: { def: ChickenDef; team: number; fit: boolean; hp: number; dealt: number; outs: number; best: number }[];
}

interface Props {
  summary: Summary;
  players: Player[];
  /** What to call each squad. */
  names: string[];
  /** A line of its own under the headline: the daily score, the wave reached. */
  note?: string;
  /** Replaces the usual buttons' first: "Next wave", say. */
  primary?: { label: string; onClick(): void };
  /** A line to send, for the daily field: shared, or copied where there is no share sheet. */
  brag?: string;
  /** Builds a replay code for the whole battle. */
  onShare?(): Promise<string>;
  onWatch?(): void;
  /** Watch the battle's best moment again. */
  onMoment?(): void;
  /** The field code, to play this field again or pass it on. */
  code: string;
  /** A campaign stage: stars for a win, and the way on. */
  stage?: Stage;
  onRematch(): void;
  onReplay?(): void;
  onNext?(): void;
  onNewBattle?(): void;
  onExit?(): void;
}

export function Result({ summary, players, names, note, primary, brag, onShare, onWatch, onMoment, code, stage, onRematch, onReplay, onNext, onNewBattle, onExit }: Props) {
  const { winner } = summary;
  const [copied, setCopied] = useState(false);
  const [bragged, setBragged] = useState(false);
  const [shared, setShared] = useState<"" | "busy" | "copied" | "failed">("");
  const people = players.map((p, t) => (p === "human" ? t : -1)).filter((t) => t >= 0);
  const solo = people.length === 1;
  const won = winner === 0;
  const together = (summary.winners?.length ?? 0) > 1 ? summary.winners! : null;
  const headline =
    winner < 0 ? "Nobody left standing"
    : together ? (solo ? (together.includes(people[0]) ? "Your side wins" : "The other side wins") : `${together.map((t) => names[t] ?? TEAM_NAMES[t]).join(" and ")} win`)
    : solo ? (winner === people[0] ? "You win" : players[winner] === "remote" ? `${names[winner]} wins` : players[winner] === "cpu" ? (players.filter((p) => p === "cpu").length > 1 ? `${names[winner]} wins` : "The CPU wins") : `${names[winner]} wins`)
    : `${names[winner] ?? TEAM_NAMES[winner]} wins`;
  const share = async () => {
    if (!onShare) return;
    setShared("busy");
    try {
      const text = await onShare();
      await navigator.clipboard.writeText(text);
      setShared("copied");
    } catch {
      setShared("failed");
    }
  };
  const best = [...summary.birds].sort((a, b) => b.dealt - a.dealt)[0];
  const lost = summary.birds.filter((b) => b.team === 0 && !b.fit).length;
  const stars = stage && won ? starsFor(stage, lost, summary.turns) : 0;
  const last = stage && (stage.id === STAGES[STAGES.length - 1].id || stage.id === SPUR_STAGES[SPUR_STAGES.length - 1].id);
  const copy = () => {
    navigator.clipboard?.writeText(code).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  };
  return (
    <div className="sheet" role="dialog" aria-label="Result">
      <div className="card result">
        <h2 style={{ color: winner >= 0 ? TEAM_COLORS[winner] : undefined }}>{headline}</h2>
        {stage && won && (
          <div className="stars" aria-label={`${stars} star${stars === 1 ? "" : "s"} of 3`}>
            {[1, 2, 3].map((i) => (
              <span key={i} className={i <= stars ? "on" : ""} aria-hidden="true">★</span>
            ))}
            <small>
              {stars === 3 ? "Flawless, and quick about it." : stars === 2 ? `No bird lost. Win in ${stage.par} turns or fewer for the third star.` : "Win without losing a bird for the second star."}
            </small>
          </div>
        )}
        {note && <p className="result-note">{note}</p>}
        <p className="fine">
          Over in {summary.turns} turns. {best && best.dealt > 0 ? `${best.def.name} did the most damage: ${best.dealt}.` : ""}
        </p>
        <div className="tally">
          {players.map((_, team) => (
            <table key={team} style={{ "--team": TEAM_COLORS[team] } as React.CSSProperties}>
              <caption>{names[team]}</caption>
              <thead>
                <tr>
                  <th scope="col">Bird</th>
                  <th scope="col">Damage</th>
                  <th scope="col">Best shot</th>
                  <th scope="col">Outs</th>
                </tr>
              </thead>
              <tbody>
                {summary.birds.filter((b) => b.team === team).map((b, i) => (
                  <tr key={i} className={b.fit ? "" : "gone"}>
                    <th scope="row">
                      <Portrait def={b.def} size={34} eye={b.fit ? (winner === team || summary.winners?.includes(team) ? "happy" : "open") : "ko"} />
                      {b.def.name}
                    </th>
                    <td>{b.dealt}</td>
                    <td>{b.best}</td>
                    <td>{b.outs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
        {!stage && code && (
          <p className="code">
            Field code <b>{code}</b>
            <button className="link" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
            <small>Enter it when picking a field to play this one again, or send it to a friend.</small>
          </p>
        )}
        {(onShare || onWatch) && (
          <p className="code">
            {onMoment && <button className="link" onClick={onMoment}>Watch the best moment</button>}
            {onWatch && <button className="link" onClick={onWatch}>Watch it again</button>}
            {onShare && (
              <button className="link" onClick={share} disabled={shared === "busy"}>
                {shared === "copied" ? "Replay code copied" : shared === "busy" ? "Making the code…" : "Copy a replay code"}
              </button>
            )}
            <small>{shared === "failed" ? "This browser would not copy it. Try again." : "Paste a replay code into Replays, under More ways to play."}</small>
          </p>
        )}
        {brag && (
          <p className="code">
            <button
              className="link"
              onClick={() => {
                if (typeof navigator.share === "function") navigator.share({ text: brag }).catch(() => {});
                else navigator.clipboard?.writeText(brag).then(() => setBragged(true), () => {});
              }}
            >
              {bragged ? "Copied" : "Share your score"}
            </button>
            <small>{brag}</small>
          </p>
        )}
        <div className="actions">
          {stage && won && onNext && <button className="big" onClick={onNext}>{last ? "See the ending" : "Next stage"}</button>}
          {stage && !won && <button className="big" onClick={onRematch}>Try again</button>}
          {primary && <button className="big" onClick={primary.onClick}>{primary.label}</button>}
          {!stage && !primary && <button className="big" onClick={onRematch}>Rematch</button>}
          {!stage && onReplay && <button className="big ghost" onClick={onReplay}>Same field again</button>}
          {stage && won && <button className="big ghost" onClick={onRematch}>Play it again</button>}
          {onNewBattle && <button className="big ghost" onClick={onNewBattle}>{stage ? "Campaign" : "New battle"}</button>}
          {onExit && <button className="big ghost" onClick={onExit}>Menu</button>}
        </div>
      </div>
    </div>
  );
}
