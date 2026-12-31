import { songClock } from "./tempo-clock";
import type { Instrument, Song } from "./types";

type Starts = Record<Instrument, number>;
type Opening = { starts: Starts; next: number; last: number };
const openings = new WeakMap<Song, Opening | null>();

// Read the earliest attack across all tracks of the same instrument.
// A pickup or a loosely played chord isn't a series of entrances.
function plan(song: Song): Opening | null {
  if (song.matching === "rhythm") return null;
  const starts: Starts = { keys: Infinity, drums: Infinity, guitar: Infinity, bass: Infinity };
  for (const part of song.parts) {
    const note = part.notes[0];
    if (note && note.time >= 0 && note.time < song.duration) {
      starts[part.type] = Math.min(note.time, starts[part.type]);
    }
  }
  const first = Math.min(...Object.values(starts));
  if (first > 1.5) return null;
  const clock = songClock(song);
  const limit = Math.min(6.25, clock.timeAt(clock.beatAt(first) + 12));
  const entries = Object.values(starts).filter(t => t <= limit + 1e-6);
  const last = Math.max(...entries);
  if (last - first < 1) return null;
  const next = Math.min(...entries.filter(t => t > first + .1));
  return { starts, next, last };
}

// Reserve one uninterrupted wide. Never displace a two-shot or cut
// a reveal in half to get to the last four beats.
export function openingHold(song: Song, speed: number, finish: number) {
  let opening = openings.get(song);
  if (opening === undefined) {
    opening = plan(song);
    openings.set(song, opening);
  }
  if (!opening) return;
  const end = Math.max(2.1 * speed, opening.last + 1.05 * speed);
  if (end <= finish) return { end, opening };
}

function ease(n: number) {
  const t = Math.min(1, Math.max(0, n));
  return t * t * (3 - 2 * t);
}

export function openingAt({ starts, next }: Opening, time: number, speed: number, end: number) {
  // Ease back to ordinary stage light before the next shot. The warm
  // key rises just ahead of the attack and relaxes as the part settles.
  const mix = ease((end - time) / (.66 * speed));
  const initial = ease(((next - time) / speed + .45) / .72);
  function lamp(start: number) {
    const age = (time - start) / speed;
    const up = start === 0 ? 1 : ease((age + .38) / .48);
    const key = up * (.52 + .48 * Math.max(.76 * initial, ease((1.14 - age) / .95)));
    return { key: key * mix, shade: (1 - up) * mix };
  }
  return { mix, keys: lamp(starts.keys), drums: lamp(starts.drums),
    guitar: lamp(starts.guitar), bass: lamp(starts.bass) };
}
