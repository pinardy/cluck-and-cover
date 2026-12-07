import { describe } from "vitest";
import { SPUR_STAGES } from "./index";
import { parChecks } from "./testkit";

// Slow: Old Spur's own ladder, each stage played through by a hard CPU with Spur in the squad, to show its par can be met.

/** The seed a hard CPU first won each stage within par with, where seed 1 does not. */
const KNOWN: Record<string, number> = { "spur-downpour": 4, "spur-four-ways": 3, "spur-heavy-going": 2, "spur-lights-out": 7, "spur-pretenders": 2 };

describe("Old Spur's pars", () => parChecks(SPUR_STAGES, ["spur", "rusty", "goldie"], KNOWN));
