import { CHALLENGES, MAPS, ROSTER, SPUR_PLAYABLE, SPUR_STAGES, STAGES, WEAPONS, chickenById, today } from "../game";
import { KIND } from "./battle/hud";
import { useState } from "react";
import { squeeze, unsqueeze } from "../codec";
import { FieldThumb } from "./FieldThumb";
import { HATS } from "./hats";
import { Portrait } from "./Portrait";
import type { Prefs } from "./settings";
import { ACHIEVEMENTS, dayBefore, type Records } from "./records";

// What has been done on this device.

export function RecordsScreen({ records, prefs, onPrefs, onImport, onBack }: { records: Records; prefs: Prefs; onPrefs(p: Prefs): void; onImport(r: Records, p: Prefs): void; onBack(): void }) {
  const [moveNote, setMoveNote] = useState("");
  const [paste, setPaste] = useState("");
  /** Everything on this device, as one code: records, campaign, feathers, fields, puzzles, settings. */
  const exportCode = async () => {
    try {
      const code = "S1" + (await squeeze(JSON.stringify({ r: records, p: prefs })));
      if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) await navigator.share({ text: code }).catch(() => {});
      else await navigator.clipboard.writeText(code);
      setMoveNote("Your progress code is copied. On the other device, open Records and paste it under “Bring progress here”.");
    } catch {
      setMoveNote("Copying was blocked by the browser.");
    }
  };
  const importCode = async () => {
    try {
      const text = paste.trim();
      if (!text.startsWith("S1")) throw new Error();
      const data = JSON.parse(await unsqueeze(text.slice(2))) as { r: Records; p: Prefs };
      if (!data.r || typeof data.r.battles !== "number") throw new Error();
      if (!window.confirm("Replace everything on this device with the progress from that code? What is here now will be lost.")) return;
      onImport(data.r, data.p);
      setPaste("");
      setMoveNote("Done: this device now has that progress.");
    } catch {
      setMoveNote("That doesn’t look like a progress code. They start with S1.");
    }
  };
  const got = ACHIEVEMENTS.filter((a) => records.unlocked[a.id]).length;
  const stars = STAGES.reduce((s, st) => s + (records.campaign.stars[st.id] ?? 0), 0);
  const birds = [...ROSTER, SPUR_PLAYABLE].filter((b) => records.birds[b.id] || b.id !== SPUR_PLAYABLE.id);
  const spurStars = SPUR_STAGES.reduce((s, st) => s + (records.campaign.stars[st.id] ?? 0), 0);
  const done = CHALLENGES.filter((c) => records.challenges[c.id] !== undefined).length;
  const now = today();
  const streak = records.streak.days > 0 && (records.streak.last === now || records.streak.last === dayBefore(now)) ? records.streak.days : 0;
  // The last fortnight of daily fields, oldest first.
  const days: string[] = [];
  for (let d = now, i = 0; i < 14; i++, d = dayBefore(d)) days.unshift(d);
  const dailyBest = Math.max(0, ...Object.values(records.daily));
  return (
    <div className="setup">
      <header className="setup-head">
        <button className="link" onClick={onBack}>Back</button>
        <h2>Records</h2>
      </header>
      <div className="setup-body records">
        <dl className="totals">
          <div><dt>Battles</dt><dd>{records.battles}</dd></div>
          <div><dt>Won</dt><dd>{records.wins}</dd></div>
          <div><dt>Campaign stars</dt><dd>{stars} / {STAGES.length * 3}</dd></div>
          <div><dt>Achievements</dt><dd>{got} / {ACHIEVEMENTS.length}</dd></div>
          <div><dt>Challenges</dt><dd>{done} / {CHALLENGES.length}</dd></div>
          <div><dt>Survival best</dt><dd>{records.survivalBest} {records.survivalBest === 1 ? "wave" : "waves"}</dd></div>
          {records.campaign.beaten && <div><dt>Old Spur’s ladder</dt><dd>{spurStars} / {SPUR_STAGES.length * 3}</dd></div>}
        </dl>

        <h3>Daily field</h3>
        <div className="daily-strip" role="img" aria-label={`Daily fields won in the last two weeks: ${days.filter((d) => records.daily[d]).length}. Streak: ${streak} days.`}>
          {days.map((d) => {
            const score = records.daily[d];
            return (
              <span key={d} className={`${score ? "won" : ""} ${d === now ? "today" : ""}`} title={`${d}: ${score ? `${score} points` : "not won"}`}>
                <i style={{ height: score ? `${0.5 + Math.min(1, score / 2000) * 3.8}rem` : undefined }} />
                <small>{new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "narrow" })}</small>
              </span>
            );
          })}
        </div>
        <p className="fine">
          Streak: {streak} {streak === 1 ? "day" : "days"} · Best score: {dailyBest || "none yet"} · Won {Object.keys(records.daily).length} in all.
        </p>

        <h3>Achievements</h3>
        <ul className="medals">
          {ACHIEVEMENTS.map((a) => {
            const when = records.unlocked[a.id];
            return (
              <li key={a.id} className={when ? "on" : ""}>
                <span className="medal" aria-hidden="true">{when ? "★" : "☆"}</span>
                <span>
                  <strong>{a.name}</strong>
                  <small>{a.how}{when ? ` Earned ${when}.` : ""}</small>
                </span>
              </li>
            );
          })}
        </ul>

        <h3>Your birds</h3>
        <div className="scroll-x">
          <table className="bird-records">
            <thead>
              <tr>
                <th scope="col">Bird</th>
                <th scope="col">Played</th>
                <th scope="col">Win rate</th>
                <th scope="col">Damage a battle</th>
                <th scope="col">Knocked out</th>
                <th scope="col">Best hit</th>
                <th scope="col">Favourite shot</th>
              </tr>
            </thead>
            <tbody>
              {birds.map((b) => {
                const r = records.birds[b.id];
                return (
                  <tr key={b.id} className={r ? "" : "none"}>
                    <th scope="row">
                      <Portrait def={chickenById(b.id)} size={30} />
                      {b.name}
                    </th>
                    <td>{r?.played ?? 0}</td>
                    <td>{r?.played ? `${Math.round((r.won / r.played) * 100)}%` : "–"}</td>
                    <td>{r?.played ? Math.round(r.dealt / r.played) : "–"}</td>
                    <td>{r?.outs ?? 0}</td>
                    <td>{r?.best ?? 0}</td>
                    <td>{!r || !(r.eggs || r.sigs) ? "–" : (r.sigs ?? 0) * 2 >= (r.eggs ?? 0) ? WEAPONS[chickenById(b.id).signature].name : "Plain egg"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="fine">Only battles you played count, not the CPU’s. Kept on this device.</p>

        {(records.history?.length ?? 0) > 0 && (
          <>
            <h3>Recent battles</h3>
            <p className="fine">
              Won {records.history!.filter((h) => h.won).length} of the last {records.history!.length}. All time: {records.wins} of {records.battles}
              {records.battles ? ` (${Math.round((records.wins / records.battles) * 100)}%)` : ""}.
            </p>
            <ul className="history">
              {records.history!.map((h, i) => (
                <li key={i} className={h.won ? "won" : "lost"}>
                  <b>{h.won ? "Won" : "Lost"}</b>
                  <span>
                    <strong>{KIND[h.mode] ?? h.mode}</strong>
                    <small>
                      {MAPS.find((m) => m.id === h.mapId)?.name ?? "A field of your own"} · {h.squad.map((id) => chickenById(id).name).join(", ")} · {h.dealt} damage ·{" "}
                      {new Date(h.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3>Feathers</h3>
        {records.feathers.length > 0 && <p className="fine">Tap the set each bird should wear. Your birds wear them in quick battles, free-for-alls, the campaign and survival.</p>}
        {records.feathers.length ? (
          <ul className="feather-list">
            {records.feathers.map((id) => {
              const wearing = prefs.feathers.includes(id);
              return (
                <li key={id}>
                  <button
                    className={`feather-swatch ${wearing ? "" : "on"}`}
                    aria-pressed={!wearing}
                    aria-label={`${chickenById(id).name}: usual feathers`}
                    onClick={() => onPrefs({ ...prefs, feathers: prefs.feathers.filter((x) => x !== id) })}
                  >
                    <Portrait def={chickenById(id)} size={40} />
                  </button>
                  <button
                    className={`feather-swatch ${wearing ? "on" : ""}`}
                    aria-pressed={wearing}
                    aria-label={`${chickenById(id).name}: other feathers`}
                    onClick={() => onPrefs({ ...prefs, feathers: [...prefs.feathers.filter((x) => x !== id), id] })}
                  >
                    <Portrait def={chickenById(`${id}*`)} size={40} />
                  </button>
                  <span>{chickenById(id).name}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="fine">Win a campaign stage and every bird in your squad earns a second set of feathers, to wear in any battle.</p>
        )}

        <h3>Hats</h3>
        <ul className="hat-list">
          {HATS.map((h) => {
            const got = !!records.unlocked[h.from];
            return (
              <li key={h.id} className={got ? "got" : ""}>
                <Portrait def={chickenById(`henrietta^${h.id}`)} size={44} />
                <span>
                  <strong>{h.name}</strong>
                  <small>{got ? "Pick it on any bird’s card in Quick battle." : `Earned by “${ACHIEVEMENTS.find((a) => a.id === h.from)?.name}”`}</small>
                </span>
              </li>
            );
          })}
        </ul>

        {records.fields.length > 0 && (
          <>
            <h3>Your fields</h3>
            <ul className="field-list">
              {records.fields.map((f) => (
                <li key={f.code}>
                  <FieldThumb code={f.code} width={140} />
                  <span>{f.name}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3>Move your progress</h3>
        <p className="fine">Everything is kept on this device. To carry it to another (a new phone, say), copy a progress code here and paste it there.</p>
        <button className="big ghost" onClick={exportCode}>Copy my progress code</button>
        <label className="code-entry">
          <span>Bring progress here</span>
          <textarea className="code-box" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste a progress code" spellCheck={false} />
        </label>
        <button className="big ghost" disabled={paste.trim().length < 10} onClick={importCode}>Use this progress</button>
        {moveNote && <p className="fine" role="status">{moveNote}</p>}
      </div>
    </div>
  );
}

