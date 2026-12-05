import { describe } from "vitest";
import { LONG_SEARCHES, challengeProofs } from "./testkit";

// Slow: the longest challenge searches, on their own so the CI shards come out even. Vitest deals files
// to shards by a hash of their path, and this name puts it on a different shard from challenges.slow.

describe("challenges, the long searches", () => challengeProofs((c) => LONG_SEARCHES.includes(c.id)));
