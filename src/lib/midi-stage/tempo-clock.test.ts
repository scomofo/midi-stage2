import assert from "node:assert/strict";
import { it } from "node:test";
import { beatPhase, beatsBetween, tempoAt, tempoClock } from "./tempo-clock.ts";
import { sharedChartToSong, validateSharedChart } from "./chart-format.ts";
import { practiceSections, practiceSong } from "./practice.ts";
import { concertCue } from "./concert-cues.ts";
import { suggestedStrum } from "./strum-guide.ts";
import { getGuitarAttackCue } from "./guitar-attack-cue.ts";

const tempoMap = [{ time: 0, bpm: 120 }, { time: 0.25, bpm: 60 }, { time: 1.75, bpm: 150 }];
const song = sharedChartToSong(validateSharedChart({
  schema: "midi-stage-chart", version: 1, id: "tempo", title: "Tempo", bpm: 120, tempoMap, duration: 5,
  parts: ["drums", "keys", "guitar", "bass"].map(type => ({ type, notes: [] })),
}));
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, `${a} should equal ${b}`);

it("maps either side of an offset first beat, including negative pickups and backwards seeks", () => {
  const clock = tempoClock(tempoMap, 120, 1.25);
  close(clock.timeAt(0), 1.25);
  close(clock.beatAt(.25), -1);
  close(clock.beatAt(1.75), .5);
  close(clock.timeAt(1), 1.95);
  for (const t of [2.2, .24, .25, -1, 0, 1.76, 1.74, 1.75, 3600]) {
    close(clock.timeAt(clock.beatAt(t)), t);
  }
  assert.deepEqual([.249, .25, 2, 1, 0].map(t => tempoAt(song, t)), [120, 60, 150, 60, 120]);
});

it("keeps off-grid changes in phase for strums, stage and replay cues and guitar approach", () => {
  close(beatPhase(song, .25, 0, .75), .5);
  close(beatsBetween(song, 0, 1.75), 2);
  close(concertCue(song, .25, false).beatPosition, .5);
  close(concertCue(song, .75, false).beatPosition, 1);
  close(concertCue(song, 1.95, false).beatPosition, 2.5);
  assert.equal(suggestedStrum(song, .15), "up");
  assert.equal(suggestedStrum(song, .6), "down");
  close(getGuitarAttackCue(1.75, 0, song.bpm, .15, tempoMap)!.beats, 2);
  const last = song.beats.at(-1)!;
  close(concertCue(song, last.time + .1, false).beatPosition, song.beats.length - 1 + .25);
});

it("starts a passage at its own tempo and ignores earlier changes during the count-in", () => {
  const part = practiceSong(song, { id: "bridge", name: "Bridge", start: 1, end: 3 });
  assert.equal(part.bpm, 60);
  assert.equal(tempoAt(part, -3), 60);
  assert.deepEqual(part.tempoMap, [{ time: -.75, bpm: 60 }, { time: .75, bpm: 150 }]);
  assert.equal(tempoAt(part, .75), 150);
  close(beatsBetween(part, 0, 1), beatsBetween(song, 1, 2));
  assert.equal(part.audioOffset, -1);
});

it("assigns boundary notes exactly once despite rounding in a long tempo ramp", () => {
  const times = Array.from({ length: 67 }, (_, i) => (509691 * i + i * (i - 1) / 2) / 1e6);
  const ramp = { ...song, duration: times[66]!, tempoMap: times.map((time, i) => ({ time, bpm: 6e7 / (509691 + i) })),
    beats: times.map((time, i) => ({ time: i === 32 ? time + 1e-13 : time - (i ? 1e-13 : 0), bar: i % 4 === 0 })),
    parts: [{ ...song.parts[1]!, notes: times.slice(0, 66).map(time => ({ time, velocity: 80, duration: .1, pitch: 60 })) }] };
  const slices = practiceSections(ramp).map(p => practiceSong(ramp, p));
  assert.deepEqual(slices.map(s => s.parts[0]!.notes.length), [32, 32, 2]);
  for (const [i, slice] of slices.entries()) {
    assert.equal(slice.bpm, ramp.tempoMap[i * 32]!.bpm);
    assert.equal(slice.parts[0]!.notes[0]!.time, 0);
    assert.equal(slice.tempoMap![0]!.time, 0);
  }
});
