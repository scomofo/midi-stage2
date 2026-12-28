import { preceding } from "./concert-cues";
import { Judge } from "./engine";
import type { Chart, ChartNote, Instrument } from "./types";

export type RivalTake = { events: { time: number; score: number }[]; score: number };

// An uneven 17-attack pattern drifts against the bar line. Sol plays a little
// behind the beat and Jules pushes ahead. The rematch tightens the timing.
const offsetsMs = [20, 53, -23, 68, 101, 52, -70, 38, 85, -60, 7, -102, 72, 101, -33, 88, -27];
const takes: Record<Instrument, { feelMs: number; opening: number[]; signature: number[] }> = {
  // Dropped attacks are zero-based onsets on the four Standard tour charts.
  keys: { feelMs: 0, opening: [12], signature: [] },
  drums: { feelMs: -7, opening: [43, 93, 134, 173], signature: [134] },
  bass: { feelMs: 9, opening: [39], signature: [] },
  guitar: { feelMs: -12, opening: [31, 111], signature: [111] },
};

/** Play a fixed rival performance through its own judge once, before the set.
 * Chart time drives the race, so pause, seeking and frame rate cannot change it. */
export function buildRivalTake(chart: Chart, id: Instrument, signature: boolean): RivalTake {
  const judge = new Judge(chart, { difficulty: "standard", speed: 1, drums: id === "drums", onJudge: () => {} });
  const part = takes[id];
  const dropped = signature ? part.signature : part.opening;
  const inputs: { time: number; note: ChartNote; release: boolean }[] = [];
  let onset = -1, previous = -Infinity;
  for (const note of chart.notes) {
    // A chord or kick and snare together share one timing decision.
    if (note.time !== previous) { previous = note.time; onset++; }
    if (dropped.includes(onset)) continue;
    const offset = offsetsMs[onset % offsetsMs.length]! * (signature ? .77 : 1) + part.feelMs;
    inputs.push({ time: Math.max(0, note.time + offset / 1000), note, release: false });
    if (judge.isHold(note)) inputs.push({ time: note.time + note.duration, note, release: true });
  }

  const events: RivalTake["events"] = [];
  for (const { time, note, release } of inputs.sort((a, b) => a.time - b.time)) {
    const token = String(note.id);
    if (release) judge.release(token, time);
    else judge.hit(time, note.lane, token, note.pitch);
    const last = events.at(-1);
    const { score } = judge.stats;
    if (last?.time === time) last.score = score;
    else if (score !== (last?.score ?? 0)) events.push({ time, score });
  }
  return { events, score: judge.stats.score };
}

export function rivalScoreAt(take: RivalTake, time: number): number {
  return take.events[preceding(take.events, time)]?.score ?? 0;
}
