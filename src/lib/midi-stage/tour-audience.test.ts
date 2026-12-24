import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { withPreset } from "./feel.ts";
import { nextCrowdReaction } from "./concert-cues.ts";
import { audienceCue, audienceWave } from "./tour-audience.ts";

const frame = {
  status: "playing", demo: false, reduced: false, feel: withPreset("house"),
  t: 8.5, speed: 1, applause: { level: .8, side: -1, lift: .6 },
  crowdReaction: nextCrowdReaction(null, "overdrive", 8, 1),
};

describe("World Tour audience", () => {
  it("directs the immediate lift to the playing side and shares participation with the room", () => {
    for (const side of [-1, 1]) {
      const state = { ...frame, applause: { ...frame.applause, side } };
      const left = audienceCue(state, 17, 0);
      const right = audienceCue(state, 17, 1);
      assert.equal(left.level, .8);
      assert.equal(right.level, left.level);
      assert.ok(side < 0 ? left.lift > right.lift : right.lift > left.lift);
      assert.ok(Math.min(left.lift, right.lift) > 0);
    }
    const absent = audienceCue({ ...frame, applause: undefined }, 17, 0);
    assert.deepEqual([absent.level, absent.lift], [0, 0]);
    assert.ok(audienceWave(absent, 0, 80) > 0, "legacy stage cues still trigger a wave");
  });

  it("keeps each row on song time, including pause and altered tempo", () => {
    const cue = audienceCue(frame, 17, 0);
    assert.deepEqual(audienceCue({ ...frame, status: "paused" }, 17, 0), cue);
    assert.deepEqual(audienceCue({ ...frame, speed: .5, t: 8.25 }, 17, 0), cue);
    const early = audienceCue({ ...frame, t: 8.25 }, 16.5, 0);
    assert.ok(audienceWave(early, 0, 80) > 0);
    assert.equal(audienceWave(early, 3, 80), 0);
    assert.ok(audienceWave(cue, 3, 80) > 0);
    const streak = nextCrowdReaction(null, "streak", 8, 1, 10);
    const small = audienceCue({ ...frame, crowdReaction: streak }, 17, 0);
    assert.ok(audienceWave(small, 0, 80) > 0);
    assert.equal(audienceWave(small, 3, 80), 0);
    assert.equal(audienceWave(audienceCue({ ...frame, t: 10.4 }, 21, 1), 3, 230), 0);
  });

  it("parks the room in quiet modes and never awards participation to autoplay", () => {
    for (const parked of [{ status: "ready" }, { t: -1 }, { reduced: true }, { feel: withPreset("calm") }]) {
      const cue = audienceCue({ ...frame, ...parked }, 17, 0);
      assert.ok(cue.still);
      assert.deepEqual([cue.beat, cue.level, cue.lift, cue.reaction], [0, 0, 0, null]);
    }
    const demo = audienceCue({ ...frame, demo: true }, 17, 0);
    assert.deepEqual([demo.beat, demo.level, demo.lift, demo.reaction], [17, 0, 0, null]);
  });
});
