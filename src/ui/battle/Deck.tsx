import type { MutableRefObject, RefObject } from "react";
import { CORN_PRICE, DUSTER, ITEMS, ITEM_IDS, MOUND, type ItemId, type WeaponDef, type WeaponId } from "../../game";
import { hint } from "../controls";
import { ItemIcon } from "../ItemIcon";
import type { Prefs } from "../settings";
import { ShotIcon } from "../ShotIcon";
import type { Allow, Coaching, Glow } from "../tutorial";
import { ITEM_SHORT, type Held, type Hud } from "./hud";
import { Arrow, CornIcon, JumpIcon, Key, ThrowIcon } from "./parts";

// The controls along the bottom of a battle: walking and jumping, items and close range, the shots,
// and aiming, power and the throw. Everything it does goes through `held`, which the game loop reads.

type HoldKey = "left" | "right" | "up" | "down" | "fire";

interface DeckProps {
  hud: Hud | null;
  prefs?: Prefs;
  /** A gamepad is in use: its buttons are shown instead of keys. */
  padOn: boolean;
  coach: Coaching | null;
  held: MutableRefObject<Held>;
  deckRef: RefObject<HTMLDivElement>;
  gaugeRef: RefObject<HTMLDivElement>;
  walkRef: RefObject<HTMLDivElement>;
  twineFocus: MutableRefObject<boolean>;
  meleeFocus: MutableRefObject<"peck" | "kick" | null>;
  padItem: ItemId | null;
  shop: boolean;
  setShop(open: boolean): void;
  /** The tutorial is on: some buttons say a little more. */
  tutorial: boolean;
  /** What a shot button does: pick the shot, and show what it is on a long press or a hover. */
  shotButton(id: WeaponId, pick: () => void, allowed: boolean): React.HTMLAttributes<HTMLButtonElement> & { "aria-disabled": boolean };
  skipArmed: boolean;
  skip(): void;
  can(what: keyof Allow): boolean;
  canItem(item: ItemId): boolean;
  lit(what: Glow): string;
  hold(key: HoldKey): {
    onPointerDown(e: React.PointerEvent<HTMLButtonElement>): void;
    onPointerUp(): void;
    onPointerCancel(): void;
    onLostPointerCapture(): void;
    onContextMenu(e: { preventDefault(): void }): void;
  };
  mine: boolean;
  retreating: boolean;
  signature: WeaponDef;
  shown: WeaponDef | null;
}

export function Deck({ hud, prefs, padOn, coach, held, deckRef, gaugeRef, walkRef, twineFocus, meleeFocus, padItem, shop, setShop, tutorial, shotButton, skipArmed, skip, can, canItem, lit, hold, mine, retreating, signature, shown }: DeckProps) {
  return (
      <div className="deck" ref={deckRef} data-idle={mine ? undefined : ""}>
        <div className="cluster walk">
          {/* A caption over each group of keys says what the group is for; the bar is how far this bird can still walk. */}
          <div className="strip">
            <span className="group-name">Walk</span>
            <div className="meter" title="How far this bird can still walk this turn"><div ref={walkRef} /></div>
          </div>
          <div className="row">
            <Key label="Walk left" cls="seg-a" k={padOn ? "◀" : hint(prefs, "left", false)} disabled={!can("move")} lit={lit("left")} {...hold("left")}><Arrow dir="left" /></Key>
            <Key label="Walk right" cls="seg-b" k={padOn ? "▶" : hint(prefs, "right", false)} disabled={!can("move")} lit={lit("right")} {...hold("right")}><Arrow dir="right" /></Key>
            <Key label={hud?.roped ? "Let go of the twine" : "Jump"} k={hint(prefs, "jump", padOn)} disabled={!can("jump")} lit={lit("jump")} wide onPointerDown={() => (held.current.jump = true)}>
              <JumpIcon />
              <span>{hud?.roped ? "Let go" : "Jump"}</span>
            </Key>
          </div>
        </div>

        <div className="cluster shots">
          {hud?.golf ? null : shop && hud?.corn !== null && hud ? (
            <div className="row items shop" role="group" aria-label="Corn shop">
              <span className="corn-count" title="Your squad's corn"><CornIcon /> {hud.corn}</span>
              {([...ITEM_IDS, "ammo"] as const).map((what) => (
                <button
                  key={what}
                  className="item"
                  disabled={!mine || (hud.corn ?? 0) < CORN_PRICE[what]}
                  title={what === "ammo" ? "Two more signature shots" : `${ITEMS[what].name}: ${ITEMS[what].blurb}`}
                  onClick={() => (held.current.buy = what)}
                >
                  {what === "ammo" ? <ShotIcon kind={signature.kind} /> : <ItemIcon item={what} size={20} />}
                  <b>{CORN_PRICE[what]}</b>
                  <small>{what === "ammo" ? "+2 shots" : ITEM_SHORT[what]}</small>
                </button>
              ))}
              <button className="item" onClick={() => setShop(false)}>
                <span>Done</span>
              </button>
            </div>
          ) : (
          <div className="row items" role="group" aria-label="Items and close range">
            {hud?.corn !== null && hud?.corn !== undefined && (
              <button className={`item corn ${lit("corn")}`} title="Spend your squad's corn (earned by damage) on items and shots" disabled={!mine} onClick={() => setShop(true)}>
                <CornIcon />
                <b>{hud.corn}</b>
                <small>shop</small>
              </button>
            )}
            {ITEM_IDS.map((item) => (
              <button
                key={item}
                className={`item ${item === "twine" || item === "shovel" || item === "decoy" ? lit(item) : ""} ${item === "nest" && hud?.shield ? "on" : ""} ${padItem === item ? "padsel" : ""} ${(hud?.items[item] ?? 0) === 0 ? "none" : ""}`}
                aria-label={`${ITEMS[item].name}: ${hud?.items[item] ?? 0} left. ${ITEMS[item].blurb}`}
                title={`${ITEMS[item].name} (${hint(prefs, item, false)}): ${ITEMS[item].blurb}`}
                disabled={!canItem(item)}
                onClick={() => (held.current.use = item)}
                onPointerEnter={item === "twine" ? () => (twineFocus.current = true) : undefined}
                onPointerLeave={item === "twine" ? () => (twineFocus.current = false) : undefined}
                onFocus={item === "twine" ? () => (twineFocus.current = true) : undefined}
                onBlur={item === "twine" ? () => (twineFocus.current = false) : undefined}
              >
                <ItemIcon item={item} size={20} />
                <b>×{hud?.items[item] ?? 0}</b>
                <small>{ITEM_SHORT[item]}</small>
              </button>
            ))}
            {padOn && <span className="pad-hint" aria-hidden="true">LT pick · RB use</span>}
            <span className="sep" aria-hidden="true" />
            <button
              className={`item melee ${hud?.peck && mine ? "ready" : ""}`}
              title={`Peck (${hint(prefs, "peck", padOn)}): shove the bird right in front of you. It is your attack for the turn.`}
              aria-label="Peck: shove the bird right in front of you. It is your attack for the turn."
              disabled={!mine || !hud?.peck || (!!coach && !coach.lesson.allow.fire)}
              onPointerEnter={() => (meleeFocus.current = "peck")}
              onPointerLeave={() => (meleeFocus.current = null)}
              onFocus={() => (meleeFocus.current = "peck")}
              onBlur={() => (meleeFocus.current = null)}
              onClick={() => (held.current.melee = "peck")}
            >
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 7 L17 10 L3 13 Z" fill="currentColor" /><path d="M3 10 L17 10" stroke="rgba(0,0,0,0.35)" strokeWidth="1.2" /></svg>
              <span>Peck</span>
              <kbd>{hint(prefs, "peck", padOn)}</kbd>
              <small>shove</small>
            </button>
            <button
              className="item melee"
              title={`Kick (${hint(prefs, "kick", padOn)}): dig a hole in the ground just ahead. Costs some legs, not your turn.`}
              aria-label="Kick: dig a hole in the ground just ahead. Costs some legs, not your turn."
              disabled={!mine || !hud?.kick || (!!coach && !coach.lesson.allow.fire)}
              onPointerEnter={() => (meleeFocus.current = "kick")}
              onPointerLeave={() => (meleeFocus.current = null)}
              onFocus={() => (meleeFocus.current = "kick")}
              onBlur={() => (meleeFocus.current = null)}
              onClick={() => (held.current.melee = "kick")}
            >
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M7 2 L9 11 L4 17 M9 11 L12 18 M9 11 L16 15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              <span>Kick</span>
              <kbd>{hint(prefs, "kick", padOn)}</kbd>
              <small>dig</small>
            </button>
            <button
              className={`item melee ${lit("brace")}`}
              title={`Brace (${hint(prefs, "brace", false)}): dig in instead of throwing. Half damage and no shove until this bird's next turn. Ends the turn.`}
              aria-label="Brace: dig in instead of throwing. Half damage and no shove until this bird's next turn. Ends the turn."
              disabled={!mine || !hud?.brace || (!!coach && !coach.lesson.allow.extra)}
              onClick={() => (held.current.brace = true)}
            >
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 2 L17 5 V10 C17 14 14 17 10 18 C6 17 3 14 3 10 V5 Z" fill="currentColor" /><path d="M2 18 H18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              <span>Brace</span>
              <kbd>{hint(prefs, "brace", false)}</kbd>
              <small>dig in</small>
            </button>
            {hud?.lay !== null && hud?.lay !== undefined && (
              <button
                className={`item melee ${lit("lay")}`}
                title={`Lay (${hint(prefs, "lay", false)}): lay an egg instead of throwing. It hatches into a chick for your squad in a couple of rounds. Once a battle; ends the turn.`}
                aria-label="Lay an egg instead of throwing. It hatches into a chick for your squad in a couple of rounds. Ends the turn."
                disabled={!mine || !hud.lay || (!!coach && !coach.lesson.allow.extra)}
                onClick={() => (held.current.lay = true)}
              >
                <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><ellipse cx="10" cy="11" rx="6" ry="7.5" fill="currentColor" /></svg>
                <span>Lay</span>
                <kbd>{hint(prefs, "lay", false)}</kbd>
                <small>egg</small>
              </button>
            )}
          </div>
          )}
          {shown && (
            <div className="shot-info" role="tooltip">
              <strong>{shown.name}</strong>
              <span>{shown.blurb}</span>
              <span className="facts">
                {shown.fill ? "Builds a mound" : `Up to ${shown.damage + (shown.cluster ? 18 * shown.cluster : 0)} damage`}
                {" · "}
                {shown.wind === 0 ? "Ignores the wind" : shown.wind < 0.7 ? "The wind pushes it a little" : "The wind pushes it"}
                {" · "}
                {shown.id === "egg" ? "Never runs out" : `${hud?.ammo ?? 0} left`}
              </span>
            </div>
          )}
          {hud?.building && !hud.golf && (
            <div className="row">
              <button className="shot on" title={`${MOUND.name}: ${MOUND.blurb}`} aria-label={`${MOUND.name}: ${MOUND.blurb}`} disabled={!mine}>
                <ShotIcon kind="clod" />
                <span>Mound</span>
                <b className="endless" title="Never runs out while digging in" aria-label="never runs out">∞</b>
              </button>
            </div>
          )}
          {!hud?.golf && !hud?.building && <div className="row">
            <button className={`shot ${hud?.weapon === 0 ? "on" : ""}`} {...shotButton("egg", () => (held.current.weapon = 0), mine)}>
              <ShotIcon kind="egg" />
              <span>Egg</span>
              <b className="endless" title="Never runs out" aria-label="never runs out">∞</b>
            </button>
            <button className={`shot ${hud?.weapon === 1 ? "on" : ""} ${lit("signature")}`} {...shotButton(hud?.signature ?? "egg", () => (held.current.weapon = 1), can("weapon") && (hud?.ammo ?? 0) > 0)}>
              <ShotIcon kind={signature.kind} />
              <span>{hud?.fury !== null && (hud?.fury ?? 0) >= 100 ? `Super ${signature.name.toLowerCase()}` : signature.name}</span>
              <b>{hud?.ammo ?? 0}</b>
              {hud?.fury !== null && hud?.fury !== undefined && (
                <i className={`fury ${hud.fury >= 100 ? "full" : ""}`} title={hud.fury >= 100 ? "Fury full: this shot goes as a super one" : `Fury ${hud.fury}%: fills as damage is dealt and taken`}>
                  <i style={{ transform: `scaleX(${hud.fury / 100})` }} />
                </i>
              )}
            </button>
            {hud && (hud.duster > 0 || hud.weapon === 2) && (
              <button
                className={`shot duster ${hud.weapon === 2 ? "on" : ""} ${lit("duster")}`}
                title={`${DUSTER.name}: ${DUSTER.blurb}`}
                aria-label={`${DUSTER.name}: ${DUSTER.blurb} ${hud.duster} left.`}
                disabled={!mine}
                onClick={() => (held.current.weapon = 2)}
              >
                <ItemIcon item="duster" size={22} />
                <span>Duster</span>
                <b>{hud.duster}</b>
              </button>
            )}
          </div>}
          {hud?.golf && (
            <div className="row golf-row">
              <span>Hold <b>Throw</b> to hit the golf egg. It bounces and rolls; your bird walks to wherever it stops. Fewest throws wins.</span>
            </div>
          )}
          {hud?.bounce && (
            <div className="fuse" role="group" aria-label="Fuse, in seconds">
              <span>Fuse <kbd>T</kbd></span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} className={`chip ${hud.fuse === n ? "on" : ""}`} disabled={!mine} aria-pressed={hud.fuse === n} onClick={() => (held.current.fuse = n)}>
                  {n}s
                </button>
              ))}
            </div>
          )}
          <div className="gauge-row">
          <div className="gauge" role="img" aria-label="Power">
            <div className="fill" ref={gaugeRef} />
            <span className="gauge-label" aria-hidden="true">{hud?.charging ? "Let go to throw" : "Power"}</span>
            {hud && hud.lastPower >= 0 && <i className="mark" style={{ left: `${hud.lastPower * 100}%` }} title="Your last shot" />}
          </div>
            <button
              className={`spin-btn ${hud?.spin ? "on" : ""} ${lit("spin")}`}
              disabled={!mine || hud?.weapon === 2}
              title={`Spin (${hint(prefs, "spin", false)}): backspin floats a shot and stops it dead; topspin dips it and runs it on.`}
              aria-label={`Spin: ${hud?.spin === 1 ? "topspin" : hud?.spin === -1 ? "backspin" : "none"}. Tap to change.`}
              onClick={() => (held.current.spin = (((((hud?.spin ?? 0) + 2) % 3) - 1) as -1 | 0 | 1))}
            >
              <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                <circle cx="10" cy="10" r="4" fill="currentColor" />
                {hud?.spin !== 0 && <path d={hud?.spin === 1 ? "M3 8 A7.5 7.5 0 0 1 16 5 M16 5 l-3.5 -0.5 M16 5 l-0.3 3.4" : "M17 8 A7.5 7.5 0 0 0 4 5 M4 5 l3.5 -0.5 M4 5 l0.3 3.4"} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}
              </svg>
              <span>{hud?.spin === 1 ? "Top" : hud?.spin === -1 ? "Back" : "Spin"}</span>
            </button>
          </div>
        </div>

        <div className="cluster fire">
          <div className="strip">
            <span className="group-name aim">{hud?.roped ? <>Climb <b>▲▼</b></> : <>Aim <b>{hud?.aimDeg ?? 0}°</b></>}</span>
            {!tutorial && retreating && (
              <button className="link skip" onClick={() => (held.current.pass = true)}>
                Done, end the turn
              </button>
            )}
            {!tutorial && !retreating && (
              <button className={`link skip ${skipArmed ? "armed" : ""}`} disabled={!mine} onClick={skip}>
                {skipArmed ? "Tap again to skip" : "Skip turn"}
              </button>
            )}
          </div>
          <div className="row">
            <Key label="Aim higher" cls="seg-a aim" k={padOn ? "▲" : hint(prefs, "up", false)} disabled={!can("aim")} lit={lit("up")} {...hold("up")}><Arrow dir="up" /></Key>
            <Key label="Aim lower" cls="seg-b aim" k={padOn ? "▼" : hint(prefs, "down", false)} disabled={!can("aim")} lit={lit("down")} {...hold("down")}><Arrow dir="down" /></Key>
            <Key label="Hold to build power, let go to throw" k={hint(prefs, "fire", padOn)} disabled={!can("fire")} lit={lit("fire")} wide fire {...hold("fire")}>
              <ThrowIcon />
              <span>Throw</span>
              <small>{hud?.charging ? "let go" : "hold"}</small>
            </Key>
          </div>
        </div>
      </div>
  );
}
