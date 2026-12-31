import { preceding } from "./concert-cues";
import { songClock } from "./tempo-clock.ts";
import type { Grade, Instrument, Note, Song } from "./types";

export type Stroke = {
  time: number;
  pitch: number;
  pitches?: number[];
  chartTime?: number;
  lane: number;
  grade: "perfect" | "great" | "good";
  count: number;
};
export type Strike = Stroke & { recent?: Stroke[] };
export type Strikes = Partial<Record<Instrument, Strike>>;
export type Recovery = { id: Instrument; time: number };
export type Applause = { level: number; side: number; lift: number };
export type Feature = { id: Instrument; amount: number };

const side = { keys: -1, drums: -0.3, guitar: 0.36, bass: 1 };
const silent: Applause = { level: 0, side: 0, lift: 0 };

// The replay's preparatory gesture must use the same hand, chord and
// stroke number as the live contact. Never modify a saved strike in place.
export function nextStroke(previous: Stroke | undefined, time: number, speed: number, grade: Stroke["grade"],
  pitch: number, lane: number, chartTime?: number): Stroke {
  if (previous && time >= previous.time && time - previous.time < .048 * speed
    && (chartTime == null || chartTime === previous.chartTime)) {
    const pitches = previous.pitches ?? [previous.pitch];
    return pitches.includes(pitch) ? previous : { ...previous, pitches: [...pitches, pitch] };
  }
  return { time, pitch, lane, chartTime, grade, count: (previous?.count ?? 0) + 1 };
}

/** Independent of the screen-space hit effects cleared by a pause. */
export class ConcertPerformance {
  readonly strikes: Strikes = {};
  private readonly missed: Partial<Record<Instrument, number>> = {};
  recovery?: Recovery;
  private time = -Infinity;
  private level = 0;
  private origin = 0;
  private pulse = 0;
  private lastCheer = -Infinity;
  private lastHit = -Infinity;
  private lastLoss = -Infinity;

  sample(t: number, speed: number, enabled = true): Applause {
    if (!enabled || t < this.time || !this.level || !(speed > 0)) return silent;
    const elapsed = (t - this.time) / speed;
    // A short rest between phrases keeps the room engaged. Long breaks
    // return to the ordinary audience animation without a frame timer.
    const level = this.level * Math.exp(-elapsed / 4.8);
    if (level < 0.002) return silent;
    return {
      level,
      side: this.origin,
      lift: this.pulse * Math.exp(-elapsed * 5.5),
    };
  }

  /** Returns the strength of a new applause cue, or zero. Use the raw
   * audible song position, never the player's calibrated judgment delta. */
  play(id: Instrument, t: number, speed: number, grade: Grade, pitch: number, lane: number, demo: boolean, chartTime?: number) {
    if (!Number.isFinite(t) || !(speed > 0)) return 0;
    const hit = grade === "perfect" || grade === "great" || grade === "good";
    if (!demo && t >= 0 && t >= this.time) {
      if (grade === "miss") this.missed[id] = t;
      else if (hit && this.missed[id] !== undefined) {
        // Only acknowledge the player who got back on the beat. A long
        // rest between sections or another player's hit isn't a comeback.
        if (t - this.missed[id] <= 3 * speed && t - (this.recovery?.time ?? -Infinity) >= 1.2 * speed) {
          this.recovery = { id, time: t };
        }
        delete this.missed[id];
      }
    }
    if (hit) {
      const previous = this.strikes[id];
      const next: Strike = nextStroke(previous, t, speed, grade, pitch, lane, chartTime);
      if (next.count === previous?.count) {
        this.strikes[id] = next;
        return 0;
      }
      // A kick mustn't cancel a ringing crash or the other hand's rebound.
      // Strip history from each entry so the window never retains a take.
      if (previous && previous.time >= t - speed) {
        const { recent = [], ...last } = previous;
        next.recent = [...recent.slice(-11).filter(s => s.time >= t - speed), last];
      }
      this.strikes[id] = next;
    }
    if (demo || t < 0 || t < this.time) return 0;
    const current = this.sample(t, speed);
    if (!hit) {
      if (t - this.lastLoss < 0.09 * speed) return 0;
      this.lastLoss = this.time = t;
      this.level = current.level * (grade === "miss" ? 0.63 : 0.79);
      this.pulse = current.lift * 0.35;
      return 0;
    }
    // Hits across the band share one response. Weight by time since the
    // last onset so drum rolls don't fill the room faster than a good riff.
    const space = Math.min(1, (t - this.lastHit) / (0.38 * speed));
    const gain = grade === "perfect" ? 0.23 : grade === "great" ? 0.17 : 0.1;
    this.time = this.lastHit = t;
    this.level = Math.min(1, current.level + gain * space);
    this.origin = current.level ? (this.origin + side[id]) / 2 : side[id];
    this.pulse = Math.max(current.lift, this.level * gain / 0.23);
    if (current.level < 0.62 && this.level >= 0.62 && t - this.lastCheer >= 8 * speed) {
      this.lastCheer = t;
      return this.level;
    }
    return 0;
  }
}

type Shot = { zoom: number; pivot: number; feature?: Feature };
const wide: Shot = { zoom: 1, pivot: 0.5 };
const order: Instrument[] = ["keys", "guitar", "drums", "bass"];
const ease = (v: number) => v * v * (3 - 2 * v);

// A sustained note can outlive many later attacks. Index the latest release
// through each onset once per immutable score or practice slice, so a seek
// into a gap needs only the same binary search as ordinary playback.
const releases = new WeakMap<readonly Note[], Float64Array>();

function latestRelease(notes: readonly Note[], index: number) {
  let ends = releases.get(notes);
  if (!ends) {
    ends = new Float64Array(notes.length);
    let latest = -Infinity;
    for (let i = 0; i < notes.length; i++) {
      const note = notes[i]!;
      latest = Math.max(latest, note.time + note.duration);
      ends[i] = latest;
    }
    releases.set(notes, ends);
  }
  return ends[index]!;
}

// Do not frame a silent instrument. Imported parts can have arbitrary IDs.
function plays(song: Song, id: Instrument, start: number, end: number) {
  return song.parts.some(part => {
    if (part.type !== id) return false;
    const index = preceding(part.notes, start);
    const note = part.notes[index];
    const next = part.notes[index + 1];
    if (next && next.time < end) return true;
    if (note && note.time + note.duration > start) return true;
    return index > 0 && latestRelease(part.notes, index - 1) > start;
  });
}

function chooseLead(song: Song, name: string, start: number, end: number, index: number) {
  if (/chorus|full band|bring it together|outro|finale/i.test(name)) return;
  const lead = /bass|pocket/i.test(name) ? "bass"
    : /drum|breakdown|percussion/i.test(name) ? "drums"
    : /keys|piano|your riff|single notes/i.test(name) ? "keys"
    : /guitar|solo|shred/i.test(name) ? "guitar" : undefined;
  if (lead && plays(song, lead, start, end)) return lead;
  for (let i = 0; i < order.length; i++) {
    const candidate = order[(i + index) % order.length];
    if (plays(song, candidate, start, end)) return candidate;
  }
}

/** Shared musical boundaries for stage blocking and film editing. */
export function concertPhrase(song: Song, t: number, speed: number) {
  if (!(t >= 0 && t < song.duration && speed > 0 && song.bpm > 0)) return;
  const section = preceding(song.sections, t);
  const marker = song.sections[section];
  const from = Math.max(0, marker?.time ?? 0);
  const to = Math.min(song.duration, song.sections[section + 1]?.time ?? song.duration);
  // Anchor shots to the section, never to a moving instantaneous BPM.
  // Merge a short last phrase to avoid a rushed change.
  const clock = songClock(song);
  const firstBeat = clock.beatAt(from);
  const phrase = Math.max(16, clock.beatAt(from + speed * 4) - firstBeat);
  const count = Math.max(1, Math.floor((clock.beatAt(to + 0.0001) - firstBeat) / phrase));
  const slot = Math.min(count - 1, Math.floor((clock.beatAt(t) - firstBeat) / phrase));
  const start = clock.timeAt(firstBeat + slot * phrase);
  const end = slot === count - 1 ? to : clock.timeAt(firstBeat + (slot + 1) * phrase);
  if (end - start < speed * 2.4) return;
  const index = Math.max(0, section) + slot;
  const lead = chooseLead(song, marker?.name ?? "", start, end, index);
  return { start, end, index, lead };
}

/** Frame a phrase at a time. Ease back out for choruses, transitions and
 * the last bar. Sampling any position is independent of previous frames. */
export function concertShot(song: Song, t: number, speed: number, arena: boolean): Shot {
  if (!(t > 0 && t < song.duration && speed > 0 && song.bpm > 0)) return wide;
  const phrase = concertPhrase(song, t, speed);
  if (!phrase) return wide;
  const { start, end, index, lead } = phrase;
  const clock = songClock(song);
  const progress = (t - start) / (end - start);
  const closing = (clock.beatAt(song.duration) - clock.beatAt(t) - 4) / 2;
  const amount = ease(Math.max(0, Math.min(1, progress * 3.3, (1 - progress) * 3.3, closing)));
  if (amount === 0) return wide;
  const drift = (ease(progress) - 0.5) * (index % 2 ? -1 : 1);
  const pivot = lead ? 0.5 + side[lead] * 0.37 + 0.19 * drift : 0.5 + drift * 0.64;
  const zoom = 1 + amount * (lead ? 0.102 : 0.045) * (arena ? 1.2 : 1);
  return { zoom, pivot, feature: lead ? { id: lead, amount } : undefined };
}
