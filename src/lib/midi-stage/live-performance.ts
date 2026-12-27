import type { LiveBill, LiveResult } from "./live-set";
import { decodeRiff, LIVE_ID, makeHouseLive } from "./house-encore";
import type { Difficulty, Grade, Song } from "./types";

export type Performance = {
  bill: LiveBill;
  charts: Song[];
  results: LiveResult[];
  phase: "poster" | "playing" | "break" | "bow";
  current?: Song;
  error?: string;
};

export const INTERVAL_SECONDS = 7;

// Freeze the arrangements and order at doors open. A newly earned song
// belongs on the next bill, even when the unlock lands during this show.
export function openDoors(bill: LiveBill, songs: readonly Song[], difficulty: Difficulty): Performance | null {
  const charts: Song[] = [];
  for (const track of bill.tracks) {
    const chart = track.id === LIVE_ID
      ? makeHouseLive(difficulty, decodeRiff(bill.riff) ?? undefined)
      : songs.find(s => s.id === track.id);
    if (!chart) return null;
    charts.push(chart);
  }
  return charts.length ? { bill, charts, phase: "poster", results: [] } : null;
}

export function cueTrack(show: Performance, rallies = 0): Performance {
  if (show.phase === "playing") return show;
  const results = show.phase === "bow" ? [] : show.results.slice();
  const last = results.at(-1);
  if (last && !show.error) results[results.length - 1] = { ...last, energy: rallyEnergy(last.energy, rallies) };
  // A new identity is deliberate even on a retry or when the opener is
  // already selected in Studio. Every new take needs a fresh set of judges.
  return { ...show, phase: "playing", results, current: { ...show.charts[results.length]! }, error: undefined };
}

export function closeTrack(show: Performance, chart: Song, result: LiveResult): Performance {
  if (show.phase !== "playing" || show.current !== chart) return show;
  const results = [...show.results, result];
  return { ...show, results, phase: results.length === show.charts.length ? "bow" : "break" };
}

export function rallyEnergy(energy: number, taps: number) {
  return Math.min(1, energy + .04 * Math.max(0, Math.min(4, taps)));
}

// Give a sparse keys chart the same influence on the audience as four
// dense parts. Only judgments change this meter, never elapsed wall time.
const response: Record<Grade, number> = { perfect: .32, great: .22, good: .1, miss: -.42, extra: -.2, release: -.38 };
export class SetCrowd {
  energy: number;
  readonly opening: { energy: number; targets: number };
  constructor(show: Performance | number, targets: number) {
    this.energy = typeof show === "number" ? show : show.results.at(-1)?.energy ?? .4;
    this.opening = { energy: this.energy, targets: Math.max(1, targets) };
  }
  react(grade: Grade) {
    this.energy = Math.max(.08, Math.min(1, this.energy + response[grade] / this.opening.targets));
  }
}
