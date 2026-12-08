import { describe, expect, it } from "vitest";

import {
  MAX_ATTEMPTS,
  RANKING_SIZE,
  attemptsLeft,
  bestTime,
  isFullName,
  isRanked,
  passOutcome,
  patent,
  toReactionMs,
} from "@/lib/ranking";

describe("ranking rules", () => {
  it("gives each pilot 3 attempts", () => {
    expect(MAX_ATTEMPTS).toBe(3);
    expect(attemptsLeft(0)).toBe(3);
    expect(attemptsLeft(2)).toBe(1);
    expect(attemptsLeft(3)).toBe(0);
    expect(attemptsLeft(4)).toBe(0);
  });

  it("requires a full name: first name and surname", () => {
    expect(isFullName("Carlos")).toBe(false);
    expect(isFullName("   ")).toBe(false);
    expect(isFullName("Carlos E")).toBe(false);
    expect(isFullName("  Carlos   Eduardo Silva ")).toBe(true);
  });

  it("shows a top 5 and gives a patent only to the top 3", () => {
    expect(RANKING_SIZE).toBe(5);
    expect(patent(1)?.tone).toBe("gold");
    expect(patent(2)?.tone).toBe("silver");
    expect(patent(3)?.tone).toBe("bronze");
    expect(patent(4)).toBeNull();
    expect(patent(null)).toBeNull();
  });

  it("shows a place only to pilots inside the ranking", () => {
    expect(isRanked(1)).toBe(true);
    expect(isRanked(5)).toBe(true);
    expect(isRanked(6)).toBe(false);
    expect(isRanked(73)).toBe(false);
    expect(isRanked(null)).toBe(false);
  });

  it("takes the best time from valid passes only", () => {
    expect(bestTime([412, -120, 305])).toBe(305);
    expect(bestTime([-50, -1, -300])).toBeNull();
    expect(bestTime([])).toBeNull();
  });

  it("announces the place only on the pass that put the pilot in the ranking", () => {
    expect(passOutcome([120], 4)).toBe("placed");
    expect(passOutcome([300, 90], 2)).toBe("placed");
    // Already ranked by an earlier pass: a slower, equal or burned pass announces nothing.
    expect(passOutcome([90, 300], 2)).toBe("holding");
    expect(passOutcome([90, 90], 2)).toBe("holding");
    expect(passOutcome([90, -40], 2)).toBe("holding");
    expect(passOutcome([400], 9)).toBe("outside");
    expect(passOutcome([-40], null)).toBe("none");
  });

  it("never rounds a red light up to a valid time", () => {
    expect(toReactionMs(0.1234)).toBe(123);
    expect(toReactionMs(-0.0004)).toBe(-1);
    expect(toReactionMs(-0.25)).toBe(-250);
    expect(toReactionMs(0)).toBe(0);
  });
});
