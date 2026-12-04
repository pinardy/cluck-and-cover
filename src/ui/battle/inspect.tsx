import { ITEM_IDS, ITEMS, PERKS, WEAPONS, signatureOf, type Chicken, type ItemId, type Match, type PerkId, type Setup, type WeaponDef } from "../../game";
import { TEAM_COLORS } from "../../render/teams";
import { ItemIcon } from "../ItemIcon";
import { ShotIcon } from "../ShotIcon";

// A bird looked at closely, mid-battle: hold a finger on it (or tap it when it is not your turn to aim).

export interface Inspect {
  id: number;
  name: string;
  team: number;
  squad: string;
  hp: number;
  max: number;
  shot: { name: string; kind: WeaponDef["kind"]; left: number };
  fury: number | null;
  items: { id: ItemId; name: string; count: number }[];
  perks: string[];
  status: string[];
  out: boolean;
}

/** Everything worth knowing about a bird right now, in words. */
export function describeBird(m: Match, setup: Setup, b: Chicken, squad: string): Inspect {
  const sig = WEAPONS[signatureOf(b)];
  const inTeam = m.birds.filter((o) => o.team === b.team).indexOf(b);
  const perks = (setup.perks?.[b.team]?.[inTeam] ?? []).map((p) => PERKS[p as PerkId]?.name).filter(Boolean) as string[];
  const status = [
    b.id === m.active && m.phase !== "over" && "Up now",
    b.shield && "Sitting in a nest",
    b.braced && "Dug in",
    b.dizzy > 0 && (b.frozen ? "Frozen solid" : "Seeing stars"),
    b.sticky > 0 && "Stuck in honey",
    b.swim >= 0 && (b.def.swims ? "Swimming" : "Treading water"),
    b.soaked > 0 && "Soaked",
    b.raging && "Raging",
    b.rope && "Hanging on twine",
    m.hawk?.carry && m.hawk.target === b.id && "Carried off by a hawk",
    b.def.fireproof && "Fireproof",
    b.def.clearHead && "Clear-headed",
    m.rules.fury !== false && b.fury >= 100 && "Fury full: next signature shot is a super one",
  ].filter(Boolean) as string[];
  return {
    id: b.id,
    name: b.def.name,
    team: b.team,
    squad,
    hp: Math.max(0, b.hp),
    max: b.maxHp,
    shot: { name: sig.name, kind: sig.kind, left: b.ammo },
    fury: m.rules.fury === false ? null : Math.round(b.fury),
    items: ITEM_IDS.filter((id) => b.items[id] > 0).map((id) => ({ id, name: ITEMS[id].name, count: b.items[id] })),
    perks,
    status,
    out: !b.alive,
  };
}

export function InspectCard({ bird, onClose }: { bird: Inspect; onClose(): void }) {
  return (
    <aside className="inspect" role="dialog" aria-label={`${bird.name}, close up`} style={{ "--team": TEAM_COLORS[bird.team] } as React.CSSProperties}>
      <header>
        <span>
          <strong>{bird.name}</strong>
          <small>{bird.squad}</small>
        </span>
        <button className="link" onClick={onClose}>Close</button>
      </header>
      {bird.out ? (
        <p className="fine">Out of the battle.</p>
      ) : (
        <>
          <div className="bar" role="img" aria-label={`${bird.hp} of ${bird.max} health`}>
            <div style={{ transform: `scaleX(${bird.hp / bird.max})` }} />
          </div>
          <p className="inspect-hp">{bird.hp} of {bird.max} health</p>
          <ul className="inspect-list">
            <li>
              <ShotIcon kind={bird.shot.kind} size={18} />
              {bird.shot.name}: {bird.shot.left} left
            </li>
            {bird.fury !== null && <li><span className="fury-dot" aria-hidden="true" />Fury {bird.fury}%</li>}
            {bird.items.map((it) => (
              <li key={it.id}>
                <ItemIcon item={it.id} size={18} />
                {it.name} ×{it.count}
              </li>
            ))}
          </ul>
          {bird.perks.length > 0 && <p className="fine">Perks: {bird.perks.join(", ")}</p>}
          {bird.status.length > 0 && <p className="fine inspect-status">{bird.status.join(" · ")}</p>}
        </>
      )}
    </aside>
  );
}
