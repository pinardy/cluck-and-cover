import { useMemo, useState } from "react";
import { CHALLENGES, DEFAULT_RULES, MAPS, ROSTER, STAGES, dailyFor, mapById, today, type ReplayData, type Setup } from "../game";
import { Battle } from "./Battle";
import { HowTo } from "./HowTo";
import { MapThumb } from "./MapThumb";
import { ModeIcon, type IconName } from "./ModeIcon";
import { More, type MoreChoice } from "./More";
import { levelOf, type Records } from "./records";
import { needsIosInstallHint, useInstallPrompt } from "./pwa";
import type { Prefs } from "./settings";
import { SettingsSheet } from "./Settings";

interface Props {
  prefs: Prefs;
  onPrefs(p: Prefs): void;
  records: Records;
  onPlay(mode: "cpu"): void;
  onMore(choice: MoreChoice): void;
  onWatch(data: ReplayData): void;
  /** Where the player left off, if anywhere: the next campaign stage, a survival run, a battle left part way. */
  next?: { label: string; detail: string; go(): void };
  onTutorial(): void;
  /** The advanced lessons: brace, spin, twine, fury, the crop duster. */
  onLessons(): void;
  onCampaign(): void;
  onChallenges(): void;
  onRecords(): void;
}

/** A battle for the CPU to play against itself behind the title. */
function demoSetup(n: number): Setup {
  const seed = Math.floor(Math.random() * 1e9);
  const ids = ROSTER.map((c) => c.id).sort(() => Math.random() - 0.5);
  // Open-air maps make the better show.
  const maps = MAPS.filter((m) => m.id !== "burrows" && m.id !== "henhouse");
  return { mapId: maps[(seed + n) % maps.length].id, seed, teams: [ids.slice(0, 3), ids.slice(3, 6)], rules: { ...DEFAULT_RULES, turnSeconds: 0, suddenDeath: 12 } };
}

export function Title({ prefs, onPrefs, records, next, onPlay, onMore, onWatch, onTutorial, onLessons, onCampaign, onChallenges, onRecords }: Props) {
  const [more, setMore] = useState(false);
  const date = today();
  const [round, setRound] = useState(0);
  const [help, setHelp] = useState(false);
  const [settings, setSettings] = useState(false);
  const demo = useMemo(() => demoSetup(round), [round]);
  const install = useInstallPrompt();
  const [iosHint, setIosHint] = useState(false);

  const [learn, setLearn] = useState(false);
  // Today's field, as a picture: which field, its weather, and how the player has got on with it.
  const daily = dailyFor(date);
  const dailyMap = mapById(daily.setup.mapId);
  const weather = daily.setup.rules?.weather ?? "clear";
  const dailyBadge = records.daily[date] !== undefined ? "Won" : records.dailyTries[date] ? `Tried ${records.dailyTries[date]}×` : "New";
  // Progress, as a badge on each tile rather than a sentence.
  const yard = STAGES.filter((st) => records.campaign.stars[st.id] > 0).length;
  const puzzles = CHALLENGES.filter((c) => records.challenges[c.id] !== undefined).length;
  const flockWaiting = Object.values(records.flock).some((f) => levelOf(f.xp) > f.perks.length);
  const tiles: { icon: IconName; name: string; badge?: string; go(): void }[] = [
    { icon: "campaign", name: "Campaign", badge: records.campaign.beaten ? "Beaten" : yard ? `${yard}/${STAGES.length}` : undefined, go: onCampaign },
    { icon: "quick", name: "Quick battle", go: () => onPlay("cpu") },
    { icon: "challenges", name: "Challenges", badge: puzzles ? `${puzzles}/${CHALLENGES.length}` : undefined, go: onChallenges },
    { icon: "more", name: "More ways to play", badge: flockWaiting ? "New" : undefined, go: () => setMore(true) },
  ];
  const iconButton = (icon: IconName, label: string, go: () => void, pressed?: boolean) => (
    <button className="round-icon" aria-label={label} title={label} aria-pressed={pressed} onClick={go}>
      <ModeIcon name={icon} size={22} />
    </button>
  );

  return (
    <div className="title">
      <Battle demo setup={demo} players={["cpu", "cpu"]} skill="hard" onRematch={() => setRound((r) => r + 1)} />
      <div className="title-shade" />
      <div className="title-panel">
        <h1 className="wordmark">
          <span>Cluck</span>
          <span>&amp; Cover</span>
        </h1>
        <p className="strap">Lob eggs. Dig them out. Mind the pond.</p>
        {/* New here: the tutorial comes first. After that, whatever was left off. */}
        {!prefs.tutored ? (
          <button className="big lead tutorial" onClick={onTutorial}>
            Tutorial
            <small>New here? Start with this</small>
          </button>
        ) : next ? (
          <button className="big lead continue" onClick={next.go}>
            {next.label}
            <small>{next.detail}</small>
          </button>
        ) : null}
        <button className={`daily-card ${dailyBadge === "New" ? "fresh" : ""}`} onClick={() => onMore("daily")} aria-label={`Today’s field: ${dailyMap.name}, ${weather}. ${dailyBadge}`}>
          <MapThumb mapId={daily.setup.mapId} width={112} />
          <span>
            <small>Today’s field</small>
            <strong>{dailyMap.name}</strong>
            <span className="daily-meta">
              {weather === "clear" ? "Clear skies" : weather[0].toUpperCase() + weather.slice(1)}
              <span className="badge">{dailyBadge}</span>
            </span>
          </span>
        </button>
        <div className="mode-tiles">
          {tiles.map((t) => (
            <button key={t.name} className="mode-tile" onClick={t.go}>
              <ModeIcon name={t.icon} size={40} />
              <strong>{t.name}</strong>
              {t.badge && <span className="badge">{t.badge}</span>}
            </button>
          ))}
        </div>
        <div className="title-tools">
          {prefs.tutored && (
            <button className="chip learn" onClick={() => setLearn(true)}>
              <ModeIcon name="learn" size={18} />
              Learn
            </button>
          )}
          {iconButton("rules", "Rules and controls", () => setHelp(true))}
          {iconButton("records", "Records", onRecords)}
          {iconButton("settings", "Settings", () => setSettings(true))}
          {iconButton(prefs.sound ? "sound" : "muted", prefs.sound ? "Mute sound and music" : "Sound and music back on", () => onPrefs({ ...prefs, sound: !prefs.sound, music: !prefs.sound }), !prefs.sound)}
          {install && <button className="chip" onClick={install}>Install the app</button>}
          {!install && needsIosInstallHint() && <button className="chip" onClick={() => setIosHint((v) => !v)}>Install the app</button>}
        </div>
        {iosHint && <p className="fine">Open the Share menu in Safari and choose “Add to Home Screen”.</p>}
      </div>
      {learn && (
        <div className="sheet" onClick={() => setLearn(false)}>
          <div className="card learn-card" role="dialog" aria-modal="true" aria-label="Learn" onClick={(e) => e.stopPropagation()}>
            <div className="card-head">
              <h2>Learn</h2>
              <button className="link" onClick={() => setLearn(false)}>Close</button>
            </div>
            <button className="big" onClick={() => { setLearn(false); onTutorial(); }}>
              Tutorial
              <small>Walking, aiming and throwing</small>
            </button>
            <button className="big ghost" onClick={() => { setLearn(false); onLessons(); }}>
              Advanced lessons
              <small>Bracing, spin, twine, fury, fog and more</small>
            </button>
          </div>
        </div>
      )}
      {help && <HowTo onClose={() => setHelp(false)} />}
      {more && <More records={records} today={date} unlockAll={prefs.unlockAll} onUnlockAll={() => onPrefs({ ...prefs, unlockAll: true })} onPick={(c) => { setMore(false); onMore(c); }} onWatch={onWatch} onClose={() => setMore(false)} />}
      {settings && <SettingsSheet prefs={prefs} onPrefs={onPrefs} onClose={() => setSettings(false)} />}
    </div>
  );
}
