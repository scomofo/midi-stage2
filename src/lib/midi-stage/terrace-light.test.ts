import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { withPreset } from "./feel.ts";
import { audienceCue, terraceLight } from "./tour-audience.ts";

const scene = { t: 31, status: "playing", demo: false, reduced: false, speed: 1, feel: withPreset("arena") };

describe("upper decks", () => {
  it("sweeps inward in the stadium, outward outdoors and together in the hall", () => {
    for (const span of [324, 720]) {
      for (const side of [0, 1]) {
        const start = audienceCue(scene, 24, side, 0);
        const first = audienceCue(scene, 24, side, .24);
        const last = audienceCue(scene, 24, side, .78);
        assert.equal(terraceLight(first, "phones", span, span), terraceLight(start, "phones", span, span));
        assert.ok(terraceLight(first, "phones", 0, span) > terraceLight(first, "phones", span, span));
        assert.ok(terraceLight(last, "phones", span, span) > terraceLight(last, "phones", 0, span));
        assert.ok(terraceLight(first, "flags", 0, span) < terraceLight(first, "flags", span, span));
        for (const x of [0, span]) assert.equal(terraceLight(first, "applause", x, span), 1);
      }
    }
  });

  it("restores the exact cue on pause or seek and scales it with the lights slider", () => {
    const value = (changes = {}) => terraceLight(audienceCue({ ...scene, ...changes }, 21.3, 1, .61), "phones", 370, 720);
    const initial = value();
    assert.ok(initial > 0 && initial <= 1);
    assert.equal(value({ status: "paused" }), initial);
    assert.equal(value({ feel: { ...scene.feel, lights: .5 } }), initial * .5);
    assert.equal(value({ feel: { ...scene.feel, lights: 0 } }), 0);
    assert.equal(value(), initial);
  });

  it("leaves the closing cue out of quiet, demo and parked scenes", () => {
    for (const extra of [{ demo: true }, { reduced: true }, { feel: withPreset("calm") }, { status: "ready" }, { t: -1 }]) {
      const state = { ...scene, ...extra };
      const light = (curtain: number | null) => terraceLight(audienceCue(state, 27, 0, curtain), "flags", 180, 324);
      assert.equal(light(.5), light(null));
    }
  });
});
