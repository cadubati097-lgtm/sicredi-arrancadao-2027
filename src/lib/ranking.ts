// Ranking rules shared by the UI; the database enforces the same limits in register_pass.
export const MAX_ATTEMPTS = 3;
export const RANKING_SIZE = 5;

export function cleanName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/** A full name is at least a first and a last name. */
export function isFullName(raw: string): boolean {
  const name = cleanName(raw);
  if (name.length < 5 || name.length > 60) return false;
  return name.split(" ").filter((part) => part.length >= 2).length >= 2;
}

export function attemptsLeft(used: number): number {
  return Math.max(0, MAX_ATTEMPTS - used);
}

/** Whole milliseconds; a red light never rounds up to a valid 0.000. */
export function toReactionMs(seconds: number): number {
  const ms = Math.round(seconds * 1000);
  return seconds < 0 ? Math.min(-1, ms) : ms;
}

export function formatMs(ms: number): string {
  return `${ms < 0 ? "−" : ""}${(Math.abs(ms) / 1000).toFixed(3)}`;
}

export type PatentTone = "gold" | "silver" | "bronze";

export function patent(pos: number | null): { label: string; tone: PatentTone } | null {
  if (pos === 1) return { label: "CAMPEÃO", tone: "gold" };
  if (pos === 2) return { label: "VICE-CAMPEÃO", tone: "silver" };
  if (pos === 3) return { label: "3º LUGAR", tone: "bronze" };
  return null;
}

/** Only pilots inside the ranking see a place; the rest get an "outside the best times" notice. */
export function isRanked(pos: number | null): pos is number {
  return pos !== null && pos <= RANKING_SIZE;
}

export interface PilotStatus {
  attempts: number;
  bestMs: number | null;
  pos: number | null;
  pilots: number;
  /** Every pass in the order it was run; negative is a red light. */
  times: number[];
}

/** The best time is the lowest valid one; red lights never count. */
export function bestTime(times: number[]): number | null {
  const valid = times.filter((ms) => ms >= 0);
  return valid.length ? Math.min(...valid) : null;
}

export type PassOutcome = "placed" | "holding" | "outside" | "none";

/**
 * What the latest pass did for the pilot. The place is announced only on the pass that earned
 * it: a new personal best that sits inside the ranking. A tie with someone already ranked goes
 * below them (the database orders equal times by who ran first).
 */
export function passOutcome(times: number[], pos: number | null): PassOutcome {
  const last = times[times.length - 1];
  const prior = bestTime(times.slice(0, -1));
  if (isRanked(pos)) {
    const improved = last !== undefined && last >= 0 && (prior === null || last < prior);
    return improved ? "placed" : "holding";
  }
  return bestTime(times) === null ? "none" : "outside";
}

export function parseStatus(json: unknown): PilotStatus & { saved: boolean } {
  const o = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" ? v : null);
  return {
    attempts: num(o["attempts"]) ?? 0,
    bestMs: num(o["best_ms"]),
    pos: num(o["pos"]),
    pilots: num(o["pilots"]) ?? 0,
    times: Array.isArray(o["times"])
      ? o["times"].filter((v): v is number => typeof v === "number")
      : [],
    saved: o["saved"] === true,
  };
}
