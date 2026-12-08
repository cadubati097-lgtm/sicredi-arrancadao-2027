import { describe, expect, it } from "vitest";

import {
  MAX_ATTEMPTS,
  RANKING_SIZE,
  attemptsLeft,
  isFullName,
  isRanked,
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

  it("never rounds a red light up to a valid time", () => {
    expect(toReactionMs(0.1234)).toBe(123);
    expect(toReactionMs(-0.0004)).toBe(-1);
    expect(toReactionMs(-0.25)).toBe(-250);
    expect(toReactionMs(0)).toBe(0);
  });
});
