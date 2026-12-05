import { describe } from "vitest";
import { LONG_SEARCHES, challengeProofs } from "./testkit";

// Slow: every challenge is searched for a way through, so none of them is a trick.
// `npm run test:quick` leaves every *.slow.test.ts out. The longest searches are in
// challenges-long, so the CI shards come out even.

describe("challenges", () => challengeProofs((c) => !LONG_SEARCHES.includes(c.id)));
