import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AudioEngine } from "./audio.ts";
import { B_SIDE_SUBTITLES, makeBSides } from "./b-sides.ts";
import { defaultPlayers, Judge, KEYS, makeChart } from "./engine.ts";
import { bestKey, TakeRecorder } from "./performance-take.ts";
import { practiceSections } from "./practice.ts";
import { PRACTICE_SPEEDS } from "./practice-tempo.ts";
import { ReplayAudio } from "./replay-audio.ts";
import { RETURN_SHOWS } from "./return-shows.ts";
import { catalog, replayArrangement } from "./songs.ts";
import { defaultStemMix } from "./stem-mix.ts";
import { validTake } from "./take-store.ts";
import type { Instrument, Song } from "./types.ts";

const levels = ["chill", "standard", "expert"] as const;
const sets = levels.map(makeBSides);
const players = defaultPlayers();
const notes = (song: Song, id: Instrument) => song.parts.find(part => part.type === id)!.notes;

describe("venue B-sides", () => {
  it("revoices each original phrase and rewrites each part in musical time", () => {
    const originals = catalog("expert");
    const sides = sets[2];
    const sources = RETURN_SHOWS.map(show => originals.find(s => s.id === show.songId)!);
    const phrase = (song: Song, id: Instrument, length: number, section = 0) =>
      notes(song, id).filter(n => n.time >= song.sections[section].time).slice(0, length).map(n => n.pitch);
    assert.deepEqual(phrase(sides[0], "bass", 4), phrase(sources[0], "bass", 4));
    assert.deepEqual(phrase(sides[1], "keys", 4), phrase(sources[1], "keys", 4));
    assert.deepEqual(phrase(sides[2], "keys", 4).slice(1), phrase(sources[2], "keys", 3));
    assert.deepEqual(phrase(sides[3], "keys", 32, 1), phrase(sources[3], "guitar", 32, 3));
    assert.deepEqual(phrase(sides[4], "keys", 3), phrase(sources[4], "keys", 3));
    for (const [index, side] of sides.entries()) for (const { id } of players) {
      const pattern = (song: Song) => notes(song, id).map(n => [Math.round(n.time * song.bpm * 16), n.pitch]);
      assert.notDeepEqual(pattern(side), pattern(sources[index]));
    }
  });

  for (const [index, show] of RETURN_SHOWS.entries()) {
    it(`${show.rewardTitle} keeps practice sections and every written note playable across all tempos`, () => {
      const first = sets[0][index];
      for (const [level, difficulty] of levels.entries()) {
        const song = sets[level][index];
        assert.equal(song.id, show.rewardId);
        assert.equal(song.name, show.rewardTitle);
        assert.equal(song.subtitle, B_SIDE_SUBTITLES[show.rewardId]);
        assert.equal(song.arrangement, difficulty);
        assert.equal(song.duration, first.duration);
        assert.deepEqual(song.sections, first.sections);
        assert.deepEqual(song.harmony, first.harmony);
        assert.equal(song.beats.length, 4 * song.harmony!.length + 1);
        for (const player of players) {
          const id = player.id, context = `${song.name} ${difficulty} ${id}`;
          const source = notes(song, id);
          assert.ok(source.length > (level ? notes(sets[level - 1][index], id).length : 23), context);
          for (const { start, end } of practiceSections(song)) {
            assert.ok(source.some(n => n.time >= start && n.time < end), context);
          }
          const chart = makeChart(song, player);
          assert.equal(chart.notes.length, source.length, context);
          assert.ok(chart.lanes.length <= KEYS[id].length, context);
          const free = new Map<number, number>(), hands = new Map<number, number>();
          source.forEach((n, i) => {
            assert.ok(Number.isInteger(n.pitch) && n.pitch >= 0 && n.pitch <= 127, context);
            assert.ok(Number.isInteger(n.velocity) && n.velocity > 0 && n.velocity <= 127, context);
            assert.ok(n.time >= 0 && n.duration > 0 && n.time + n.duration <= song.duration, context);
            if (id === "drums" && n.pitch !== 36) {
              hands.set(n.time, (hands.get(n.time) ?? 0) + 1);
              assert.ok(hands.get(n.time)! <= 2, context);
            }
            // Leave 40 ms for a real key lift even at 125% playback.
            const lane = chart.notes[i].lane;
            assert.ok(n.time >= (free.get(lane) ?? 0) - 1e-6, `${context} overlap at ${n.time}`);
            free.set(lane, n.time + n.duration + .04 * 1.25);
          });
          for (const speed of PRACTICE_SPEEDS) {
            const judge = new Judge(chart, { difficulty, speed, drums: id === "drums", onJudge() {} });
            judge.advanceDemo(song.duration, id);
            const result = judge.finish(song.duration);
            assert.equal(result.perfect, source.length, context);
            assert.equal(result.holdBreaks, 0, context);
            assert.equal(result.maxCombo, source.length, context);
          }
        }
      }
    });
  }

  it("restores a scored take over the other three parts without doubling the keyboard", async t => {
    for (const [index, song] of sets[1].entries()) {
      const key = bestKey(song, "standard", 1, players);
      const recorder = new TakeRecorder();
      const note = makeChart(song, players.find(p => p.id === "keys")!).notes[0];
      recorder.attack("held", "keys", note.time, note.pitch, note.velocity, note.duration);
      recorder.judge("keys", note.time, { note, grade: "perfect", score: 100, delta: 0 }, 1);
      const take = recorder.finish(key, song, RETURN_SHOWS[index].venueId, 1, 100, defaultStemMix())!;
      const restored = replayArrangement(makeBSides("standard")[index], take.arrangementVersion);
      assert.ok(validTake(take, key, restored, 1, 100));
      const replay = new ReplayAudio({ song: restored, players, speed: 1, volume: .8, crowd: .5, notes: take.notes });
      t.after(() => replay.dispose());
      const engine = (replay as unknown as { engine: AudioEngine }).engine;
      engine.ctx = { state: "running", currentTime: 0, close: async () => {} } as unknown as AudioContext;
      engine.buses = { monitor: {} as GainNode, backing: {} as GainNode };
      t.mock.method(engine, "tone", () => {});
      await replay.play();
      for (const { id } of players) {
        const events = engine.events.filter(e => e.type === id);
        const expected = id === "keys" ? [note] : notes(song, id);
        assert.deepEqual(events.map(n => [n.time, n.pitch]), expected.map(n => [n.time, n.pitch]));
        assert.ok(events.every(e => e.destination === (id === "keys" ? engine.buses.monitor : engine.buses.backing)));
      }
      replay.pause();
    }
  });
});
