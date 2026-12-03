import type { Prefs } from "./settings";
import { Remap } from "./Remap";

// The switches, in one place: the title's Settings sheet and the pause menu both show this list.

type Flag = "sound" | "music" | "shake" | "haptics" | "bigButtons" | "leftHanded" | "shapes" | "calm" | "aimGuide" | "bigText" | "minimap" | "slingshot";

const SWITCHES: [Flag, string, string][] = [
  ["sound", "Sound effects", ""],
  ["music", "Music", ""],
  ["slingshot", "Slingshot aiming", "Drag back from your bird and let go to throw: the further you pull, the harder it goes. Holding Throw still works too."],
  ["aimGuide", "Aim guide", "Shows the first stretch of each throw’s path, wind and all. Always on against an easy CPU; never in challenges, the daily field or golf."],
  ["minimap", "Minimap", "A strip at the top of a battle showing the whole field. Tap it to look there."],
  ["shake", "Screen shake", "The screen jolts when something goes off."],
  ["haptics", "Vibration", "Phones buzz when a shot lands. Not every phone can."],
  ["bigText", "Larger text", "Bigger words and numbers everywhere: menus, name tags, health and tips."],
  ["bigButtons", "Larger buttons", "Bigger controls along the bottom of a battle."],
  ["leftHanded", "Left-handed controls", "Aim and Throw on the left, walking on the right."],
  ["shapes", "Shapes for squads", "Each squad gets a shape too (● ■ ▲ ◆), beside its health and name, for telling them apart without colour."],
  ["calm", "Less motion", "No screen shake or lightning flash, and buttons don’t pulse. On by default if your device asks for reduced motion."],
];

/** The settings, in groups, each a heading and its switches (and the odd thing that is not a switch). */
const GROUPS: { title: string; items: (Flag | "volumes" | "remap")[] }[] = [
  { title: "Sound", items: ["sound", "music", "volumes"] },
  { title: "Controls", items: ["slingshot", "haptics", "leftHanded", "bigButtons", "remap"] },
  { title: "Display", items: ["aimGuide", "minimap", "shake"] },
  { title: "Accessibility", items: ["bigText", "shapes", "calm"] },
];

export function SettingsList({ prefs, onPrefs }: { prefs: Prefs; onPrefs(p: Prefs): void }) {
  return (
    <div className="settings-groups">
      {GROUPS.map((g) => (
        <section key={g.title} className="settings-group" aria-label={g.title}>
          <h3>{g.title}</h3>
          <ul className="switches">
            {g.items.map((item) => {
              if (item === "volumes") return <Volumes key={item} prefs={prefs} onPrefs={onPrefs} />;
              if (item === "remap") return <Remap key={item} prefs={prefs} onPrefs={onPrefs} />;
              const [, label, about] = SWITCHES.find(([k]) => k === item)!;
              return <Switch key={item} flag={item} label={label} about={about} prefs={prefs} onPrefs={onPrefs} />;
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Volumes({ prefs, onPrefs }: { prefs: Prefs; onPrefs(p: Prefs): void }) {
  return (
    <li className="volumes">
      {([["musicVolume", "Music volume", prefs.music], ["sfxVolume", "Effects volume", prefs.sound]] as const).map(([key, label, on]) => (
        <label key={key} className={on ? "" : "off"}>
          <span>{label}</span>
          <input type="range" min={0} max={100} step={5} value={Math.round(prefs[key] * 100)} aria-valuetext={`${Math.round(prefs[key] * 100)}%`} onChange={(e) => onPrefs({ ...prefs, [key]: Number(e.target.value) / 100 })} />
        </label>
      ))}
    </li>
  );
}

function Switch({ flag, label, about, prefs, onPrefs }: { flag: Flag; label: string; about: string; prefs: Prefs; onPrefs(p: Prefs): void }) {
  return (
    <li>
      <button role="switch" aria-checked={prefs[flag]} className="switch" onClick={() => onPrefs({ ...prefs, [flag]: !prefs[flag] })}>
        <span>
          {label}
          {about && <small>{about}</small>}
        </span>
        <i aria-hidden="true" />
      </button>
    </li>
  );
}

export function SettingsSheet({ prefs, onPrefs, onClose }: { prefs: Prefs; onPrefs(p: Prefs): void; onClose(): void }) {
  return (
    <div className="sheet" role="dialog" aria-label="Settings">
      <div className="card">
        <div className="card-head">
          <h2>Settings</h2>
          <button className="link" onClick={onClose}>Close</button>
        </div>
        <SettingsList prefs={prefs} onPrefs={onPrefs} />
      </div>
    </div>
  );
}
