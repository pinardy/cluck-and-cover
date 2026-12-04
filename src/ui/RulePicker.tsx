import type { Rules } from "../game";

// The rules a battle can be played by, as rows of chips: for a quick battle's setup and an online lobby.

interface Rule {
  key: keyof Rules;
  label: string;
  options: [number | string | boolean, string][];
  /** Only where everyone plays on one device: online battles keep these as they are. */
  local?: boolean;
  /** Only online: a quick battle sets its turn clock elsewhere. */
  online?: boolean;
}

const RULES: Rule[] = [
  { key: "turnSeconds", label: "Each turn", options: [[20, "20 s"], [30, "30 s"], [45, "45 s"]], online: true },
  { key: "health", label: "Health", options: [[0.6, "Low"], [1, "Normal"], [1.5, "High"]] },
  { key: "windScale", label: "Wind", options: [[0, "None"], [1, "Normal"], [1.5, "Wild"]] },
  { key: "crateEvery", label: "Crates", options: [[0, "None"], [3, "Some"], [2, "Lots"]] },
  { key: "suddenDeath", label: "Water rises", options: [[16, "Early"], [26, "Normal"], [9999, "Never"]], local: true },
  { key: "retreatSeconds", label: "Retreat", options: [[0, "None"], [3, "3 seconds"], [5, "5 seconds"]], local: true },
  { key: "turnOrder", label: "Turn order", options: [["alternate", "Take turns"], ["weight", "By weight"]] },
  { key: "weather", label: "Weather", options: [["clear", "Clear"], ["rain", "Rain"], ["night", "Night"], ["fog", "Fog"], ["snow", "Snow"]] },
  { key: "events", label: "Farm events", options: [[false, "Off"], [true, "On"]] },
  { key: "fury", label: "Fury shots", options: [[false, "Off"], [true, "On"]] },
  { key: "swim", label: "Swimming", options: [[false, "Off"], [true, "On"]] },
  { key: "tides", label: "Tides", options: [[false, "Pond only"], [true, "Every field"]] },
  { key: "nestEggs", label: "Nest eggs", options: [[false, "Off"], [true, "On"]] },
  { key: "corn", label: "Corn to spend", options: [[false, "Off"], [true, "On"]] },
  { key: "digIn", label: "Dig in first", options: [[false, "Off"], [true, "Two rounds"]] },
];

/** Mutators: switches for silly battles, any mix of them. */
const MUTATORS: ["lowGravity" | "giantBlasts" | "oneHit" | "endless", string][] = [
  ["lowGravity", "Low gravity"], ["giantBlasts", "Giant blasts"], ["oneHit", "One-hit knockouts"], ["endless", "Endless signature shots"],
];

interface Props {
  rules: Partial<Rules>;
  /** Called with just the rule that changed. */
  onChange(change: Partial<Rules>): void;
  online?: boolean;
}

export function RulePicker({ rules, onChange, online = false }: Props) {
  return (
    <>
      {RULES.filter((r) => (online ? !r.local : !r.online)).map((r) => (
        <div key={r.key} className="chips" role="group" aria-label={r.label}>
          <span className="chips-label">{r.label}</span>
          {r.options.map(([value, label]) => {
            const on = (rules[r.key] ?? (r.key === "fury")) === value;
            return (
              <button key={String(value)} className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => onChange({ [r.key]: value })}>
                {label}
              </button>
            );
          })}
        </div>
      ))}
      <div className="chips mutators" role="group" aria-label="Mutators">
        <span className="chips-label">Mutators</span>
        {MUTATORS.map(([key, label]) => {
          const on = !!rules[key];
          return (
            <button key={key} className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => onChange({ [key]: !on })}>
              {label}
            </button>
          );
        })}
      </div>
    </>
  );
}
