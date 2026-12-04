import { describe } from "vitest";
import { stageBattles } from "./testkit";

// Slow: whole CPU battles, kept in files of their own so the test run can spread them out.
// `npm run test:quick` leaves every *.slow.test.ts out.

describe("chapter two, stages 3 and 4", () => stageBattles(2, 4));
