import { useRef, useState } from "react";
import { WEAPONS, chickenById, dailyFor, dailyScore, mapById, type Daily as DailyField } from "../game";
import { Battle } from "./Battle";
import { MapThumb } from "./MapThumb";
import { Portrait } from "./Portrait";
import type { Records } from "./records";
import { nextN, type Route } from "./shell";
import { ShotIcon } from "./ShotIcon";

// The daily field: one field, one pair of squads, one weather, the same for everyone today.

const WEATHER = {
  clear: "Clear skies", rain: "Rain: no fires, and slippery ground", night: "Night: you only see what is lit",
  fog: "Fog: birds far from yours are hidden until something gives them away", snow: "Snow: it settles a little every turn, filling holes",
} as const;

export function Daily({ daily, records, onPlay, onBack }: { daily: DailyField; records: Records; onPlay(): void; onBack(): void }) {
  const map = mapById(daily.setup.mapId);
  const best = records.daily[daily.date];
  const streak = records.streak.last === daily.date || records.streak.days > 0 ? records.streak.days : 0;
  const pretty = new Date(`${daily.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const row = (ids: string[], flip: boolean) => (
    <ul>
      {ids.map((id) => {
        const c = chickenById(id);
        return (
          <li key={id}>
            <Portrait def={c} size={52} flip={flip} />
            <span>
              <strong>{c.name}</strong>
              <small>
                <ShotIcon kind={WEAPONS[c.signature].kind} size={16} />
                {WEAPONS[c.signature].name}
              </small>
            </span>
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="setup">
      <header className="setup-head">
        <button className="link" onClick={onBack}>Back</button>
        <h2>Daily field</h2>
      </header>
      <div className="setup-body stage-card">
        <p className="fine">{pretty}. Everyone gets the same field and the same birds today; a new one comes at midnight.</p>
        <div className="stage-field">
          <MapThumb mapId={map.id} width={260} />
          <div>
            <h3>{map.name}</h3>
            <ul>
              <li>{WEATHER[daily.setup.rules.weather ?? "clear"]}.</li>
              {map.twist && <li>{map.twist}</li>}
              <li>CPU: Medium.</li>
            </ul>
          </div>
        </div>
        <section className="rival" aria-label="Your squad">
          <h3>Your squad</h3>
          {row(daily.squad, false)}
        </section>
        <section className="rival" aria-label="Up against">
          <h3>Up against</h3>
          {row(daily.foes, true)}
        </section>
        <p className="fine">
          Score: win, then points for every bird still standing and the health left, less a little for each turn taken.
        </p>
        <dl className="totals">
          <div><dt>Your best today</dt><dd>{best ?? "–"}</dd></div>
          <div><dt>Days in a row</dt><dd>{streak}</dd></div>
          <div><dt>Goes today</dt><dd>{records.dailyTries[daily.date] ?? 0}</dd></div>
        </dl>
      </div>
      <footer className="setup-foot">
        <button className="big" onClick={onPlay}>{best ? "Play it again" : records.dailyTries[daily.date] ? "Have another go" : "Play today’s field"}</button>
      </footer>
    </div>
  );
}

export function DailyBattle({ shell, screen }: Route<"daily-battle">) {
  const { date } = screen;
  const [daily] = useState(() => dailyFor(date));
  /** How the battle went, for its result sheet. */
  const after = useRef({ score: 0, kept: 0, turns: 0 });
  const best = shell.records.daily[date] ?? 0;
  return (
    <Battle
      {...shell.battle}
      setup={daily.setup}
      players={["human", "cpu"]}
      skill={daily.skill}
      mode="daily"
      badge="Daily field"
      plainResult
      onReport={(rep) => {
        const mine = rep.birds.filter((b) => b.team === 0);
        const kept = mine.filter((b) => b.fit).length;
        const health = mine.reduce((sum, b) => sum + (b.health ?? 0), 0) / Math.max(1, mine.length);
        const score = dailyScore(rep.winner === 0, rep.turns ?? 99, kept, health);
        after.current = { score, kept, turns: rep.turns ?? 0 };
        shell.report({ ...rep, mode: "daily", daily: { date, score } });
      }}
      resultNote={(winner) =>
        winner === 0
          ? `Score: ${after.current.score}${best > after.current.score ? ` (your best today: ${best})` : ""}.`
          : "No score for a loss. Try again: it’s the same field all day."}
      resultBrag={(winner) => {
        if (winner !== 0) return undefined;
        const { score, kept, turns } = after.current;
        const day = new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
        const birds = "🐔".repeat(kept) + "🪶".repeat(Math.max(0, daily.squad.length - kept));
        const where = location.protocol.startsWith("http") && window.top === window ? ` ${location.origin}${location.pathname}` : "";
        return `Cluck & Cover daily field, ${day}: ${score} points ${birds} in ${turns} turns.${where}`;
      }}
      onRematch={() => shell.go({ at: "daily-battle", n: nextN(), date })}
      onNewBattle={() => shell.go({ at: "daily" })}
    />
  );
}
