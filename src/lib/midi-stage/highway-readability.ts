import { lowerBound } from "./engine";
import type { ChartNote } from "./types.ts";

export type HighwayReadability = {
  visibleDensity: number;
  attackScale: number;
  sustainScale: number;
  showChordLabels: boolean;
};

/** makeChart sorts by time, so adjacent buckets contain all simultaneous attacks. */
export function highwayReadability(
  notes: Pick<ChartNote, "time" | "state">[], now: number, speed: number,
): HighwayReadability {
  const windowSeconds = Math.max(1.2, 2.8 * speed);
  let previous: number | undefined;
  let onsets = 0;
  for (let i = lowerBound(notes, now - 0.15); i < notes.length; i++) {
    const note = notes[i]!;
    if (note.time > now + windowSeconds) break;
    if (note.state !== 0) continue;
    const bucket = Math.round(note.time / 0.035);
    if (bucket !== previous) onsets++;
    previous = bucket;
  }
  const visibleDensity = onsets / windowSeconds;
  if (visibleDensity >= 10) return { visibleDensity, attackScale: 0.84, sustainScale: 0.82, showChordLabels: false };
  if (visibleDensity >= 7) return { visibleDensity, attackScale: 0.92, sustainScale: 0.9, showChordLabels: true };
  return { visibleDensity, attackScale: 1, sustainScale: 1, showChordLabels: true };
}

export function sectionApproach(
  sections: Array<{ time: number; name: string }>,
  now: number,
  horizon = 4,
): { name: string; seconds: number } | null {
  const next = sections.find((section) => section.time > now + 0.05 && section.time <= now + horizon);
  return next ? { name: next.name, seconds: next.time - now } : null;
}
