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

  it("leaves the take playable when browser storage is unavailable", async () => {
    const take = chorus();
    assert.equal(await saveTake(take), false);
    assert.equal(await loadTake("setup", song, 1, 800), null);
    assert.equal(new ReplayTimeline(take).sample(37).strikes.keys?.count, 12);
  });
});
