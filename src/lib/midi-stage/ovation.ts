import { preceding } from "./concert-cues";
import { timingBand } from "./timing-summary";
import type { Instrument, JudgeResult, Song } from "./types";

/** All five timestamps use the same chart clock as the player and the film. */
export type Ovation = { id: Instrument; time: number; beats: number[] };
type Chart = Pick<Song, "duration" | "matching" | "parts" | "beats">;

export function activeOvation(cue: Ovation | undefined, t: number, speed: number) {
  return cue && t >= cue.time && t < cue.beats[3]! + .35 * speed ? cue : undefined;
}

export function clapMotion(cue: Ovation | undefined, t: number, speed: number) {
  if (!cue || t < cue.time || !(speed > 0)) return 0;
  for (const time of cue.beats) {
    const x = Math.abs(t - time) / (.16 * speed);
    if (x < 1) return 1 - x * x * (3 - 2 * x);
  }
  return 0;
}

/** Use the real attacks on a one-lane recording. Its estimated count-in is
 * not a grid. For instrumental parts use the authored / tempo-mapped beats.
 * Leave enough time to raise the hands and skip subdivisions at high speed. */
export function responseBeats(song: Chart, t: number, speed: number) {
  const markers: readonly { time: number }[] = song.matching === "rhythm"
    ? song.parts.find(part => part.notes.length)?.notes ?? []
    : song.beats;
  const beats: number[] = [];
  let after = t + .22 * speed;
  for (let i = 0; i < 4; i++) {
    const beat = markers[preceding(markers, after - 1e-7) + 1]?.time;
    if (beat == null || beat >= song.duration || beat - after > 2 * speed) return;
    beats.push(beat);
    after = beat + .34 * speed;
  }
  return beats;
}

/** Count distinct, consecutive onsets per performer, never chord tones.
 * The entire audience shares a cooldown, even in a four-player set. */
export class OvationTracker {
  private runs: Partial<Record<Instrument, { chart: number; count: number }>> = {};
  private next = -Infinity;
  private last?: Ovation;

  sample(t: number, speed: number) {
    return activeOvation(this.last, t, speed);
  }

  judge(song: Chart, id: Instrument, time: number, speed: number, result: JudgeResult) {
    const { note, grade, delta } = result;
    const previous = this.runs[id];
    if (!note || !Number.isFinite(time) || !Number.isFinite(delta) ||
        (grade !== "perfect" && grade !== "great" && grade !== "good") || timingBand(delta) !== "centered") {
      delete this.runs[id];
      return;
    }
    // An early but calibrated first attack may precede the chart origin.
    if (time < this.next || (previous && note.time <= previous.chart + .001)) return;
    const count = previous && note.time - previous.chart <= 3 * speed ? previous.count + 1 : 1;
    this.runs[id] = { chart: note.time, count };
    if (count < 4 || time < 0) return;
    const beats = responseBeats(song, time, speed);
    if (!beats) return;
    this.runs = {};
    this.next = Math.max(time + 8 * speed, beats[3]! + 2 * speed);
    this.last = { id, time, beats };
    return this.last;
  }
}
