import { beatsBetween } from "./tempo-clock.ts";
import type { Song } from "./types.ts";

export type GuitarAttackCue = {
  kind: "prepare" | "approach" | "window" | "complete";
  beats: number;
  progress: number;
};

/** A presentation cue on the authored song clock, never a scoring decision.
 * Musical beats keep their meaning at every playback speed. The caller passes
 * the active Judge's already scaled late window in song-time seconds. */
export function getGuitarAttackCue(
  targetTime: number | null,
  time: number,
  bpm: number,
  lateWindow: number,
  tempoMap?: Song["tempoMap"],
): GuitarAttackCue | null {
  if (!Number.isFinite(time) || !Number.isFinite(bpm) || bpm <= 0
    || !Number.isFinite(lateWindow) || lateWindow < 0
    || (targetTime !== null && !Number.isFinite(targetTime))) return null;
  if (targetTime === null) return { kind: "complete", beats: 0, progress: 1 };

  const distance = targetTime - time;
  // Match the inclusive Judge timing edge, including float tolerance. A stale
  // target must not keep asking the player to hit after it becomes unplayable.
  if (distance < -lateWindow - 1e-8) return null;
  const beats = Math.max(0, beatsBetween({ bpm, tempoMap }, time, targetTime));
  const progress = Math.max(0, 1 - beats / 4);
  // The active scoring window takes precedence even at a very high BPM,
  // where four musical beats can be shorter than the acceptance window.
  const kind = distance <= lateWindow + 1e-8 ? "window"
    : beats > 4 ? "prepare" : "approach";
  return { kind, beats, progress };
}
