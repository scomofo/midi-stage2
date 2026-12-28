import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandChase, chaseMargin, personalChase } from "./chase-run.ts";
import { defaultPlayers, Judge, makeChart } from "./engine.ts";
import { MAX_SCORE_SAMPLES, TakeRecorder, type Take } from "./performance-take.ts";
import { rivalScoreAt } from "./rival-take.ts";
import { bestPace, housePace } from "./score-chase.ts";
import { catalog, makeFirstRehearsal } from "./songs.ts";
import { defaultStemMix } from "./stem-mix.ts";
import { validTake } from "./take-store.ts";
import type { Instrument, Note, Song } from "./types.ts";

const band = defaultPlayers().map(p => ({ ...p, enabled: true }));
const players = (id: Instrument) => band.filter(p => p.id === id);
const rehearsal = makeFirstRehearsal();
const note = (time: number, pitch = 60, duration = .1): Note => ({ time, pitch, duration, velocity: 90 });
const imported = (notes: Note[]): Song => ({
  ...rehearsal, original: false, parts: [{ id: "keys", name: "Keys", type: "keys", channel: 0, notes }],
});

describe("house pace", () => {
  it("respects tempo-map seconds, chords, octave reduction and speed-dependent holds", () => {
    const song = imported([note(1, 60, .3), note(1, 72, .3), note(1, 64), note(6.7)]);
    song.tempoMap = [{ time: 0, bpm: 100 }, { time: 2, bpm: 56 }];
    const setup = defaultPlayers();
    const normal = housePace(song, setup, "standard", 1)!;
    assert.deepEqual(normal.events.map(e => e.score), [150, 225]);
    assert.equal(rivalScoreAt(normal, 6.6), 150);
    assert.equal(rivalScoreAt(normal, 6.8), 225);
    const slower = housePace(song, setup, "standard", .75)!;
    assert.deepEqual(slower.events.map(e => e.score), [150, 200, 275]);
    assert.equal(rivalScoreAt(slower, 1.31), 200);
    assert.ok(slower.events[0].time < normal.events[0].time);
    assert.ok(housePace(song, setup, "expert", 1)!.events[0].time < normal.events[0].time);
    assert.deepEqual(housePace(song, setup, "standard", 1), normal);
  });

  it("leaves a beatable target even for one rhythm tap in the last millisecond", () => {
    const song = imported([note(.999, 60, 1), note(.999, 64, 1)]);
    song.duration = 1;
    song.matching = "rhythm";
    assert.deepEqual(housePace(song, defaultPlayers(), "chill", 1), {
      score: 75, events: [{ time: 1, score: 75 }],
    });
    assert.equal(housePace(imported([]), defaultPlayers(), "standard", 1), undefined);
    assert.equal(housePace(song, [], "standard", 1), undefined);
    assert.equal(housePace(song, defaultPlayers().map(p => ({ ...p, enabled: false })), "chill", 1), undefined);
  });

  it("keeps rapid taps distinct and uses the actual combo multiplier", () => {
    const song = imported(Array.from({ length: 10 }, (_, i) => note(i * .02)));
    const pace = housePace(song, defaultPlayers(), "standard", 1)!;
    assert.equal(pace.events.length, 10);
    assert.equal(pace.score, 9 * 100 + 2 * 75);
    assert.equal(rivalScoreAt(pace, .05), 300);
  });

  it("counts simultaneous drum pads without sustain credit", () => {
    const song = imported([note(0, 36, .8), note(0, 42, .8)]);
    song.parts[0].id = song.parts[0].type = "drums";
    const pace = housePace(song, players("drums"), "standard", 1)!;
    assert.equal(pace.events.length, 1);
    assert.equal(pace.score, 150);
  });

  it("merges enabled parts without mutating the playable score, including both authored guitar modes", () => {
    for (const song of [rehearsal, ...catalog("standard").filter(song => song.guitarMode)]) {
      const original = structuredClone(song);
      const pace = housePace(song, band, "standard", 1)!;
      const parts = band.filter(player => makeChart(song, player).notes.length).map(player => {
        const judge = new Judge(makeChart(song, player), { difficulty: "standard", speed: 1,
          drums: player.type === "drums", onJudge: () => {} });
        judge.advanceDemo(song.duration, player.id);
        const part = housePace(song, [player], "standard", 1)!;
        assert.ok(part.score > 0 && part.score < judge.finish(song.duration).score);
        return part;
      });
      assert.equal(pace.score, parts.reduce((sum, part) => sum + part.score, 0));
      for (const time of [song.duration, 0, 1, 7.68, 2.4]) {
        assert.equal(rivalScoreAt(pace, time), parts.reduce((sum, part) => sum + rivalScoreAt(part, time), 0));
      }
      assert.deepEqual(song, original);
    }
  });
});

function recording() {
  const recorder = new TakeRecorder();
  recorder.judge("keys", 1, { grade: "perfect", delta: 0, score: 100 }, 1);
  recorder.attack("keyboard", "keys", 1, 60, 90, 1);
  return recorder;
}
const finish = (recorder: TakeRecorder, score: number) =>
  recorder.finish("setup", rehearsal, "garage", 1, score, defaultStemMix())!;
const valid = (take: Take) => validTake(take, "setup", rehearsal, 1, take.score);

describe("score chase targets", () => {
  it("identifies soloists and groups, and scores a tie without rounding", () => {
    assert.equal(bandChase(rehearsal, defaultPlayers(), "chill", 1)?.id, "keys");
    assert.equal(bandChase(rehearsal, band, "standard", 1)?.name, "House band");
    assert.equal(chaseMargin(-1), "Lost by 1");
    assert.equal(chaseMargin(0), "Tie");
    assert.equal(chaseMargin(1), "Won by 1");
  });

  it("never shows another lineup’s pace for the same finish score", () => {
    const recorder = recording();
    recorder.scoreAt(1, 100);
    const take = finish(recorder, 100);
    assert.equal(personalChase("setup", 0, take), undefined);
    assert.deepEqual(personalChase("setup", 100, take)?.pace.events, [{ time: 1, score: 100 }]);
    assert.deepEqual(personalChase("other", 100, take)?.pace.events, []);
    assert.deepEqual(personalChase("setup", 200, take)?.pace, { score: 200, events: [] });
    assert.deepEqual(personalChase("setup", 100, null)?.pace, { score: 100, events: [] });
  });
});

describe("personal best pace", () => {
  it("records only changed totals, including holds, solo bonuses and late corrections", () => {
    const r = recording();
    r.scoreAt(-1, 0);
    r.scoreAt(1, 100);
    for (let i = 1; i <= 60; i++) r.scoreAt(1 + i / 60, 100);
    r.scoreAt(2, 150);
    r.scoreAt(2, 1150);
    r.scoreAt(1.99, 1250);
    r.scoreAt(rehearsal.duration + .08, 1325);
    const take = finish(r, 1375);
    assert.ok(valid(structuredClone(take)));
    const pace = bestPace(take)!;
    assert.deepEqual(pace.events, [{ time: 1, score: 100 }, { time: 2, score: 1250 },
      { time: rehearsal.duration, score: 1375 }]);
    assert.equal(rivalScoreAt(pace, 2.5), 1250);
    assert.equal(rivalScoreAt(pace, .99), 0);
    assert.equal(rivalScoreAt(pace, rehearsal.duration), take.score);
  });

  it("reconstructs fully accounted legacy cues and otherwise offers only the known finish target", () => {
    const r = recording();
    r.judge("keys", 1, { grade: "great", delta: 55, score: 75 }, 2);
    const old = finish(r, 175);
    assert.ok(valid(old));
    assert.equal(old.scores, undefined);
    assert.deepEqual(bestPace(old), { events: [{ time: 1, score: 175 }], score: 175 });
    assert.deepEqual(bestPace({ ...old, score: 225 }), { events: [], score: 225 });
    assert.equal(bestPace({ ...old, score: 0 }), undefined);
  });

  it("rejects damaged or oversized saved paths while preserving older files", () => {
    const take = finish(recording(), 200);
    const first = { time: 1, score: 100 }, end = { time: 2, score: 200 };
    assert.ok(valid({ ...take, scores: [first, end] }));
    for (const scores of [[], [first], [first, { ...end, time: 1 }], [{ ...first, time: -1 }, end],
      [{ ...first, time: NaN }, end], [{ ...end, time: rehearsal.duration + .1 }],
      [{ ...first, score: 300 }, end], [{ ...first, score: 1.1 }, end], [{ ...first, score: Infinity }, end],
      Array(MAX_SCORE_SAMPLES + 1).fill(end)]) {
      assert.equal(valid({ ...take, scores }), false);
    }
  });

  it("keeps the replay usable if a bad total invalidates the optional path", () => {
    const r = recording();
    r.scoreAt(1, 100);
    r.scoreAt(2, 75);
    const take = finish(r, 150);
    assert.ok(valid(take));
    assert.equal(take.scores, undefined);
    assert.deepEqual(bestPace(take), { events: [], score: 150 });
  });
});
