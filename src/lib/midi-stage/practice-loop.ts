import type { PracticeSection } from "./practice";
import type { Song } from "./types";

// Match the boundary tolerance in practiceSong. A beat a few floating-point
// units from the end must not create a nearly zero-length final step.
const BOUNDARY = 1e-8;

/** Exact chart seconds, including any pickup and the final partial beat. */
export function practiceLoopGrid(song: Song): number[] {
  const { duration } = song;
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const times = song.beats.map(beat => beat.time)
    .filter(time => time > BOUNDARY && time < duration - BOUNDARY)
    .sort((a, b) => a - b);
  const grid = [0];
  for (const time of times) {
    if (time - grid[grid.length - 1]! > BOUNDARY) grid.push(time);
  }
  grid.push(duration);
  return grid;
}

// A changed tempo map can move beats inside a loop even if both endpoints
// survive. Read each timestamp's two words in fixed byte order to avoid
// formatting thousands of beats as strings when a handle moves.
function gridRevision(grid: readonly number[]) {
  const stamp = new DataView(new ArrayBuffer(8));
  let revision = 2166136261;
  let previous = -1;
  for (const time of grid) {
    if (!Number.isFinite(time) || time < 0 || time <= previous) return null;
    previous = time;
    stamp.setFloat64(0, time);
    revision = Math.imul(revision ^ stamp.getUint32(0), 16777619);
    revision = Math.imul(revision ^ stamp.getUint32(4), 16777619);
  }
  return (revision >>> 0).toString(36);
}

export function makePracticeLoop(
  grid: readonly number[],
  startIndex: number,
  endIndex: number,
): PracticeSection | null {
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)
    || startIndex < 0 || endIndex <= startIndex || endIndex >= grid.length) return null;
  const revision = gridRevision(grid);
  if (!revision) return null;
  const start = grid[startIndex]!, end = grid[endIndex]!;
  return { id: `loop:${start}:${end}:${revision}`, name: "A–B loop", start, end };
}

/** Rebuild from the current chart. Never round a saved endpoint to a nearby beat. */
export function practiceLoopForId(song: Song, id: string): PracticeSection | null {
  if (!id.startsWith("loop:")) return null;
  const [, start, end] = id.split(":", 3);
  const grid = practiceLoopGrid(song);
  const section = makePracticeLoop(grid, grid.indexOf(Number(start)), grid.indexOf(Number(end)));
  return section?.id === id ? section : null;
}
