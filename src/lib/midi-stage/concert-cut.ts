import type { ConcertFilmData } from "./concert-film";
import { rallyEnergy } from "./live-performance";
import type { Take } from "./performance-take";
import type { Backing, ReplayAudioOptions, ReplayCheer, ReplayNote, ReplaySegment } from "./replay-audio";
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

export type FilmBacking = (song: Song, take: Take, isCurrent: () => boolean) => Promise<Backing>;

type ReplayCut = {
  chapters: CutChapter[];
  soundtrack: Pick<ReplayAudioOptions, "song" | "notes" | "cheers" | "speed" | "stemMix" | "stomps" | "claps" | "segments">;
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

type Stomp = { time: number; room: string; velocity: number };

function addBreak({ interval, take }: CutChapter, end: number, rate: number, cheers: ReplayCheer[], stomps: Stomp[]) {
  if (!interval) return;
  cheers.push({ time: end, duration: 2.25, intensity: .25 + .75 * interval.energy });
  for (const tap of interval.taps) {
    stomps.push({ time: end + tap.time * rate, velocity: tap.velocity, room: take.venue });
  }
  const fourth = interval.taps[3];
  if (fourth) cheers.push({ time: end + fourth.time * rate, duration: 1.35, intensity: .95 });
}

// Synthesized shows join onto one clock without a restart at each cut. For
// recordings, retain the local chart clock for pitch stretch and stem gain.
export function concertCut(film: Pick<ConcertFilmData, "chapters" | "breaks">, loadBacking?: FilmBacking): ReplayCut {
  const parts = emptyParts();
  const notes: ReplayNote[] = [];
  const cheers: ReplayCheer[] = [];
  const claps: number[] = [];
  const stomps: Stomp[] = [];
  const segments: ReplaySegment[] | undefined = film.chapters.some(({ song }) =>
    song.audioAssetId || song.matching === "rhythm") ? [] : undefined;
  let duration = 0;
  const chapters = film.chapters.map(({ song, take }, index) => {
    const interval = film.breaks[index];
    const rate = take.speed, start = duration, end = start + song.duration / rate;
    const chapter = { song, take, index, start, end, rate, interval };
    duration = end + (interval?.duration ?? 0);
    if (segments) {
      const localCheers = take.cheers.filter(c => c.time >= 0 && c.time < song.duration);
      const localStomps: Stomp[] = [];
      addBreak(chapter, song.duration, rate, localCheers, localStomps);
      segments.push({
        ...singleCut(song, take).soundtrack, start, end: duration, cheers: localCheers, stomps: localStomps,
        loadBacking: loadBacking && song.audioAssetId ? current => loadBacking(song, take, current) : undefined,
      });
      return chapter;
    }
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
    addBreak(chapter, end, 1, cheers, stomps);
    return chapter;
  });
  const song: Song = { id: "concert-film", name: "Full concert", subtitle: "", tag: "", bpm: chapters[0].song.bpm,
    art: "open", original: true, duration, parts, beats: [], sections: [] };
  return { chapters, soundtrack: { song, speed: 1, notes, cheers, stomps, claps, segments } };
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
