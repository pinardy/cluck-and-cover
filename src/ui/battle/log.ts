import { ITEMS, WEAPONS, type GameEvent, type Match } from "../../game";

// The battle log: what happened, turn by turn, in words. Kept as the battle goes, read from the pause sheet.

export interface LogTurn {
  /** The turn's number and whose it was. */
  turn: number;
  bird: string;
  team: number;
  lines: string[];
}

/** Turns kept; older ones drop off the top. */
const KEEP = 60;

const CRATE: Record<string, string> = { corn: "a crate of feed", ammo: "more signature shots", duster: "a crop duster" };

/** Adds a tick's events to the log. Returns the log, the same array, changed. */
export function logEvents(log: LogTurn[], m: Match, events: GameEvent[], drink: string): LogTurn[] {
  const name = (id: number) => m.birds[id]?.def.name ?? "Someone";
  for (const e of events) {
    if (e.type === "turn") {
      const b = m.birds[e.bird];
      log.push({ turn: m.turnNo, bird: b.def.name, team: b.team, lines: [] });
      if (log.length > KEEP) log.shift();
      continue;
    }
    const now = log[log.length - 1];
    if (!now) continue;
    const say = (line: string) => {
      // The same thing twice in a row (a volley of five seeds) is said once.
      if (now.lines[now.lines.length - 1] !== line) now.lines.push(line);
    };
    switch (e.type) {
      case "fire": {
        const b = m.birds[e.bird];
        const w = Object.values(WEAPONS).find((x) => x.kind === e.kind);
        if (b && e.bird === m.active) say(`Threw ${w ? (w.id === "egg" ? "an egg" : `a ${w.name.toLowerCase()}`) : "a shot"}`);
        break;
      }
      case "number":
        say(`${name(e.bird)} lost ${e.amount} health`);
        break;
      case "heal":
        if (e.amount > 0) say(`${name(e.bird)} got ${e.amount} health back`);
        break;
      case "out":
        say(e.by === "ko" ? `${name(e.bird)} is out` : e.by === "drink" ? `${name(e.bird)} went into ${drink}` : `${name(e.bird)} fell off the field`);
        break;
      case "combo":
        say(`Combo on ${name(e.bird)}: ${e.bonus} extra`);
        break;
      case "close":
        say(`Just missed ${name(e.bird)}`);
        break;
      case "pickup":
        say(`${name(e.bird)} picked up ${CRATE[e.kind] ?? (ITEMS[e.kind as keyof typeof ITEMS] ? `a ${ITEMS[e.kind as keyof typeof ITEMS].name.toLowerCase()}` : "a crate")}`);
        break;
      case "item":
        say(`Used a ${ITEMS[e.item].name.toLowerCase()}`);
        break;
      case "peck":
        say(`Pecked ${name(e.target)}`);
        break;
      case "kick":
        say("Kicked the ground away");
        break;
      case "brace":
        say("Dug in");
        break;
      case "lay":
        say("Laid an egg");
        break;
      case "hatch":
        say("An egg hatched");
        break;
      case "fury":
        say(`${name(e.bird)}’s fury is full`);
        break;
      case "rage":
        say(`${name(e.bird)} is raging`);
        break;
      case "rise":
        say(`The water rose`);
        break;
      case "strike":
        say("Lightning struck");
        break;
      case "stomp":
        say(`${name(e.bird)} stomped`);
        break;
      case "foxes":
        say("Foxes were whistled up");
        break;
      case "buy":
        say(e.what === "ammo" ? "Bought more signature shots" : `Bought a ${ITEMS[e.what].name.toLowerCase()}`);
        break;
      case "holed":
        say(`Holed out in ${e.strokes}`);
        break;
      default:
        break;
    }
  }
  return log;
}
