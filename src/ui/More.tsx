import { useState } from "react";
import { ENGINE_VERSION, type ReplayData } from "../game";
import { unsqueeze } from "../codec";
import { ModeIcon } from "./ModeIcon";
import { levelOf, type Records } from "./records";
import { loadKept } from "./replays";

// Everything beyond the main menu, in one sheet: a picture for each way to play, in tabs. A tap
// shows what it is, with a Play button; ones not open yet wear a padlock and say how to open them.
// The last tab is for watching battles again.

export type MoreChoice = "daily" | "survival" | "ffa" | "teams" | "pass" | "online" | "editor" | "practice" | "tourney" | "hill" | "raid" | "golf" | "road" | "rush" | "flock";

/** Reads a replay code. Throws a sentence fit to show if it can't. */
async function readReplay(code: string): Promise<ReplayData> {
  const text = code.trim();
  if (!text.startsWith("R")) throw new Error("That doesn’t look like a replay code. They start with R.");
  let data: ReplayData;
  try {
    data = JSON.parse(await unsqueeze(text.slice(1))) as ReplayData;
  } catch {
    throw new Error("That replay code is broken. Copy the whole of it and try again.");
  }
  if (!data || !Array.isArray(data.runs) || !data.setup) throw new Error("That replay code is broken. Copy the whole of it and try again.");
  if (data.v !== ENGINE_VERSION) throw new Error("That replay was made with a different version of the game, and would not play back the same.");
  return data;
}

/** The ways to play, in three groups, and the replays: one tab each. */
const GROUPS: { title: string; items: MoreChoice[] }[] = [
  { title: "On your own", items: ["daily", "survival", "road", "rush", "raid", "hill", "golf"] },
  { title: "With friends", items: ["pass", "teams", "ffa", "tourney", "online"] },
  { title: "Make and practise", items: ["practice", "flock", "editor"] },
];
const TABS = [...GROUPS.map((g) => g.title), "Replays"];
/** The short label on each tab. */
const TAB_NAMES: Record<string, string> = { "On your own": "Solo", "With friends": "Friends", "Make and practise": "Make", Replays: "Replays" };

/** A few words under each picture; the full line is on its card. */
const TAGS: Record<MoreChoice, string> = {
  daily: "Same field for all", survival: "Wounds carry over", road: "One loss and out", rush: "Five boss fights", raid: "Beat the turkey",
  hill: "Hold the top", golf: "Fewest throws", pass: "One device", teams: "Two against two", ffa: "All against all",
  tourney: "Knockout bracket", online: "Each on a device", practice: "Every shot, freely", flock: "Levels and perks", editor: "Draw a field",
};

/**
 * A gentler start: some ways to play open only after this many battles, so a newcomer is not met with
 * all of them at once. Anyone who has played a while has them all already.
 */
const OPENS_AFTER: Partial<Record<MoreChoice, number>> = {
  survival: 2, golf: 2, hill: 2, ffa: 2, teams: 2,
  road: 4, raid: 4, tourney: 4, editor: 4,
};

interface Props {
  records: Records;
  today: string;
  /** Everything opened at once, whatever has been played. */
  unlockAll: boolean;
  onUnlockAll(): void;
  onPick(choice: MoreChoice): void;
  onWatch(data: ReplayData): void;
  onClose(): void;
}

/** The tab last open, kept while the app is. */
let lastTab = TABS[0];

export function More({ records, today, unlockAll, onUnlockAll, onPick, onWatch, onClose }: Props) {
  const [tab, setTab] = useState(lastTab);
  const [open, setOpen] = useState<MoreChoice | null>(null);
  const pickTab = (t: string) => {
    lastTab = t;
    setTab(t);
    setOpen(null);
  };
  const [paste, setPaste] = useState("");
  const [error, setError] = useState("");
  const [kept] = useState(loadKept);
  const dailyDone = records.daily[today] !== undefined;
  const flockWaiting = Object.values(records.flock).some((f) => levelOf(f.xp) > f.perks.length);
  const watch = async () => {
    setError("");
    try {
      onWatch(await readReplay(paste));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  /** Each way to play: its name, a line about it, and a badge if something is under way. */
  const entry = (choice: MoreChoice): { name: string; how: string; badge?: string } => {
    switch (choice) {
      case "daily": return { name: "Daily field", how: "The same field for everyone today. Score it.", badge: dailyDone ? "Won" : records.dailyTries[today] ? "Tried" : "New" };
      case "survival": return { name: "Survival", how: `Wave after wave; wounds carry over.${records.survivalBest ? ` Best: ${records.survivalBest}.` : ""}` };
      case "road": return { name: "The long road", how: records.road ? `On the road: battle ${records.road.stage}` : "Field after field, a perk after every win, one loss and it’s over", badge: records.road ? "On" : undefined };
      case "rush": return { name: "Boss rush", how: records.rush ? `Under way: fight ${records.rush.fight} of 5` : `The campaign’s five hardest fights, back to back.${records.rushBest ? ` Best: ${records.rushBest} of 5.` : ""}`, badge: records.rush ? "On" : undefined };
      case "raid": return { name: "Boss raid", how: "You and a CPU squad against the Gobbler, a turkey the size of a shed" };
      case "hill": return { name: "King of the hill", how: "Score for every turn you end alone on the hilltop" };
      case "golf": return { name: "Egg golf", how: "One bird, one hole, fewest throws" };
      case "flock": return { name: "Your flock", how: flockWaiting ? "Levels and perks: a perk is waiting to be picked" : "Levels and perks your birds have earned", badge: flockWaiting ? "New" : undefined };
      case "ffa": return { name: "Free-for-all", how: "Three or four squads, everybody against everybody" };
      case "teams": return { name: "Team battle", how: "Two against two, with a CPU or a friend as your partner" };
      case "pass": return { name: "Two players", how: "Pass one device back and forth, or draft your squads" };
      case "tourney": return { name: "Tournament", how: records.tourney ? "A tournament is under way" : "Three to eight people, one device, a knockout bracket", badge: records.tourney ? "On" : undefined };
      case "online": return { name: "Online", how: "Two to four of you, each on your own device" };
      case "practice": return { name: "Practice range", how: "Every shot, as often as you like, with a landing line" };
      case "editor": return { name: "Field editor", how: records.fields.length ? `Draw your own. ${records.fields.length} saved.` : "Draw your own field and share it" };
    }
  };
  /** Battles still to play before a way to play opens; 0 once it is open. A run under way is always open. */
  const battlesLeft = (choice: MoreChoice) =>
    unlockAll || (choice === "road" && records.road) || (choice === "tourney" && records.tourney) || (choice === "editor" && records.fields.length) ? 0 : Math.max(0, (OPENS_AFTER[choice] ?? 0) - records.battles);
  /** Why a way to play is shut, if it is: battles still to play, or the campaign to beat first. */
  const shut = (choice: MoreChoice): string | null => {
    const left = battlesLeft(choice);
    if (left > 0) return `Opens after ${left} more battle${left === 1 ? "" : "s"}.`;
    if (choice === "rush" && !records.campaign.beaten) return "Opens once you beat Old Spur at the top of the campaign.";
    return null;
  };
  const group = GROUPS.find((g) => g.title === tab);
  const card = open ? entry(open) : null;
  const why = open ? shut(open) : null;
  return (
    <div className="sheet" onClick={onClose}>
      <div className="card more" role="dialog" aria-modal="true" aria-label="More ways to play" onClick={(e) => e.stopPropagation()}>
        <div className="card-head">
          <h2>More ways to play</h2>
          <button className="link" onClick={onClose}>Close</button>
        </div>
        <div className="more-tabs" role="tablist" aria-label="Kinds of play">
          {TABS.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} aria-label={t} className={`chip ${tab === t ? "on" : ""}`} onClick={() => pickTab(t)}>
              {TAB_NAMES[t]}
            </button>
          ))}
        </div>
        {group && open && card && (
          <section className="mode-card" aria-label={card.name}>
            <button className="link" onClick={() => setOpen(null)}>‹ {group.title}</button>
            <div className="mode-card-head">
              <ModeIcon name={open} size={64} bird={records.campaign.squad[0]} />
              <h3>
                {card.name}
                {card.badge && !why && <span className="badge">{card.badge}</span>}
              </h3>
            </div>
            <p>{card.how}</p>
            {why ? (
              <>
                <p className="fine">{why}</p>
                {battlesLeft(open) > 0 && <button className="big ghost" onClick={onUnlockAll}>Open everything now</button>}
              </>
            ) : (
              <button className="big" onClick={() => onPick(open)}>Play</button>
            )}
          </section>
        )}
        {group && !open && (
          <div className="more-grid" role="tabpanel" aria-label={group.title}>
            {group.items.map((choice) => {
              const shown = entry(choice);
              const locked = !!shut(choice);
              return (
                <button key={choice} className={`more-item ${locked ? "locked" : ""}`} onClick={() => setOpen(choice)} aria-label={`${shown.name}${locked ? ", not open yet" : `: ${TAGS[choice]}`}`}>
                  <span className="more-pic">
                    <ModeIcon name={choice} size={40} bird={records.campaign.squad[0]} />
                    {locked && <span className="lock"><ModeIcon name="lock" size={16} /></span>}
                  </span>
                  <strong>{shown.name}</strong>
                  <small>{TAGS[choice]}</small>
                  {shown.badge && !locked && <span className="badge">{shown.badge}</span>}
                </button>
              );
            })}
          </div>
        )}
        {tab === "Replays" && kept.length === 0 && <p className="fine">Battles you play are kept here to watch again.</p>}
        {tab === "Replays" && kept.length > 0 && (
          <section className="watch">
            <h3>Your recent battles</h3>
            <ul className="recent">
              {kept.map((k, i) => {
                const when = new Date(k.at);
                return (
                  <li key={i}>
                    <span>
                      <strong>{k.kind}</strong>
                      <small>
                        {k.who.join(" v ")} · {k.winner >= 0 ? `${k.who[k.winner]} won` : "nobody won"} · {when.toLocaleDateString(undefined, { day: "numeric", month: "short" })}, {when.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                      </small>
                    </span>
                    <button className="chip" onClick={() => onWatch(k.data)}>Watch</button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {tab === "Replays" && (
        <section className="watch">
          <h3>Watch a replay code</h3>
          <p className="fine">Paste a replay code someone sent you (from the end of a battle: “Copy a replay code”).</p>
          <textarea className="code-box" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste a replay code" spellCheck={false} />
          <button className="big ghost" disabled={paste.trim().length < 10} onClick={watch}>Watch it</button>
          {error && <p className="error">{error}</p>}
        </section>
        )}
      </div>
    </div>
  );
}
