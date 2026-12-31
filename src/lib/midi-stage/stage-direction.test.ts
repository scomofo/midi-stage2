import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeCopperWire, makeVoltageRun } from "./band-songs.ts";
import { bandMark, replayFrame } from "./cinematic-stage.ts";
import { withPreset } from "./feel.ts";
import { sampleMotion } from "./motion-curve.ts";
import { makeOpenStage } from "./songs.ts";
import { coverageAt, stageKey } from "./stage-direction.ts";

describe("director's camera", () => {
  const song = makeCopperWire("expert");
  const hit = song.sections.find(section => section.name === "DOUBLE TIME")!.time;
  const state = { song, t: hit, speed: 1, feel: withPreset("house"), reduced: false };

  it("holds Dex and Jules in the same shot through the crash and passes the light", () => {
    for (const speed of [.7, 1, 1.25]) {
      for (const [w, h] of [[1024, 768], [1440, 900], [1920, 800]]) {
        const at = (age: number) => replayFrame(w, h, { ...state, t: hit + age * speed, speed });
        const cue = at(-1.24), reply = at(1.2);
        assert.equal(cue.coverage?.kind, "duet");
        assert.equal(reply.coverage?.kind, "duet");
        assert.equal(cue.x, reply.x);
        assert.equal(cue.y, reply.y);
        assert.equal(cue.zoom, reply.zoom);
        for (const id of ["drums", "guitar"] as const) {
          const p = bandMark(cue.width, cue.height, id);
          const cx = cue.x + p.center * cue.zoom;
          assert.ok(Math.min(cx, w - cx) > .43 * p.size * cue.zoom);
          assert.ok(cue.y + (p.floor - .83 * p.size) * cue.zoom > 0);
          assert.ok(cue.y + (p.floor - .32 * p.size) * cue.zoom < h);
        }
        assert.ok(stageKey(cue.coverage, "drums") > stageKey(cue.coverage, "guitar"));
        assert.ok(stageKey(reply.coverage, "drums") < stageKey(reply.coverage, "guitar"));
        assert.equal(stageKey(reply.coverage, "keys"), 0);
        assert.deepEqual(cue, at(-1.24));
      }
    }
  });

  it("uses the same edit in Watch the house and replay, respecting fixed views and quiet settings", () => {
    const at = (change: Partial<Parameters<typeof replayFrame>[2]>) => replayFrame(1280, 720, { ...state, ...change });
    assert.deepEqual(at({ bandView: "director" }), at({}));
    for (const change of [{ reduced: true }, { feel: withPreset("calm") }, { tour: false },
      { crowdView: true }, { overdriveActive: true }, { feel: { ...state.feel, camera: false } }]) {
      const frame = at({ ...change, bandView: "director" });
      assert.equal(frame.coverage, undefined);
      assert.equal(frame.close, false);
    }
    for (const bandView of ["drums", "kit", "guitar", "keys", "bass", "band"] as const) {
      assert.equal(at({ bandView }).coverage, undefined);
    }
  });

  it("leaves a whole chorus on the group and makes a one-way move during a portrait", () => {
    const song = makeOpenStage("standard");
    const at = (t: number) => replayFrame(1440, 900, { ...state, t, song });
    const chorus = at(30);
    assert.equal(chorus.close, false);
    for (let t = 30; t < 50; t += .25) assert.deepEqual(at(t), chorus);
    const shots = [3, 4, 5, 6, 7].map(at);
    assert.ok(shots.every((frame, i) => frame.coverage?.kind === "portrait" &&
      (!i || frame.zoom > shots[i - 1].zoom)));
    for (const t of [0, 1, song.duration - 1]) assert.equal(coverageAt(song, t, 1).kind, "ensemble");
  });

  it("keeps the lens continuous across a sustained solo and rejects a one-frame insert", () => {
    const song = makeVoltageRun("expert");
    const at = (t: number) => replayFrame(1440, 900, { ...state, song, t });
    const a = at(39.999), b = at(40);
    assert.equal(a.coverage?.kind, "portrait");
    assert.ok(Math.abs(a.zoom - b.zoom) < 1e-5 && Math.abs(a.x - b.x) < .01);
    const bass = song.parts.find(p => p.type === "bass")!;
    const held = { ...song, bpm: 120, tempoMap: [], beats: [], original: false,
      parts: [{ ...bass, notes: [{ time: 0, pitch: 42, duration: 80, velocity: 86 }] }],
      sections: [{ time: 0, name: "Bass" }] };
    assert.equal(coverageAt({ ...held, duration: 4.12 }, 2.11, 1).kind, "ensemble");
    const late = { ...held, duration: 14, sections: [{ time: .08, name: "Bass" }],
      tempoMap: [{ time: 0, bpm: 120 }, { time: 8, bpm: 60 }] };
    assert.equal(coverageAt(late, 2.09, 1).kind, "ensemble");
    assert.equal(coverageAt(late, 2.11, 1).kind, "portrait");
    assert.equal(coverageAt(late, 9.99, 1).kind, "portrait");
    assert.equal(coverageAt(late, 10, 1).kind, "ensemble");
    const fast = { ...held, bpm: 238, duration: 80 };
    for (let t = 3; t < 78; t += .25) assert.equal(coverageAt(fast, t, 1.25).kind, "portrait");
  });

  it("interpolates captured joints without passing the endpoints or overshooting a reversal", () => {
    const knots = [[1], [9], [10], [-3], [1]];
    for (let i = 0; i < knots.length - 1; i++) {
      const a = knots[i][0], b = knots[i + 1][0];
      for (let k = 0; k <= 100; k++) {
        const y = sampleMotion(knots, i + k / 100, 0);
        assert.ok(y >= Math.min(a, b) && y <= Math.max(a, b));
      }
    }
    assert.equal(sampleMotion(knots, -1, 0), 1);
    assert.equal(sampleMotion(knots, 5, 0), 1);
  });
});
