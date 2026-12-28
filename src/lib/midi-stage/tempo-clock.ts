import type { Song } from "./types.ts";

type Timing = Pick<Song, "bpm" | "tempoMap">;
type MapPoints = readonly { time: number; bpm: number }[];

// Find the last boundary at or before a position, including exact changes.
function segment(length: number, value: number, position: (i: number) => number) {
  let lo = 0, hi = length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (position(mid) <= value) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo - 1);
}

export function tempoIndex(points: MapPoints, seconds: number) {
  return segment(points.length, seconds, (i) => points[i]!.time);
}

/** Chart seconds are independent of the player's playback rate. A count-in
 * always uses the tempo at the start of the selected song or passage. */
export function tempoAt(song: Timing, seconds: number) {
  const points = song.tempoMap;
  if (!points || points.length < 2) return song.bpm;
  return points[tempoIndex(points, Math.max(0, seconds))]!.bpm;
}

/** The first downbeat can fall anywhere, even after several tempo events.
 * Accumulate fractional beats across each boundary before moving the origin. */
export function tempoClock(points: MapPoints, bpm: number, firstBeat: number) {
  if (points.length < 2) {
    const period = 60 / bpm;
    return {
      beatAt: (seconds: number) => (seconds - firstBeat) / period,
      timeAt: (beat: number) => firstBeat + beat * period,
    };
  }
  const beats = new Float64Array(points.length);
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!;
    const value = beats[i - 1]! + (points[i]!.time - prev.time) * prev.bpm / 60;
    // Keep an exact downbeat on its original marker despite rounding when
    // converting microseconds to seconds and then back to musical beats.
    beats[i] = Math.abs(value - Math.round(value)) < 1e-10 ? Math.round(value) : value;
  }
  function position(seconds: number) {
    const i = tempoIndex(points, seconds);
    const point = points[i]!;
    return beats[i]! + (seconds - point.time) * point.bpm / 60;
  }
  const origin = position(firstBeat);
  return {
    beatAt: (seconds: number) => position(seconds) - origin,
    timeAt(beat: number) {
      const absolute = beat + origin;
      const i = segment(points.length, absolute, (index) => beats[index]!);
      const point = points[i]!;
      return point.time + (absolute - beats[i]!) * 60 / point.bpm;
    },
  };
}

// Validated charts and practice slices own separate, immutable point arrays.
// Share the index across the preview, stage and replay without per-frame scans.
const clocks = new WeakMap<MapPoints, ReturnType<typeof tempoClock>>();

export function songClock(song: Timing) {
  const points = song.tempoMap;
  if (!points || points.length < 2) return tempoClock([], song.bpm, 0);
  let clock = clocks.get(points);
  if (!clock) {
    clock = tempoClock(points, song.bpm, 0);
    clocks.set(points, clock);
  }
  return clock;
}

export function beatsBetween(song: Timing, start: number, end: number) {
  if (!song.tempoMap || song.tempoMap.length < 2) return (end - start) * song.bpm / 60;
  const clock = songClock(song);
  return clock.beatAt(end) - clock.beatAt(start);
}

/** Respect explicit beat boundaries, including a change partway through a beat. */
export function beatPhase(song: Timing, time: number, start: number, next?: number) {
  const elapsed = beatsBetween(song, start, time);
  if (next === undefined || next <= start) return elapsed;
  return elapsed / beatsBetween(song, start, next);
}
