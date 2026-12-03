import { useEffect, useRef, useState } from "react";
import { DEFAULT_RULES, ENGINE_VERSION, MAPS, ROSTER, WEAPONS, decodeField, type ChickenDef, type Rules, type Setup } from "../game";
import { NetHub, NetLink, type NetMessage, type Wire } from "../net";
import { TEAM_COLORS, TEAM_NAMES } from "../render/teams";
import { Battle } from "./Battle";
import { FieldThumb } from "./FieldThumb";
import { MapThumb } from "./MapThumb";
import { Portrait } from "./Portrait";
import { RulePicker } from "./RulePicker";
import { newSeed } from "./records";
import { dress } from "./setup/squads";
import type { Route } from "./shell";
import { Qr } from "./Qr";
import { ShotIcon } from "./ShotIcon";

// Online: two to four devices, no server. The host sends each friend an invite code by any
// messenger and pastes back the reply code they send; then everyone picks a squad (or they take
// turns picking, in a draft), the host picks the field and the rules, and the battle starts on
// every device at once. With three or four, the host's device passes everything on.

export interface OnlineStart {
  link: Wire;
  /** On the host with guests: each guest's own link, to keep for the next battle. */
  links?: NetLink[];
  setup: Setup;
  /** Which squad this device plays: 0 for the host, then the guests in the order they joined. */
  me: number;
  names: string[];
}

export interface Kept {
  link: Wire;
  links?: NetLink[];
  me: number;
  names: string[];
}

interface Props {
  name: string;
  onName(name: string): void;
  extra: ChickenDef[];
  /** Fields drawn in the editor, for the host to pick. */
  fields: { name: string; code: string }[];
  /** A connection already open, from a battle just finished: straight back to the lobby. */
  link: Kept | null;
  /** An invite code from a link that was opened, to join straight away. */
  invited?: string;
  onStart(s: OnlineStart): void;
  onBack(): void;
}

type Stage = "choose" | "hosting" | "joining" | "lobby";
const SIZE = 3;

/** Draft order for this many players: round and back, round and back. */
function draftOrder(count: number): number[] {
  const out: number[] = [];
  for (let r = 0; r < SIZE; r++) for (let i = 0; i < count; i++) out.push(r % 2 === 0 ? i : count - 1 - i);
  return out;
}

function rulesInWords(r: Rules): string {
  const out: string[] = [];
  out.push(`${r.turnSeconds} s a turn`);
  if (r.health !== 1) out.push(r.health < 1 ? "low health" : "high health");
  if (r.windScale !== 1) out.push(r.windScale === 0 ? "no wind" : "wild wind");
  if (r.crateEvery === 0) out.push("no crates");
  if (r.turnOrder === "weight") out.push("turns by weight");
  if (r.weather && r.weather !== "clear") out.push(r.weather);
  if (r.events) out.push("farm events");
  if (r.fury === false) out.push("no fury");
  if (r.swim) out.push("swimming");
  if (r.tides) out.push("tides");
  if (r.nestEggs) out.push("nest eggs");
  if (r.corn) out.push("corn to spend");
  if (r.lowGravity) out.push("low gravity");
  if (r.giantBlasts) out.push("giant blasts");
  if (r.oneHit) out.push("one-hit knockouts");
  if (r.endless) out.push("endless shots");
  return out.join(", ");
}

export function Online({ name, onName, extra, fields, link: kept, invited, onStart, onBack }: Props) {
  const [stage, setStage] = useState<Stage>(kept ? "lobby" : "choose");
  const [me, setMe] = useState(kept?.me ?? 0);
  const [invite, setInvite] = useState("");
  const [reply, setReply] = useState("");
  const [paste, setPaste] = useState(invited ?? "");
  /** When "Connect" was pressed, or the reply code made: for a running wait, and a hint if it drags on. */
  const [waitingSince, setWaitingSince] = useState(0);
  const [now, setNow] = useState(0);
  const [qr, setQr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  // The lobby.
  const [count, setCount] = useState(kept ? kept.names.length : 1);
  const [names, setNames] = useState<string[]>(kept?.names ?? []);
  const [squad, setSquad] = useState<string[]>([]);
  /** Host: each seat's squad, as sent. */
  const [squads, setSquads] = useState<Record<number, string[]>>({});
  const [mapId, setMapId] = useState("random");
  const [rules, setRules] = useState<Rules>({ ...DEFAULT_RULES });
  const [draft, setDraft] = useState(false);
  const [teams, setTeams] = useState(false);
  const [picks, setPicks] = useState<{ seat: number; id: string }[]>([]);
  /** What the host has said about the battle, for a guest to see. */
  const [hostSays, setHostSays] = useState<{ field: string; rules: string } | null>(null);
  /** Host: inviting one more while others wait in the lobby. */
  const [inviting, setInviting] = useState(false);

  const wireRef = useRef<Wire | null>(kept?.link ?? null);
  const linksRef = useRef<NetLink[]>(kept?.links ?? []);
  const pendingRef = useRef<NetLink | null>(null);
  const startedRef = useRef(false);
  const squadRef = useRef(squad);
  squadRef.current = squad;
  const startRef = useRef(onStart);
  startRef.current = onStart;
  const host = me === 0;
  const myName = name || (host ? "Host" : "Guest");

  /** The connection as the battle will use it: one link for a guest, or all of them for the host. */
  const rewire = () => {
    const links = linksRef.current;
    if (wireRef.current instanceof NetHub) wireRef.current.detach();
    const wire = links.length === 1 ? links[0] : new NetHub(links);
    wireRef.current = wire;
    return wire;
  };

  // Messages, while in the lobby.
  useEffect(() => {
    const wire = wireRef.current;
    if (!wire || stage !== "lobby") return;
    wire.onClose = (who) => setError(`${who !== undefined ? names[who] ?? TEAM_NAMES[who] : host ? "A guest" : "The host"} has gone. ${host ? "Start again to play." : ""}`);
    const off = wire.subscribe((m: NetMessage, from?: number) => {
      // With one guest, its messages come straight from its link; it is seat 1.
      const seat = from ?? (host ? 1 : 0);
      if (m.k === "hi") {
        if (host) {
          setNames((n) => {
            const next = [...n];
            next[0] = myName;
            next[seat] = m.name;
            return next;
          });
          if (m.ask) wire.send({ k: "hi", name: myName, ask: false });
          // Their seat again, in case the first word of it arrived before they were listening.
          const seatMsg: NetMessage = { k: "seat", me: seat, count: linksRef.current.length + 1 };
          if (wire instanceof NetHub) wire.sendTo(seat, seatMsg);
          else wire.send(seatMsg);
        } else {
          setNames((n) => {
            const next = [...n];
            next[0] = m.name;
            return next;
          });
          if (squadRef.current.length === SIZE) wire.send({ k: "squad", ids: squadRef.current, name: myName, seat: me });
        }
      } else if (m.k === "seat" && !host) {
        setMe(m.me);
        setCount(m.count);
      } else if (m.k === "lobby" && !host) {
        setHostSays({ field: m.field, rules: m.rules });
        setCount(m.count);
        setNames(m.names);
        setTeams(m.teams);
        setDraft((was) => {
          if (was !== m.draft) setPicks([]);
          return m.draft;
        });
      } else if (m.k === "squad" && host) {
        setSquads((s) => ({ ...s, [m.seat ?? seat]: m.ids }));
        setNames((n) => {
          const next = [...n];
          next[m.seat ?? seat] = m.name;
          return next;
        });
      } else if (m.k === "pick") {
        setPicks((p) => (p.some((x) => x.id === m.id) ? p : [...p, { seat: m.seat, id: m.id }]));
      } else if (m.k === "bye") setError("Someone has gone.");
      else if (m.k === "start" && !host) {
        if (m.v !== ENGINE_VERSION) {
          setError("You are playing different versions of the game. Everyone reload the page and try again.");
          return;
        }
        startedRef.current = true;
        startRef.current({ link: wire, setup: m.setup, me, names: m.names });
      }
    });
    wire.send({ k: "hi", name: myName, ask: true });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, me, name, count]);

  // Host: tell everyone what the battle will be, whenever it changes.
  const fieldLabel = mapId === "random" ? "Surprise me" : fields.find((f) => f.code === mapId)?.name ?? MAPS.find((m) => m.id === mapId)?.name ?? "";
  useEffect(() => {
    if (!host || stage !== "lobby" || !wireRef.current) return;
    wireRef.current.send({ k: "lobby", field: fieldLabel, rules: rulesInWords(rules), draft, teams: teams && count === 4, count, names });
  }, [host, stage, fieldLabel, rules, draft, teams, count, names]);

  // Leaving this screen without starting a battle closes every link.
  // (Checked a moment later, so a development double-mount doesn't count as leaving.)
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      window.setTimeout(() => {
        if (!mountedRef.current && !startedRef.current) {
          wireRef.current?.close();
          pendingRef.current?.close();
        }
      }, 0);
    };
  }, []);

  // A clock for the wait while connecting.
  useEffect(() => {
    if (!waitingSince) return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [waitingSince]);
  const waited = waitingSince ? Math.max(0, Math.floor((now - waitingSince) / 1000)) : 0;

  // Opened from an invite link: join at once.
  const autoJoined = useRef(false);
  useEffect(() => {
    if (!invited || autoJoined.current || stage !== "choose") return;
    autoJoined.current = true;
    void join(invited).then((ok) => ok && setStage("joining"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invited]);

  const failed = () => {
    setWaitingSince(0);
    setError("Couldn’t connect. Check both devices are online, then start again with a fresh invite code. If you are on different networks, try the same Wi-Fi, or a phone’s hotspot.");
  };

  /** Host: makes an invite for the next guest. */
  const makeInvite = async () => {
    setError("");
    setBusy(true);
    setPaste("");
    setQr(false);
    setWaitingSince(0);
    const link = new NetLink();
    pendingRef.current = link;
    link.onOpen = () => {
      // A new guest is in: give them the next seat.
      pendingRef.current = null;
      linksRef.current = [...linksRef.current, link];
      const seat = linksRef.current.length;
      const total = seat + 1;
      rewire();
      setCount(total);
      setWaitingSince(0);
      setInviting(false);
      setPicks([]);
      for (const [i, l] of linksRef.current.entries()) l.send({ k: "seat", me: i + 1, count: total });
      setMe(0);
      setStage("lobby");
    };
    link.onClose = failed;
    try {
      setInvite(await link.host());
      if (stage !== "lobby") setStage("hosting");
      else setInviting(true);
    } catch {
      setError("This browser could not make an invite code.");
    }
    setBusy(false);
  };

  const join = async (code = paste) => {
    setError("");
    setBusy(true);
    const link = new NetLink();
    linksRef.current = [link];
    wireRef.current = link;
    link.onOpen = () => {
      setWaitingSince(0);
      setMe(1);
      setCount(2);
      setStage("lobby");
    };
    link.onClose = failed;
    try {
      setReply(await link.join(code));
      setWaitingSince(Date.now());
      setNow(Date.now());
      setBusy(false);
      return true;
    } catch {
      setError("That doesn’t look like an invite code. Copy the whole of it and try again.");
      setBusy(false);
      return false;
    }
  };

  const accept = async () => {
    setError("");
    try {
      await pendingRef.current!.accept(paste);
      setWaitingSince(Date.now());
      setNow(Date.now());
    } catch {
      setError("That doesn’t look like a reply code. Copy the whole of it and try again.");
    }
  };

  /** The invite as a link that opens the game and joins, where the game has a real address of its own. */
  const linkable = location.protocol.startsWith("http") && window.top === window;
  const inviteLink = linkable ? `${location.origin}${location.pathname}#join=${invite}` : "";
  const canShare = typeof navigator.share === "function";
  const share = (text: string) => {
    navigator.share?.({ title: "Cluck & Cover", text }).catch(() => {});
  };
  const copy = (text: string, which: string) => {
    navigator.clipboard?.writeText(text).then(
      () => setCopied(which),
      () => setCopied(""),
    );
  };

  // The draft: whose pick it is, and what is left.
  const order = draftOrder(count);
  const turnSeat = picks.length < order.length ? order[picks.length] : -1;
  const mineDrafted = picks.filter((p) => p.seat === me).map((p) => p.id);
  const draftDone = draft && picks.length >= order.length;

  const toggle = (id: string) => {
    if (draft) {
      if (turnSeat !== me || picks.some((p) => p.id === id)) return;
      const pick = { seat: me, id };
      setPicks((p) => [...p, pick]);
      wireRef.current?.send({ k: "pick", ...pick });
      return;
    }
    const next = squad.includes(id) ? squad.filter((x) => x !== id) : squad.length < SIZE ? [...squad, id] : squad;
    setSquad(next);
    if (!host && next.length === SIZE) wireRef.current?.send({ k: "squad", ids: next, name: myName, seat: me });
  };

  const ready = (seat: number) => (draft ? draftDone : seat === 0 ? squad.length === SIZE : (squads[seat]?.length ?? 0) === SIZE);
  const allReady = count > 1 && Array.from({ length: count }, (_, s) => s).every(ready);

  const begin = () => {
    const wire = wireRef.current!;
    const teamsOf = Array.from({ length: count }, (_, s) => (draft ? picks.filter((p) => p.seat === s).map((p) => p.id) : s === 0 ? squad : squads[s]));
    const custom = fields.find((f) => f.code === mapId);
    const map = mapId === "random" ? MAPS[Math.floor(Math.random() * MAPS.length)].id : custom ? "barnyard" : mapId;
    const setup: Setup = {
      mapId: map, seed: newSeed(), teams: dress(teamsOf, []), field: custom?.code,
      rules: { ...rules, ...(teams && count === 4 ? { sides: [0, 1, 0, 1] } : {}) },
    };
    const allNames = Array.from({ length: count }, (_, s) => names[s] || (s === 0 ? myName : TEAM_NAMES[s]));
    wire.send({ k: "start", setup, names: allNames, v: ENGINE_VERSION });
    startedRef.current = true;
    onStart({ link: wire, links: linksRef.current, setup, me: 0, names: allNames });
  };

  const header = (title: string) => (
    <header className="setup-head">
      <button
        className="link"
        onClick={() => {
          wireRef.current?.close();
          pendingRef.current?.close();
          wireRef.current = null;
          onBack();
        }}
      >
        Back
      </button>
      <h2>{title}</h2>
    </header>
  );

  /** The host's half of a connection: send the invite, paste back the reply. */
  const invitePanel = (
    <>
      <h3>1. Send your friend the invite</h3>
      <p className="fine">{inviteLink ? "The link opens the game and joins in one tap. The code works too: they paste it under Join." : "They paste the code under Online, Join."}</p>
      <div className="seg">
        {canShare && <button className="chip on" onClick={() => share(inviteLink ? `Come and play Cluck & Cover with me: ${inviteLink}` : invite)}>Send…</button>}
        {inviteLink && <button className="chip" onClick={() => copy(inviteLink, "link")}>{copied === "link" ? "Link copied" : "Copy the link"}</button>}
        <button className="chip" onClick={() => copy(invite, "invite")}>{copied === "invite" ? "Code copied" : "Copy the code"}</button>
        {inviteLink && <button className="chip" aria-pressed={qr} onClick={() => setQr(!qr)}>{qr ? "Hide the QR code" : "Show a QR code"}</button>}
      </div>
      {qr && inviteLink && (
        <div className="qr-box">
          <Qr text={inviteLink} />
          <p className="fine">In the same room: they point their phone’s camera at this.</p>
        </div>
      )}
      <details className="code-details">
        <summary>The invite code</summary>
        <textarea className="code-box" readOnly value={invite} data-code="invite" onFocus={(e) => e.currentTarget.select()} />
      </details>
      <h3>2. Paste the reply code they send back</h3>
      <textarea className="code-box" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste the reply code here" spellCheck={false} />
      <button className="big" disabled={paste.trim().length < 20 || !!waitingSince} onClick={accept}>{waitingSince ? "Connecting…" : "Connect"}</button>
      {waitingSince > 0 && !error && (
        <p className="connecting" role="status">
          <span className="spinner" aria-hidden="true" /> Connecting{waited ? `, ${waited} s` : ""}…
          {waited >= 12 && " This is taking a while. If it doesn’t connect soon, your networks may be blocking it: try the same Wi-Fi, or a phone’s hotspot."}
        </p>
      )}
    </>
  );

  if (stage === "choose") {
    return (
      <div className="setup">
        {header("Play online")}
        <div className="setup-body online">
          <p>Play friends on other devices: two, three or four of you. There is no server: you swap codes by any messenger, and the devices then talk to each other directly.</p>
          <label className="code-entry">
            <span>Your name</span>
            <input value={name} maxLength={16} onChange={(e) => onName(e.target.value)} placeholder="So they know it’s you" />
          </label>
          <div className="online-choice">
            <section>
              <h3>Host</h3>
              <p className="fine">Make an invite and send it to a friend. You can invite up to three.</p>
              <button className="big" disabled={busy} onClick={makeInvite}>{busy ? "Making a code…" : "Make an invite code"}</button>
            </section>
            <section>
              <h3>Join</h3>
              <p className="fine">Paste the invite code your friend sent.</p>
              <textarea className="code-box" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste the invite code here" spellCheck={false} />
              <button className="big" disabled={busy || paste.trim().length < 20} onClick={async () => { if (await join(paste)) setStage("joining"); }}>Join</button>
            </section>
          </div>
          {error && <p className="error">{error}</p>}
          <p className="fine">On the same Wi-Fi it connects almost always. Across the internet it usually does; a few strict networks (some offices and schools) block it.</p>
        </div>
      </div>
    );
  }

  if (stage === "hosting") {
    return (
      <div className="setup">
        {header("Host a battle")}
        <div className="setup-body online">
          {invitePanel}
          {error && <p className="error">{error}</p>}
          <p className="fine">Keep this page open until you are connected.</p>
        </div>
      </div>
    );
  }

  if (stage === "joining") {
    return (
      <div className="setup">
        {header("Join a battle")}
        <div className="setup-body online">
          {reply ? (
            <>
              <h3>Send this reply code back to your friend</h3>
              <textarea className="code-box" readOnly value={reply} data-code="reply" onFocus={(e) => e.currentTarget.select()} />
              <div className="seg">
                {canShare && <button className="chip on" onClick={() => share(reply)}>Send…</button>}
                <button className="chip" onClick={() => copy(reply, "reply")}>{copied === "reply" ? "Copied" : "Copy the reply code"}</button>
              </div>
              {!error && (
                <p className="connecting" role="status">
                  <span className="spinner" aria-hidden="true" /> Waiting for them to paste it{waited ? `, ${waited} s` : ""}…
                  {waited >= 90 && " Still nothing? The invite may have gone stale: ask for a fresh one."}
                </p>
              )}
              <p className="fine">Keep this page open.</p>
            </>
          ) : (
            <p>Making a reply code…</p>
          )}
          {error && <p className="error">{error}</p>}
        </div>
      </div>
    );
  }

  // The lobby.
  const roster = [...ROSTER, ...extra];
  const taken = new Map(picks.map((p) => [p.id, p.seat]));
  const others = Array.from({ length: count }, (_, s) => s).filter((s) => s !== me);
  return (
    <div className="setup" style={{ "--team": TEAM_COLORS[me] } as React.CSSProperties}>
      {header(host ? "Your battle" : "Connected")}
      <div className="setup-body online">
        <ul className="seats" aria-label="Who is here">
          {Array.from({ length: count }, (_, s) => (
            <li key={s} style={{ "--team": TEAM_COLORS[s] } as React.CSSProperties} data-ready={ready(s) ? "" : undefined}>
              {teams && count === 4 && <b className="side-tag">{s % 2 === 0 ? "A" : "B"}</b>}
              <strong>{s === me ? `${myName} (you)` : names[s] || TEAM_NAMES[s]}</strong>
              <small>{s === 0 ? "Host" : `Guest ${s}`} · {ready(s) ? "ready" : draft ? "drafting" : "picking"}</small>
            </li>
          ))}
        </ul>
        {host && count < 4 && !inviting && (
          <button className="chip" disabled={busy} onClick={makeInvite}>{busy ? "Making a code…" : count === 1 ? "Invite a friend" : "Invite another player"}</button>
        )}
        {host && inviting && <section className="invite-more">{invitePanel}<button className="link" onClick={() => { pendingRef.current?.close(); pendingRef.current = null; setInviting(false); }}>Not now</button></section>}
        {!host && hostSays && (
          <p className="connected">
            {hostSays.field} · {hostSays.rules}
            {draft ? " · draft" : ""}
            {teams ? " · two against two" : ""}
          </p>
        )}

        {draft ? (
          <p className="fine" role="status">
            {draftDone ? "The draft is done." : turnSeat === me ? `Your pick (${mineDrafted.length + 1} of ${SIZE}).` : `${names[turnSeat] || TEAM_NAMES[turnSeat]} is picking…`} Turns go round and back, and nobody gets the same bird.
          </p>
        ) : (
          <p className="fine">Pick three birds{host ? ", then the field and the rules" : ""}.</p>
        )}
        <div className="roster">
          {roster.map((c) => {
            const by = taken.get(c.id);
            const place = draft ? mineDrafted.indexOf(c.id) : squad.indexOf(c.id);
            const blocked = draft && (by !== undefined || turnSeat !== me);
            return (
              <button
                key={c.id}
                className={`bird ${place >= 0 ? "on" : ""} ${by !== undefined && by !== me ? "taken" : ""}`}
                aria-pressed={place >= 0}
                disabled={blocked && place < 0}
                onClick={() => toggle(c.id)}
                style={by !== undefined ? ({ "--team": TEAM_COLORS[by] } as React.CSSProperties) : undefined}
              >
                {place >= 0 && <b className="order">{place + 1}</b>}
                {by !== undefined && by !== me && <b className="order">{(names[by] || TEAM_NAMES[by]).slice(0, 1)}</b>}
                <Portrait def={c} size={60} />
                <strong>{c.name}</strong>
                <small>
                  <ShotIcon kind={WEAPONS[c.signature].kind} size={16} />
                  {WEAPONS[c.signature].name}
                </small>
              </button>
            );
          })}
        </div>

        {host && (
          <>
            <h3>The field</h3>
            <div className="maps compact">
              {[{ id: "random", name: "Surprise me" }, ...MAPS].map((m) => (
                <button key={m.id} className={`map ${mapId === m.id ? "on" : ""}`} aria-pressed={mapId === m.id} onClick={() => setMapId(m.id)}>
                  {m.id === "random" ? <span className="lucky" aria-hidden="true">?</span> : <MapThumb mapId={m.id} width={120} />}
                  <strong>{m.name}</strong>
                </button>
              ))}
              {fields.map((f) => {
                let ok = true;
                try {
                  decodeField(f.code);
                } catch {
                  ok = false;
                }
                return ok ? (
                  <button key={f.code} className={`map ${mapId === f.code ? "on" : ""}`} aria-pressed={mapId === f.code} onClick={() => setMapId(f.code)}>
                    <FieldThumb code={f.code} width={120} />
                    <strong>{f.name}</strong>
                  </button>
                ) : null;
              })}
            </div>
            <h3>The rules</h3>
            <div className="options">
              <div className="chips" role="group" aria-label="Picking birds">
                <span className="chips-label">Birds</span>
                <button className={`chip ${!draft ? "on" : ""}`} aria-pressed={!draft} onClick={() => { setDraft(false); setPicks([]); }}>Everyone picks</button>
                <button className={`chip ${draft ? "on" : ""}`} aria-pressed={draft} onClick={() => { setDraft(true); setPicks([]); }}>Draft</button>
              </div>
              {count === 4 && (
                <div className="chips" role="group" aria-label="Sides">
                  <span className="chips-label">Sides</span>
                  <button className={`chip ${!teams ? "on" : ""}`} aria-pressed={!teams} onClick={() => setTeams(false)}>Everyone for themselves</button>
                  <button className={`chip ${teams ? "on" : ""}`} aria-pressed={teams} onClick={() => setTeams(true)}>Two against two</button>
                </div>
              )}
              <RulePicker rules={rules} onChange={(change) => setRules({ ...rules, ...change })} online />
            </div>
          </>
        )}
        {!host && others.length > 0 && <p className="fine">You will see everyone’s birds when the host starts.</p>}
        {error && <p className="error">{error}</p>}
      </div>
      <footer className="setup-foot">
        {host ? (
          <button className="big" disabled={!allReady || !!error} onClick={begin}>
            {count === 1 ? "Invite someone first" : allReady ? "Start the battle" : "Waiting for everyone to pick"}
          </button>
        ) : (
          <p className="fine">{draft ? (draftDone ? "Waiting for the host to start." : "Drafting…") : squad.length < SIZE ? `Pick ${SIZE - squad.length} more.` : "Ready. Waiting for the host to start."}</p>
        )}
      </footer>
    </div>
  );
}

export function OnlineBattle({ shell, screen }: Route<"online-battle">) {
  const { link, links, setup, me, names } = screen.start;
  const lobby = () => shell.go({ at: "online", kept: { link, links, me, names } });
  return (
    <Battle
      {...shell.battle}
      setup={setup}
      players={setup.teams.map((_, t) => (t === me ? "human" : "remote"))}
      names={names}
      net={{ link, me }}
      skill="medium"
      mode="online"
      onReport={(rep) => shell.report({ ...rep, people: [me] })}
      resultPrimary={() => (link.open ? { label: "Back to the lobby", onClick: lobby } : undefined)}
      onRematch={lobby}
      onExit={() => {
        link.close();
        shell.home();
      }}
    />
  );
}
