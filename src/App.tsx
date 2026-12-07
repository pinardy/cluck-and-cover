import { useEffect, useState } from "react";
import { ENGINE_VERSION, FARM_STAGES, MAPS, ROAD_LENGTH, ROSTER, SPUR_PLAYABLE, SPUR_STAGES, STAGES, baseId, chickenById, dailyFor, decodeField, newRoad, newRun, today } from "./game";
import { setMusicOn, setMusicVolume, startMusic } from "./music";
import { setTextScale } from "./render/text";
import { setMuted, setSfxVolume, unlockAudio } from "./sounds";
import { Battle } from "./ui/Battle";
import { Campaign, Ending, StageBattle, playStage } from "./ui/Campaign";
import { ChallengeBattle, Challenges, PuzzleBattle, playPuzzle, showChallenge } from "./ui/Challenges";
import { Daily, DailyBattle } from "./ui/Daily";
import { Editor } from "./ui/Editor";
import { Flock } from "./ui/Flock";
import { Golf, GolfBattle, Scorecard, holeSeed, newCourse, playHole } from "./ui/Golf";
import { hatsEarned } from "./ui/hats";
import { Online, OnlineBattle } from "./ui/Online";
import { useBackButton, usePadNav } from "./ui/padnav";
import { useWakeLock } from "./ui/wake";
import { Practice, PracticeBattle } from "./ui/Practice";
import { useUpdateNotice } from "./ui/pwa";
import { ALT_LEVEL, SPARKLE_LEVEL, levelOf, loadRecords, loadRecordsFrom, newSeed, record, saveRecords, type Achievement, type BattleReport, type Records } from "./ui/records";
import { RecordsScreen } from "./ui/RecordsScreen";
import { ReplayViewer } from "./ui/ReplayViewer";
import { forgetBattle, loadSaved, saveBattle } from "./ui/resume";
import { RoadBattle, RoadPerk, RoadStart, playRoad } from "./ui/Road";
import { RushBattle, RushStart, playRush, startRush } from "./ui/Rush";
import { loadPrefs, savePrefs, type Prefs } from "./ui/settings";
import { PlannedBattle, Setup, startBattle } from "./ui/Setup";
import { dress } from "./ui/setup/squads";
import { isBattle, nextN, type Resumable, type Route, type Screen, type Shell } from "./ui/shell";
import { Interlude, SurvivalPick, WaveBattle, playWave } from "./ui/Survival";
import { Title } from "./ui/Title";
import { TourneyBattle, TourneyScreen, nextMatch, playTourney } from "./ui/Tourney";
import { advancedSetup, tutorialSetup } from "./ui/tutorial";

/** An invite link's code, taken out of the address so a reload does not join again. */
function invitation(): string | undefined {
  const invited = /^#join=(.+)$/.exec(location.hash)?.[1];
  if (invited) history.replaceState(history.state, "", location.pathname + location.search);
  return invited;
}

export default function App() {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [records, setRecords] = useState<Records>(loadRecords);
  const [screen, go] = useState<Screen>(() => {
    // Opened from an invite link: straight to joining that battle.
    const invited = invitation();
    return invited ? { at: "online", kept: null, invited } : { at: "title" };
  });
  const [earned, setEarned] = useState<Achievement[]>([]);
  const [fresh, dismiss] = useUpdateNotice();
  /** A battle left part way, to pick up. */
  const [saved, setSaved] = useState(() => loadSaved<Resumable>(ENGINE_VERSION));

  useEffect(() => {
    savePrefs(prefs);
    setMuted(!prefs.sound);
    setMusicOn(prefs.music);
    setMusicVolume(prefs.musicVolume);
    setSfxVolume(prefs.sfxVolume);
    // Larger text: the page's root size, which every size in the styles follows, and the canvas's own.
    document.documentElement.classList.toggle("big-text", prefs.bigText);
    setTextScale(prefs.bigText ? 1.2 : 1);
  }, [prefs]);

  useEffect(() => saveRecords(records), [records]);

  useEffect(() => {
    // An invite link opened in a tab where the game is already running.
    const onHash = () => {
      const invited = invitation();
      if (invited) go({ at: "online", kept: null, invited });
    };
    // Browsers keep audio shut until the first tap or key press.
    const unlock = () => unlockAudio();
    window.addEventListener("hashchange", onHash);
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  const inBattle = isBattle(screen);
  useEffect(() => {
    if (!inBattle) startMusic("menu");
  }, [inBattle, screen.at]);

  usePadNav(!inBattle);
  useWakeLock(inBattle);
  useBackButton();

  useEffect(() => {
    if (!earned.length) return;
    const t = window.setTimeout(() => setEarned((e) => e.slice(1)), 4200);
    return () => window.clearTimeout(t);
  }, [earned]);

  const report = (rep: BattleReport) => {
    setRecords((prev) => {
      const { next, earned: got } = record(prev, rep);
      // New feathers are worth a word too: they are easy to miss otherwise.
      const feathers = next.feathers.filter((f) => !prev.feathers.includes(f));
      const notes = feathers.length
        ? [{ id: `feathers-${feathers.join("-")}`, name: "New feathers", how: `${feathers.map((f) => chickenById(f).name).join(", ")} can wear ${feathers.length === 1 ? "a second set" : "second sets"} of feathers. Choose them in Records.` }]
        : [];
      // Birds that went up a level have a perk to pick.
      const up = Object.entries(next.flock).filter(([id, f]) => levelOf(f.xp) > levelOf(prev.flock[id]?.xp ?? 0));
      for (const [id, f] of up) {
        notes.push({ id: `level-${id}-${levelOf(f.xp)}`, name: `${chickenById(id).name} reached level ${levelOf(f.xp)}`, how: "Pick a perk for it in Your flock, under More ways to play." });
      }
      if (got.length || notes.length) setEarned((e) => [...e, ...got, ...notes]);
      return next;
    });
  };

  const home = () => go({ at: "title" });
  const dropSaved = () => {
    forgetBattle();
    setSaved(null);
  };
  /** Feathers and hats the player has earned and chosen to wear. */
  const worn = prefs.feathers.filter((f) => records.feathers.includes(f));
  const hats = Object.fromEntries(Object.entries(prefs.hats).filter(([, h]) => h && hatsEarned(records).some((x) => x.id === h)));

  const shell: Shell = {
    prefs, setPrefs, records, setRecords, go, home, report,
    extra: records.campaign.beaten ? [SPUR_PLAYABLE] : [],
    dress: (teams) => dress(teams, worn, hats),
    // A bird's earned perks, its sparkle trail once it is at the top level, and its second signature shot if picked.
    ownPerks: (id) => {
      const f = records.flock[baseId(id)];
      if (!f) return [];
      const alt = levelOf(f.xp) >= ALT_LEVEL && prefs.alts.includes(baseId(id)) ? ["alt"] : [];
      return [...f.perks, ...(levelOf(f.xp) >= SPARKLE_LEVEL ? ["trail"] : []), ...alt];
    },
    battle: { prefs, onPrefs: setPrefs, onExit: home },
    keeping: (sc, label) => ({
      resume: sc.resume,
      onSave: (runs) => {
        if (!runs) return dropSaved();
        const s = { screen: { ...sc, resume: undefined, n: 0 }, runs, label, v: ENGINE_VERSION, at: new Date().toISOString() };
        saveBattle(s);
        setSaved(s);
      },
    }),
  };
  const { extra } = shell;
  const saving = { prefs, onPrefs: setPrefs };
  const firstBird = prefs.squad[0] ?? "henrietta";

  /** Where the player left off, for the title's Continue button: a battle, the campaign, or a run under way. */
  const next = (() => {
    if (saved) return { label: "Pick up your battle", detail: `${saved.label}, left ${new Date(saved.at).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`, go: () => go({ ...saved.screen, n: nextN(), resume: saved.runs } as Screen) };
    const c = records.campaign;
    if (c.squad.length === 3) {
      const yard = STAGES.findIndex((st) => !(c.stars[st.id] > 0));
      if (yard > 0) return { label: "Continue the campaign", detail: `${yard + 1}. ${STAGES[yard].name}`, go: () => playStage(shell, yard, "yard") };
      if (c.beaten) {
        const spur = SPUR_STAGES.findIndex((st) => !(c.stars[st.id] > 0));
        if (spur > 0) return { label: "Continue Old Spur’s ladder", detail: `${spur + 1}. ${SPUR_STAGES[spur].name}`, go: () => playStage(shell, spur, "spur") };
        const farm = FARM_STAGES.findIndex((st) => !(c.stars[st.id] > 0));
        if (farm > 0) return { label: "Continue beyond the yard", detail: `${farm + 1}. ${FARM_STAGES[farm].name}`, go: () => playStage(shell, farm, "farm") };
      }
    }
    const road = records.road;
    if (road) return { label: "Back on the long road", detail: road.offers ? "A perk to pick" : `Battle ${road.stage} of ${ROAD_LENGTH}`, go: () => playRoad(shell, road) };
    const rush = records.rush;
    if (rush) return { label: "Carry on the boss rush", detail: `Fight ${rush.fight} of 5`, go: () => go({ at: "rush" }) };
    const run = records.survivalRun;
    if (run) return { label: "Carry on surviving", detail: `Wave ${run.wave}, ${run.health.filter((h) => h > 0).length} birds left`, go: () => playWave(shell, run) };
    // Today's field has its own card on the title, so it is not repeated here.
    return undefined;
  })();

  return (
    <>
      {screen.at === "title" && (
        <Title
          prefs={prefs}
          onPrefs={setPrefs}
          records={records}
          next={next}
          onPlay={(mode) => go({ at: "setup", mode })}
          onMore={(choice) => {
            if (choice === "online") go({ at: "online", kept: null });
            else if (choice === "editor") go({ at: "editor", start: null });
            else if (choice === "rush") go({ at: "rush" });
            else if (choice === "ffa" || choice === "pass" || choice === "teams" || choice === "hill" || choice === "raid") go({ at: "setup", mode: choice });
            else go({ at: choice });
          }}
          onWatch={(data) => go({ at: "replay", n: nextN(), data })}
          onCampaign={() => go({ at: "campaign", ladder: "yard" })}
          onChallenges={() => go({ at: "challenges" })}
          onRecords={() => go({ at: "records" })}
          onTutorial={() => {
            setPrefs({ ...prefs, tutored: true });
            go({ at: "tutorial", n: nextN() });
          }}
          onLessons={() => go({ at: "tutorial", n: nextN(), advanced: true })}
        />
      )}
      {screen.at === "tutorial" && <Lessons key={screen.n} shell={shell} screen={screen} />}
      {screen.at === "setup" && (
        <Setup
          key={`${screen.mode}-${screen.field ?? ""}`}
          mode={screen.mode}
          field={screen.field}
          records={records}
          prefs={prefs}
          onPrefs={setPrefs}
          onStart={(plan) => startBattle(shell, plan)}
          onBack={() => (screen.fromEditor ? go({ at: "editor", start: screen.fromEditor }) : home())}
          extra={extra}
        />
      )}
      {screen.at === "battle" && <PlannedBattle key={screen.n} shell={shell} screen={screen} />}
      {screen.at === "campaign" && (
        <Campaign
          records={records}
          extra={extra}
          ladder={screen.ladder}
          onSquad={(squad) => setRecords((r) => ({ ...r, campaign: { ...r.campaign, squad } }))}
          onPlay={(index, ladder) => playStage(shell, index, ladder)}
          onBack={home}
        />
      )}
      {screen.at === "stage" && <StageBattle key={screen.n} shell={shell} screen={screen} />}
      {screen.at === "ending" && <Ending spur={screen.spur} farm={screen.farm} onDone={() => go({ at: "campaign", ladder: screen.farm ? "farm" : screen.spur ? "spur" : "yard" })} />}
      {screen.at === "challenges" && (
        <Challenges
          records={records}
          onPlay={(id) => go({ at: "challenge", n: nextN(), id })}
          onShowMe={(id) => showChallenge(shell, id, { at: "challenges" })}
          onPuzzle={(code) => playPuzzle(shell, code)}
          onMake={(code) => go({ at: "editor", start: null, puzzle: code ?? "" })}
          onForget={(code) => setRecords((r) => ({ ...r, puzzles: r.puzzles.filter((p) => p.code !== code) }))}
          onBack={home}
        />
      )}
      {screen.at === "challenge" && <ChallengeBattle key={screen.n} shell={shell} screen={screen} />}
      {screen.at === "puzzle" && <PuzzleBattle key={screen.n} shell={shell} screen={screen} />}
      {screen.at === "golf" && (
        <Golf
          records={records}
          extra={extra}
          bird={firstBird}
          mapId={prefs.mapId}
          onStart={(bird, mapId, company, field) => go({ at: "golf-battle", n: nextN(), bird, mapId, seed: holeSeed(field ?? mapId), field, company })}
          onCourse={(bird, company) => playHole(shell, bird, newCourse(company))}
          onBack={home}
        />
      )}
      {screen.at === "golf-battle" && <GolfBattle key={screen.n} shell={shell} screen={screen} />}
      {screen.at === "golf-card" && (
        <Scorecard course={screen.course} best={records.golfCourse} onAgain={() => playHole(shell, screen.bird, newCourse(screen.course.company ?? { people: 1, cpu: false }))} onBack={() => go({ at: "golf" })} />
      )}
      {screen.at === "road" && (
        <RoadStart saved={saving}
          records={records}
          extra={extra}
          onStart={(squad) => playRoad(shell, newRoad(squad, newSeed()))}
          onContinue={() => records.road && playRoad(shell, records.road)}
          onAbandon={() => setRecords((r) => ({ ...r, road: null }))}
          onBack={home}
        />
      )}
      {screen.at === "road-perk" && <RoadPerk run={screen.run} onPick={(perk) => playRoad(shell, { ...screen.run, perks: [...screen.run.perks, perk], offers: undefined })} onQuit={home} />}
      {screen.at === "road-battle" && <RoadBattle key={screen.n} shell={shell} screen={screen} />}
      {screen.at === "rush" && (
        <RushStart saved={saving}
          records={records}
          extra={extra}
          onStart={(squad) => startRush(shell, squad)}
          onFight={() => records.rush && playRush(shell, records.rush)}
          onAbandon={() => setRecords((r) => ({ ...r, rush: null }))}
          onBack={home}
        />
      )}
      {screen.at === "rush-battle" && <RushBattle key={screen.n} shell={shell} screen={screen} />}
      {screen.at === "flock" && (
        <Flock
          records={records}
          extra={extra}
          onPick={(bird, perk) =>
            setRecords((r) => {
              const f = r.flock[bird];
              if (!f || levelOf(f.xp) <= f.perks.length) return r;
              return { ...r, flock: { ...r.flock, [bird]: { ...f, perks: [...f.perks, perk] } } };
            })}
          onBack={home}
        />
      )}
      {screen.at === "practice" && (
        <Practice
          extra={extra}
          bird={firstBird}
          mapId={MAPS.some((m) => m.id === prefs.mapId) ? prefs.mapId : "barnyard"}
          onStart={(bird, mapId) => go({ at: "practice-battle", n: nextN(), bird, mapId })}
          onBack={home}
        />
      )}
      {screen.at === "practice-battle" && <PracticeBattle key={screen.n} shell={shell} screen={screen} />}
      {screen.at === "tourney" && (
        <TourneyScreen
          tourney={records.tourney}
          extra={extra}
          onStart={(t) => setRecords((r) => ({ ...r, tourney: t }))}
          onPlay={() => playTourney(shell)}
          onQuit={() => {
            if (records.tourney && nextMatch(records.tourney) && !window.confirm("Call the tournament off? The bracket will be lost.")) return;
            setRecords((r) => ({ ...r, tourney: null }));
          }}
          onBack={home}
        />
      )}
      {screen.at === "tourney-battle" && <TourneyBattle key={screen.n} shell={shell} screen={screen} />}
      {screen.at === "records" && (
        <RecordsScreen
          records={records}
          prefs={prefs}
          onPrefs={setPrefs}
          onImport={(r, p) => {
            setRecords({ ...loadRecordsFrom(r) });
            if (p) setPrefs({ ...prefs, ...p });
          }}
          onBack={home}
        />
      )}
      {screen.at === "daily" && <Daily daily={dailyFor(today())} records={records} onPlay={() => go({ at: "daily-battle", n: nextN(), date: today() })} onBack={home} />}
      {screen.at === "daily-battle" && <DailyBattle key={screen.n} shell={shell} screen={screen} />}
      {screen.at === "survival" && <SurvivalPick saved={saving} records={records} extra={extra} onStart={(squad) => playWave(shell, newRun(squad, newSeed()))} onBack={home} />}
      {screen.at === "wave" && <WaveBattle key={screen.n} shell={shell} screen={screen} />}
      {screen.at === "interlude" && (
        <Interlude
          run={screen.run}
          crate={screen.crate}
          onGive={(bird, item) => {
            const items = screen.run.items.map((x, i) => (i === bird ? { ...x, [item]: (x[item] ?? 0) + 1 } : x));
            const crate = [...screen.crate];
            crate.splice(crate.indexOf(item), 1);
            go({ at: "interlude", run: { ...screen.run, items }, crate });
          }}
          onNext={() => playWave(shell, screen.run)}
          onQuit={() => {
            setRecords((r) => ({ ...r, survivalRun: screen.run }));
            home();
          }}
        />
      )}
      {screen.at === "online" && (
        <Online
          key={screen.invited ?? "online"}
          name={prefs.name}
          onName={(name) => setPrefs({ ...prefs, name })}
          extra={extra}
          link={screen.kept}
          fields={records.fields}
          invited={screen.invited}
          onStart={(start) => go({ at: "online-battle", n: nextN(), start })}
          onBack={home}
        />
      )}
      {screen.at === "online-battle" && <OnlineBattle key={screen.n} shell={shell} screen={screen} />}
      {screen.at === "editor" && (
        <Editor
          key={screen.puzzle ?? "field"}
          start={screen.start}
          saved={records.fields}
          onSave={(name, code, was) =>
            setRecords((r) => {
              const fields = [...r.fields];
              const at = fields.findIndex((f) => (was !== null && f.code === was) || f.name === name);
              if (at >= 0) fields[at] = { name, code };
              else fields.unshift({ name, code });
              return { ...r, fields: fields.slice(0, 24) };
            })}
          onDelete={(code) => setRecords((r) => ({ ...r, fields: r.fields.filter((f) => f.code !== code) }))}
          onPlay={(code, name, how) =>
            how === "golf"
              ? go({ at: "golf-battle", n: nextN(), bird: firstBird, mapId: decodeField(code).look, seed: holeSeed(code), field: code })
              : go({ at: "setup", mode: how === "hill" ? "hill" : "cpu", field: code, fromEditor: { name, code } })}
          onPuzzle={(code) => playPuzzle(shell, code, true)}
          onWatch={(data, code) => go({ at: "replay", n: nextN(), data, back: { at: "editor", start: null, puzzle: code } })}
          puzzle={screen.puzzle}
          birds={[...ROSTER, ...extra]}
          onBack={() => (screen.puzzle !== undefined ? go({ at: "challenges" }) : home())}
        />
      )}
      {screen.at === "replay" && <ReplayViewer key={screen.n} data={screen.data} prefs={prefs} onPrefs={setPrefs} onExit={screen.back ? () => go(screen.back!) : home} />}
      {earned[0] && (
        <div className="toast medal-toast" role="status" key={earned[0].id}>
          <span className="medal" aria-hidden="true">★</span>
          <span>
            <strong>{earned[0].name}</strong>
            <small>{earned[0].how}</small>
          </span>
        </div>
      )}
      {fresh && (
        <div className="toast" role="status">
          A new version is ready.
          <button className="link" onClick={() => location.reload()}>Reload</button>
          <button className="link" onClick={dismiss}>Later</button>
        </div>
      )}
    </>
  );
}

/** The tutorial, or the advanced lessons. */
function Lessons({ shell, screen }: Route<"tutorial">) {
  const [setup] = useState(screen.advanced ? advancedSetup : tutorialSetup);
  return (
    <Battle
      {...shell.battle}
      tutorial
      lessons={screen.advanced ? "advanced" : "basic"}
      setup={setup}
      players={["human", "dummy"]}
      skill="easy"
      onRematch={() => shell.go({ ...screen, n: nextN() })}
      onPlay={() => shell.go({ at: "setup", mode: "cpu" })}
    />
  );
}
