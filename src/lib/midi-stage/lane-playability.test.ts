import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultPlayers, Judge, KEYS, makeChart } from "./engine.ts";
import { PRACTICE_SPEEDS } from "./practice-tempo.ts";
import { catalog, makePocketSong } from "./songs.ts";
import type { Chart, Difficulty } from "./types.ts";

const keys = defaultPlayers().find((p) => p.id === "keys")!;

// Unlike advanceDemo, a laptop has just one physical key per lane. Lift it
// before the next keydown, even when a source sustain would run past it.
function playKeys(chart: Chart, difficulty: Difficulty, speed: number) {
  const judge = new Judge(chart, { difficulty, speed, drums: false, onJudge() {} });
  const next = new Map<number, number>();
  const actions: { time: number; lane: number; down: boolean }[] = [];
  for (const note of [...chart.notes].reverse()) {
    const release = Math.min(note.time + note.duration, (next.get(note.lane) ?? Infinity) - 0.04 * speed);
    assert.ok(release > note.time, "allow time to lift before the next attack");
    next.set(note.lane, note.time);
    actions.push({ time: note.time, lane: note.lane, down: true }, { time: release, lane: note.lane, down: false });
  }
  for (const { time, lane, down } of actions.sort((a, b) => a.time - b.time)) {
    const token = KEYS.keys[lane]!;
    if (down) judge.hit(time, lane, token);
    else judge.release(token, time);
  }
  return judge.finish(actions.at(-1)!.time + 1);
}

describe("one physical key per lane", () => {
  for (const level of ["chill", "standard", "expert"] as const) {
    it(`allows a clean ${level} performance at every practice speed`, () => {
      for (const song of catalog(level)) {
        const chart = makeChart(song, keys);
        if (!chart.notes.length) continue;
        for (const speed of PRACTICE_SPEEDS) {
          const result = playKeys(chart, level, speed);
          const context = `${song.name} at ${Math.round(speed * 100)}%`;
          assert.equal(result.perfect, chart.notes.length, context);
          assert.equal(result.holdBreaks, 0, context);
          assert.equal(result.maxCombo, result.total, context);
        }
      }
    });
  }

  it("keeps both played octaves ringing on MIDI and leaves the source and practice boundary intact", () => {
    const song = makePocketSong(0);
    const source = structuredClone(song);
    const beat = 60 / song.bpm;
    const chart = makeChart(song, keys, 8 * beat, 9.5 * beat);
    const high = chart.notes.find((note) => note.pitch === 76)!;
    const low = chart.notes.find((note) => note.pitch === 64)!;
    assert.equal(high.lane, low.lane);
    assert.equal(high.time + high.duration, low.time);
    const judge = new Judge(chart, { difficulty: "chill", speed: 0.75, drums: false, onJudge() {} });
    judge.hit(high.time, high.lane, "midi:76", 76);
    judge.hit(low.time, low.lane, "midi:64", 64);
    assert.equal(judge.activeHolds.size, 2);
    judge.tick(9.5 * beat);
    assert.equal(judge.stats.holds, 2);
    assert.equal(judge.stats.holdBreaks, 0);
    assert.equal(high.time + high.duration, low.time, "the next laptop take still gets a playable tail");
    assert.deepEqual(song, source);
  });

  it("still breaks an early release on the shortened computer-key target", () => {
    const song = makePocketSong(0);
    const chart = makeChart(song, keys);
    const high = chart.notes.find((n) => n.pitchedDuration)!;
    const judge = new Judge(chart, { difficulty: "standard", speed: 1, drums: false, onJudge() {} });
    judge.hit(high.time, high.lane, "key:W");
    judge.release("key:W", high.time + high.duration - 0.12);
    assert.equal(judge.stats.holdBreaks, 1);
  });
});
