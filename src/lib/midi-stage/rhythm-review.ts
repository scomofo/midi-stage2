import { withReviewedAudioPart } from "./audio-part-review.ts";
import type { SharedChart } from "./chart-format.ts";
import { lowerBound } from "./engine.ts";

export type RhythmEdit =
  | { type: "add"; time: number }
  | { type: "move"; index: number; time: number }
  | { type: "delete"; index: number };

export function rhythmHits(chart: SharedChart) {
  return chart.parts.find((part) => part.type === "keys")!.notes;
}

function requireRhythm(chart: SharedChart) {
  if (chart.origin !== "audio-rhythm" || chart.matching !== "rhythm") {
    throw new Error("Choose a one-lane rhythm recording to edit.");
  }
}

export function rhythmTempoError(value: string) {
  const bpm = Number(value);
  return Number.isFinite(bpm) && bpm >= 20 && bpm <= 400 ? "" : "Enter a count-in tempo from 20 to 400 BPM.";
}

export function withRhythmTempo(chart: SharedChart, value: string) {
  requireRhythm(chart);
  const error = rhythmTempoError(value);
  if (error) throw new Error(error);
  const bpm = Number(value);
  return bpm === chart.bpm ? chart : withReviewedAudioPart(chart, "keys", rhythmHits(chart), bpm);
}

/** One recording clock. Times are never quantized to the estimated count-in. */
export function editRhythm(chart: SharedChart, edit: RhythmEdit) {
  requireRhythm(chart);
  const hits = rhythmHits(chart).slice();
  const selected = edit.type === "add" ? undefined : hits[edit.index];
  if (edit.type !== "add") {
    if (!selected || !Number.isInteger(edit.index)) throw new Error("Choose a hit first.");
    hits.splice(edit.index, 1);
  }
  let cursor: number;
  if (edit.type === "delete") {
    if (!hits.length) throw new Error("Keep at least one hit.");
    cursor = hits[Math.min(edit.index, hits.length - 1)]!.time;
  } else {
    const { time } = edit;
    if (!Number.isFinite(time) || time < 0 || time > chart.duration - 0.02 + 1e-8) {
      throw new Error("Leave at least 20 ms before the recording ends.");
    }
    const index = lowerBound(hits, time);
    if (time - (hits[index - 1]?.time ?? -Infinity) < 0.08 - 1e-8 ||
        (hits[index]?.time ?? Infinity) - time < 0.08 - 1e-8) {
      throw new Error("Leave at least 80 ms between hits.");
    }
    hits.splice(index, 0, {
      ...(selected ?? { pitch: 60, velocity: 100 }),
      time,
      duration: Math.max(0.02, Math.min(0.06, chart.duration - time)),
    });
    cursor = time;
  }
  return { chart: withReviewedAudioPart(chart, "keys", hits, chart.bpm), cursor };
}

/** Clicking close to a marker selects its exact time. Gaps stay available for new hits. */
export function rhythmCursor(chart: SharedChart, time: number) {
  const hits = rhythmHits(chart);
  const at = Math.max(0, Math.min(time, chart.duration - 0.02));
  const next = lowerBound(hits, at);
  const before = hits[next - 1]?.time ?? -Infinity;
  const after = hits[next]?.time ?? Infinity;
  const nearest = at - before <= after - at ? before : after;
  return Math.abs(at - nearest) <= 0.035 ? nearest : at;
}
