import type { Run } from "./tree";

const LIMITER_RPM = 7800;
const MAX_RPM = 8500;

export interface EngineState {
  rpm: number;
  load: number;
  limiter: boolean;
}

export function engineState(run: Run, now: number): EngineState {
  if (run.phase === "idle" || run.phase === "result" || run.phase === "staged")
    return { rpm: 0, load: 0, limiter: false };
  const heldSince = run.stageAt - 500;
  const seconds = Math.max(0, now - heldSince) / 1000;
  const wave = Math.cos(seconds * Math.PI * 2 * 12);
  return {
    rpm: Math.max(7000, Math.min(MAX_RPM, LIMITER_RPM + 700 * wave)),
    load: 0.72 + 0.28 * Math.max(0, wave),
    limiter: true,
  };
}
