import { PERKS, ROSTER, type ChickenDef, type PerkId, ALT_SIGNATURE, WEAPONS } from "../game";
import { Portrait } from "./Portrait";
import { LEVELS, LEVEL_CHOICES, SPARKLE_LEVEL, levelOf, type Records, ALT_LEVEL } from "./records";

// Your flock: every bird's level and perks. Birds earn experience in battle; at each level the
// bird picks one of two perks, which it then has in quick battles, free-for-alls, team battles,
// king of the hill, boss raids and on the long road.

interface Props {
  records: Records;
  extra: ChickenDef[];
  onPick(bird: string, perk: string): void;
  onBack(): void;
}

export function Flock({ records, extra, onPick, onBack }: Props) {
  const roster = [...ROSTER, ...extra.filter((c) => records.flock[c.id])];
  const waiting = roster.filter((c) => {
    const f = records.flock[c.id];
    return f && levelOf(f.xp) > f.perks.length;
  }).length;
  return (
    <div className="setup">
      <header className="setup-head">
        <button className="link" onClick={onBack}>Back</button>
        <h2>Your flock</h2>
      </header>
      <div className="setup-body">
        <p className="fine">
          Birds earn experience in battle: for damage done, birds knocked out, staying up and winning. Each level lets the bird pick one of two perks, for good. Perks (and the second signature shot each bird earns at level 2) count in quick battles, free-for-all, team battles, king of the hill, boss raids, the long road and boss rush; never online, in two-player games, the daily field or the campaign.
        </p>
        {waiting > 0 && <p className="flock-waiting">{waiting === 1 ? "One bird has a perk to pick." : `${waiting} birds have perks to pick.`}</p>}
        <ul className="flock">
          {roster.map((c) => {
            const f = records.flock[c.id] ?? { xp: 0, perks: [] };
            const level = levelOf(f.xp);
            const next = LEVELS[level];
            const prev = level > 0 ? LEVELS[level - 1] : 0;
            const pending = level > f.perks.length ? LEVEL_CHOICES[f.perks.length] : null;
            return (
              <li key={c.id} className={pending ? "pending" : ""}>
                <Portrait def={c} size={56} />
                <div className="flock-body">
                  <strong>
                    {c.name} <span className="lvl">Level {level}</span>
                  </strong>
                  <div className="xp" role="img" aria-label={next ? `${f.xp - prev} of ${next - prev} experience to level ${level + 1}` : "Top level"}>
                    <i style={{ transform: `scaleX(${next ? (f.xp - prev) / (next - prev) : 1})` }} />
                  </div>
                  <small>{next ? `${f.xp} / ${next} experience${level >= SPARKLE_LEVEL ? " · its shots sparkle" : ""}` : `Top level · ${f.xp} experience · its shots sparkle`}</small>
                  {f.perks.length > 0 && (
                    <div className="perk-list">
                      {f.perks.map((p) => (
                        <span key={p} className="perk" title={PERKS[p as PerkId]?.blurb}>{PERKS[p as PerkId]?.name ?? p}</span>
                      ))}
                    </div>
                  )}
                  {ALT_SIGNATURE[c.id] && (
                    <small className="alt-note">
                      {level >= ALT_LEVEL
                        ? `Second signature shot: ${WEAPONS[ALT_SIGNATURE[c.id]!].name}. Pick it on the squad screen.`
                        : `At level ${ALT_LEVEL}: a second signature shot, ${WEAPONS[ALT_SIGNATURE[c.id]!].name}.`}
                    </small>
                  )}
                  {pending && (
                    <div className="perk-pick" role="group" aria-label={`Pick a perk for ${c.name}`}>
                      {pending.map((p) => (
                        <button key={p} className="perk-card" onClick={() => onPick(c.id, p)}>
                          <strong>{PERKS[p as PerkId].name}</strong>
                          <small>{PERKS[p as PerkId].blurb}</small>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
