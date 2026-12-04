import { describe } from "vitest";
import { challengeProofs } from "./testkit";

// Slow: every challenge is searched for a way through, so none of them is a trick.
// `npm run test:quick` leaves every *.slow.test.ts out. Musical chairs, the longest search by far,
// is in challenges-long so the CI shards come out even.

describe("challenges", () => challengeProofs((c) => c.id !== "musical-chairs"));
