import type { ConcertFilmData } from "./concert-film";
import { rallyEnergy } from "./live-performance";
import type { Take } from "./performance-take";
import type { ReplayAudioOptions, ReplayCheer, ReplayNote } from "./replay-audio";
import { emptyParts } from "./song-score";
import type { Note, Song } from "./types";

export type CutChapter = {
  song: Song;
  take: Take;
  index: number;
  start: number;
  end: number;
  rate: number;
  interval?: ConcertFilmData["breaks"][number];
};

type ReplayCut = {
  chapters: CutChapter[];
  soundtrack: Pick<ReplayAudioOptions, "song" | "notes" | "cheers" | "speed" | "stemMix" | "stomps" | "claps">;
};

// Ordinary saved takes retain their original chart clock and backing loader.
export function singleCut(song: Song, take: Take): ReplayCut {
  return {
    chapters: [{ song, take, start: 0, end: song.duration, rate: 1, index: 0 }],
    soundtrack: { song, notes: take.notes, cheers: take.cheers, speed: take.speed, stemMix: take.mix,
      claps: take.ovations?.flatMap(cue => cue.beats) },
  };
}

// A performance can start a little early or finish in the judgment grace
// period. Keep every note inside its own chapter, even next to a skipped break.
function appendNotes<T extends Note>(out: T[], source: readonly T[], chapter: CutChapter) {
  for (const note of source) {
    if (note.time >= chapter.song.duration) continue;
    const onset = Math.max(0, note.time);
    const release = Math.min(chapter.song.duration, note.time + note.duration);
    out.push({ ...note, time: chapter.start + onset / chapter.rate,
      duration: Math.max(0, release - onset) / chapter.rate });
  }
}

// Tour charts have four built-in instrumental parts. Join them on one Web
// Audio clock, in seconds, so there is no stop, decode or restart at a cut.
// The same scheduler as single takes replaces played parts with actual inputs.
export function concertCut(film: Pick<ConcertFilmData, "chapters" | "breaks">): ReplayCut {
  const parts = emptyParts();
  const notes: ReplayNote[] = [];
  const cheers: ReplayCheer[] = [];
  const claps: number[] = [];
  const stomps: { time: number; room: string; velocity: number }[] = [];
  let duration = 0;
  const chapters = film.chapters.map(({ song, take }, index) => {
    const interval = film.breaks[index];
    const rate = take.speed, start = duration, end = start + song.duration / rate;
    const chapter = { song, take, index, start, end, rate, interval };
    duration = end + (interval?.duration ?? 0);
    for (const part of song.parts) {
      const target = parts.find(p => p.type === part.type)!;
      appendNotes(target.notes, part.notes, chapter);
    }
    appendNotes(notes, take.notes, chapter);
    for (const cue of take.ovations ?? []) {
      for (const beat of cue.beats) claps.push(start + beat / rate);
    }
    for (const cue of take.cheers) {
      if (cue.time >= 0 && cue.time < song.duration) cheers.push({ ...cue, time: start + cue.time / rate });
    }
    if (interval) {
      cheers.push({ time: end, duration: 2.25, intensity: .25 + .75 * interval.energy });
      for (const tap of interval.taps) {
        stomps.push({ time: end + tap.time, velocity: tap.velocity, room: take.venue });
      }
      const fourth = interval.taps[3];
      if (fourth) cheers.push({ time: end + fourth.time, duration: 1.35, intensity: .95 });
    }
    return chapter;
  });
  const song: Song = { ...chapters[0].song, id: "concert-film", duration, parts, beats: [], sections: [] };
  return { chapters, soundtrack: { song, speed: 1, notes, cheers, stomps, claps } };
}

// A seek to a chapter boundary belongs to the new song. While the audience
// answers, hold the closing frame and reconstruct only the taps heard so far.
export function cutAt(cut: ReplayCut, position: number) {
  let i = cut.chapters.length - 1;
  while (i > 0 && cut.chapters[i].start > position) i--;
  const chapter = cut.chapters[i];
  const { interval, start, end, rate, song } = chapter;
  const time = position >= end ? song.duration : Math.max(0, (position - start) * rate);
  if (!interval || position < end) return { chapter, time };
  let taps = 0;
  for (const tap of interval.taps) if (end + tap.time <= position) taps++;
  return { chapter, time, bridge: { elapsed: position - end, duration: interval.duration, taps,
    energy: rallyEnergy(interval.energy, taps) } };
}
