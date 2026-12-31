import assert from "node:assert/strict";
import { it } from "node:test";
import { sharedChartToSong, validateSharedChart } from "./chart-format.ts";
import { defaultPlayers, makeChart } from "./engine.ts";
import { practiceSong } from "./practice.ts";
import { makePracticeLoop, practiceLoopForId, practiceLoopGrid } from "./practice-loop.ts";
import { tempoPlanKey } from "./practice-tempo.ts";

const song = sharedChartToSong(validateSharedChart({
  schema: "midi-stage-chart", version: 1, id: "loop", title: "Loop", duration: 2.8,
  bpm: 120, firstBeat: .25, audioOffset: .5,
  tempoMap: [{ time: 0, bpm: 120 }, { time: .75, bpm: 60 }, { time: 1.75, bpm: 240 }],
  parts: ["keys", "bass", "guitar", "drums"].map(type => ({
    type,
    notes: type === "keys" ? [.25, .75, 1.75, 2].map((time, i) =>
      ({ time, pitch: 60 + i, velocity: 80, duration: .75 })) : [],
  })),
}));

it("keeps pickup and partial ending boundaries around actual beats at every tempo", () => {
  assert.deepEqual(practiceLoopGrid(song), [0, .25, .75, 1.75, 2, 2.25, 2.5, 2.75, 2.8]);
  const beats = [2, 1e-12, -5, NaN, Infinity, 1, 1, 1 + 1e-13, 2.8 - 1e-12, 3]
    .map(time => ({ time, bar: false }));
  const before = structuredClone(beats);
  assert.deepEqual(practiceLoopGrid({ ...song, beats }), [0, 1, 2, 2.8]);
  assert.deepEqual(beats, before);
  assert.deepEqual(practiceLoopGrid({ ...song, beats: [] }), [0, 2.8]);
  for (const duration of [0, -1, NaN, Infinity]) {
    assert.deepEqual(practiceLoopGrid({ ...song, duration }), []);
  }
});

it("accepts a single interval and rejects crossed, fractional and out-of-range handles", () => {
  const grid = practiceLoopGrid(song);
  assert.equal(makePracticeLoop(grid, 0, 1)?.start, 0);
  assert.equal(makePracticeLoop(grid, 7, 8)?.end, song.duration);
  for (const [a, b] of [[0, 0], [2, 1], [-1, 1], [0, grid.length], [.2, 1], [0, 2.1], [NaN, 1], [0, Infinity]]) {
    assert.equal(makePracticeLoop(grid, a, b), null);
  }
  for (const invalid of [[], [0], [0, 0], [1, 0], [NaN, 1], [0, Infinity], [0, 3, 2], [0, NaN, 2]]) {
    assert.equal(makePracticeLoop(invalid, 0, invalid.length - 1), null);
  }
});

it("resolves only canonical IDs against the same grid, even if an interior beat moved", () => {
  const loop = makePracticeLoop(practiceLoopGrid(song), 2, 4)!;
  assert.deepEqual(practiceLoopForId(structuredClone(song), loop.id), loop);
  for (const id of ["", "passage:1", "loop:", "loop:0:1", loop.id + ":tail", loop.id.replace("0.75", "0.750")]) {
    assert.equal(practiceLoopForId(song, id), null);
  }
  for (const moved of [loop.start, 1.75, loop.end]) {
    const edited = structuredClone(song);
    edited.beats.find(beat => beat.time === moved)!.time += .000001;
    assert.equal(practiceLoopForId(edited, loop.id), null);
  }
});

it("uses the tempo and recording at A, trims sustains and assigns the B onset to the next loop", () => {
  const grid = practiceLoopGrid(song);
  const loop = makePracticeLoop(grid, 2, 4)!;
  const slice = practiceSong(song, loop);
  assert.equal(slice.bpm, 60);
  assert.deepEqual(slice.tempoMap, [{ time: 0, bpm: 60 }, { time: 1, bpm: 240 }]);
  assert.equal(slice.audioOffset, -.25);
  assert.equal(slice.duration, 1.25);
  const keys = defaultPlayers().find(player => player.type === "keys")!;
  const targets = makeChart(song, keys, loop.start, loop.end);
  assert.deepEqual(targets.notes.map(note => [note.time, note.duration]), [[.75, .75], [1.75, .25]]);
  assert.deepEqual(slice.parts.find(part => part.type === "keys")!.notes.map(note => note.time), [0, 1]);
  const next = makePracticeLoop(grid, 4, 5)!;
  assert.deepEqual(makeChart(song, keys, next.start, next.end).notes.map(note => note.time), [2]);
});

it("recovers the same tempo plan on reload but keeps nearby loops independent", () => {
  const grid = practiceLoopGrid(song);
  const loop = makePracticeLoop(grid, 2, 4)!;
  const key = (section: typeof loop) => tempoPlanKey(song, section, defaultPlayers(), "standard");
  assert.equal(key(loop), key(practiceLoopForId(song, loop.id)!));
  assert.notEqual(key(loop), key(makePracticeLoop(grid, 1, 4)!));
  assert.notEqual(key(loop), key(makePracticeLoop(grid, 2, 5)!));
});
