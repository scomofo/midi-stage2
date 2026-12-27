import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TakeRecorder } from "./performance-take.ts";
import { ReplayTimeline, highlightTime } from "./replay-timeline.ts";
import { makeOpenStage } from "./songs.ts";
import { defaultStemMix } from "./stem-mix.ts";
import { validTake, loadTake, saveTake } from "./take-store.ts";

const song = makeOpenStage("standard");
const finish = (r: TakeRecorder, score = 800) => r.finish("setup", song, "garage", 1, score, defaultStemMix());

function chorus() {
  const r = new TakeRecorder();
  r.judge("keys", 31.081, { grade: "miss", delta: 0 }, 0);
  for (let i = 0; i < 12; i++) {
    const time = 31.08 + i / 2;
    const pitch = i % 2 ? 69 : 60;
    r.judge("keys", time, { grade: "great", score: 75, delta: 80 }, i + 1);
    r.attack("computer", "keys", time, pitch, 91, 1.1);
  }
  r.release("computer", 37.2);
  r.cheer(34, 0.9, 0.25);
  r.boost(36);
  r.endBoost(42);
  return finish(r)!;
}

describe("recorded performance", () => {
  it("brings the same crowd back on an encore replay, including after a rewind", () => {
    const r = new TakeRecorder();
    r.judge("keys", 1, { grade: "perfect", delta: 0, score: 100 }, 1);
    r.attack("key", "keys", 1, 67, 107, 1);
    const take = r.finish("setup", song, "world-arena", 1, 100, defaultStemMix(), "drums", { energy: .72, targets: 8 })!;
    const timeline = new ReplayTimeline(take);
    assert.ok(validTake(take, "setup", song, 1, 100));
    assert.equal(timeline.sample(1).concertEnergy, .76);
    assert.equal(timeline.sample(0).concertEnergy, .72);
    assert.equal(timeline.sample(1).concertEnergy, .76);
    assert.equal(new ReplayTimeline(chorus()).sample(1).concertEnergy, undefined);
    for (const crowd of [{ energy: NaN, targets: 8 }, { energy: .5, targets: 0 }, { energy: 2, targets: 1 }]) {
      assert.ok(!validTake({ ...take, crowd }, "setup", song, 1, 100));
    }
  });

  it("separates attacks from judgments, preserves octaves and ends notes on release or pause", () => {
    const r = new TakeRecorder();
    r.judge("keys", 1, { grade: "great", score: 75, delta: 14 }, 1);
    r.attack("device-A", "keys", 1, 48, 74, 2);
    r.attack("device-B", "keys", 1.01, 72, 107, 1.5);
    r.release("device-A", 1.5);
    r.silence(2);
    r.judge("drums", 3, { grade: "extra", delta: 0 }, 0);
    r.attack("drum", "drums", 3, 42, 90, 0.1);
    r.release("drum", 3.01);
    r.judge("bass", 4, { grade: "miss", delta: 0 }, 0);
    const take = finish(r)!;
    assert.deepEqual(take.notes.map(n => [n.pitch, n.velocity, n.duration]), [[48, 74, 0.5], [72, 107, 0.99], [42, 90, 0.1]]);
    assert.ok(!JSON.stringify(take).includes("device-"));
    assert.deepEqual(take.events.map(e => e.grade), ["great", "extra", "miss"]);
  });

  it("omits empty or unscored takes and clips a boost at the end", () => {
    const r = new TakeRecorder();
    assert.equal(finish(r), null);
    r.attack("key", "bass", 0, 41, 80, 1);
    r.boost(song.duration - 0.2);
    assert.equal(finish(r, 0), null);
    assert.equal(finish(r)!.boosts[0].end, song.duration);
  });

  it("picks a played highlight, independent of a silent intro and later misses", () => {
    const take = chorus();
    assert.ok(highlightTime(take) > 29 && highlightTime(take) < 31);
    assert.equal(take.events[0].time, 31.08);
    assert.equal(take.notes[0].duration, 0.5);
    assert.equal(take.cheers.length, 2);
  });

  it("restores poses, crowd waves, holds and Overdrive exactly after a backward seek", () => {
    const take = chorus();
    const timeline = new ReplayTimeline(take);
    const frame = structuredClone(timeline.sample(36.75));
    assert.equal(frame.strikes.keys?.time, 36.58);
    assert.equal(frame.strikes.keys?.grade, "great");
    assert.ok(frame.applause.level > 0.5);
    assert.equal(frame.crowdReaction?.kind, "overdrive");
    assert.equal(frame.replayHolds[0].pitch, 69);
    assert.ok(frame.overdriveActive);
    assert.equal(timeline.sample(42).overdriveActive, false);
    const intro = timeline.sample(1);
    assert.deepEqual(intro.strikes, {});
    assert.equal(intro.crowdReaction, null);
    assert.deepEqual(intro.replayHolds, []);
    assert.deepEqual(timeline.sample(36.75), frame);
    assert.deepEqual(new ReplayTimeline(take).sample(36.75), frame);
  });

  it("rejects stale, corrupt, or mismatched best takes", () => {
    const take = chorus();
    const ok = (t: typeof take) => validTake(t, "setup", song, 1, 800);
    assert.ok(ok(take));
    for (const change of [{ key: "other" }, { score: 801 }, { speed: 0.75 }, { songId: "other" },
      { duration: 1 }, { notes: [...take.notes].reverse() }, { boosts: [{ time: 5, end: 4 }] },
      { notes: [{ ...take.notes[0], pitch: -1 }] }, { cheers: [{ time: 1, intensity: NaN, duration: 2 }] },
      { events: [] }]) assert.ok(!ok({ ...take, ...change }));
  });

  it("replays the original stage partner and every queued move after pauses and seeks", () => {
    const r = new TakeRecorder();
    r.attack("note", "bass", 1, 41, 80, 1);
    for (let i = 1; i <= 12; i++) {
      r.judge("bass", i / 4, { grade: "perfect", delta: 0, score: 100 }, i);
    }
    r.boost(2.5);
    const take = r.finish("setup", song, "garage", 0.75, 1200, defaultStemMix(), "guitar")!;
    assert.equal(take.partner, "guitar");
    assert.equal(validTake(take, "setup", song, 0.75, 1200), true);
    const timeline = new ReplayTimeline(take);
    const signatures = [
      { id: "keys", time: 1, partner: "guitar" },
      { id: "drums", time: 2.2, partner: "guitar" },
      { id: "guitar", time: 3.4 },
      { id: "bass", time: 4.6, partner: "guitar" },
    ];
    for (const move of signatures) {
      assert.deepEqual(timeline.sample(move.time).signature, move);
      assert.deepEqual(timeline.sample(move.time).signature, move);
      assert.deepEqual(new ReplayTimeline(take).sample(move.time).signature, move);
    }
    assert.equal(timeline.sample(5.8).signature, undefined);
    assert.equal(timeline.sample(0).signature, undefined);
    assert.deepEqual(timeline.sample(5).signature, signatures[3]);
    assert.deepEqual(timeline.sample(1.5).signature, signatures[0]);
  });

  it("reconstructs gestures for old unpaired movies and rejects unknown saved partners", () => {
    const take = chorus();
    assert.equal(Object.hasOwn(take, "partner"), false);
    assert.deepEqual(new ReplayTimeline(take).sample(35).signature, { id: "drums", time: 34.58 });
    for (const partner of ["unknown", 1, null, {}, ["keys"]]) {
      const corrupt = JSON.parse(JSON.stringify({ ...take, partner }));
      assert.equal(validTake(corrupt, "setup", song, 1, 800), false);
    }
  });

  it("leaves the take playable when browser storage is unavailable", async () => {
    const take = chorus();
    assert.equal(await saveTake(take), false);
    assert.equal(await loadTake("setup", song, 1, 800), null);
    assert.equal(new ReplayTimeline(take).sample(37).strikes.keys?.count, 12);
  });
});
