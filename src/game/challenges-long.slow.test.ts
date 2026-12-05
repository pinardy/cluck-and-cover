import { describe } from "vitest";
import { challengeProofs } from "./testkit";

// Slow: the longest challenge search, on its own so the CI shards come out even. Vitest deals files
// to shards by a hash of their path, and this name puts it on a different shard from challenges.slow.

describe("challenges, the long search", () => challengeProofs((c) => c.id === "musical-chairs"));
