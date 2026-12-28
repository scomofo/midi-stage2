import type { Instrument, Song } from "./types";
import { beatPhase, tempoAt } from "./tempo-clock.ts";

export type MusicEnergy = { level: number; bass: number };
export type ConcertCue = {
  clock: number;
  beatPosition: number;
  pulse: number;
  drive: number;
  lift: number;
  bass: number;
  level: number;
  primary: string;
  secondary: string;
  sectionProgress: number | null;
};

export type OverdriveCue = { level: number; phase: number | null };
export type CrowdReaction = { kind: "streak" | "overdrive"; time: number; strength: number };

const CROWD_STREAKS = new Map([
  [10, 0.4], [25, 0.62], [50, 0.78], [100, 0.9], [200, 1],
]);

// Beam aperture follows chart language, never an inferred boost or a scoring event.
// A single unrecognized section (common for recordings) gets a slow bar cycle.
function aperture(name: string | undefined, index: number, beat: number, single: boolean) {
  const label = name?.toUpperCase() ?? "";
  if (/FINAL CHORUS|FINAL OVERDRIVE|BRING IT HOME/.test(label)) return 1;
  if (/CHORUS|TURN IT UP|BRING IT TOGETHER/.test(label)) return 0.89;
  if (/BRIDGE|BREAKDOWN|OUTRO/.test(label)) return 0.08;
  if (/SOLO|RIFF/.test(label)) return 0.65;
  if (/VERSE|POCKET/.test(label)) return 0.4;
  if (/INTRO|SINGLE NOTES/.test(label)) return 0.2;
  return single ? 0.4 - 0.16 * Math.cos(beat * Math.PI / 8) : [0.3, 0.56, 0.8, 0.42][index % 4]!;
}

const LOOKS = [
  ["#8fd4c4", "#c4a882"],
  ["#8aa4c4", "#d4b08a"],
  ["#d4b08a", "#8fd4c4"],
] as const;

export function preceding<T extends { time: number }>(items: readonly T[], time: number) {
  let lo = 0;
  let hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (items[mid]!.time <= time) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

function blend(from: string, to: string, amount: number) {
  const a = parseInt(from.slice(1), 16);
  const b = parseInt(to.slice(1), 16);
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - amount) + ((b >> shift) & 255) * amount);
  return `#${((channel(16) << 16) | (channel(8) << 8) | channel(0)).toString(16).padStart(6, "0")}`;
}

function sectionTransitionProgress(song: Pick<Song, "bpm" | "beats" | "sections" | "tempoMap">, section: number, time: number) {
  const marker = song.sections[section];
  if (section === 0 || !marker) return null;
  const elapsed = time - marker.time;
  if (elapsed <= 0 || elapsed >= 1.6) return null;

  // Lock the duration to the tempo at the marker so a later tempo change
  // cannot move the light backwards or restart a finished sweep.
  const index = preceding(song.beats, marker.time);
  const beat = song.beats[index];
  const nextBeat = song.beats[index + 1];
  const beatLength = beat && nextBeat && nextBeat.time > beat.time ? nextBeat.time - beat.time : 60 / tempoAt(song, marker.time);
  const nextSection = song.sections[section + 1];
  const available = nextSection ? nextSection.time - marker.time : Infinity;
  const duration = Math.min(1.6, Math.max(0.7, beatLength * 2), available);
  return duration >= 0.45 && elapsed < duration ? elapsed / duration : null;
}

/** Pure song-time choreography: seeking/resuming reproduces the same light cue.
 * Quiet modes have no beat, section or audio animation. Section looks follow
 * existing chart markers; this does not infer a chorus from an audio recording.
 */
export function concertCue(song: Pick<Song, "bpm" | "beats" | "sections" | "tempoMap">, time: number, quiet: boolean, music?: MusicEnergy): ConcertCue {
  const rest: ConcertCue = { clock: 0, beatPosition: 0, pulse: 0, drive: 0, lift: 0.26, bass: 0, level: 0, primary: LOOKS[0][0], secondary: LOOKS[0][1], sectionProgress: null };
  if (quiet || time < 0) return rest;
  const index = preceding(song.beats, time);
  const beat = song.beats[index];
  const next = song.beats[index + 1];
  const duration = beat && next && next.time > beat.time ? next.time - beat.time : 60 / tempoAt(song, time);
  const phase = beat ? Math.max(0, beatPhase(song, time, beat.time, next?.time)) : 0;
  const pulse = beat && phase < 1 ? Math.exp(-phase * 7) * (beat.bar ? 1 : 0.62) : 0;
  const section = Math.max(0, preceding(song.sections, time));
  const look = LOOKS[section % LOOKS.length]!;
  const previous = LOOKS[Math.max(0, section - 1) % LOOKS.length]!;
  const progress = Math.min(1, Math.max(0, (time - (song.sections[section]?.time ?? 0)) / Math.max(duration * 2, 0.5)));
  const fade = progress * progress * (3 - 2 * progress);
  const safe = (n: number) => Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
  const beatPosition = index < 0 ? 0 : index + phase;
  const target = aperture(song.sections[section]?.name, section, beatPosition, song.sections.length < 2);
  const start = section > 0 ? aperture(song.sections[section - 1]?.name, section - 1, beatPosition, false) : target;
  return {
    clock: time,
    beatPosition,
    lift: start + (target - start) * fade,
    bass: safe(music?.bass ?? 0),
    level: safe(music?.level ?? 0),
    pulse,
    drive: Math.min(1, pulse * 0.25 + safe(music?.bass ?? 0) * 0.45 + safe(music?.level ?? 0) * 0.3),
    primary: blend(previous[0], look[0], fade),
    secondary: blend(previous[1], look[1], fade),
    sectionProgress: sectionTransitionProgress(song, section, time),
  };
}

/** Keep the boost look tied to song position, including across pause and resume. */
export function overdriveCue(beatPosition: number, charge: number, quiet: boolean, lights: number): OverdriveCue {
  const remaining = Math.min(100, Math.max(0, Number.isFinite(charge) ? charge : 0)) / 100;
  const level = lights * (quiet ? 0.36 : 0.48 + 0.52 * remaining);
  const beat = Number.isFinite(beatPosition) ? Math.max(0, beatPosition) : 0;
  return { level, phase: quiet ? null : (beat % 2) / 2 };
}

export function nextCrowdReaction(
  current: CrowdReaction | null, kind: CrowdReaction["kind"], time: number, speed: number, combo = 0,
): CrowdReaction | null {
  const strength = kind === "overdrive" ? 1 : CROWD_STREAKS.get(combo) ?? 0;
  if (!strength || !Number.isFinite(time) || time < 0) return current;
  const since = current ? (time - current.time) / speed : Infinity;
  // A cluster of multi-player milestones plays as one wave. Let a stronger
  // streak or Overdrive take over and give an Overdrive wave room to peak.
  const interval = current?.kind === "overdrive" ? 1.2 : 0.6;
  if (kind === "streak" && current && current.strength >= strength && since >= 0 && since < interval) return current;
  return { kind, time, strength };
}

export function crowdWave(reaction: CrowdReaction, elapsed: number, delay: number): number {
  const length = reaction.kind === "overdrive" ? 1.7 : 1.25;
  const progress = (elapsed - delay) / length;
  if (!(progress > 0 && progress < 1)) return 0;
  // A quick lift, then a longer settle into the room's normal motion.
  const phase = progress < 0.25 ? progress * 2 : 0.5 + (progress - 0.25) / 1.5;
  return reaction.strength * Math.sin(Math.PI * phase) ** 2;
}

/** Small poses rotate and compress around the feet while following the beat grid. */
export function performerPose(instrument: Instrument, beat: number, strike: number) {
  const beatAngle = beat * Math.PI * 2;
  const response = strike * strike;
  switch (instrument) {
    case "keys":
      return { lean: Math.sin(beatAngle) * 0.012 + response * 0.017, scaleX: 1, scaleY: 1 - response * 0.021 };
    case "drums":
      return { lean: Math.sin(beatAngle * 2) * 0.008, scaleX: 1 + response * 0.025, scaleY: 1 - Math.cos(beatAngle) ** 4 * 0.012 - response * 0.038 };
    case "guitar":
      return { lean: Math.sin(beatAngle * 0.5) * 0.019 - response * 0.03, scaleX: 1, scaleY: 1 + response * 0.012 };
    case "bass":
      return { lean: Math.sin(beatAngle * 0.25) * 0.016 + response * 0.018, scaleX: 1 + response * 0.013, scaleY: 1 - response * 0.026 };
  }
}
