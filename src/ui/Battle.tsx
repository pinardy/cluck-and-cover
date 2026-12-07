import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ENGINE_VERSION, WEAPONS, chickenById, targetOf, type Challenge, type Recorder, type ItemId, type ReplayData, type Setup, type Skill, type Stage, type WeaponId } from "../game";
import { squeeze } from "../codec";
import type { Wire } from "../net";
import { holdMusic } from "../music";
import { TEAM_COLORS, TEAM_NAMES } from "../render/teams";
import { unlockAudio } from "../sounds";
import { fieldCode, type BattleReport } from "./records";
import { saveFile } from "./save";
import { HowTo } from "./HowTo";
import { Result, type Summary } from "./Result";
import type { Prefs } from "./settings";
import type { Allow, Coaching, Glow } from "./tutorial";
import { EMOTES, personaOf, PERSONA_NAME, Hud, Held, fresh, Banner } from "./battle/hud";
import { Coach } from "./battle/parts";
import { InspectCard, type Inspect } from "./battle/inspect";
import { Deck } from "./battle/Deck";
import { PauseSheet, type PauseView } from "./battle/PauseSheet";
import { TopBar } from "./battle/TopBar";
import type { LogTurn } from "./battle/log";
import { runBattle, type Controls, type NetState, type ReplaySource, type Timeline } from "./battle/run";

// The battle screen: the canvas, and the bars of buttons over the top and bottom of the field. The
// battle itself runs in battle/run.ts, started when the screen opens and stopped when it closes.

/** The replay speed last chosen, kept when jumping about in a replay. */
let lastReplaySpeed = 1;

/**
 * Who plays each squad: a person here, the CPU, the tutorial's scarecrow (which gives up every
 * turn it gets), the other player in an online battle, or a recording being played back.
 */
export type Player = "human" | "cpu" | "dummy" | "remote" | "replay";


interface Props {
  setup: Setup;
  players: Player[];
  /** Names for the squads, where they are not "You" or "CPU". */
  names?: string[];
  /** Play this recording back. */
  replay?: ReplaySource;
  /** An online battle: the link, and which squad is played on this device. */
  net?: { link: Wire; me: number };
  skill: Skill;
  /** An adaptive CPU's level, from 0 (easy) to 2 (hard): played instead of the skill. */
  level?: number;
  /** Plays itself behind the title screen: no bars, no input, no sound. */
  demo?: boolean;
  /** Runs the lessons over the battle. */
  tutorial?: boolean;
  /** A battle left part way, to pick up: every input up to where it was left. */
  resume?: ReplayData["runs"];
  /** Called at the start of every turn with every input so far, so the battle can be picked up later; null once there is nothing to pick up. */
  onSave?(runs: ReplayData["runs"] | null): void;
  /** Egg golf: where your best round's egg stopped, throw by throw, drawn faintly to beat. */
  ghost?: { x: number; y: number }[];
  /** Which lessons the tutorial teaches. */
  lessons?: "basic" | "advanced";
  /** The player's settings, which the pause menu can change. */
  prefs?: Prefs;
  onPrefs?(p: Prefs): void;
  /** What kind of battle this is, for the records. */
  mode?: BattleReport["mode"];
  /** A challenge being played: its card is shown over the battle. */
  challenge?: Challenge;
  /** A campaign stage being played. */
  stage?: Stage;
  onRematch(): void;
  /** The same field again, with the same birds. */
  onReplay?(): void;
  /** From the end of the tutorial, or a campaign win: on to what comes next. */
  onPlay?(): void;
  /** A challenge: watch its way through. */
  onShowMe?(): void;
  onNewBattle?(): void;
  onExit?(): void;
  /** Called once, when the battle is over, with what happened in it. */
  onReport?(rep: BattleReport): void;
  /** For the result sheet: a line of its own, and a button to put first. */
  resultNote?: (winner: number, turns: number) => string | undefined;
  resultPrimary?: (winner: number) => { label: string; onClick(): void } | undefined;
  resultBrag?: (winner: number) => string | undefined;
  /** Hide the field code and "same field again" (the daily field, survival). */
  plainResult?: boolean;
  /** A whole recording being watched: where each turn starts, its length, and a way to jump about in it. */
  timeline?: Timeline;
  /** A short label for where this battle stands: "Wave 3", "Daily field". */
  badge?: string;
}


export function Battle({
  setup, players, names, replay, net, skill, level, demo = false, tutorial = false, lessons = "basic", resume, onSave, ghost, prefs, onPrefs, mode, challenge, stage,
  onRematch, onReplay, onPlay, onShowMe, onNewBattle, onExit, onReport, resultNote, resultPrimary, resultBrag, plainResult, timeline, badge,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const coachRef = useRef<HTMLDivElement>(null);
  const gaugeRef = useRef<HTMLDivElement>(null);
  const walkRef = useRef<HTMLDivElement>(null);
  const held = useRef<Held>(fresh());
  const pausedRef = useRef(false);
  /** Holds the battle still while a two-player game waits for the device to change hands. */
  const gateRef = useRef(false);
  const fastRef = useRef(false);
  const prefsRef = useRef(prefs);
  const onPrefsRef = useRef(onPrefs);
  onPrefsRef.current = onPrefs;
  prefsRef.current = prefs;
  /** Lets the buttons reach into the running loop. */
  const loop = useRef<Controls | null>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  /** A bird looked at closely, and which one, for the loop to keep the card up to date. */
  const [inspect, setInspect] = useState<Inspect | null>(null);
  const inspectId = useRef<number | null>(null);
  /** The battle log, kept by the loop, and a copy of it while it is being read. */
  const logRef = useRef<LogTurn[]>([]);
  const [logShown, setLogShown] = useState<LogTurn[]>([]);
  /** Practice: the next tap on the field puts the dummy down there. */
  const [placing, setPlacing] = useState(false);
  const placingRef = useRef(false);
  /** Practice: the dotted line showing where the shot will land. */
  const [predict, setPredict] = useState(true);
  const predictRef = useRef(true);
  predictRef.current = predict;
  const practice = !!setup.rules.practice;
  /** Which close-range button the pointer or focus is on, to preview it on the field. */
  const meleeFocus = useRef<"peck" | "kick" | null>(null);
  /** The pointer is on the twine button: show where it would hook, plainly. */
  const twineFocus = useRef(false);
  /** The recording of this battle so far. */
  const recRef = useRef<Recorder | null>(null);
  /** A turn worth watching again: where it started and ended in the recording. */
  const [highlight, setHighlight] = useState<{ from: number; to: number; id: number } | null>(null);
  /** The battle's best moment, to watch again from the result. */
  const momentRef = useRef<{ from: number; to: number } | null>(null);
  const [watching, setWatching] = useState<{ from: number; to: number } | null>(null);
  const [replaySpeed, setReplaySpeedState] = useState(lastReplaySpeed);
  const setReplaySpeed = (x: number) => {
    lastReplaySpeed = x;
    setReplaySpeedState(x);
  };
  const speedRef = useRef(1);
  speedRef.current = replaySpeed;
  const [replayEnd, setReplayEnd] = useState(false);
  /** Where the replay's slider is being dragged to, until it is let go. */
  const [scrub, setScrub] = useState<number | null>(null);
  const timelineRef = useRef(timeline);
  timelineRef.current = timeline;
  /** A video of the replay being made: the canvas, recorded as it plays. */
  const [clip, setClip] = useState<MediaRecorder | null>(null);
  const canClip = typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement.prototype.captureStream === "function";
  const startClip = () => {
    const canvas = canvasRef.current;
    if (!canvas || !canClip) return;
    const type = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
    if (!type) return;
    const rec = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 5_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(chunks, { type });
      void saveFile(`cluck-and-cover-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.${type.startsWith("video/mp4") ? "mp4" : "webm"}`, blob);
      setClip(null);
    };
    rec.start(500);
    setClip(rec);
  };
  const stopClip = () => {
    if (clip && clip.state !== "inactive") clip.stop();
  };
  // The replay has finished: so has the video.
  useEffect(() => {
    if (replayEnd && clip && clip.state !== "inactive") clip.stop();
  }, [replayEnd, clip]);
  /** Online: who left, when one of three or four does. */
  const [goneSeat, setGoneSeat] = useState(-1);
  /** Online: quick messages, shown in a bubble from that player's side for a few seconds. */
  const [emote, setEmote] = useState<{ text: string; team: number; id: number } | null>(null);
  const [emotes, setEmotes] = useState(false);
  const emoteAt = useRef(0);
  const showEmote = (text: string, team: number) => {
    if (!EMOTES.includes(text)) return;
    const id = Date.now();
    setEmote({ text, team, id });
    window.setTimeout(() => setEmote((e) => (e?.id === id ? null : e)), 3200);
  };
  const sendEmote = (text: string) => {
    if (!net || Date.now() - emoteAt.current < 1500) return;
    emoteAt.current = Date.now();
    net.link.send({ k: "emote", e: text, from: net.me });
    showEmote(text, net.me);
    setEmotes(false);
  };
  /** Online: waiting on the other player, or they have gone. */
  const [netState, setNetState] = useState<NetState>("");
  /** The item the gamepad's right shoulder uses, picked with the left trigger. */
  const [padItem, setPadItem] = useState<ItemId | null>(null);
  const [handover, setHandover] = useState<{ team: number; name: string } | null>(null);
  const [fast, setFast] = useState(false);
  const [intro, setIntro] = useState(false);
  const [info, setInfo] = useState<WeaponId | null>(null);
  const press = useRef({ timer: 0, long: false });
  const [skipArmed, setSkipArmed] = useState(false);
  const [pauseView, setPauseView] = useState<PauseView>("menu");
  const [hud, setHud] = useState<Hud | null>(null);
  const hudRef = useRef<Hud | null>(null);
  hudRef.current = hud;
  const [shop, setShop] = useState(false);
  // A new turn closes the shop.
  useEffect(() => setShop(false), [hud?.team, hud?.name]);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [notice, setNotice] = useState<{ id: number; text: string } | null>(null);
  const [paused, setPaused] = useState(false);
  const [help, setHelp] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [coach, setCoach] = useState<Coaching | null>(null);
  /** A challenge's state: throws used, and how it ended. */
  const [trial, setTrial] = useState<{ used: number; end: "" | "won" | "lost" }>({ used: 0, end: "" });
  const saveRef = useRef(onSave);
  saveRef.current = onSave;
  const reportRef = useRef(onReport);
  reportRef.current = onReport;
  /** Whether the player's last touch of the game was a finger or a key, so the tutorial can speak of the right one. */
  const [touch, setTouch] = useState(() => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches);
  /** A gamepad was the last thing used: buttons show the pad's buttons. */
  const [padOn, setPadOn] = useState(false);

  const pause = (on: boolean) => {
    // Online, the battle cannot stop for one player: the menu opens, but play goes on.
    pausedRef.current = on && !net;
    setPaused(on);
    setPauseView("menu");
    holdMusic(on);
    if (on) held.current = fresh();
  };

  /** What each squad is called: "You", "CPU · Careful", a player's name. */
  const humans = players.filter((p) => p === "human").length;
  const squadName = (team: number) =>
    replay ? (replay.who[team] ?? TEAM_NAMES[team])
    : players[team] === "cpu" ? (setup.teams[team]?.some((id) => chickenById(id).specials) ? chickenById(setup.teams[team][0]).name : `${players.filter((p) => p === "cpu").length > 1 ? `CPU ${TEAM_NAMES[team].split(" ")[0]}` : "CPU"}${PERSONA_NAME[personaOf(setup, team, mode)] ? ` · ${PERSONA_NAME[personaOf(setup, team, mode)]}` : ""}`)
    : players[team] === "dummy" ? (setup.teams[team]?.some((id) => chickenById(id).script) ? "Straw bully" : "Scarecrow")
    : players[team] === "remote" ? (names?.[team] ?? "Them")
    : humans > 1 || net ? (names?.[team] ?? TEAM_NAMES[team]) : "You";
  const squadNameRef = useRef(squadName);
  squadNameRef.current = squadName;

  useEffect(() => {
    const run = runBattle(
      canvasRef.current!,
      { setup, players, names, replay, net, skill, level, demo, tutorial, lessons, resume, ghost, mode, challenge, stage, practice, onRematch },
      {
        held, pausedRef, gateRef, fastRef, prefsRef, onPrefsRef, predictRef, placingRef, meleeFocus, twineFocus, speedRef, timelineRef, saveRef, reportRef,
        squadNameRef, inspectId, logRef, recRef, momentRef, hudRef, topRef, deckRef, coachRef, gaugeRef, walkRef, miniRef,
      },
      {
        setReplayEnd, setHighlight, setWatching, setNetState, setGoneSeat, showEmote, setCoach, setIntro, setHandover, setSummary, setBanner, setNotice,
        setPaused, setTrial, setTouch, setPadOn, setPadItem, setFast, setPlacing, setInspect, setHud, pause,
      },
    );
    loop.current = run;
    return () => {
      run.stop();
      loop.current = null;
    };
    // The battle is rebuilt only when a new one is asked for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setup]);

  useEffect(() => {
    if (!highlight) return;
    const t = window.setTimeout(() => setHighlight((h) => (h?.id === highlight.id ? null : h)), 6500);
    return () => window.clearTimeout(t);
  }, [highlight]);
  useEffect(() => {
    if (!banner) return;
    const t = window.setTimeout(() => setBanner((b) => (b?.id === banner.id ? null : b)), 1900);
    return () => window.clearTimeout(t);
  }, [banner]);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice((n) => (n?.id === notice.id ? null : n)), 4200);
    return () => window.clearTimeout(t);
  }, [notice]);

  if (demo) return <canvas ref={canvasRef} className="field" aria-hidden="true" />;

  const hold = (key: "left" | "right" | "up" | "down" | "fire") => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      unlockAudio();
      e.currentTarget.setPointerCapture(e.pointerId);
      held.current[key] = true;
    },
    onPointerUp: () => (held.current[key] = false),
    onPointerCancel: () => (held.current[key] = false),
    onLostPointerCapture: () => (held.current[key] = false),
    onContextMenu: (e: { preventDefault(): void }) => e.preventDefault(),
  });
  const mine = !!hud?.mine;
  const retreating = hud?.retreat != null;
  const signature = hud ? WEAPONS[hud.signature] : WEAPONS.egg;
  // In the tutorial, a control does nothing until its lesson, and the ones being taught are lit up.
  // While retreating, only the legs (and items) work.
  const can = (what: keyof Allow) => (mine || (retreating && (what === "move" || what === "jump"))) && (!coach || !!coach.lesson.allow[what]);
  const canItem = (item: ItemId) => (mine || (retreating && item === "boost")) && (hud?.items[item] ?? 0) > 0 && (!coach || coach.lesson.allow.weapon);
  const lit = (what: Glow) => (coach && !coach.passed && !coach.ended && mine && coach.lesson.glow.includes(what) ? "glow" : "");
  /** Online: whose input the battle is waiting on (whoever's turn it is), and who left. */
  const others = net ? players.map((p, t) => (p === "remote" ? t : -1)).filter((t) => t >= 0) : [];
  const upTeam = hud?.team;
  const waitingOn = upTeam !== undefined && players[upTeam] === "remote" ? squadName(upTeam) : others.length === 1 ? squadName(others[0]) : "the others";
  const goneName = goneSeat >= 0 ? squadName(goneSeat) : others.length === 1 ? squadName(others[0]) : "Another player";
  /** Builds this battle's replay code, to copy and send. */
  const shareCode = async () => {
    const rec = recRef.current;
    if (!rec) return "";
    const data: ReplayData = { v: ENGINE_VERSION, setup, runs: rec.runs, who: players.map((_, t) => squadName(t)) };
    return "R" + (await squeeze(JSON.stringify(data)));
  };
  const windBars = hud ? Math.round(Math.abs(hud.wind) * 10) : 0;
  const vsCpu = players.includes("cpu");

  /** A shot's button: a tap picks it; holding a finger on it, or a mouse over it, says what it does. */
  const shotButton = (id: WeaponId, pick: () => void, allowed: boolean) => ({
    "aria-disabled": !allowed,
    onPointerEnter: (e: ReactPointerEvent) => e.pointerType === "mouse" && setInfo(id),
    onPointerLeave: (e: ReactPointerEvent) => {
      window.clearTimeout(press.current.timer);
      if (e.pointerType === "mouse") setInfo(null);
    },
    onPointerDown: (e: ReactPointerEvent) => {
      if (e.pointerType === "mouse") return;
      press.current.long = false;
      press.current.timer = window.setTimeout(() => {
        press.current.long = true;
        setInfo(id);
      }, 420);
    },
    onPointerUp: () => {
      window.clearTimeout(press.current.timer);
      if (press.current.long) window.setTimeout(() => setInfo((v) => (v === id ? null : v)), 2200);
    },
    onClick: () => {
      if (press.current.long) {
        press.current.long = false;
        return;
      }
      if (allowed) pick();
    },
    onContextMenu: (e: { preventDefault(): void }) => e.preventDefault(),
  });
  const skip = () => {
    if (!skipArmed) {
      setSkipArmed(true);
      window.setTimeout(() => setSkipArmed(false), 3000);
      return;
    }
    setSkipArmed(false);
    held.current.pass = true;
  };
  const shown = info ? WEAPONS[info] : null;

  return (
    <div
      className="battle"
      data-tutorial={tutorial ? "" : undefined}
      data-coached={challenge ? "" : undefined}
      data-left={prefs?.leftHanded ? "" : undefined}
      data-big={prefs?.bigButtons ? "" : undefined}
      data-pad={padOn ? "" : undefined}
      data-calm={prefs?.calm ? "" : undefined}
      onPointerDown={() => padOn && setPadOn(false)}
    >
      <canvas ref={canvasRef} className="field" />

      <TopBar hud={hud} players={players} setup={setup} prefs={prefs} badge={badge} demo={demo} retreating={retreating} windBars={windBars} squadName={squadName} topRef={topRef} miniRef={miniRef} loop={loop} pause={pause} />

      {hud?.queue && (
        <ol className="queue" aria-label="Who goes next">
          {hud.queue.map((q, i) => (
            <li key={i} style={{ "--team": TEAM_COLORS[q.team] } as React.CSSProperties}>
              {i === 0 ? <strong>{q.name}</strong> : q.name}
            </li>
          ))}
        </ol>
      )}
      {retreating && <div className="notice retreat-tag">Retreat: get clear before your shot lands</div>}
      {notice && !retreating && <div className="notice" key={notice.id}>{notice.text}</div>}
      {inspect && (
        <InspectCard
          bird={inspect}
          onClose={() => {
            inspectId.current = null;
            setInspect(null);
          }}
        />
      )}
      {net && netState === "waiting" && <div className="notice net-tag">Waiting for {waitingOn}…</div>}
      {net && netState === "shaky" && <div className="notice net-tag">The connection is shaky. Hold on…</div>}
      {net && netState === "mismatch" && <div className="notice net-tag">Your two games have drifted apart. Finish this one, then start again.</div>}
      {practice && (
        <div className="practice-bar" role="toolbar" aria-label="Practice">
          <button
            className={`chip ${placing ? "on" : ""}`}
            aria-pressed={placing}
            onClick={() => {
              placingRef.current = !placing;
              setPlacing(!placing);
            }}
          >
            {placing ? "Tap where it should stand" : "Move the dummy"}
          </button>
          <button className={`chip ${predict ? "on" : ""}`} aria-pressed={predict} onClick={() => setPredict(!predict)}>
            Landing line
          </button>
          <button className="chip" onClick={onRematch}>Another field</button>
          {onNewBattle && <button className="chip" onClick={onNewBattle}>Another bird</button>}
        </div>
      )}
      {net && emotes && (
        <div className="emote-pick" role="menu" aria-label="Say something">
          {EMOTES.map((e) => (
            <button key={e} className="chip" role="menuitem" onClick={() => sendEmote(e)}>{e}</button>
          ))}
        </div>
      )}
      {emote && (
        <div className="emote-bubble" key={emote.id} data-side={emote.team === 0 ? "left" : "right"} style={{ "--team": TEAM_COLORS[emote.team] } as React.CSSProperties} role="status">
          <small>{squadName(emote.team)}</small>
          {emote.text}
        </div>
      )}
      {highlight && !watching && !replay && !net && !summary && (
        <button
          className="highlight"
          key={highlight.id}
          onClick={() => {
            setWatching(highlight);
            setHighlight(null);
            pausedRef.current = true;
            holdMusic(true);
          }}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 2.5 L13 8 L4 13.5 Z" /></svg>
          Watch that again
        </button>
      )}
      {banner && (
        <div className="banner" key={banner.id} style={{ "--team": TEAM_COLORS[banner.team] } as React.CSSProperties}>
          <strong>{banner.text}</strong>
          {banner.sub && <span>{banner.sub}</span>}
        </div>
      )}

      {coach && <Coach coach={coach} touch={touch} cardRef={coachRef} onTouch={setTouch} onPlay={onPlay} onAgain={onRematch} onExit={onExit} />}
      {challenge && (
        <div className="coach trial" ref={coachRef} data-passed={trial.end === "won" ? "" : undefined} role="status" aria-live="polite">
          <div className="coach-head">
            <span>Challenge</span>
            {onExit && trial.end === "" && <button className="link" onClick={onExit}>Leave</button>}
          </div>
          <h3>
            {trial.end === "won" ? `Done in ${trial.used} throw${trial.used === 1 ? "" : "s"}` : trial.end === "lost" ? "Not this time" : challenge.name}
            {trial.end === "won" && <span className="tick" aria-hidden="true"> ✓</span>}
          </h3>
          {trial.end === "" && (
            <>
              <p>{challenge.brief}</p>
              <p className="note">
                Throws left: {Math.max(0, challenge.throws - trial.used)} of {challenge.throws}
              </p>
            </>
          )}
          {trial.end === "lost" && <p>{challenge.hint}</p>}
          {trial.end === "won" && targetOf(challenge) < challenge.throws && (
            <p className="note">{trial.used <= targetOf(challenge) ? "🎯 On target: as few throws as it can be done in." : `It can be done in ${targetOf(challenge)}. Fancy another go?`}</p>
          )}
          {trial.end !== "" && (
            <div className="actions">
              {trial.end === "won" && onPlay ? <button onClick={onPlay}>Next challenge</button> : <button onClick={onRematch}>Try again</button>}
              {trial.end === "won" && <button className="ghost" onClick={onRematch}>Again</button>}
              {trial.end === "lost" && onShowMe && <button className="ghost" onClick={onShowMe}>Show me</button>}
              {onExit && <button className="ghost" onClick={onExit}>Challenges</button>}
            </div>
          )}
        </div>
      )}

      <div className="side">
        {net && (
          <button className="round emote-button" aria-label="Say something" aria-expanded={emotes} onClick={() => setEmotes(!emotes)}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2 3.5A1.5 1.5 0 0 1 3.5 2h9A1.5 1.5 0 0 1 14 3.5v6a1.5 1.5 0 0 1-1.5 1.5H7l-3.5 3v-3h0A1.5 1.5 0 0 1 2 9.5z" /></svg>
          </button>
        )}
        <button className="round" aria-label="Zoom in" onClick={() => loop.current?.zoom(1.25)}>+</button>
        <button className="round" aria-label="Zoom out" onClick={() => loop.current?.zoom(0.8)}>−</button>
        <button className="round" aria-label="Show the whole field" title="Show the whole field (V)" onClick={() => loop.current?.fit()}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M1.5 5.5V1.5h4M10.5 1.5h4v4M14.5 10.5v4h-4M5.5 14.5h-4v-4" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <button className="round" aria-label="Back to the bird whose turn it is" onClick={() => loop.current?.recentre()}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="2.4" /><path d="M8 1v3M8 12v3M1 8h3M12 8h3" fill="none" strokeWidth="2" strokeLinecap="round" /></svg>
        </button>
        {vsCpu && !tutorial && (
          <button
            className="round fast"
            aria-pressed={fast}
            aria-label={fast ? "Play the CPU's turns at normal speed" : "Speed up the CPU's turns"}
            title={fast ? "Normal speed for the CPU (F)" : "Speed up the CPU's turns (F)"}
            onClick={() => {
              fastRef.current = !fastRef.current;
              setFast(fastRef.current);
            }}
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M1.5 3 L8 8 L1.5 13 Z M8 3 L14.5 8 L8 13 Z" /></svg>
          </button>
        )}
      </div>
      {fast && hud && !hud.mine && hud.phase !== "over" && <div className="speed-tag">CPU at 3× speed</div>}
      {intro && <button className="intro-skip" onClick={() => loop.current?.skipIntro()}>Skip</button>}

      {replay && (
        <div className="replay-bar" ref={deckRef}>
          <span className="rec">Replay</span>
          {canClip && (
            <button className={`chip clip ${clip ? "on" : ""}`} aria-pressed={!!clip} onClick={clip ? stopClip : startClip} title="Records what is on the field as a video file, until you stop it or the replay ends">
              {clip ? "■ Stop and save" : "● Save a video"}
            </button>
          )}
          <div className="chips" role="group" aria-label="Speed">
            {[1, 2, 4].map((x) => (
              <button key={x} className={`chip ${replaySpeed === x ? "on" : ""}`} aria-pressed={replaySpeed === x} onClick={() => setReplaySpeed(x)}>
                {x}×
              </button>
            ))}
          </div>
          {timeline && (() => {
            const at = (hud?.tick ?? 0) * 30;
            let turn = 0;
            while (turn + 1 < timeline.turns.length && timeline.turns[turn + 1] <= at) turn++;
            return (
              <>
                <button
                  className="chip"
                  aria-label="Back one turn"
                  title="Back one turn (B)"
                  onClick={() => timeline.onSeek(timeline.turns[at - timeline.turns[turn] > 120 ? turn : Math.max(0, turn - 1)])}
                >
                  ◀ Turn
                </button>
                <span className="turn-count" aria-live="polite">Turn {turn + 1} of {timeline.turns.length}</span>
                <span className="scrub-wrap">
                  {timeline.turns.map((t, i) => (
                    <i key={i} style={{ left: `${(t / Math.max(1, timeline.total)) * 100}%` }} aria-hidden="true" />
                  ))}
                  <input
                    className="scrub"
                    type="range"
                    min={0}
                    max={timeline.total}
                    step={30}
                    value={scrub ?? Math.min(at, timeline.total)}
                    aria-label="Where in the replay"
                    onChange={(e) => setScrub(Number(e.target.value))}
                    onPointerUp={() => scrub !== null && timeline.onSeek(scrub)}
                    onKeyUp={() => scrub !== null && timeline.onSeek(scrub)}
                  />
                </span>
              </>
            );
          })()}
          {replay.to === undefined && <button className="chip" onClick={() => loop.current?.nextTurn()}>{timeline ? "Turn ▶" : "Next turn"}</button>}
          <button className="chip" onClick={() => pause(!paused)}>{paused ? "Play" : "Pause"}</button>
          {onExit && <button className="chip close" onClick={onExit}>Close</button>}
        </div>
      )}
      {replay && replayEnd && (
        <div className="sheet" role="dialog" aria-label="End of the replay">
          <div className="card">
            <h2>{replay.to !== undefined ? "That was the turn" : "End of the replay"}</h2>
            <button className="big" onClick={onRematch}>Watch again</button>
            {onExit && <button className="big ghost" onClick={onExit}>{replay.to !== undefined ? "Back to the battle" : "Close"}</button>}
          </div>
        </div>
      )}
      {!replay && <Deck hud={hud} prefs={prefs} padOn={padOn} coach={coach} held={held} deckRef={deckRef} gaugeRef={gaugeRef} walkRef={walkRef} twineFocus={twineFocus} meleeFocus={meleeFocus} padItem={padItem} shop={shop} setShop={setShop} tutorial={tutorial} shotButton={shotButton} skipArmed={skipArmed} skip={skip} can={can} canItem={canItem} lit={lit} hold={hold} mine={mine} retreating={retreating} signature={signature} shown={shown} />}

      {paused && !help && !replay && (
        <PauseSheet
          view={pauseView}
          onView={setPauseView}
          log={logShown}
          onLog={() => setLogShown(logRef.current.map((t) => ({ ...t, lines: [...t.lines] })))}
          online={!!net}
          tutorial={tutorial}
          prefs={prefs}
          onPrefs={onPrefs}
          onCarryOn={() => pause(false)}
          onHelp={() => setHelp(true)}
          onRematch={onRematch}
          onLeave={onExit && (() => {
            // Leaving on purpose: nothing to pick up later.
            saveRef.current?.(null);
            onExit();
          })}
        />
      )}
      {handover && !paused && (
        <div className="sheet handover" role="dialog" aria-label="Pass the device" style={{ "--team": TEAM_COLORS[handover.team] } as React.CSSProperties}>
          <div className="card">
            <p className="fine">Pass the device to</p>
            <h2>{TEAM_NAMES[handover.team]}</h2>
            <p>{handover.name} is up.</p>
            <button
              className="big"
              autoFocus
              onClick={() => {
                held.current = fresh();
                gateRef.current = false;
                setHandover(null);
              }}
            >
              Ready
            </button>
          </div>
        </div>
      )}
      {net && netState === "gone" && !summary && (
        <div className="sheet" role="dialog" aria-label="Connection lost">
          <div className="card">
            <h2>{goneName} has gone</h2>
            <p>The link between your two devices has closed.</p>
            {onExit && <button className="big" onClick={onExit}>Leave the battle</button>}
          </div>
        </div>
      )}
      {watching && (
        <div className="instant">
          <Battle
            setup={setup}
            players={players.map(() => "replay" as const)}
            replay={{ runs: recRef.current?.runs.map((r) => [r[0], r[1]] as [number, (typeof r)[1]]) ?? [], from: watching.from, to: watching.to, who: players.map((_, t) => squadName(t)) }}
            skill={skill}
            prefs={prefs}
            onRematch={() => setWatching({ ...watching })}
            onExit={() => {
              setWatching(null);
              pausedRef.current = false;
              holdMusic(false);
            }}
          />
        </div>
      )}
      {help && <HowTo onClose={() => setHelp(false)} />}
      {summary && !challenge && !replay && (
        <Result
          summary={summary}
          players={players}
          names={players.map((_, t) => squadName(t))}
          onShare={net || !recRef.current ? undefined : shareCode}
          onWatch={recRef.current ? () => setWatching({ from: 0, to: recRef.current!.ticks }) : undefined}
          onMoment={recRef.current && momentRef.current ? () => setWatching({ ...momentRef.current! }) : undefined}
          code={plainResult || setup.field ? "" : fieldCode(setup.mapId, setup.seed)}
          note={resultNote?.(summary.winner, summary.turns)}
          primary={resultPrimary?.(summary.winner)}
          brag={resultBrag?.(summary.winner)}
          stage={stage}
          onRematch={onRematch}
          onReplay={plainResult ? undefined : onReplay}
          onNext={onPlay}
          onNewBattle={onNewBattle}
          onExit={onExit}
        />
      )}
    </div>
  );
}
