import { describe } from "vitest";
import { STAGES } from "./index";
import { parChecks } from "./testkit";

// Slow: chapter one's stages, each played through by a hard CPU on the player's side, to show its par can be met.

/** The seed a hard CPU first won each stage within par with, where seed 1 does not. */
const KNOWN: Record<string, number> = { "hay-fever": 3, "lights-out": 2, "old-ways": 3, "the-top": 2, "thin-ice": 5 };

describe("chapter one's pars", () => parChecks(STAGES, ["henrietta", "rusty", "pip"], KNOWN));
