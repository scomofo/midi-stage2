import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { withPreset } from "./feel.ts";
import { nextCrowdReaction } from "./concert-cues.ts";
import { VENUES } from "./career.ts";
import { audienceCue, audienceWave, houseAudience, phoneLight } from "./tour-audience.ts";

const frame = {
  status: "playing", demo: false, reduced: false, feel: withPreset("house"),
  t: 8.5, speed: 1, applause: { level: .8, side: -1, lift: .6 },
  crowdReaction: nextCrowdReaction(null, "overdrive", 8, 1),
};

describe("World Tour audience", () => {
  it("keeps hands and lights up from the previous song without overriding calm or demo", () => {
    const state = { ...frame, crowdReaction: null, applause: undefined, concertEnergy: .9 };
    const quiet = audienceCue({ ...state, concertEnergy: .1 }, 9, 0);
    const loud = audienceCue(state, 9, 0);
    assert.ok(loud.level > quiet.level);
    assert.ok(phoneLight(loud, 55) > phoneLight(quiet, 55));
    assert.equal(audienceCue({ ...state, demo: true }, 9, 1).level, 0);
    assert.equal(audienceCue({ ...state, reduced: true }, 9, 0).level, 0);
  });

  it("grows the pit and adds distant rows while keeping the last stop inside the fan atlas", () => {
    const houses = VENUES.map(v => houseAudience(v.id));
    assert.equal(new Set(houses.map(h => h.gesture)).size, houses.length);
    assert.equal(houses[0].rows, 0);
    assert.equal(houseAudience("unknown"), houses[0]);
    for (let i = 1; i < houses.length; i++) {
      assert.ok(houses[i].pit > houses[i - 1].pit);
      assert.ok(houses[i].rows >= houses[i - 1].rows);
      assert.ok(Math.round(houses[i].pit * 1.45) <= 22, "replay fans per side");
    }
    assert.ok(houses.at(-1)!.rows > houses.at(-2)!.rows);
  });

  it("carries phone lights across the stands on a streak or boost and freezes on pause", () => {
    const light = (extra: Partial<typeof frame>, x: number) => phoneLight(audienceCue({ ...frame, ...extra }, 17, 0), x);
    const base = { crowdReaction: null };
    assert.ok(light({ t: 8.2 }, 0) > light(base, 0));
    assert.equal(light({ t: 8.2 }, 650), light(base, 650));
    assert.ok(light({ crowdReaction: nextCrowdReaction(null, "streak", 8, 1, 10) }, 650) > light(base, 650));
    assert.equal(light({ status: "paused" }, 650), light({}, 650));
    assert.equal(light({ speed: .5, t: 8.25 }, 650), light({}, 650));
    assert.equal(light({ demo: true }, 650), light({ ...base, demo: true }, 650));
    assert.equal(light({ reduced: true }, 0), light({ feel: withPreset("calm") }, 650));
  });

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
