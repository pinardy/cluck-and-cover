import type { RefObject } from "react";
import type { Setup } from "../../game";
import { TEAM_COLORS, TEAM_NAMES, TEAM_SHAPES } from "../../render/teams";
import type { Player } from "../Battle";
import type { Prefs } from "../settings";
import type { Hud } from "./hud";

// The top of a battle: each squad's name and health, the clock, the wind, the minimap, and a tag for
// whatever the battle is (a hole of golf, a wave of survival), with the pause button at the end.

interface Props {
  hud: Hud | null;
  players: Player[];
  setup: Setup;
  prefs?: Prefs;
  badge?: string;
  demo: boolean;
  retreating: boolean;
  /** The wind's strength, in bars from 0 to 10. */
  windBars: number;
  squadName(team: number): string;
  topRef: RefObject<HTMLDivElement>;
  miniRef: RefObject<HTMLCanvasElement>;
  /** The game loop's handle, for the minimap to move the view. */
  loop: RefObject<{ lookAt(fx: number): void } | null>;
  pause(on: boolean): void;
}

export function TopBar({ hud, players, setup, prefs, badge, demo, retreating, windBars, squadName, topRef, miniRef, loop, pause }: Props) {
  return (
      <div className="topbar" ref={topRef} data-squads={players.length}>
        {(players.length > 2 ? [-1] : [0, 1]).map((side) => (
          <div key={side} className={side < 0 ? "squad-row" : `squad-col squad-col-${side}`}>
        {players.map((_, team) => team).filter((team) => side < 0 || team % 2 === side).map((team) => {
          const s = hud?.squads[team];
          return (
            <div key={team} className={`squad squad-${Math.max(0, side)}`} style={{ "--team": TEAM_COLORS[team] } as React.CSSProperties}>
              <div className="squad-name">
                {prefs?.shapes && <span className="shape" aria-hidden="true">{TEAM_SHAPES[team]}</span>}
                {setup.rules.sides && <b className="side-tag" title={`Side ${"AB"[setup.rules.sides[team]]}`}>{"AB"[setup.rules.sides[team]]}</b>}
                {squadName(team)}
                <span className="pips">
                  {s?.birds.map((b, i) => <i key={i} className={`${b.fit ? "fit" : ""} ${b.up ? "up" : ""}`} />)}
                </span>
              </div>
              <div className="bar" role="img" aria-label={`${TEAM_NAMES[team]}: ${s?.hp ?? 0} health left`}>
                <div style={{ transform: `scaleX(${s ? s.hp / s.max : 1})` }} />
              </div>
            </div>
          );
        })}
          </div>
        ))}
        <div className="middle">
          {retreating ? (
            <div className="clock" data-retreat="" aria-label={`Retreat: ${hud!.retreat} seconds`} title="Time left to get clear">
              {hud!.retreat}
            </div>
          ) : (
            <div className="clock" data-low={hud?.clock !== null && (hud?.clock ?? 99) <= 5 ? "" : undefined}>{hud?.clock ?? "–"}</div>
          )}
          <div className="wind" aria-label={windBars === 0 ? "No wind" : `Wind ${windBars} to the ${hud!.wind < 0 ? "left" : "right"}`}>
            <svg viewBox="0 0 64 16" width="64" height="16" aria-hidden="true" style={{ transform: hud && hud.wind < 0 ? "scaleX(-1)" : undefined }}>
              {[0, 1, 2, 3, 4].map((i) => (
                <path key={i} d={`M${4 + i * 12} 3 l6 5 l-6 5`} fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={windBars > i * 2 ? "on" : ""} />
              ))}
            </svg>
            <span>{windBars === 0 ? "Calm" : `Wind ${windBars}`}</span>
          </div>
          {prefs?.minimap !== false && !demo && (
            <canvas
              ref={miniRef}
              className="minimap"
              role="img"
              aria-label="The whole field, small. Tap to look there."
              onPointerDown={(e) => {
                e.stopPropagation();
                const box = e.currentTarget.getBoundingClientRect();
                loop.current?.lookAt((e.clientX - box.left) / box.width);
              }}
            />
          )}
          {badge && !hud?.golf && <span className="mode-tag">{badge}</span>}
          {hud?.golf && <span className="mode-tag">{badge ? `${badge} · ` : ""}Throws {hud.golf.strokes} · Par {hud.golf.par}</span>}
          {hud?.hill && (
            <span className="mode-tag hill-tag" title={`King of the hill: first to ${hud.hill.target}`}>
              Hill{" "}
              {hud.hill.score.map((n, t) => (
                <b key={t} style={{ color: TEAM_COLORS[t] }}>{n}</b>
              ))}{" "}
              of {hud.hill.target}
            </span>
          )}
        </div>
        <button className="round pause" aria-label="Pause" onClick={() => pause(true)}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="3" y="2" width="3.6" height="12" rx="1.2" /><rect x="9.4" y="2" width="3.6" height="12" rx="1.2" /></svg>
        </button>
      </div>
  );
}
