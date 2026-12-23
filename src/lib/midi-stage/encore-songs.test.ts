import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ENCORES } from "./career.ts";
import { makeEncoreSongs } from "./encore-songs.ts";
import { defaultPlayers, Judge, KEYS, makeChart } from "./engine.ts";
import { PRACTICE_SPEEDS } from "./practice-tempo.ts";
import { practiceSections } from "./practice.ts";
import type { Chart, Difficulty, Instrument, Song } from "./types.ts";

const levels = ["chill", "standard", "expert"] as const;
const sets = levels.map(makeEncoreSongs);
const players = defaultPlayers();
const notes = (song: Song, instrument: Instrument) => song.parts.find(part => part.type === instrument)!.notes;

// Use a single physical button per lane, including the shared tom lane.
// Play the written tails in full, allowing 40 ms to lift before a new attack.
function play(chart: Chart, instrument: Instrument, difficulty: Difficulty, speed: number) {
  const judge = new Judge(chart, { difficulty, speed, drums: instrument === "drums", onJudge() {} });
  const actions = chart.notes.flatMap(({ lane, time, duration }) => [
    { lane, time, down: true },
    { lane, time: time + duration, down: false },
  ]).sort((a, b) => a.time - b.time);
  const free = new Map<number, number>();
  for (const { lane, time, down } of actions) {
    const token = KEYS[instrument][lane];
    if (down) {
      assert.ok(time >= (free.get(lane) ?? 0) - 1e-6, `No time to lift ${token} at ${time}`);
      free.set(lane, Infinity);
      judge.hit(time, lane, token);
    } else {
      judge.release(token, time);
      free.set(lane, time + 0.04 * speed);
    }
  }
  return judge.finish(actions.at(-1)!.time + 1);
}

describe("venue encores", () => {
  it("matches the five rewards and retains practice landmarks across difficulty changes", () => {
    const rewards = ENCORES.map(track => [track.songId, track.title]);
    for (const set of sets) {
      assert.deepEqual(set.map(song => [song.id, song.name]), rewards);
      set.forEach((song, index) => {
        const first = sets[0][index];
        assert.equal(song.duration, first.duration);
        assert.deepEqual(song.sections, first.sections);
        assert.deepEqual(song.harmony, first.harmony);
        assert.equal(song.harmony!.length * 4 + 1, song.beats.length);
        assert.ok(song.sections.length >= 4);
      });
    }
  });

  it("keeps the first two keys, adds one reach at a time and brings the opening motif back in major at the finish", () => {
    const keys = players.find(player => player.id === "keys")!;
    const easy = sets[0];
    const charts = easy.map(song => makeChart(song, keys));
    assert.deepEqual(charts[0].lanes.map(lane => lane.pitch), [64, 67]);
    assert.deepEqual(charts.map(chart => chart.lanes.length), [2, 3, 3, 4, 4]);
    charts.forEach((chart, index) => {
      for (let i = 1; i < chart.notes.length; i++) {
        assert.ok(chart.notes[i].time - chart.notes[i - 1].time >= 60 / easy[index].bpm - 1e-6);
      }
    });
    const opening = (song: Song) => notes(song, "keys").slice(0, 8)
      .map(n => [Math.round(n.time * song.bpm / 60), n.pitch]);
    assert.deepEqual(opening(easy[0]), opening(easy[4]));
    assert.equal(easy[4].harmony?.at(-1)?.name, "E");
    assert.equal(notes(easy[4], "guitar").at(-1)!.pitch % 12, 8);
    assert.ok(charts[4].notes.length >= 100);
  });

  for (const [index, reward] of ENCORES.entries()) {
    it(`${reward.title} gives all four players a playable part at every tempo and difficulty`, () => {
      for (const player of players) {
        let previous = 0;
        for (const [level, difficulty] of levels.entries()) {
          const song = sets[level][index];
          const source = notes(song, player.id);
          const chart = makeChart(song, player);
          const context = `${song.name} ${difficulty} ${player.id}`;
          assert.equal(chart.notes.length, source.length, context);
          assert.ok(new Set(source.map(n => n.time)).size >= 24, context);
          assert.ok(source.length > previous, context);
          previous = source.length;
          assert.ok(chart.lanes.length <= KEYS[player.id].length, context);
          assert.ok(chart.notes.every(n => !n.pitchedDuration), context);
          for (const { start, end } of practiceSections(song)) {
            assert.ok(source.some(n => n.time >= start && n.time < end), context);
          }
          const hands = new Map<number, number>();
          for (const n of source) {
            assert.ok(n.time >= 0 && n.duration > 0 && n.time + n.duration <= song.duration, context);
            assert.ok(Number.isInteger(n.pitch) && n.pitch >= 0 && n.pitch <= 127, context);
            assert.ok(Number.isInteger(n.velocity) && n.velocity > 0 && n.velocity <= 127, context);
            if (player.id === "drums" && n.pitch !== 36) {
              hands.set(n.time, (hands.get(n.time) ?? 0) + 1);
              assert.ok(hands.get(n.time)! <= 2, context);
            }
          }
          for (const speed of PRACTICE_SPEEDS) {
            const result = play(chart, player.id, difficulty, speed);
            assert.equal(result.perfect, chart.notes.length, context);
            assert.equal(result.holdBreaks, 0, context);
            assert.equal(result.maxCombo, chart.notes.length, context);
          }
        }
      }
    });
  }
});
