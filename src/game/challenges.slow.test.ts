import { describe } from "vitest";
import { LONG_SEARCHES, challengeProofs } from "./testkit";

// Slow: a challenge about the bird's own shot is searched, to show there is no way through without it.
// `npm run test:quick` leaves every *.slow.test.ts out. The longest searches are in
// challenges-long, so the CI shards come out even.

describe("challenges", () => challengeProofs((c) => !LONG_SEARCHES.includes(c.id)));
