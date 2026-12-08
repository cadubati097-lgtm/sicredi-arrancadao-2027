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

const ESTIMATE_STEPS = [1000, 500, 200, 100, 50, 20, 10];

/**
 * Pilots outside the ranking see a rounded-down estimate instead of an exact place:
 * 73rd reads "+50". Just outside the ranking it reads "+5".
 */
export function estimatePosition(pos: number): string | null {
  if (pos <= RANKING_SIZE) return null;
  const step = ESTIMATE_STEPS.find((s) => pos > s && s > RANKING_SIZE) ?? RANKING_SIZE;
  return `+${step}`;
}

export interface PilotStatus {
  attempts: number;
  bestMs: number | null;
  pos: number | null;
  pilots: number;
}

export function parseStatus(json: unknown): PilotStatus & { saved: boolean } {
  const o = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" ? v : null);
  return {
    attempts: num(o["attempts"]) ?? 0,
    bestMs: num(o["best_ms"]),
    pos: num(o["pos"]),
    pilots: num(o["pilots"]) ?? 0,
    saved: o["saved"] === true,
  };
}
