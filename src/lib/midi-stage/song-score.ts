import { INSTRUMENTS, type Difficulty, type Harmony, type Instrument, type Part, type Song } from "./types";

export const LABELS: Record<Instrument, string> = {
  drums: "Drums",
  keys: "Keys",
  guitar: "Guitar",
  bass: "Bass",
};

export function emptyParts(): Part[] {
  return INSTRUMENTS.map((type, i) => ({
    id: type,
    name: LABELS[type],
    type,
    channel: type === "drums" ? 10 : i,
    notes: [],
  }));
}

export function beats(duration: number, beat: number) {
  const out: Song["beats"] = [];
  for (let t = 0, i = 0; t <= duration + 1e-6; t += beat, i++) {
    out.push({ time: t, bar: i % 4 === 0 });
  }
  return out;
}

// A bar is one chord in 4/4. Parts use offsets in beats from its downbeat.
// Keep absolute beat positions until the final conversion to the audio clock.
type Chord = [name: string, roman: string, bassPitch: number];
type Section = [name: string, chords: Chord[]];
type Play = (beat: number, pitch: number | number[], length: number, velocity?: number) => void;
type Bar = {
  section: string;
  index: number;
  root: number;
  last: boolean;
  keys: Play;
  guitar: Play;
  bass: Play;
  drum: (beat: number, pitch: number, velocity: number) => void;
};

export function scoreBandSong(
  song: Pick<Song, "id" | "name" | "bpm" | "tag" | "key" | "subtitle" | "art">,
  difficulty: Difficulty,
  descriptions: Record<Difficulty, string>,
  form: Section[],
  play: (bar: Bar) => void,
): Song {
  const beat = 60 / song.bpm;
  const parts = emptyParts();
  const sections: Song["sections"] = [];
  const harmony: Harmony[] = [];
  let start = 0;
  const voice = (instrument: Instrument): Play => {
    const part = parts.find((part) => part.type === instrument)!;
    return (offset, pitch, length, velocity = 88) => {
      for (const note of Array.isArray(pitch) ? pitch : [pitch]) {
        part.notes.push({ time: (start + offset) * beat, pitch: note, duration: length * beat, velocity });
      }
    };
  };
  const keys = voice("keys"), guitar = voice("guitar"), bass = voice("bass"), kit = voice("drums");
  const drum = (offset: number, pitch: number, velocity: number) => kit(offset, pitch, 0.12, velocity);
  for (const [section, chords] of form) {
    sections.push({ name: section, time: start * beat });
    chords.forEach(([name, roman, root], index) => {
      harmony.push({ name, roman, time: start * beat, duration: 4 * beat });
      play({ section, index, root, last: index === chords.length - 1, keys, guitar, bass, drum });
      start += 4;
    });
  }
  for (const part of parts) part.notes.sort((a, b) => a.time - b.time || a.pitch - b.pitch);
  return {
    ...song,
    duration: start * beat,
    beats: beats(start * beat, beat),
    sections,
    parts,
    harmony,
    original: true,
    arrangement: difficulty,
    arrangementDescription: descriptions[difficulty],
  };
}

export type { Bar, Chord };
