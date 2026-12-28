import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSharedChart } from "./chart-format.ts";
import { defaultPlayers, Judge, makeChart } from "./engine.ts";

const drums = defaultPlayers().find(p => p.id === "drums")!;

function layeredKit() {
  return parseSharedChart({
    schema: "midi-stage-chart", version: 1, title: "Layered kit", id: "kit", bpm: 120, duration: 3,
    parts: defaultPlayers().map(({ type }) => ({
      type,
      notes: type === "drums" ? [
        { time: 1, pitch: 36, duration: .18, velocity: 100 },
        { time: 1, pitch: 38, duration: .2, velocity: 71 },
        { time: 1, pitch: 39, duration: .13, velocity: 108 },
        { time: 1.0625, pitch: 39, duration: .13, velocity: 87 },
      ] : [],
    })),
  });
}

describe("imported drum highways", () => {
  it("scores one snare pad for a layered clap, keeping the kick and the following strike", () => {
    const song = layeredKit();
    const source = structuredClone(song.parts);
    const chart = makeChart(song, drums);
    assert.deepEqual(chart.notes.map(n => [n.time, n.lane, n.velocity]), [
      [1, 0, 100], [1, 1, 108], [1.0625, 1, 87],
    ]);
    const judge = new Judge(chart, { difficulty: "expert", speed: 1, drums: true, onJudge() {} });
    judge.hit(1, 0);
    judge.hit(1, 1);
    judge.hit(1.0625, 1);
    const result = judge.finish(song.duration);
    assert.equal(result.perfect, 3);
    assert.equal(result.miss, 0);
    assert.equal(result.extra, 0);
    assert.deepEqual(song.parts, source);
  });

  it("uses the same targets in practice and leaves built-in drum charts alone", () => {
    const song = layeredKit();
    assert.deepEqual(makeChart(song, drums, 1, 1.0625).notes.map(n => n.lane), [0, 1]);
    assert.equal(makeChart(song, drums, 1.0625).notes.length, 1);
    assert.equal(makeChart({ ...song, original: true }, drums).notes.length, 4);
  });
});
