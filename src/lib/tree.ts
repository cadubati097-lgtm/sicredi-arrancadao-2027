// Christmas-tree (pinheiro) start sequence: pure state machine, times in ms.
export type TreeMode = "sportsman" | "pro";
export type TreePhase = "idle" | "staged" | "prestaged" | "countdown" | "result";

export interface Run {
  phase: TreePhase;
  mode: TreeMode;
  startedAt: number;
  greenAt: number;
  reaction: number | null;
  stageAt: number;
}

export const MIN_DELAY = 1000;
export const MAX_DELAY = 2200;
const STAGE_DELAY = 500;
const AMBER_INTERVAL = 500;

export function idleRun(mode: TreeMode = "sportsman"): Run {
  return { phase: "idle", mode, startedAt: 0, greenAt: 0, reaction: null, stageAt: 0 };
}

function stagedRun(run: Run): Run {
  return { ...idleRun(run.mode), phase: "staged" };
}

function startCountdown(run: Run, now: number, delay = 1200): Run {
  if (run.phase !== "staged") return run;
  return {
    ...run,
    phase: "countdown",
    startedAt: now + delay,
    greenAt: now + delay + (run.mode === "sportsman" ? 1500 : 400),
  };
}

/** Driver holds the launch control: pre-stage, then the sequence runs after `delay`. */
export function holdLaunch(run: Run, now: number, delay = MIN_DELAY): Run {
  if (run.phase !== "idle" && run.phase !== "result") return run;
  const stageAt = now + STAGE_DELAY;
  return { ...startCountdown(stagedRun(run), stageAt, delay), phase: "prestaged", stageAt };
}

export function advance(run: Run, now: number): Run {
  return run.phase === "prestaged" && now >= run.stageAt ? { ...run, phase: "countdown" } : run;
}

function finish(run: Run, now: number): Run {
  return run.phase === "countdown"
    ? { ...run, phase: "result", reaction: (now - run.greenAt) / 1000 }
    : run;
}

/** Driver releases the launch control. Before staging it cancels; after, it times the reaction. */
export function releaseLaunch(run: Run, now: number): Run {
  const next = advance(run, now);
  return next.phase === "prestaged" ? idleRun(run.mode) : finish(next, now);
}

export interface TreeLights {
  preStaged: boolean;
  staged: boolean;
  amber: boolean[];
  green: boolean;
  red: boolean;
}

export function treeLights(run: Run, now: number): TreeLights {
  const running = run.phase === "countdown" || run.phase === "result";
  const fouled = run.reaction !== null && run.reaction < 0;
  const elapsed = now - run.startedAt;
  return {
    preStaged: run.phase !== "idle" && run.phase !== "result",
    staged: run.phase === "staged" || run.phase === "countdown",
    amber: [0, 1, 2].map(
      (i) =>
        running &&
        !fouled &&
        elapsed >= 0 &&
        now < run.greenAt &&
        (run.mode === "pro" || Math.floor(elapsed / AMBER_INTERVAL) === i),
    ),
    green: running && !fouled && now >= run.greenAt,
    red: fouled,
  };
}

export interface PadButtons {
  launch: boolean;
  stage: boolean;
  start: boolean;
  reset: boolean;
}

export function readPad(pad: Gamepad | null): PadButtons {
  if (pad?.mapping !== "standard")
    return { launch: false, stage: false, start: false, reset: false };
  const down = (i: number) => (pad.buttons[i]?.value ?? 0) > 0.5;
  return { launch: down(7), stage: down(0), start: down(9), reset: down(2) };
}
