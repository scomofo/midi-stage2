import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BandCues } from "./band-cues.ts";

describe("band signatures", () => {
  it("counts Perfect hits across streak breaks and ignores missed or released notes", () => {
    const cues = new BandCues("bass");
    cues.judge(1, "perfect", 1);
    cues.judge(2, "perfect", 2);
    cues.judge(3, "miss", 0);
    cues.judge(4, "great", 1);
    cues.judge(5, "perfect", 2);
    cues.judge(5.2, "release", 12);
    cues.judge(5.3, "extra", 8);
    cues.judge(6, "perfect", 1);
    assert.equal(cues.sample(5.999, 1), undefined);
    assert.deepEqual(cues.sample(6, 1), { id: "keys", time: 6, partner: "bass" });
    assert.equal(cues.sample(7.6, 1), undefined);
  });

  it("keeps all four gestures on the song clock, including exact ties at low frame rates", () => {
    const cues = new BandCues("drums");
    cues.boost(1);
    for (let i = 1; i <= 12; i++) cues.judge(1, "perfect", i);
    cues.boost(8);
    cues.judge(9, "perfect", 12);
    const timeline = [
      { id: "keys", time: 1, partner: "drums" },
      { id: "drums", time: 2.6 },
      { id: "bass", time: 4.2, partner: "drums" },
      { id: "guitar", time: 5.8, partner: "drums" },
    ];
    assert.deepEqual(cues.sample(6.2, 1), timeline[3]);
    for (const move of timeline) {
      assert.deepEqual(cues.sample(move.time, 1), move);
      assert.deepEqual(cues.sample(move.time + 1.599, 1), move);
    }
    assert.equal(cues.sample(7.4, 1), undefined);
    assert.equal(cues.sample(9, 1), undefined);
  });

  it("queues adjacent moves for 1.6 playback seconds each and respects rests", () => {
    const cues = new BandCues();
    cues.judge(3, "good", 8);
    cues.judge(3.5, "great", 12);
    cues.boost(8);
    assert.deepEqual(cues.sample(3.79, 0.5), { id: "drums", time: 3 });
    assert.deepEqual(cues.sample(3.8, 0.5), { id: "bass", time: 3.8 });
    assert.equal(cues.sample(4.6, 0.5), undefined);
    assert.deepEqual(cues.sample(8, 0.5), { id: "guitar", time: 8 });
    assert.equal(cues.sample(8.8, 0.5), undefined);
  });

  it("matches the sorted replay for slightly out-of-order inputs", () => {
    const cues = new BandCues();
    for (const t of [1, 2, 3, 4, 3.98]) cues.judge(t, "perfect", 1);
    cues.judge(3.99, "great", 8);
    assert.deepEqual(cues.sample(4.1, 1), { id: "keys", time: 3.98 });
    assert.deepEqual(cues.sample(5.7, 1), { id: "drums", time: 5.58 });
  });

  it("does not draw before the downbeat or schedule invalid timestamps", () => {
    const cues = new BandCues();
    cues.judge(NaN, "perfect", 8);
    cues.boost(-1);
    cues.boost(Infinity);
    assert.equal(cues.sample(0, 1), undefined);
    cues.judge(-0.01, "great", 8);
    assert.equal(cues.sample(-0.01, 1), undefined);
    assert.equal(cues.sample(0, 0), undefined);
    assert.equal(cues.sample(0, Infinity), undefined);
    assert.deepEqual(cues.sample(0, 1), { id: "drums", time: 0 });
  });
});
