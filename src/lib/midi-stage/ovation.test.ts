import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { activeOvation, clapMotion, OvationTracker, responseBeats } from "./ovation.ts";
import { replayFrame } from "./cinematic-stage.ts";
import { withPreset } from "./feel.ts";
import { makeFirstRehearsal } from "./songs.ts";
import { defaultStemMix } from "./stem-mix.ts";
import { TakeRecorder } from "./performance-take.ts";
import { validTake } from "./take-store.ts";
import { ReplayTimeline } from "./replay-timeline.ts";
import { singleCut, concertCut } from "./concert-cut.ts";
import type { Instrument, JudgeResult } from "./types.ts";

const song = makeFirstRehearsal();
const hit = (time: number, delta = 0): JudgeResult => ({
  grade: "perfect", delta, score: 100, note: { time, pitch: 64, velocity: 90, duration: .4, id: 0, lane: 0, state: 1, hold: null },
});
const cue = { time: 3.75, id: "keys" as const, beats: [4.375, 5, 5.625, 6.25] };

describe("audience clap-along", () => {
  it("requires four centred onsets by the same player, shares one cooldown and expires on the song clock", () => {
    const room = new OvationTracker();
    const play = (time: number, id: Instrument, delta = 0) => room.judge(song, id, time, 1, hit(time, delta));
    room.judge(song, "keys", -.01, 1, hit(0, -10));
    for (const time of [0, 1.25, 2.5]) {
      for (const id of ["keys", "drums"] as const) for (const delta of [-20, .005, 20]) {
        if (id === "keys" && time === 0) continue;
        assert.equal(play(time, id, delta), undefined);
      }
    }
    assert.deepEqual(play(3.75, "keys"), cue);
    assert.equal(play(3.75, "drums"), undefined);
    for (const t of cue.beats) {
      assert.equal(play(t, "bass"), undefined);
      assert.equal(clapMotion(room.sample(t, 1), t, 1), 1);
      assert.equal(clapMotion(cue, t - .2, 1), 0);
    }
    assert.equal(room.sample(7, 1), undefined);
    assert.equal(room.sample(3.74, 1), undefined);
    assert.deepEqual(room.sample(4.5, 1), cue);
    for (const t of [12, 13, 14]) assert.equal(play(t, "bass"), undefined);
    assert.equal(play(15, "bass")?.id, "bass");
  });

  it("resets after a dropped hold, missed or extra note, drift or a long rest", () => {
    for (const off of [{ grade: "miss", delta: 0 }, { grade: "extra", delta: 0 },
      { grade: "release", delta: 0 }, hit(3, 20.1), hit(3, -21), hit(3, NaN)] as JudgeResult[]) {
      const room = new OvationTracker();
      for (let t = 0; t < 3; t++) room.judge(song, "keys", t, 1, hit(t));
      assert.equal(room.judge(song, "keys", 3, 1, off), undefined);
      for (const t of [4, 5, 6, 11]) assert.equal(room.judge(song, "keys", t, 1, hit(t)), undefined);
    }
  });

  it("respects mapped beats, real playback rate, corrected uneven attacks, and the end of a short song", () => {
    const times = [.1, .24, .4, .68, 1.1, 1.27, 1.5, 1.98];
    const mapped = { ...song, beats: times.map(time => ({ time, bar: false })) };
    assert.deepEqual(responseBeats(mapped, 0, 1), [.24, .68, 1.1, 1.5]);
    assert.deepEqual(responseBeats(mapped, 0, .5), [.24, .68, 1.1, 1.27]);
    assert.equal(responseBeats(mapped, 0, 1.25), undefined);
    const recording = { ...song, matching: "rhythm" as const,
      parts: [{ ...song.parts[0], notes: times.map(time => hit(time).note!) }] };
    assert.deepEqual(responseBeats(recording, 0, 1), [.24, .68, 1.1, 1.5]);
    assert.equal(responseBeats({ ...recording, duration: 1.5 }, 0, 1), undefined);
    assert.equal(activeOvation(cue, 6.5, .5), undefined);
    assert.equal(clapMotion(cue, 5.125, .5), 0);
    assert.ok(clapMotion(cue, 5.125, 1) > 0);
  });

  it("validates, saves and restores crowd contact times across a rewind and a mixed-speed film cut", () => {
    const r = new TakeRecorder();
    r.judge("keys", 3.75, hit(3.75), 4);
    r.attack("live", "keys", 3.75, 64, 100, .4);
    r.ovation(cue);
    const take = r.finish("test", song, "garage", .5, 400, defaultStemMix())!;
    const valid = (beats: number[]) => validTake({ ...take, ovations: [{ ...cue, beats }] }, "test", song, .5, 400);
    assert.ok(valid(cue.beats));
    for (const times of [[1, 2, 3, 4], [4], [4, 5, 6, NaN], [4, 6, 5, 7], [4, 5, 6, 99], new Array(4)]) assert.ok(!valid(times));
    const timeline = new ReplayTimeline(take);
    const state = { song, t: 5, speed: .5, feel: withPreset("house"), reduced: false };
    assert.equal(timeline.sample(8).ovation, undefined);
    assert.deepEqual(timeline.sample(5).ovation, cue);
    assert.equal(replayFrame(1280, 720, { ...state, ovation: timeline.sample(5).ovation }).close, false);
    assert.equal(timeline.sample(0).ovation, undefined);
    assert.deepEqual(singleCut(song, take).soundtrack.claps, cue.beats);
    const cut = concertCut({ chapters: [{ song, take }, { song, take: { ...take, speed: 1.25 } }],
      breaks: [{ duration: 1, taps: [], energy: .5 }] });
    assert.deepEqual(cut.soundtrack.claps, [...cue.beats.map(b => b * 2), ...cue.beats.map(b => 41 + b / 1.25)]);
  });
});
