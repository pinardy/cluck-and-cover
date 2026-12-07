import type { MutableRefObject, RefObject } from "react";
import {
  bodyOf, Cpu, ENGINE_VERSION, NO_INPUT, Recorder, ReplayPlayer, canMove, createMatch, lookOf, mapById, pack, peckTarget, step, unpack, starsFor,
  type Challenge, type GameEvent, type Input, type ItemId, type ReplayData, type Setup, type Skill, type Stage,
} from "../../game";
import { fingerprint, type Wire } from "../../net";
import { startMusic } from "../../music";
import { clampCamera, defaultZoom, screenToWorld, zoomLimits, type Camera, type View } from "../../render/camera";
import { Scene } from "../../render/scene";
import { TEAM_NAMES } from "../../render/teams";
import { chargeTone, play } from "../../sounds";
import type { Player } from "../Battle";
import type { Action } from "../controls";
import type { BattleReport } from "../records";
import { keep } from "../replays";
import type { Summary } from "../Result";
import type { Prefs } from "../settings";
import { thinkElsewhere, warmUp } from "../thinker";
import { ADVANCED, LESSONS, Tutor, type Coaching } from "../tutorial";
import { KIND, personaOf, readHud, sounds, tipFor, winnersOf, fresh, type Banner, type Held, type Hud } from "./hud";
import { describeBird, type Inspect } from "./inspect";
import { fieldInput, keyInput, padInput, type Kit } from "./input";
import { logEvents, type LogTurn } from "./log";
import { Minimap } from "./minimap";

// A battle, running: the engine stepped sixty times a second, the CPU's turns, the camera, the
// picture, and what the battle tells the screen around it (whose turn, a banner, the result). The
// screen starts one and stops it; it is plain code, not a part of the screen's React tree, and
// talks to the screen only through the refs and setters it is handed.

/**
 * How long a CPU may think for in one frame, in milliseconds. A fast machine rarely needs this much;
 * a slow one keeps a smooth picture and takes a second or so longer over its turn.
 */
const THINK_MS = 12;

type Runs = ReplayData["runs"];
type Set<T> = (value: T | ((old: T) => T)) => void;
type Span = { from: number; to: number };

/** A recording to play back instead of a live battle, from tick `from` (to tick `to`, if given). */
export interface ReplaySource {
  runs: Runs;
  from?: number;
  to?: number;
  /** Labels for the squads. */
  who: string[];
}

/** A whole recording being watched: where each turn starts, its length, and a way to jump about in it. */
export interface Timeline {
  turns: number[];
  total: number;
  onSeek(tick: number): void;
}

export type NetState = "" | "waiting" | "gone" | "shaky" | "mismatch";

/** What the battle is: fixed for as long as it runs. */
interface RunOptions {
  setup: Setup;
  players: Player[];
  names?: string[];
  replay?: ReplaySource;
  net?: { link: Wire; me: number };
  skill: Skill;
  level?: number;
  demo: boolean;
  tutorial: boolean;
  lessons: "basic" | "advanced";
  resume?: Runs;
  ghost?: { x: number; y: number }[];
  mode?: BattleReport["mode"];
  challenge?: Challenge;
  stage?: Stage;
  practice: boolean;
  /** The demo behind the title starts again with this. */
  onRematch(): void;
}

/** What the battle and the screen around it both read and write as it runs. */
interface Live {
  held: MutableRefObject<Held>;
  pausedRef: MutableRefObject<boolean>;
  /** Holds the battle still while a two-player game waits for the device to change hands. */
  gateRef: MutableRefObject<boolean>;
  fastRef: MutableRefObject<boolean>;
  prefsRef: MutableRefObject<Prefs | undefined>;
  onPrefsRef: MutableRefObject<((p: Prefs) => void) | undefined>;
  predictRef: MutableRefObject<boolean>;
  placingRef: MutableRefObject<boolean>;
  meleeFocus: MutableRefObject<"peck" | "kick" | null>;
  twineFocus: MutableRefObject<boolean>;
  speedRef: MutableRefObject<number>;
  timelineRef: MutableRefObject<Timeline | undefined>;
  saveRef: MutableRefObject<((runs: Runs | null) => void) | undefined>;
  reportRef: MutableRefObject<((rep: BattleReport) => void) | undefined>;
  squadNameRef: MutableRefObject<(team: number) => string>;
  inspectId: MutableRefObject<number | null>;
  logRef: MutableRefObject<LogTurn[]>;
  recRef: MutableRefObject<Recorder | null>;
  momentRef: MutableRefObject<Span | null>;
  hudRef: MutableRefObject<Hud | null>;
  topRef: RefObject<HTMLDivElement>;
  deckRef: RefObject<HTMLDivElement>;
  coachRef: RefObject<HTMLDivElement>;
  gaugeRef: RefObject<HTMLDivElement>;
  walkRef: RefObject<HTMLDivElement>;
  miniRef: RefObject<HTMLCanvasElement>;
}

/** What the battle tells the screen. */
interface Ui {
  setReplayEnd: Set<boolean>;
  setHighlight: Set<(Span & { id: number }) | null>;
  setWatching: Set<Span | null>;
  setNetState: Set<NetState>;
  setGoneSeat: Set<number>;
  showEmote(text: string, team: number): void;
  setCoach: Set<Coaching | null>;
  setIntro: Set<boolean>;
  setHandover: Set<{ team: number; name: string } | null>;
  setSummary: Set<Summary | null>;
  setBanner: Set<Banner | null>;
  setNotice: Set<{ id: number; text: string } | null>;
  setPaused: Set<boolean>;
  setTrial: Set<{ used: number; end: "" | "won" | "lost" }>;
  setTouch: Set<boolean>;
  setPadOn: Set<boolean>;
  setPadItem: Set<ItemId | null>;
  setFast: Set<boolean>;
  setPlacing: Set<boolean>;
  setInspect: Set<Inspect | null>;
  setHud: Set<Hud | null>;
  pause(on: boolean): void;
}

/** What the screen's buttons can ask of a running battle. */
export interface Controls {
  recentre(): void;
  zoom(by: number): void;
  fit(): void;
  skipIntro(): void;
  nextTurn(): void;
  lookAt(fx: number): void;
  stop(): void;
}

export function runBattle(canvas: HTMLCanvasElement, o: RunOptions, live: Live, ui: Ui): Controls {
  const { setup, players, names, replay, net, skill, level, demo, tutorial, lessons, resume, ghost, mode, challenge, stage, practice, onRematch } = o;
  const {
    held, pausedRef, gateRef, fastRef, prefsRef, onPrefsRef, predictRef, placingRef, meleeFocus, twineFocus, speedRef, timelineRef, saveRef, reportRef,
    squadNameRef, inspectId, logRef, recRef, momentRef, hudRef, topRef, deckRef, coachRef, gaugeRef, walkRef, miniRef,
  } = live;
  const {
    setReplayEnd, setHighlight, setWatching, setNetState, setGoneSeat, showEmote, setCoach, setIntro, setHandover, setSummary, setBanner, setNotice,
    setPaused, setTrial, setTouch, setPadOn, setPadItem, setFast, setPlacing, setInspect, setHud, pause,
  } = ui;
  const ctx = canvas.getContext("2d")!;
  const m = createMatch(setup);
  const map = mapById(m.mapId);
  // A recording is played through silently up to where the viewing starts.
  const tape = replay ? new ReplayPlayer(replay.runs) : null;
  if (tape && replay?.from) while (!tape.done && tape.tick < replay.from) step(m, tape.next());
  const rec = demo || tutorial || replay ? null : new Recorder();
  // Picking up a battle left part way: everything done so far is played through silently first.
  if (resume && rec) {
    const back = new ReplayPlayer(resume);
    while (!back.done) {
      const input = back.next();
      rec.add(input);
      step(m, input);
    }
  }
  const scene = new Scene(m);
  // The log begins with the turn under way: it started before anything was listening.
  if (!logRef.current.length && m.phase !== "over") {
    const b = m.birds[m.active];
    logRef.current.push({ turn: m.turnNo, bird: b.def.name, team: b.team, lines: [] });
  }
  recRef.current = rec;
  setReplayEnd(false);
  setHighlight(null);
  setWatching(null);
  setNetState("");
  /** Online: the other player's inputs, by tick. */
  const remote = new Map<number, Input>();
  const sums = new Map<number, number>();
  let theirSums = new Map<number, number>();
  const unsubscribe = net?.link.subscribe((msg) => {
    if (msg.k === "in") remote.set(msg.t, unpack(msg.i as never));
    else if (msg.k === "sum") theirSums.set(msg.t, msg.h);
    else if (msg.k === "bye") setNetState("gone");
    else if (msg.k === "emote") showEmote(msg.e, msg.from ?? 1 - (net?.me ?? 0));
  });
  const titleBack = () => {
    if (!document.hidden && document.title.startsWith("▶")) document.title = "Cluck & Cover";
  };
  document.addEventListener("visibilitychange", titleBack);
  if (net) {
    net.link.onClose = (who) => {
      if (who !== undefined) setGoneSeat(who);
      setNetState("gone");
    };
    net.link.onShaky = (shaky) => setNetState((s) => (s === "gone" ? s : shaky ? "shaky" : ""));
  }
  let turnStart = 0;
  let worthIt = false;
  let highlightId = 0;
  /** Damage and knockouts this turn, and the best turn so far, for the best moment. */
  let turnScore = 0;
  let bestMoment = { from: 0, to: 0, score: 0 };
  /** Real time until which the battle runs slow, for a bird going down. */
  let slowUntil = 0;
  const cpus = players.map((p, i) => (p === "cpu" ? new Cpu(demo ? (i === 0 ? "hard" : "medium") : (level ?? skill), setup.seed + 17 + i, demo ? "steady" : personaOf(setup, i, mode)) : null));
  const view: View = { w: 300, h: 300, dpr: 1, padTop: 0, padBottom: 0 };
  // A CPU thinks on a background thread. Where there is none to be had, it thinks here, a few
  // milliseconds of each frame and no more: a slow phone then takes a little longer over its turn.
  let thinkUntil = 0;
  if (cpus.some(Boolean)) warmUp();
  for (const c of cpus) {
    if (!c) continue;
    c.helper = thinkElsewhere;
    c.hurry = () => performance.now() > thinkUntil;
  }
  // The minimap: the whole field small, with the ground's outline, the water, every bird and the view.
  const minimap = miniRef.current ? new Minimap(miniRef.current, map.h) : null;
  /** Whether a bird shows on the minimap: always, unless fog is hiding it. */
  const seenOnMap = (b: (typeof m.birds)[number]) => scene.seen(m, b, people.length ? people : undefined);
  let miniFrames = 0;
  /** What the last picture drawn was a picture of, and how many frames ago; emptied to ask for a new one. */
  let lastLook = "";
  let stale = 0;
  const first = m.birds[m.active];
  const cam: Camera = { x: first.x, y: first.y - 40, zoom: 1 };
  const tutor = tutorial ? new Tutor(m, lessons === "advanced" ? ADVANCED : LESSONS) : null;
  setCoach(tutor?.coaching ?? null);
  let zoomSet = false;
  /** Until this time the player has the camera; after it, the camera goes back to following. */
  let handsOff = 0;
  /** Frames left of bringing the view to the bird whose turn has just begun. */
  let centring = 60;
  let lastBoom: { x: number; y: number } | null = null;
  let over = 0;
  let bannerId = 0;
  let lastHud = "";
  let alive = true;
  const passAndPlay = !net && players.filter((p) => p === "human").length > 1;
  /**
   * Frames left of the opening sweep: the view starts on the far squad and slides across to
   * whoever goes first, so the player knows where everybody is before the first turn.
   */
  let intro = demo || tutor || challenge || resume || (replay?.from ?? 0) > 0 ? 0 : 210;
  const opening = m.events;
  const far = m.birds.filter((b) => b.team !== first.team).sort((a, b) => Math.abs(b.x - first.x) - Math.abs(a.x - first.x))[0] ?? first;
  if (intro) {
    cam.x = far.x;
    cam.y = far.y - 40;
  }
  setIntro(intro > 0);
  setHandover(null);
  gateRef.current = false;
  setSummary(null);
  setBanner(null);
  pausedRef.current = false;
  setPaused(false);
  held.current = fresh();
  // The music: the field's own, but the boss, golf and the hill have tunes of their own.
  if (!demo) startMusic(m.birds.some((b) => b.def.specials) ? "boss" : m.golf ? "golf" : m.hill ? "hill" : lookOf(m.mapId));

  /** How much of the screen the bars cover, so the action can be kept in what is left. */
  const measure = () => {
    view.padTop = topRef.current?.offsetHeight ?? 0;
    view.padBottom = deckRef.current?.offsetHeight ?? 0;
    // The tutorial's card counts too where it runs the width of the screen, as it does on a phone held upright.
    const card = coachRef.current;
    if (card && card.offsetWidth > view.w * 0.7) view.padTop = card.offsetTop + card.offsetHeight;
  };
  const resize = () => {
    const box = canvas.getBoundingClientRect();
    view.w = Math.max(50, box.width);
    view.h = Math.max(50, box.height);
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(view.w * view.dpr);
    canvas.height = Math.round(view.h * view.dpr);
    // Sizing a canvas wipes it.
    lastLook = "";
    measure();
    if (!zoomSet) {
      cam.zoom = demo ? Math.max(view.w / map.w, Math.min(1.1, view.h / 620)) : defaultZoom(view, map.w);
      zoomSet = true;
    }
    clampCamera(cam, view, map);
  };
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  resize();

  /** What the person playing the bird whose turn it is can do now: aim and throw, retreat, or nothing. */
  const turnMode = () => (players[m.birds[m.active].team] === "human" ? canMove(m) : null);
  const human = () => turnMode() === "turn";

  // What a person's birds have done, for the records and achievements.
  const feats = { hatTrick: false, splash: false, domino: false, peckOff: false };
  /** Birds pecked by a person this turn, to notice one going into the drink. */
  let pecked = new Set<number>();
  const itemsUsed: ItemId[] = [];
  let outsThisTurn = 0;
  let drumThisTurn = false;
  let throwsUsed = 0;
  let countedThisTurn = false;
  let trialEnd: "" | "won" | "lost" = "";
  let reported = false;
  setTrial({ used: 0, end: "" });
  const people = players.map((p, t) => (p === "human" ? t : -1)).filter((t) => t >= 0);
  /** Golf: where the first player's egg stopped, throw by throw, for a ghost of the round. */
  const golfPath: { x: number; y: number }[] = [];
  const byPerson = (bird: number) => bird >= 0 && people.includes(m.birds[bird].team);

  const report = () => {
    if (reported || demo || tutor) return;
    reported = true;
    // Over: nothing left to pick up.
    saveRef.current?.(null);
    reportRef.current?.({
      mode: mode ?? (passAndPlay ? "pass" : "cpu"),
      skill,
      mapId: m.mapId,
      winner: challenge ? (trialEnd === "won" ? 0 : 1) : (m.winner ?? -1),
      winners: challenge ? undefined : winnersOf(m),
      people: [...people],
      birds: m.birds.map((b) => ({
        id: b.def.id, team: b.team, fit: b.alive && b.hp > 0, dealt: b.stats.dealt, outs: b.stats.outs, best: b.stats.best, eggs: b.stats.eggs, sigs: b.stats.sigs,
        health: b.alive && b.hp > 0 ? b.hp / b.maxHp : 0, items: { ...b.items },
      })),
      turns: m.turnNo,
      feats: { ...feats },
      items: [...itemsUsed],
      challenge: challenge ? { id: challenge.id, throws: throwsUsed, done: trialEnd === "won" } : undefined,
      golf: m.golf ? { strokes: m.golf.strokes[0], par: m.golf.par, holed: m.golf.holed[0], all: [...m.golf.strokes], down: [...m.golf.holed], path: [...golfPath] } : undefined,
      stage: stage ? { id: stage.id, stars: m.winner === 0 ? starsFor(stage, m.birds.filter((b) => b.team === 0 && !(b.alive && b.hp > 0)).length, m.turnNo) : 0 } : undefined,
    });
    // Kept on this device to watch again later.
    if (rec && !challenge && !replay) {
      const who = players.map((_, t) => squadNameRef.current(t));
      keep({ at: new Date().toISOString(), kind: KIND[mode ?? (passAndPlay ? "pass" : "cpu")] ?? "Battle", who, winner: m.winner ?? -1, data: { v: ENGINE_VERSION, setup, runs: rec.runs.map((r) => [r[0], r[1]] as [number, (typeof r)[1]]), who } });
    }
  };

  const glide = (x: number, y: number, k: number) => {
    cam.x += (x - cam.x) * k;
    cam.y += (y - cam.y) * k;
  };

  /**
   * Where the camera looks. A shot in the air is followed, and so is the place it comes down.
   * On a bird's turn the view is brought to that bird once and then left alone: walking, turning
   * round, jumping and aiming do not move it. It only scrolls if the bird walks out of the
   * middle of the screen, and then only far enough to keep it in.
   */
  const follow = () => {
    const lift = (view.padBottom - view.padTop) / 2 / cam.zoom;
    const b = m.birds[m.active];
    const shot = m.shots.find((s) => s.delay === 0);
    if (m.phase === "flight" && shot) glide(shot.x, shot.y + lift, 0.2);
    else if ((m.phase === "flight" || m.phase === "settle") && lastBoom && m.phaseT < 80) glide(lastBoom.x, lastBoom.y + lift, 0.08);
    else if (m.phase === "turn" && b.alive) {
      const dx = b.x - cam.x;
      const dy = b.y - 34 + lift - cam.y;
      if (centring > 0) {
        centring--;
        glide(cam.x + dx, cam.y + dy, 0.12);
        return;
      }
      const roomX = (view.w / cam.zoom) * 0.2;
      const roomY = (Math.max(120, view.h - view.padTop - view.padBottom) / cam.zoom) * 0.18;
      const nudge = (d: number, room: number) => (Math.abs(d) > room ? Math.sign(d) * Math.min((Math.abs(d) - room) * 0.25, 30 / cam.zoom) : 0);
      cam.x += nudge(dx, roomX);
      cam.y += nudge(dy, roomY);
    }
  };

  const say = (text: string, sub: string, team: number) => setBanner({ id: ++bannerId, text, sub, team });

  /** Feats and counts for the records: what a person's birds did, and a challenge's throws. */
  const tally = (e: GameEvent) => {
    const theirs = byPerson(m.active);
    if (e.type === "out" && theirs && m.birds[e.bird].team !== m.birds[m.active].team) {
      if (++outsThisTurn >= 3) feats.hatTrick = true;
      if (drumThisTurn) feats.domino = true;
    }
    if (e.type === "out" && e.by === "drink" && byPerson(m.birds[e.bird].lastHit) && m.birds[m.birds[e.bird].lastHit].team !== m.birds[e.bird].team) feats.splash = true;
    if (e.type === "drum" && theirs) drumThisTurn = true;
    if (e.type === "peck" && byPerson(e.bird)) pecked.add(e.target);
    if (e.type === "out" && e.by === "drink" && pecked.has(e.bird)) feats.peckOff = true;
    if (e.type === "item" && byPerson(e.bird)) itemsUsed.push(e.item);
    if (e.type === "fire" && challenge && theirs && !countedThisTurn) {
      // One throw, however many shots it makes.
      countedThisTurn = true;
      throwsUsed++;
      setTrial({ used: throwsUsed, end: trialEnd });
    }
    if (e.type === "turn") {
      outsThisTurn = 0;
      pecked = new Set();
      drumThisTurn = false;
      countedThisTurn = false;
      // A challenge is lost when the throws run out with a dummy still standing.
      if (challenge && !trialEnd && m.birds[e.bird].team === 0 && throwsUsed >= challenge.throws) {
        trialEnd = "lost";
        gateRef.current = true;
        setTrial({ used: throwsUsed, end: trialEnd });
        report();
      }
    }
    if (e.type === "over" && challenge && !trialEnd) {
      trialEnd = e.winner === 0 ? "won" : "lost";
      setTrial({ used: throwsUsed, end: trialEnd });
    }
  };

  /** The first time something new happens to one of your birds, a word on what it is. */
  const teach = (e: GameEvent) => {
    if (tutor || replay || demo) return;
    const tip = tipFor(e, m, (bird) => players[m.birds[bird]?.team] === "human");
    if (!tip || (prefsRef.current?.tips ?? []).includes(tip.id)) return;
    setNotice({ id: ++bannerId, text: tip.text });
    const p = prefsRef.current;
    if (p && onPrefsRef.current) {
      const next = { ...p, tips: [...(p.tips ?? []), tip.id] };
      prefsRef.current = next;
      onPrefsRef.current(next);
    }
  };

  /** The recording: the battle so far kept to pick up, the turns worth watching again, and the best moment. */
  const remember = (e: GameEvent) => {
    // Something worth watching again: somebody out, or a hard hit.
    if ((e.type === "out" || (e.type === "hurt" && e.amount >= 40)) && players[m.birds[m.active].team] !== "dummy") worthIt = true;
    // The battle's best moment: the turn with the most damage and knockouts in it.
    if (e.type === "hurt") turnScore += e.amount;
    if (e.type === "out") turnScore += 40;
    // A bird going down: time slows for a moment, unless motion is kept calm.
    if (!tape && !demo && !prefsRef.current?.calm && ((e.type === "hurt" && m.birds[e.bird].hp <= 0) || (e.type === "out" && e.by !== "ko"))) slowUntil = performance.now() + 1100;
    if (!rec || replay || (e.type !== "turn" && e.type !== "over")) return;
    if (e.type === "turn" && m.phase !== "over") saveRef.current?.(rec.runs.map((r) => [r[0], r[1]] as [number, (typeof r)[1]]));
    if (turnScore > bestMoment.score && rec.ticks > turnStart) bestMoment = { from: turnStart, to: rec.ticks, score: turnScore };
    momentRef.current = bestMoment.score >= 30 ? { from: bestMoment.from, to: bestMoment.to } : null;
    turnScore = 0;
    if (e.type === "turn") {
      if (worthIt && rec.ticks > turnStart) setHighlight({ from: turnStart, to: rec.ticks, id: ++highlightId });
      worthIt = false;
      turnStart = Math.max(0, rec.ticks);
    }
  };

  /** Where the camera should go: with a shot once it has left, to where it came down, and to the bird whose turn begins. */
  const aimCamera = (e: GameEvent) => {
    if (e.type === "boom") lastBoom = { x: e.x, y: e.y };
    if (e.type === "fire") handsOff = 0;
    if (e.type === "turn") {
      lastBoom = null;
      // A button still held from the last turn must not start this one's shot.
      held.current = fresh();
      // The scarecrow's turns are over before they start: nothing to look at. A bully's or a lobber's are worth watching.
      if (players[m.birds[e.bird].team] === "dummy" && !m.birds[e.bird].def.script) return;
      handsOff = 0;
      centring = 60;
    }
  };

  /** The banners and notes: whose turn it is, who is out, the water rising, a crate, a gust. */
  const announce = (e: GameEvent) => {
    if (e.type === "gust") setNotice({ id: ++bannerId, text: `Gust! The wind is now ${Math.round(Math.abs(e.wind) * 10)} to the ${e.wind < 0 ? "left" : "right"}.` });
    else if (e.type === "rage") say(e.banner, "", m.birds[e.bird].team);
    else if (e.type === "turn") {
      const b = m.birds[e.bird];
      // The scarecrow's turns are not announced (a bully's or a lobber's are).
      if (players[b.team] === "dummy" && !b.def.script) return;
      if (replay) {
        say(b.def.name, replay.who[b.team] ?? "", b.team);
        return;
      }
      // Online, in another tab: say so in the tab's title, and buzz a phone.
      if (net && players[b.team] === "human" && document.hidden) {
        document.title = "▶ Your turn · Cluck & Cover";
        navigator.vibrate?.([120, 80, 120]);
        play("bell");
      }
      if (passAndPlay) {
        // Hand the device over before the clock starts.
        gateRef.current = true;
        setHandover({ team: b.team, name: b.def.name });
        return;
      }
      const who = players[b.team] === "cpu" ? "CPU" : players[b.team] === "remote" ? (names?.[b.team] ?? "Their turn") : people.length > 1 ? (names?.[b.team] ?? TEAM_NAMES[b.team]) : "Your turn";
      if (!tutor && !challenge) say(b.def.name, who, b.team);
    } else if (e.type === "out") {
      const b = m.birds[e.bird];
      say(e.by === "ko" ? `${b.def.name} is out` : e.by === "drink" ? `${b.def.name} went into ${map.drink}` : `${b.def.name} fell off the map`, "", b.team);
    } else if (e.type === "rise") {
      setNotice({ id: ++bannerId, text: e.first ? `Sudden death: ${map.drink} is rising, the wind is picking up, and crates come down more often` : `Sudden death: ${map.drink} is rising` });
    } else if (e.type === "crate") {
      setNotice({ id: ++bannerId, text: "A crate is coming down. Walk into it to take it." });
    } else if (e.type === "over") over = 1;
  };

  /** What the battle does about what happened in a tick, beyond the picture. */
  const react = (events: GameEvent[]) => {
    for (const e of events) {
      // The recording first: a turn's save must come before a lost challenge clears it.
      remember(e);
      tally(e);
      teach(e);
      aimCamera(e);
      announce(e);
    }
  };

  /** Runs one tick. Returns false, having done nothing, while waiting on the other player online. */
  const tickOnce = (): boolean => {
    const h = held.current;
    const pad = gamepad.held;
    let input: Input = NO_INPUT;
    const owner = players[m.birds[m.active].team];
    const cpu = cpus[m.birds[m.active].team];
    if (tape) {
      if (tape.done || (replay?.to !== undefined && tape.tick >= replay.to)) {
        if (!over) setReplayEnd(true);
        return false;
      }
      input = tape.next();
    } else if (owner === "remote") {
      const theirs = remote.get(m.tick);
      if (!theirs) return false;
      remote.delete(m.tick);
      input = theirs;
    } else if (cpu) input = cpu.input(m);
    else if (owner === "dummy") input = { ...NO_INPUT, pass: true };
    else if (turnMode()) {
      const left = h.left || pad.left;
      const right = h.right || pad.right;
      const up = h.up || pad.up;
      const downward = h.down || pad.down;
      input = {
        move: left === right ? 0 : left ? -1 : 1,
        tilt: up === downward ? 0 : up ? 1 : -1,
        jump: h.jump,
        fire: h.fire || pad.fire,
        weapon: h.weapon,
        aimAt: h.aimAt,
        pass: h.pass,
        use: h.use,
        melee: h.melee,
        place: h.place,
        brace: h.brace,
        spin: h.spin,
        lay: h.lay,
        fuse: h.fuse,
        buy: h.buy,
        throwAt: h.throwAt,
      };
      if (tutor) {
        // Only what has been taught so far does anything.
        const allow = tutor.lesson.allow;
        if (!allow.move) input.move = 0;
        if (!allow.jump) input.jump = false;
        if (!allow.aim) input.tilt = 0;
        if (!allow.aim) input.aimAt = undefined;
        if (!allow.fire) input.fire = false;
        if (!allow.fire) input.throwAt = undefined;
        if (!allow.weapon) input.weapon = undefined;
        if (!allow.weapon) input.use = undefined;
        if (!allow.fire) input.melee = undefined;
        if (!allow.extra) input.brace = input.lay = input.buy = undefined;
        if (allow.extra && h.use) input.use = h.use;
        input.pass = false;
      }
      // Setting off somewhere brings the view back to the bird. Aiming does not: the player may be looking at the target.
      if (input.move || input.jump) handsOff = 0;
    }
    h.jump = false;
    h.pass = false;
    h.weapon = undefined;
    h.use = undefined;
    h.melee = undefined;
    h.place = undefined;
    h.aimAt = undefined;
    h.brace = h.lay = undefined;
    h.spin = undefined;
    h.fuse = undefined;
    h.buy = undefined;
    h.throwAt = undefined;
    // Online, whoever owns the bird whose turn it is sends every tick's input, even an empty one.
    if (net && owner === "human") net.link.send({ k: "in", t: m.tick, i: pack(input) });
    rec?.add(input);
    step(m, input);
    if (net && m.tick % 600 === 0) {
      const h = fingerprint(m.birds, m.tick);
      sums.set(m.tick, h);
      net.link.send({ k: "sum", t: m.tick, h });
    }
    if (net && theirSums.size) {
      for (const [t, h] of theirSums) {
        const ours = sums.get(t);
        if (ours !== undefined && ours !== h) setNetState("mismatch");
        if (ours !== undefined) theirSums.delete(t);
      }
      theirSums = new Map(theirSums);
    }
    const events = m.events;
    for (const e of events) if (e.type === "ballStop" && e.team === 0) golfPath.push({ x: e.x, y: e.y });
    scene.update(m, events);
    if (events.some((e) => e.type === "carve" || e.type === "fill" || e.type === "plank" || e.type === "snow")) minimap?.groundChanged();
    if (!demo && events.length) logEvents(logRef.current, m, events, map.drink);
    const boom = events.find((e) => e.type === "boom");
    if (boom && boom.type === "boom" && !demo && prefsRef.current?.haptics && "vibrate" in navigator) {
      try {
        navigator.vibrate(boom.big ? 45 : 20);
      } catch {
        /* not every browser allows it */
      }
    }
    if (!demo && !(tape && speedRef.current > 2)) sounds(events.filter((e) => !(e.type === "turn" && players[m.birds[e.bird].team] === "dummy" && !m.birds[e.bird].def.script)), players, m.side);
    react(events);
    if (tutor) {
      const was = tutor.lesson.id;
      if (tutor.update(m, events)) setCoach(tutor.coaching);
      // After looking around, the view goes back to Henrietta for the walking lesson.
      if (was === "look" && tutor.lesson.id !== "look") {
        handsOff = 0;
        centring = 60;
      }
    }
    if (over > 0 && ++over === (demo ? 240 : 150)) {
      if (demo) onRematch();
      else if (tape) setReplayEnd(true);
      else if (challenge) report();
      else if (!tutor) {
        report();
        setSummary({
          winner: m.winner ?? -1,
          winners: winnersOf(m),
          turns: m.turnNo,
          birds: m.birds.map((b) => ({ def: b.def, team: b.team, fit: b.alive && b.hp > 0, hp: Math.max(0, b.hp), dealt: b.stats.dealt, outs: b.stats.outs, best: b.stats.best })),
        });
      }
    }
    return true;
  };

  // The first turn was announced while the match was being set up. It is acted on once the opening sweep is over.
  if (!intro) react(opening);
  const endIntro = () => {
    if (intro <= 0) return;
    intro = 0;
    setIntro(false);
    react(opening);
  };

  let waitFrames = 0;
  let shownWaiting = false;


  let last = performance.now();
  let frames = 0;
  let owed = 0;
  let frame = 0;
  const draw = (now: number) => {
    if (!alive) return;
    frame = requestAnimationFrame(draw);
    thinkUntil = performance.now() + THINK_MS;
    /** Whether the game has moved on since the last picture of it. */
    let ticked = intro > 0;
    const dt = Math.min(0.1, (now - last) / 1000) * (now < slowUntil ? 0.3 : 1);
    last = now;
    if ((tutor || challenge) && ++frames % 30 === 0) measure();
    if (intro > 0) {
      // The opening sweep: hold on the far squad, slide across, settle on whoever goes first.
      intro--;
      const lift = (view.padBottom - view.padTop) / 2 / cam.zoom;
      const u = Math.max(0, Math.min(1, (160 - intro) / 120));
      const e = u * u * (3 - 2 * u);
      cam.x = far.x + (first.x - far.x) * e;
      cam.y = far.y - 40 + (first.y - far.y) * e + lift;
      if (intro === 0) {
        intro = 1;
        endIntro();
      }
    } else if (!pausedRef.current && !gateRef.current) {
      // Speeding up only ever applies while somebody other than a person is playing.
      const speedy = tape ? speedRef.current : fastRef.current && players[m.birds[m.active].team] === "cpu" ? 3 : 1;
      owed += dt * speedy;
      let stalled = false;
      for (let n = 0; owed >= 1 / 60 && n < 4 * speedy; n++) {
        if (!tickOnce()) {
          stalled = true;
          owed = 0;
          break;
        }
        owed -= 1 / 60;
        ticked = true;
      }
      if (owed > 1 / 60) owed = 0;
      if (net) {
        waitFrames = stalled ? waitFrames + 1 : 0;
        // A beat of waiting is normal; after half a second, say so.
        const waiting = waitFrames > 30;
        if (waiting !== shownWaiting) {
          shownWaiting = waiting;
          setNetState((s) => (s === "gone" || s === "mismatch" ? s : waiting ? "waiting" : ""));
        }
      }
    }
    if (!demo && !tape) gamepad.poll();

    // The camera keeps to the action unless the player has put it somewhere themselves.
    if (intro <= 0 && now > handsOff && !field.busy()) follow();
    clampCamera(cam, view, map);
    const cpu = cpus[m.birds[m.active].team];
    const lesson = tutor?.lesson;
    // Nothing new to show when no tick has run and the view is the same: a paused game, or a screen
    // that refreshes faster than the game ticks. Skip the repaint then, bar a couple a second in case.
    const sling = field.sling;
    const look = [sling ? `${sling.x.toFixed(1)},${sling.y.toFixed(1)}` : "", cam.x.toFixed(2), cam.y.toFixed(2), cam.zoom.toFixed(4), view.w, view.h, view.dpr, view.padTop, view.padBottom, twineFocus.current, meleeFocus.current, !!predictRef.current, lesson?.id].join();
    const repaint = ticked || look !== lastLook || ++stale >= 30;
    if (repaint) {
      lastLook = look;
      stale = 0;
    }
    // The aim guide: a person's turn, where it is on (or always, against an easy CPU), and never where throws are scored.
    const guided = !demo && !tape && !challenge && mode !== "daily" && !m.golf && players[m.birds[m.active].team] === "human" && (!!prefsRef.current?.aimGuide || (skill === "easy" && players.includes("cpu")));
    if (repaint) scene.draw(ctx, m, cam, view, {
      aim: !demo,
      thinking: !!cpu && cpu.thinking && m.phase === "turn",
      flag: lesson && (lesson.id === "look" || lesson.id === "walk") ? tutor!.flag : undefined,
      ring: !!lesson && lesson.glow.includes("bird"),
      shake: prefsRef.current?.shake ?? true,
      // The zoom buttons run down one side; the arrows to birds out of view keep clear of them.
      edges: prefsRef.current?.leftHanded ? { l: 60, r: 0 } : { l: 0, r: 60 },
      own: people.length ? people : undefined,
      predict: practice && predictRef.current,
      guide: guided,
      sling: sling ?? undefined,
      calm: prefsRef.current?.calm,
      shapes: prefsRef.current?.shapes,
      ghost,
      twine:
        players[m.birds[m.active].team] === "human" && canMove(m) === "turn" && m.birds[m.active].items.twine > 0 && !m.birds[m.active].rope
          ? (twineFocus.current ? "focus" : "faint")
          : undefined,
      melee:
        players[m.birds[m.active].team] === "human" && canMove(m) === "turn" && m.birds[m.active].grounded && (!tutor || tutor.lesson.allow.fire)
          ? { peck: peckTarget(m, m.birds[m.active]), kick: m.stamina >= 30, focus: meleeFocus.current }
          : undefined,
    });
    if (!demo && ++miniFrames % 5 === 0) {
      minimap?.draw(m, cam, view, seenOnMap);
      const id = inspectId.current;
      if (id !== null && m.birds[id]) setInspect(describeBird(m, setup, m.birds[id], squadNameRef.current(m.birds[id].team)));
    }
    if (!demo) chargeTone(m.charge >= 0 && !pausedRef.current ? m.charge : null);

    if (demo) return;
    const b = m.birds[m.active];
    if (gaugeRef.current) gaugeRef.current.style.transform = `scaleX(${sling ? sling.power : Math.max(0, m.charge)})`;
    if (walkRef.current) walkRef.current.style.transform = `scaleX(${m.phase === "turn" ? m.stamina / b.def.stamina : 0})`;
    const next = readHud(m, players);
    const key = JSON.stringify(next);
    if (key !== lastHud) {
      lastHud = key;
      setHud(next);
    }
  };
  /** The player has moved the view. On their own turn it stays where they put it until they walk, throw or ask for it back. */
  const takeOver = () => {
    handsOff = human() ? Infinity : performance.now() + 4000;
  };
  const zoomAbout = (sx: number, sy: number, by: number, byHand = true) => {
    const before = screenToWorld(cam, view, sx, sy);
    cam.zoom *= by;
    clampCamera(cam, view, map);
    const after = screenToWorld(cam, view, sx, sy);
    cam.x += before.x - after.x;
    cam.y += before.y - after.y;
    clampCamera(cam, view, map);
    if (byHand) takeOver();
    tutor?.sawAround(80);
  };
  /** The bird under a point on the screen, if any (and if fog is not hiding it). */
  const birdUnder = (sx: number, sy: number): number => {
    const p = screenToWorld(cam, view, sx, sy);
    let best = -1;
    let near = Infinity;
    for (const b of m.birds) {
      if (!b.alive || !seenOnMap(b)) continue;
      const d = Math.hypot(b.x - p.x, b.y - bodyOf(b).centre - p.y);
      if (d < b.def.radius + 14 / Math.min(1, cam.zoom) && d < near) {
        near = d;
        best = b.id;
      }
    }
    return best;
  };
  const look = (id: number) => {
    tutor?.notice("inspect");
    inspectId.current = id;
    setInspect(describeBird(m, setup, m.birds[id], squadNameRef.current(m.birds[id].team)));
  };

  const recentre = () => {
    handsOff = 0;
    centring = 60;
  };
  /** Does what a key or button is for, as the player has set them. */
  const doAction = (act: Action) => {
    const h = held.current;
    switch (act) {
      case "jump": h.jump = true; break;
      case "shot": {
        // Round the shots this bird has: egg, signature, crop duster.
        const b = m.birds[m.active];
        const have = [0, ...(b.ammo > 0 ? [1] : []), ...(b.duster > 0 ? [2] : [])] as (0 | 1 | 2)[];
        h.weapon = have[(have.indexOf(m.weapon) + 1) % have.length];
        break;
      }
      case "peck": h.melee = "peck"; break;
      case "kick": h.melee = "kick"; break;
      case "brace": h.brace = true; break;
      case "lay": h.lay = true; break;
      case "spin": h.spin = (((m.spin + 2) % 3) - 1) as -1 | 0 | 1; break;
      case "boost": case "nest": case "plank": case "twine": case "shovel": case "decoy": h.use = act; break;
      case "recentre": recentre(); break;
      case "fit": fit(); break;
      case "pause": pause(!pausedRef.current); break;
      default: break;
    }
  };
  const hide = () => {
    if (document.hidden && !demo && !net && m.phase !== "over") pause(true);
  };
  document.addEventListener("visibilitychange", hide);

  /** Shows the whole field, or goes back to the usual view if it is showing already. */
  const fit = () => {
    const [least] = zoomLimits(view, map.w);
    if (cam.zoom <= least * 1.05) {
      cam.zoom = defaultZoom(view, map.w);
      recentre();
      return;
    }
    cam.zoom = least;
    cam.x = map.w / 2;
    cam.y = map.h;
    clampCamera(cam, view, map);
    takeOver();
    tutor?.sawAround(200);
  };
  /** In a replay: run on to the start of the next turn. */
  const nextTurn = () => {
    if (!tape) return;
    const now = m.turnNo;
    for (let i = 0; i < 60 * 60 && m.turnNo === now && m.phase !== "over"; i++) if (!tickOnce()) break;
  };
  /** The minimap was tapped: look at that part of the field. */
  const lookAt = (fx: number) => {
    cam.x = fx * map.w;
    clampCamera(cam, view, map);
    takeOver();
  };

  /** In a replay: back to the start of this turn, or the one before if this one has only just begun. */
  const backTurn = () => {
    const t = timelineRef.current;
    if (!t) return;
    let turn = 0;
    while (turn + 1 < t.turns.length && t.turns[turn + 1] <= m.tick) turn++;
    t.onSeek(t.turns[m.tick - t.turns[turn] > 120 ? turn : Math.max(0, turn - 1)]);
  };
  const toggleFast = () => {
    fastRef.current = !fastRef.current;
    setFast(fastRef.current);
  };

  // A person's hands on the battle: the field, the keyboard and a gamepad.
  const kit: Kit = { m, cam, view, held, prefsRef, tutor, demo, introOn: () => intro > 0, endIntro, turnMode, human, zoomAbout, takeOver, birdUnder, look, doAction };
  const field = fieldInput(canvas, kit, {
    on: () => placingRef.current,
    done: () => {
      placingRef.current = false;
      setPlacing(false);
    },
  });
  const unkey = keyInput(kit, {
    gated: () => gateRef.current,
    hud: () => hudRef.current,
    nextTurn: tape ? nextTurn : undefined,
    backTurn: tape ? backTurn : undefined,
    toggleFast: players.includes("cpu") ? toggleFast : undefined,
    usedKeys: () => {
      setTouch(false);
      setPadOn(false);
    },
    usedTouch: () => setTouch(true),
  });
  const gamepad = padInput(kit, {
    paused: () => pausedRef.current,
    gated: () => gateRef.current,
    pause,
    usedPad: () => {
      setTouch(false);
      setPadOn(true);
    },
    pickItem: setPadItem,
  });
  frame = requestAnimationFrame(draw);

  return {
    recentre, fit, nextTurn, lookAt, skipIntro: endIntro,
    zoom: (by) => zoomAbout(view.w / 2, view.h / 2, by, false),
    stop() {
      alive = false;
      cancelAnimationFrame(frame);
      watcher.disconnect();
      field.dispose();
      unkey();
      document.removeEventListener("visibilitychange", hide);
      chargeTone(null);
      unsubscribe?.();
      document.removeEventListener("visibilitychange", titleBack);
      if (document.title.startsWith("▶")) document.title = "Cluck & Cover";
    },
  };
}
