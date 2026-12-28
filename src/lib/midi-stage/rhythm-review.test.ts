import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CHART_SCHEMA, validateSharedChart } from "./chart-format.ts";
import { defaultPlayers, makeChart } from "./engine.ts";
import { editRhythm, rhythmCursor, rhythmHits, rhythmTempoError, withRhythmTempo } from "./rhythm-review.ts";
import { chartIdentity, songFromSavedChart } from "./song-library.ts";
import { INSTRUMENTS } from "./types.ts";

function recording() {
  const hits = [0.252, 0.722, 1.28, 1.896].map((time, i) => ({ time, duration: .06, pitch: 60, velocity: 86 + i }));
  return validateSharedChart({
    schema: CHART_SCHEMA, version: 2, matching: "rhythm", id: "recording-1", title: "Rhythm test",
    origin: "audio-rhythm", bpm: 120, firstBeat: hits[0]!.time, duration: 3, audioName: "test.wav",
    parts: INSTRUMENTS.map(type => ({ type, notes: type === "keys" ? hits : [] })),
  });
}

describe("one-lane rhythm corrections", () => {
  it("corrects only the count-in without rescaling detected or manually moved attacks", () => {
    const { chart } = editRhythm(recording(), { type: "move", index: 0, time: .243 });
    const saved = chartIdentity(chart);
    for (const bpm of [20, 96, 144, 157.25, 400]) {
      const corrected = withRhythmTempo(chart, String(bpm));
      assert.equal(corrected.bpm, bpm);
      assert.deepEqual(corrected.tempoMap, [{ time: 0, bpm }]);
      assert.equal(corrected.duration, chart.duration);
      assert.equal(corrected.firstBeat, .243);
      assert.equal(corrected.audioOffset, chart.audioOffset);
      assert.deepEqual(corrected.parts, chart.parts);
      assert.notEqual(chartIdentity(corrected), saved);
      assert.equal(chartIdentity(withRhythmTempo(corrected, "120")), saved);
    }
    assert.equal(chartIdentity(chart), saved);
  });

  it("blocks invalid tempo edits while retaining the previous draft", () => {
    const chart = recording();
    assert.equal(withRhythmTempo(chart, "120"), chart);
    for (const input of ["", "19.99", "400.1", "1e999", "NaN", "not a tempo"]) {
      assert.match(rhythmTempoError(input), /20 to 400 BPM/);
      assert.throws(() => withRhythmTempo(chart, input), /20 to 400 BPM/);
    }
    assert.equal(chart.bpm, 120);
  });

  it("selects the exact onset near a marker and keeps gaps free for manual hits", () => {
    const chart = recording();
    assert.equal(rhythmCursor(chart, .242), .252);
    assert.equal(rhythmCursor(chart, .745), .722);
    assert.equal(rhythmCursor(chart, 1.004), 1.004);
    assert.equal(rhythmCursor(chart, -2), 0);
    assert.equal(rhythmCursor(chart, 5), 2.98);
  });

  it("moves and deletes individual hits while preserving the original clock and prior snapshots", () => {
    const chart = recording();
    const before = structuredClone(chart);
    const moved = editRhythm(chart, { type: "move", index: 0, time: .262 });
    assert.equal(moved.chart.firstBeat, .262);
    assert.equal(moved.cursor, .262);
    assert.equal(rhythmHits(moved.chart)[0]!.velocity, 86);
    const removed = editRhythm(moved.chart, { type: "delete", index: 0 });
    assert.equal(removed.cursor, .722);
    assert.equal(removed.chart.firstBeat, .722);
    assert.deepEqual(rhythmHits(removed.chart), rhythmHits(chart).slice(1));
    assert.equal(removed.chart.bpm, chart.bpm);
    assert.equal(removed.chart.audioOffset, chart.audioOffset);
    assert.equal(removed.chart.audioName, chart.audioName);
    assert.equal(removed.chart.duration, chart.duration);
    assert.deepEqual(removed.chart.tempoMap, chart.tempoMap);
    assert.equal(rhythmHits(moved.chart).length, 4);
    assert.deepEqual(chart, before);
  });

  it("keeps a new off-grid hit in the playable highway and associates the corrected chart with the recording", () => {
    const source = recording();
    const { chart } = editRhythm(source, { type: "add", time: 1.004 });
    const id = chartIdentity(chart);
    assert.notEqual(id, chartIdentity(source));
    const song = songFromSavedChart({ id, chart, audio: true, fileName: "test.wav", addedAt: 0 });
    assert.equal(song.audioAssetId, id);
    assert.equal(song.matching, "rhythm");
    const highway = makeChart(song, defaultPlayers().find(p => p.type === "keys")!);
    assert.equal(highway.lanes.length, 1);
    assert.deepEqual(highway.notes.map(n => n.time), [.252, .722, 1.004, 1.28, 1.896]);
    const restored = editRhythm(chart, { type: "delete", index: 2 });
    assert.equal(chartIdentity(restored.chart), chartIdentity(source));
  });

  it("keeps the last hit inside the recording and rejects collisions, empty lanes and wrong modes", () => {
    const chart = recording();
    const tail = editRhythm(chart, { type: "add", time: 2.98 });
    const hit = rhythmHits(tail.chart).at(-1)!;
    assert.equal(hit.time + hit.duration, chart.duration);
    assert.equal(editRhythm(tail.chart, { type: "delete", index: 4 }).cursor, 1.896);
    for (const time of [-1, NaN, Infinity, 2.99]) {
      assert.throws(() => editRhythm(chart, { type: "add", time }), /recording/);
    }
    assert.throws(() => editRhythm(chart, { type: "add", time: .252 }), /80 ms/);
    assert.throws(() => editRhythm(chart, { type: "move", index: 2, time: .74 }), /80 ms/);
    assert.throws(() => editRhythm(chart, { type: "move", index: -1, time: .5 }), /Choose a hit/);
    const single = [0, 1, 2].reduce(current => editRhythm(current, { type: "delete", index: 0 }).chart, chart);
    assert.throws(() => editRhythm(single, { type: "delete", index: 0 }), /at least one/);
    assert.throws(() => editRhythm({ ...chart, origin: "audio-vocals-rhythm" }, { type: "delete", index: 0 }), /one-lane/);
    assert.throws(() => editRhythm({ ...chart, matching: "pitch" }, { type: "add", time: 2.1 }), /one-lane/);
  });
});
