import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultPlayers, Judge, KEYS, makeChart } from "./engine.ts";
import { arrangePocketSong } from "./pocket-arrangements.ts";
import { PRACTICE_SPEEDS } from "./practice-tempo.ts";
import { practiceSections } from "./practice.ts";
import type { Chart, Instrument } from "./types.ts";

function play(chart: Chart, part: Instrument, speed: number) {
  const judge = new Judge(chart, { difficulty: "expert", speed, drums: part === "drums", onJudge() {} });
  const next = new Map<number, number>();
  const actions = [...chart.notes].reverse().flatMap(({ time, duration, lane }) => {
    const up = Math.min(time + duration, (next.get(lane) ?? Infinity) - .04 * speed);
    assert.ok(up > time, "every lane needs time to release before the next strike");
    next.set(lane, time);
    return [{ time, lane, down: true }, { time: up, lane, down: false }];
  });
  for (const { time, lane, down } of actions.sort((a, b) => a.time - b.time)) {
    const key = KEYS[part][lane];
    if (down) judge.hit(time, lane, key);
    else judge.release(key, time);
  }
  const result = judge.finish(actions.at(-1)!.time + 1);
  assert.equal(result.perfect, chart.notes.length);
  assert.equal(result.holdBreaks, 0);
}

describe("pocket arrangements", () => {
  for (const [id, name, bpm, bars] of [[0, "neon-circuit", 112, 32], [1, "after-hours", 88, 24]] as const) {
    const song = arrangePocketSong(id);
    const beat = 60 / bpm;

    it(`${name} keeps the original eight-bar practice landmarks and builds into the chorus`, () => {
      assert.equal(song.id, name);
      assert.equal(song.bpm, bpm);
      assert.equal(song.duration, bars * 4 * beat);
      assert.deepEqual(song.sections, ["INTRO", "IN THE POCKET", "TURN IT UP", "BRING IT HOME"]
        .slice(0, bars / 8).map((name, i) => ({ name, time: i * 32 * beat })));
      assert.equal(song.harmony?.length, bars);
      for (const { notes } of song.parts) {
        const phrases = practiceSections(song).map(({ start, end }) =>
          notes.filter(n => n.time >= start && n.time < end));
        assert.ok(phrases.every(part => part.length > 0));
        assert.ok(phrases[2].length > phrases[0].length);
        assert.ok(notes.every(n => n.velocity > 0 && n.velocity <= 127 && n.duration > 0 && n.time + n.duration <= song.duration));
      }
    });

    it(`${name} plays every note on the four highways at each practice speed`, () => {
      for (const player of defaultPlayers()) {
        const chart = makeChart(song, player);
        assert.equal(chart.notes.length, song.parts.find(p => p.id === player.id)!.notes.length);
        assert.ok(chart.lanes.length <= KEYS[player.id].length);
        if (player.id === "drums") {
          const hands = new Map<number, number>();
          for (const n of chart.notes) {
            if (n.pitch !== 36) hands.set(n.time, (hands.get(n.time) ?? 0) + 1);
          }
          assert.ok(Math.max(...hands.values()) <= 2);
        }
        for (const speed of PRACTICE_SPEEDS) play(chart, player.id, speed);
      }
    });
  }

  it("finishes Neon Circuit on three shared hits and lets After Hours trail off on guitar", () => {
    const neon = arrangePocketSong(0), hours = arrangePocketSong(1);
    for (const { notes } of neon.parts) {
      const hits = notes.map(n => Math.round(n.time * neon.bpm / 30) - 31 * 8).filter(t => t >= 0);
      assert.deepEqual([...new Set(hits)], [0, 3, 6]);
    }
    const last = hours.parts.map(p => ({ part: p.id, time: p.notes.at(-1)!.time })).sort((a, b) => b.time - a.time);
    assert.equal(last[0].part, "guitar");
    assert.ok(last[0].time - last[1].time > 60 / hours.bpm);
  });
});
