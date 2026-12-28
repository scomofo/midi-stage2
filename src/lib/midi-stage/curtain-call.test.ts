import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { curtainCall, finaleLeadIn, type CurtainState } from "./curtain-call.ts";
import { withPreset } from "./feel.ts";
import { replayFrame } from "./cinematic-stage.ts";
import { makeOpenStage } from "./songs.ts";
import { audienceCue, pitMotion } from "./tour-audience.ts";

const state: CurtainState = {
  t: 5, speed: 1, status: "playing", demo: false, reduced: false, feel: withPreset("arena"),
  song: { id: "import", original: false, bpm: 60, duration: 6, tempoMap: [{ time: 0, bpm: 60 }, { time: 4, bpm: 120 }] },
  strikes: { guitar: { time: 1, pitch: 52, lane: 0, grade: "perfect", count: 1 } },
};

describe("closing camera and pit", () => {
  it("counts the two lead-in beats and four closing beats across a tempo change", () => {
    assert.equal(finaleLeadIn(state.song), 2);
    assert.equal(curtainCall({ ...state, t: 3.99 }), null);
    assert.equal(curtainCall({ ...state, t: 4 })?.progress, 0);
    assert.deepEqual(curtainCall(state), { tier: "set", progress: .5 });
    assert.deepEqual(curtainCall({ ...state, speed: .5, status: "paused" }), curtainCall(state));
    assert.equal(curtainCall({ ...state, t: 6 }), null);
    const short = { ...state.song, duration: 2 };
    assert.equal(finaleLeadIn(short), 0);
    assert.equal(curtainCall({ ...state, song: short, t: 1 })?.progress, .5);
  });

  it("waits for a successful strike and excludes rehearsal loops even when they end on the last note", () => {
    const future = { ...state.strikes!.guitar!, time: 5.1 };
    for (const delta of [{ strikes: {} }, { strikes: { guitar: future } }, { practice: true }, { demo: true },
      { t: -1 }, { speed: 0 }, { status: "ready" }, { reduced: true }, { feel: withPreset("calm") }]) {
      assert.equal(curtainCall({ ...state, ...delta }), null);
    }
  });

  it("keeps all four players in the crowd shot, even during a solo or a reduced-motion seek", () => {
    const shot = { ...state, song: makeOpenStage(), crowdView: true };
    for (const [w, h] of [[1024, 768], [1440, 810], [1920, 800]]) {
      const pit = replayFrame(w, h, shot);
      assert.equal(pit.close, false);
      assert.equal(pit.zoom, 1);
      assert.ok(pit.y + .342 * pit.height < .52 * h);
      assert.ok(pit.x < 0 && pit.x + pit.width > w);
      assert.deepEqual(replayFrame(w, h, { ...shot, reduced: true, t: 55 }), pit);
      assert.equal(replayFrame(w, h, { ...shot, crowdView: false }).close, true);
    }
  });

  it("gives the four fans different movement, freezes on pause and parks all four in Calm", () => {
    const sample = (style: number, patch = {}) => pitMotion({ style, phase: 1, delay: .03, tempo: .5 },
      audienceCue({ ...state, ...patch }, 10.81, 0, .6), "friends", 0, 200, .82);
    const styles = [0, 1, 2, 3];
    assert.equal(new Set(styles.map(i => JSON.stringify(sample(i)))).size, 4);
    for (const i of styles) {
      assert.deepEqual(sample(i, { status: "paused" }), sample(i));
      assert.ok(Object.values(sample(i, { feel: withPreset("calm") })).every(n => n === 0));
      assert.equal(sample(i, { demo: true }).finish, 0);
    }
  });

  it("chases inwards in the arena and outwards at the outdoor show", () => {
    const motion = (x: number, gesture: "flags" | "phones") => pitMotion(
      { style: 1, phase: 1, delay: .05, tempo: 1 }, audienceCue(state, 4, 0, .29), gesture, 0, x, 0);
    assert.ok(motion(0, "phones").finish > motion(720, "phones").finish);
    assert.ok(motion(0, "flags").finish < motion(720, "flags").finish);
  });
});
