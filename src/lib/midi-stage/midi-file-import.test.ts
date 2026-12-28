import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { importMidiFile, MidiFileImportError } from "./midi-file-import.ts";
import { parseSharedChartText, serializeSharedChart, sharedChartToSong, validateSharedChart } from "./chart-format.ts";
import { practiceSections } from "./practice.ts";

// Build raw Standard MIDI bytes, independently of the parser dependency.
const u16 = (value: number) => [value >>> 8 & 255, value & 255];
const u32 = (value: number) => [value >>> 24 & 255, value >>> 16 & 255, value >>> 8 & 255, value & 255];
function vlq(value: number) {
  const out = [value & 127];
  while ((value = Math.floor(value / 128))) out.unshift((value & 127) | 128);
  return out;
}
const event = (delta: number, ...bytes: number[]) => [...vlq(delta), ...bytes];
const end = (delta = 0) => event(delta, 0xff, 0x2f, 0);
const tempo = (value = 500000, delta = 0) => event(delta, 0xff, 0x51, 3, value >>> 16 & 255, value >>> 8 & 255, value & 255);
const name = (text: string) => event(0, 0xff, 3, ...vlq(text.length), ...Array.from(text, (c) => c.charCodeAt(0)));
const marker = (delta: number, text: string) => event(delta, 0xff, 6, ...vlq(text.length), ...Array.from(text, (c) => c.charCodeAt(0)));
function midi(tracks: number[][], format = tracks.length === 1 ? 0 : 1, division = 480) {
  const bytes = [77, 84, 104, 100, ...u32(6), ...u16(format), ...u16(tracks.length), ...u16(division)];
  for (const track of tracks) {
    bytes.push(77, 84, 114, 107, ...u32(track.length));
    for (const byte of track) bytes.push(byte);
  }
  return Uint8Array.from(bytes);
}
const melody = () => [...event(0, 0x90, 60, 100), ...event(480, 0x80, 60, 0), ...end()];
const part = (result: ReturnType<typeof importMidiFile>, type: string) => result.chart.parts.find((p) => p.type === type)!.notes;

describe("Standard MIDI import", () => {
  it("imports format 0 tempo, polyphony, velocities, and key-release timing into a canonical chart", () => {
    const bytes = midi([[
      ...name("Evening rehearsal"), ...tempo(600000),
      ...event(0, 0x90, 60, 80), ...event(0, 0x90, 64, 127),
      ...event(480, 0x80, 60, 0), ...event(240, 0x80, 64, 0), ...end(),
    ]]);
    const result = importMidiFile(bytes, "ignored.mid");
    assert.equal(result.chart.title, "Evening rehearsal");
    assert.equal(result.chart.bpm, 100);
    assert.deepEqual(part(result, "keys"), [
      { time: 0, duration: 0.6, pitch: 60, velocity: 80 },
      { time: 0, duration: 0.9, pitch: 64, velocity: 127 },
    ]);
    assert.deepEqual(result.chart, validateSharedChart(result.chart));
    assert.deepEqual(result.warnings, []);
    const song = sharedChartToSong(result.chart);
    assert.equal(song.beats[1].time, 0.6);
    assert.equal(song.sections[0].name, "Evening rehearsal");
  });

  it("handles running status and velocity-zero note-off at the default 120 BPM", () => {
    const bytes = midi([[
      ...event(0, 0x90, 60, 70), ...event(240, 64, 90),
      ...event(240, 60, 0), ...event(240, 64, 0), ...end(),
    ]]);
    const result = importMidiFile(bytes, "Running.midi");
    assert.deepEqual(part(result, "keys"), [
      { time: 0, duration: 0.5, pitch: 60, velocity: 70 },
      { time: 0.25, duration: 0.5, pitch: 64, velocity: 90 },
    ]);
    assert.equal(result.chart.title, "Running");
    assert.match(result.warnings.join(" "), /120 BPM/);
  });

  it("groups format 1 General MIDI programs and channel 10 percussion into the four parts", () => {
    const bytes = midi([
      [...tempo(), ...end()],
      [...event(0, 0xc0, 24), ...event(0, 0x90, 60, 90), ...event(480, 0x80, 60, 0), ...end()],
      [...event(0, 0xc1, 39), ...event(0, 0x91, 36, 100), ...event(480, 0x81, 36, 0), ...end()],
      [...event(0, 0xc2, 48), ...event(0, 0x92, 67, 110), ...event(480, 0x82, 67, 0), ...end()],
      [...event(0, 0x99, 36, 127), ...event(0, 0x99, 54, 80), ...event(120, 0x89, 36, 0), ...event(0, 0x89, 54, 0), ...end()],
    ]);
    const result = importMidiFile(bytes, "Band.mid");
    for (const type of ["drums", "keys", "guitar", "bass"]) assert.equal(part(result, type).length, 1);
    assert.equal(part(result, "drums")[0].pitch, 36);
    assert.equal(part(result, "bass")[0].pitch, 36);
    assert.match(result.warnings.join(" "), /1 percussion note was skipped/);
    assert.match(result.warnings.join(" "), /mapped to Keys/);
  });

  it("merges melodic tracks without dropping chords or overlapping repeated pitches", () => {
    const result = importMidiFile(midi([
      [...tempo(), ...event(0, 0x90, 60, 80), ...event(240, 0x90, 60, 90), ...event(240, 0x80, 60, 0), ...event(240, 0x80, 60, 0), ...end()],
      [...event(0, 0x91, 64, 100), ...event(960, 0x81, 64, 0), ...end()],
    ]), "Chords.mid");
    assert.deepEqual(part(result, "keys"), [
      { time: 0, duration: 0.5, pitch: 60, velocity: 80 },
      { time: 0, duration: 1, pitch: 64, velocity: 100 },
      { time: 0.25, duration: 0.5, pitch: 60, velocity: 90 },
    ]);
  });

  it("keeps a held note assigned to its original program after a program change", () => {
    const result = importMidiFile(midi([[
      ...tempo(), ...event(0, 0xc0, 31), ...event(0, 0x90, 60, 80),
      ...event(240, 0xc0, 32), ...event(0, 0x90, 36, 90),
      ...event(240, 0x80, 60, 0), ...event(0, 0x80, 36, 0), ...end(),
    ]]), "Programs.mid");
    assert.equal(part(result, "guitar")[0].duration, 0.5);
    assert.equal(part(result, "bass")[0].duration, 0.25);
  });

  it("closes unreleased notes at the track end and keeps short notes playable", () => {
    const result = importMidiFile(midi([[
      ...tempo(), ...event(0, 0x90, 60, 100), ...event(0, 0x80, 60, 0),
      ...event(0, 0x90, 64, 100), ...end(480),
    ]]), "Release.mid");
    assert.equal(part(result, "keys")[0].duration, 0.02);
    assert.equal(part(result, "keys")[1].duration, 0.5);
    assert.match(result.warnings.join(" "), /1 note had no release/);
  });

  it("reports pedal, bend, and meter limitations without altering authored note timing", () => {
    const result = importMidiFile(midi([[
      ...tempo(), ...event(0, 0xb0, 64, 127), ...event(0, 0xe0, 127, 127),
      ...event(0, 0xff, 0x58, 4, 3, 2, 24, 8), ...melody(),
    ]]), "Expression.mid");
    assert.equal(part(result, "keys")[0].duration, 0.5);
    assert.match(result.warnings.join(" "), /Sustain pedal/);
    assert.match(result.warnings.join(" "), /Pitch bends/);
    assert.match(result.warnings.join(" "), /4\/4/);
  });

  it("uses a deterministic content ID and sanitizes title metadata and filename fallbacks", () => {
    const bytes = midi([[...name("  My\0song\n  "), ...melody()]]);
    const first = importMidiFile(bytes, "first.mid");
    const second = importMidiFile(bytes, "renamed.mid");
    assert.equal(first.chart.id, second.chart.id);
    assert.match(first.chart.id, /^chart-midi-[0-9a-f]{16}$/);
    assert.equal(first.chart.title, "My song");
    const alternate = midi([[...name("Other song"), ...melody()]]);
    assert.notEqual(first.chart.id, importMidiFile(alternate, "first.mid").chart.id);
    assert.equal(importMidiFile(midi([melody()]), "C:\\music\\Evening.midi").chart.title, "Evening");
  });
});

describe("MIDI tempo changes", () => {
  it("integrates a format 0 hold across two changes between beats, including a delayed first tempo", () => {
    const result = importMidiFile(midi([[
      ...event(0, 0x90, 60, 90),
      ...tempo(1000000, 240), // halfway through beat 1, at 0.25s
      ...event(240, 0x90, 64, 80),
      ...tempo(250000, 240), // halfway through beat 2, at 1.25s
      ...event(240, 0x80, 60, 0), ...event(480, 0x80, 64, 0), ...end(),
    ]]), "Changes.mid");
    assert.equal(result.chart.bpm, 120);
    assert.match(result.warnings.join(" "), /120 BPM/);
    assert.deepEqual(result.chart.tempoMap, [
      { time: 0, bpm: 120 }, { time: 0.25, bpm: 60 }, { time: 1.25, bpm: 240 },
    ]);
    assert.deepEqual(part(result, "keys"), [
      { time: 0, duration: 1.375, pitch: 60, velocity: 90 },
      { time: 0.75, duration: 0.875, pitch: 64, velocity: 80 },
    ]);
    assert.equal(result.chart.duration, 2.125);
    assert.deepEqual(sharedChartToSong(result.chart).beats.map((b) => b.time), [0, 0.75, 1.375, 1.625, 1.875, 2.125]);
    assert.deepEqual(parseSharedChartText(serializeSharedChart(result.chart)), result.chart);
  });

  it("uses one clock across format 1 tracks and closes dangling notes at their own track end", () => {
    const result = importMidiFile(midi([
      [...tempo(1000000), ...tempo(500000, 96), ...tempo(250000, 96), ...end(192)],
      [...event(48, 0x90, 62, 85), ...end(192)],
      [...event(0, 0xc1, 32), ...event(96, 0x91, 38, 105), ...event(192, 0x81, 38, 0), ...end()],
      [...event(192, 0x99, 36, 127), ...event(24, 0x89, 36, 0), ...end()],
    ], 1, 96), "Band.mid");
    assert.equal(result.chart.bpm, 60);
    assert.deepEqual(part(result, "keys")[0], { time: 0.5, duration: 1.125, pitch: 62, velocity: 85 });
    assert.deepEqual(part(result, "bass")[0], { time: 1, duration: 0.75, pitch: 38, velocity: 105 });
    assert.equal(part(result, "drums")[0].time, 1.5);
    assert.equal(result.chart.duration, 2.25);
    assert.match(result.warnings.join(" "), /1 note had no release/);
  });

  it("takes the last event at a tick, drops redundant changes and trims the conductor's silent tail", () => {
    const result = importMidiFile(midi([
      [...tempo(750000), ...tempo(600000, 480), ...tempo(1000000, 480), ...tempo(250000, 4800), ...end()],
      [...tempo(1000000), ...tempo(500000), ...tempo(500000, 480), ...tempo(500000, 960), ...end()],
      [...event(0, 0x90, 64, 80), ...event(1920, 0x80, 64, 0), ...end()],
    ]), "Conductor.mid");
    assert.deepEqual(result.chart.tempoMap, [{ time: 0, bpm: 120 }, { time: 1, bpm: 60 }, { time: 2, bpm: 120 }]);
    assert.equal(part(result, "keys")[0].duration, 2.5);
    assert.deepEqual(result.warnings, []);
  });

  it("maps named markers onto practice boundaries, excluding blank, duplicate and ending labels", () => {
    const result = importMidiFile(midi([
      [...tempo(), ...tempo(1000000, 480), ...end()],
      [...marker(0, "   "), ...marker(480, "  A\0part  "), ...marker(0, "duplicate"),
        ...marker(960, "Chorus"), ...marker(480, "End"), ...end()],
      [...event(0, 0x90, 64, 100), ...event(1920, 0x80, 64, 0), ...end()],
    ]), "Practice.mid");
    const sections = practiceSections(sharedChartToSong(result.chart));
    assert.deepEqual(sections.map((s) => [s.name, s.start, s.end]), [
      ["Intro", 0, 0.5], ["A part", 0.5, 2.5], ["Chorus", 2.5, 4],
    ]);
  });

  it("keeps beat-by-beat marker dumps out of the section picker", () => {
    const labels = Array.from({ length: 513 }, () => marker(480, "Beat")).flat();
    const result = importMidiFile(midi([[...labels, ...end()], [...event(0, 0x90, 64, 100), ...end(514 * 480)]]), "Markers.mid");
    assert.deepEqual(result.chart.sections, [{ time: 0, name: "Markers" }]);
    assert.match(result.warnings.join(" "), /eight-bar/);
  });

  it("preserves the original constant-tempo floating-point timing for saved identities", () => {
    const step = 531043 / 1000000 / 480;
    const result = importMidiFile(midi([[
      ...tempo(531043), ...event(487, 0x90, 62, 100), ...tempo(531043, 240), ...event(640, 0x80, 62, 0), ...end(),
    ]]), "Constant.mid");
    assert.equal(result.chart.tempoMap.length, 1);
    assert.equal(part(result, "keys")[0].time, 487 * step);
    assert.equal(part(result, "keys")[0].duration, 880 * step);
  });
});

describe("MIDI import boundaries", () => {
  it("validates every tempo even when a later event at the same tick overrides it", () => {
    assert.throws(() => importMidiFile(midi([[...tempo(6000000), ...melody()]]), "Slow.mid"), /20 and 400/);
    assert.throws(() => importMidiFile(midi([[...tempo(0), ...melody()]]), "Zero.mid"), /20 and 400/);
    assert.throws(() => importMidiFile(midi([[...tempo(), ...tempo(149999, 480), ...tempo(), ...melody()]]), "Fast.mid"), /20 and 400/);
  });

  it("uses the whole tempo map for the one-hour limit, including silent tracks", () => {
    const changes = [...tempo(500000), ...tempo(1000000, 960)]; // one second, then one beat per second
    const exact = [...changes, ...end(3599 * 480)];
    assert.doesNotThrow(() => importMidiFile(midi([exact, melody()]), "Limit.mid"));
    const tooLong = [...changes, ...end(3599 * 480 + 1)];
    assert.throws(() => importMidiFile(midi([tooLong, melody()]), "Long.mid"), /one hour/);
    // A PPQ of 75 puts the floating-point end time a fraction of a nanosecond past the hour.
    assert.doesNotThrow(() => importMidiFile(midi([[...event(0, 0x90, 60, 100), ...end(7200 * 75)]], 0, 75), "Limit.mid"));
  });

  it("bounds effective tempo points while allowing dense automation", () => {
    const track = [...event(0, 0x90, 60, 90)];
    for (let i = 0; i < 20000; i++) track.push(...tempo(i % 2 ? 250000 : 500000, i === 0 ? 0 : 1));
    track.push(...tempo(250000), ...event(1, 0x80, 60, 0), ...end());
    const result = importMidiFile(midi([track]), "Ramp.mid");
    assert.equal(result.chart.tempoMap.length, 20000);
    assert.equal(part(result, "keys")[0].duration, 15.625);
    assert.throws(() => importMidiFile(midi([track, [...tempo(500000, 20000), ...end()]]), "Dense.mid"), /20,000/);
  });

  it("rejects format 2, SMPTE timing, missing timing resolution, and empty songs", () => {
    assert.throws(() => importMidiFile(midi([melody()], 2), "Type2.mid"), /format 2/);
    assert.throws(() => importMidiFile(midi([melody()], 0, 0xe728), "SMPTE.mid"), /SMPTE/);
    assert.throws(() => importMidiFile(midi([melody()], 0, 0), "Broken.mid"), /timing resolution/);
    assert.throws(() => importMidiFile(midi([[...tempo(), ...end()]]), "Empty.mid"), /no playable notes/);
    assert.throws(() => importMidiFile(midi([[...event(0, 0x99, 54, 80), ...event(240, 0x89, 54, 0), ...end()]]), "Percussion.mid"), /no playable notes/);
  });

  it("rejects malformed and truncated raw byte streams with readable import errors", () => {
    const valid = midi([melody()]);
    const inputs = [
      new Uint8Array(), Uint8Array.from([1, 2, 3]),
      valid.slice(0, -1),
      midi([[...event(0, 0x90, 60), ...end()]]),
      midi([[...event(0, 60, 100), ...end()]]),
      midi([[0x80, 0x80, 0x80, 0x80, 0, ...end()]]),
      midi([[...event(0, 0xff, 3, 30, 65), ...end()]]),
      midi([[...event(0, 0x90, 60, 100)]]),
      midi([[...end(), ...event(0, 0x90, 60, 100)]]),
    ];
    for (const data of inputs) assert.throws(() => importMidiFile(data, "Broken.mid"), MidiFileImportError);
  });

  it("bounds file size, note count, event count, text metadata, and song duration", () => {
    assert.throws(() => importMidiFile(new Uint8Array(4 * 1024 * 1024 + 1), "Large.mid"), /4 MB/);
    const notes: number[] = [];
    for (let i = 0; i < 60001; i++) notes.push(...event(0, 0x90, 60, 100), ...event(0, 0x80, 60, 0));
    notes.push(...end());
    assert.throws(() => importMidiFile(midi([notes]), "Notes.mid"), /60,000/);
    const events: number[] = [];
    for (let i = 0; i < 200001; i++) events.push(...event(0, 0xb0, 7, 100));
    events.push(...end());
    assert.throws(() => importMidiFile(midi([events]), "Events.mid"), /200,000/);
    assert.throws(() => importMidiFile(midi([[...name("a".repeat(16385)), ...melody()]]), "Text.mid"), /16 KB/);
    assert.throws(() => importMidiFile(midi([[...event(0, 0x90, 60, 100), ...event(3600 * 960 + 1, 0x80, 60, 0), ...end()]]), "Long.mid"), /one hour/);
  });
});
