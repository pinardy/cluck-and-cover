import { TEAM_COLORS } from "../../render/teams";
import { SettingsList } from "../Settings";
import type { Prefs } from "../settings";
import type { LogTurn } from "./log";

// The pause sheet: the menu, the battle's settings, and the log of what has happened so far.

export type PauseView = "menu" | "settings" | "log";

interface Props {
  view: PauseView;
  onView(view: PauseView): void;
  /** The log as it was when it was opened. */
  log: LogTurn[];
  /** Takes a fresh copy of the log, to read. */
  onLog(): void;
  /** Online, the battle goes on while the menu is open, and it cannot be started again from here. */
  online: boolean;
  tutorial: boolean;
  prefs?: Prefs;
  onPrefs?(prefs: Prefs): void;
  onCarryOn(): void;
  onHelp(): void;
  onRematch?(): void;
  onLeave?(): void;
}

export function PauseSheet({ view, onView, log, onLog, online, tutorial, prefs, onPrefs, onCarryOn, onHelp, onRematch, onLeave }: Props) {
  return (
    <div className="sheet" role="dialog" aria-label="Paused">
      {view === "log" ? (
        <div className="card battle-log">
          <div className="card-head">
            <h2>What happened</h2>
            <button className="link" onClick={() => onView("menu")}>Back</button>
          </div>
          {log.length === 0 ? <p className="fine">Nothing yet.</p> : (
            <ol ref={(el) => el?.lastElementChild?.scrollIntoView({ block: "end" })}>
              {log.map((t, i) => (
                <li key={i} style={{ "--team": TEAM_COLORS[t.team] } as React.CSSProperties}>
                  <strong>Turn {t.turn}: {t.bird}</strong>
                  {t.lines.length ? <ul>{t.lines.map((l, k) => <li key={k}>{l}</li>)}</ul> : <small>Nothing much.</small>}
                </li>
              ))}
            </ol>
          )}
        </div>
      ) : view === "settings" && prefs && onPrefs ? (
        <div className="card">
          <div className="card-head">
            <h2>Settings</h2>
            <button className="link" onClick={() => onView("menu")}>Back</button>
          </div>
          <SettingsList prefs={prefs} onPrefs={onPrefs} />
        </div>
      ) : (
        <div className="card">
          <h2>{online ? "Menu" : "Paused"}</h2>
          {online && <p className="fine">The battle goes on while this is open.</p>}
          <button className="big" onClick={onCarryOn}>{online ? "Back to the battle" : "Carry on"}</button>
          <button className="big ghost" onClick={onHelp}>Rules and controls</button>
          <button className="big ghost" onClick={() => { onLog(); onView("log"); }}>What happened</button>
          {!online && <button className="big ghost" onClick={onRematch}>{tutorial ? "Start the tutorial again" : "Start this battle again"}</button>}
          {onLeave && <button className="big ghost" onClick={onLeave}>{tutorial ? "Leave the tutorial" : "Leave the battle"}</button>}
          {prefs && onPrefs && (
            <div className="quick">
              <button className={`chip ${prefs.sound ? "on" : ""}`} aria-pressed={prefs.sound} onClick={() => onPrefs({ ...prefs, sound: !prefs.sound })}>
                Sound {prefs.sound ? "on" : "off"}
              </button>
              <button className={`chip ${prefs.music ? "on" : ""}`} aria-pressed={prefs.music} onClick={() => onPrefs({ ...prefs, music: !prefs.music })}>
                Music {prefs.music ? "on" : "off"}
              </button>
              <button className="chip" onClick={() => onView("settings")}>More settings</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
