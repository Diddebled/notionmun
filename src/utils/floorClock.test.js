import { describe, expect, it } from "vitest";
import { caucusCapacity, changeCaucus, floorTiming, newCaucus, remaining, restoreFloor } from "./floorClock";
import { createSpeechClock } from "./speechClock";

const motion = { id: "m1", motion: "Moderated Caucus", totalTime: 10, speakingTime: 1.5 };
const timing = floorTiming(motion);

describe("floor clocks", () => {
  it("derives both durations from a moderated motion, but only one for breaks", () => {
    expect(timing).toMatchObject({ caucusLength: 600, speechLength: 90 });
    expect(floorTiming({ totalTime: 5 })).toMatchObject({ caucusLength: 0, speechLength: 300 });
    expect(floorTiming(null)).toMatchObject({ caucusLength: 0, speechLength: 90 });
  });

  it("keeps fractions through pause, extension and resume without accumulating drift", () => {
    const started = changeCaucus(newCaucus(120), "toggle", 1000);
    const paused = changeCaucus(started, "toggle", 25250);
    expect(remaining(paused, 90000)).toBe(95.75);
    const continued = changeCaucus(paused, "toggle", 90000);
    const extended = changeCaucus(continued, "extend", 95000);
    expect(remaining(extended, 100000)).toBe(145.75);
    expect(changeCaucus(extended, "reset", 100000)).toEqual(newCaucus(120));
  });

  it("does not silently restart an expired caucus", () => {
    const clock = changeCaucus(newCaucus(10), "toggle", 0);
    expect(changeCaucus(clock, "extend", 30000)).toMatchObject({ value: 60, running: false });
    expect(changeCaucus(clock, "toggle", 30000)).toMatchObject({ value: 0, running: false });
  });

  it("reserves the exact remaining speech and counts only complete slots", () => {
    expect(caucusCapacity(300, 30, 90, 5)).toEqual({ slots: 3, overflow: 1, short: false });
    expect(caucusCapacity(299.9, 30, 90, 5)).toEqual({ slots: 2, overflow: 2, short: false });
    expect(caucusCapacity(20, 30, 90, 1)).toEqual({ slots: 0, overflow: 0, short: true });
    expect(caucusCapacity(180, -10, 90, 1).slots).toBe(2);
    expect(caucusCapacity(180, 90, 90, 0).slots).toBe(2);
  });

  it("restores only the right speaker and motion, including an explicitly removed caucus", () => {
    const live = {
      timer: { floorId: timing.floorId, speakerId: "a", maxTime: 90, value: 15.4, elapsed: 59.6 },
      caucus: { ...newCaucus(0), floorId: timing.floorId },
    };
    expect(restoreFloor(live, timing, "a").speech).toEqual({ value: 15.4, elapsed: 59.6 });
    expect(restoreFloor(live, timing, "b")).toEqual({ speech: null, caucus: live.caucus });
    expect(restoreFloor(live, floorTiming({ ...motion, id: "m2" }), "a"))
      .toEqual({ speech: null, caucus: newCaucus(600) });
    live.timer.elapsed = -5;
    live.caucus.value = "oops";
    expect(restoreFloor(live, timing, "a")).toEqual({ speech: null, caucus: newCaucus(600) });
  });

  it("restores actual speech time without counting manual adjustments or time away", () => {
    const clock = createSpeechClock(10.25);
    expect(clock.elapsed(60000)).toBe(10.25);
    clock.start(60000);
    clock.pause(61250);
    expect(clock.elapsed(180000)).toBe(11.5);
  });
});
