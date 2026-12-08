import { describe, expect, it } from "vitest";

import { advance, holdLaunch, idleRun, releaseLaunch, treeLights } from "@/lib/tree";

// Hold at t=0 with a 1000 ms delay: staged at 500, ambers from 1500, green at 3000.
const held = () => holdLaunch(idleRun(), 0, 1000);

describe("pinheiro Sportsman", () => {
  it("lights three ambers 0.5 s apart, then green", () => {
    const run = advance(held(), 500);
    expect(treeLights(run, 1600).amber).toEqual([true, false, false]);
    expect(treeLights(run, 2100).amber).toEqual([false, true, false]);
    expect(treeLights(run, 2600).amber).toEqual([false, false, true]);
    expect(treeLights(run, 3000).green).toBe(true);
  });

  it("measures the reaction from the green light", () => {
    const result = releaseLaunch(advance(held(), 500), 3250);
    expect(result.phase).toBe("result");
    expect(result.reaction).toBeCloseTo(0.25, 5);
  });

  it("marks a release before green as a red-light start", () => {
    const result = releaseLaunch(advance(held(), 500), 2900);
    expect(result.reaction).toBeCloseTo(-0.1, 5);
    expect(treeLights(result, 2900).red).toBe(true);
    expect(treeLights(result, 2900).green).toBe(false);
  });

  it("cancels when released before staging", () => {
    expect(releaseLaunch(held(), 300).phase).toBe("idle");
  });
});
