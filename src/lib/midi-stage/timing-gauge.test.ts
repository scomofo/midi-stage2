import assert from "node:assert/strict";
import { it } from "node:test";
import { Judge } from "./engine.ts";
import { timingGauge } from "./timing-gauge.ts";
import type { Chart, Difficulty, JudgeResult } from "./types.ts";

function play(offsets: number[], speed = 1, difficulty: Difficulty = "standard") {
  const chart: Chart = {
    lanes: [{ name: "Hit", short: "HIT", pitch: 60, pc: 0, color: "#8fd4c4" }],
    notes: offsets.map((_, id) => ({
      id, time: 12 + id, lane: 0, duration: 0.06, pitch: 60, velocity: 80, state: 0, hold: null,
    })),
  };
  let last!: JudgeResult;
  const judge = new Judge(chart, { speed, difficulty, drums: true, maxInputDelayMs: 75, onJudge: result => { last = result; } });
  for (const [i, delta] of offsets.entries()) {
    const raw = chart.notes[i]!.time + speed * (delta + 75) / 1000;
    assert.ok(judge.hit(raw, 0, "keys", 60, 75));
  }
  return { last, judge };
}

it("places the calibrated offset in real milliseconds at every speed, including the inclusive coaching edges", () => {
  for (const speed of [0.5, 0.75, 1, 1.25]) {
    for (const [offset, label] of [
      [-70, "EARLY  −70 ms"], [-20, "ON TIME  −20 ms"], [-0.3, "ON TIME  0 ms"],
      [20, "ON TIME  +20 ms"], [70, "LATE  +70 ms"],
    ] as const) {
      const { judge, last } = play([offset], speed);
      const gauge = timingGauge(last, judge)!;
      assert.equal(gauge.label, label);
      assert.equal(gauge.centered, Math.abs(offset) <= 20);
      assert.ok(Math.abs(gauge.tick - offset / 140) < 1e-9);
      assert.ok(Math.abs(gauge.centerWidth - 20 / 140) < 1e-9);
    }
  }
});

it("keeps the timing target independent of grade and limits the history to five prior hits on that part", () => {
  const { judge, last } = play([65, 40, 12, -12, -70, 50, -63, 30], 0.75, "chill");
  const before = structuredClone(judge.stats);
  const gauge = timingGauge(last, judge)!;
  assert.equal(last.grade, "perfect");
  assert.equal(gauge.label, "LATE  +30 ms");
  assert.deepEqual(gauge.previous.map(x => Math.round(x * 190)), [12, -12, -70, 50, -63]);
  assert.deepEqual(judge.stats, before);
  const second = play([-90], 1, "expert");
  const first = timingGauge(second.last, second.judge)!;
  assert.deepEqual(first.previous, []);
  assert.ok(Math.abs(first.tick + 1) < 1e-9 && first.tick >= -1);
});

it("never treats a dropped hold, extra, miss or invalid offset as a centred hit", () => {
  const { judge } = play([10]);
  for (const grade of ["release", "extra", "miss"] as const) {
    assert.equal(timingGauge({ grade, delta: 0 }, judge), null);
  }
  assert.equal(timingGauge({ grade: "perfect", delta: NaN }, judge), null);
});
