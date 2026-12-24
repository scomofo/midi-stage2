import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ANSWER,
  BREAK,
  CADENCE,
  HOUSE_RIFF,
  TOTAL_STEPS,
  WARM_UP,
  WRITE,
  bandNote,
  canPlay,
  displayRiff,
  midiKey,
  newTake,
  replay,
  strike,
} from "./house-lights.ts";

describe("House Lights", () => {
  it("only captures writing bars, never warm-up, the break or the band response", () => {
    const start = newTake();
    assert.equal(canPlay(start, WARM_UP - 0.0001), false);
    assert.equal(canPlay(start, WARM_UP), true);
    const warm = strike(start, WRITE - 0.001, 1);
    assert.equal(displayRiff(warm, WRITE - 1)[7], 1);
    assert.equal(warm.reply, "house");
    assert.deepEqual(displayRiff(warm, BREAK), HOUSE_RIFF);
    for (const p of [-1, 0, BREAK, ANSWER, TOTAL_STEPS]) assert.equal(strike(warm, p, 2), warm);
  });

  it("snaps to nearest eighth, resolves collisions and keeps the last active bar", () => {
    const first = strike(newTake(), WRITE + 0.6, 1);
    assert.equal(first.reply, "player");
    assert.deepEqual(first.riff, [0, 1, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual(displayRiff(first, BREAK), first.riff);
    const overwritten = strike(first, WRITE + 1.35, 2);
    assert.equal(overwritten.riff[1], 2);
    assert.equal(first.riff[1], 1);
    const next = strike(overwritten, WRITE + 8, 1);
    const last = strike(next, BREAK - 0.01, 2);
    assert.deepEqual(last.riff, [1, 0, 0, 0, 0, 0, 0, 2]);
    assert.deepEqual(displayRiff(last, WRITE), overwritten.riff);
    assert.deepEqual(displayRiff(last, WRITE + 8), last.riff);
  });

  it("queues the riff on guitar and chorus only, with no duplicate live attacks", () => {
    const live = strike(strike(newTake(), WRITE, 2), WRITE + 2, 1);
    for (const take of [live, replay(live.riff)]) {
      for (let i = WARM_UP; i < TOTAL_STEPS; i++) {
        assert.equal(bandNote(take, i), i >= ANSWER && i < CADENCE ? live.riff[i % 8] : 0);
      }
    }
    assert.equal(canPlay(replay(live.riff), WRITE), false);
  });

  it("keeps example and fixed replies separate from player credit", () => {
    const demo = newTake("demo");
    assert.equal(strike(demo, WRITE, 2), demo);
    assert.equal(demo.reply, "demo");
    assert.equal(bandNote(demo, WRITE + 8), bandNote(demo, ANSWER));
    assert.equal(newTake("fixed").reply, "house", "silence gets the same fallback");
    const fixed = strike(newTake("fixed"), WRITE, 2);
    assert.equal(displayRiff(fixed, WRITE)[0], 2);
    assert.equal(fixed.reply, "fixed");
    assert.deepEqual(fixed.riff, HOUSE_RIFF);
    assert.equal(bandNote(fixed, ANSWER), 1);
    const again = replay(fixed.riff, "fixed");
    assert.equal(again.reply, "fixed");
    assert.equal(bandNote(again, ANSWER), 1);
  });

  it("accepts E and G in any MIDI octave, ignoring other notes", () => {
    assert.deepEqual([52, 64, 67, 79, 66, 60].map(midiKey), [1, 1, 2, 2, null, null]);
  });
});
