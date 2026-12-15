import { toWholeSeconds } from "./duration";

export function floorTiming(motion) {
  const total = toWholeSeconds(motion?.totalTime);
  const speech = toWholeSeconds(motion?.speakingTime);
  const speechLength = speech ?? total ?? 90;
  // A break or unmoderated caucus with only one duration needs just one clock.
  const caucusLength = speech && total ? total : 0;
  const floorId = JSON.stringify([motion?.id, motion?.motion, speechLength, caucusLength]);
  return { floorId, speechLength, caucusLength };
}

export function remaining(clock, now) {
  return clock.running ? clock.value - Math.max(0, now - clock.time) / 1000 : clock.value;
}

export function newCaucus(duration) {
  return { duration, value: duration, time: 0, running: false };
}

export function changeCaucus(clock, action, now) {
  if (action === "reset") return newCaucus(clock.duration);
  const value = Math.max(0, remaining(clock, now));
  if (action === "extend") {
    return { ...clock, value: value + 60, time: now, running: clock.running && value > 0 };
  }
  return { ...clock, value, time: now, running: value > 0 && !clock.running };
}

export function caucusCapacity(seconds, speechRemaining, speechLength, queueSize) {
  const current = queueSize ? Math.max(0, speechRemaining) : 0;
  const slots = Math.floor(Math.max(0, seconds - current) / speechLength);
  const overflow = Math.max(0, queueSize - 1 - slots);
  return { slots, overflow, short: current > seconds };
}

export function restoreFloor(live, timing, speakerId) {
  const { floorId, caucusLength, speechLength } = timing;
  const timer = live?.timer;
  const validSpeech = speakerId != null && timer?.floorId === floorId && timer.speakerId === speakerId &&
    timer.maxTime === speechLength && Number.isFinite(timer.value) &&
    Number.isFinite(timer.elapsed) && timer.elapsed >= 0;
  const saved = live?.caucus;
  const validClock = saved?.floorId === floorId && Number.isFinite(saved.duration) && saved.duration >= 0 &&
    Number.isFinite(saved.value) && saved.value >= 0 && Number.isFinite(saved.time) && typeof saved.running === "boolean";
  return {
    speech: validSpeech ? { value: timer.value, elapsed: timer.elapsed } : null,
    caucus: validClock ? saved : newCaucus(caucusLength),
  };
}
