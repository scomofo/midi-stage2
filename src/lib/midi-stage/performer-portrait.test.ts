import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { expressionAt, paintPortrait, type PortraitMotion } from "./performer-portrait.ts";

const rest: PortraitMotion = { time: 0, beat: 0, look: 0, expression: 0, lag: 0 };

describe("musician portraits", () => {
  it("keeps the atlas face in quiet mode without constructing a canvas or hair rig", () => {
    const head = {} as Path2D;
    const texture = {} as CanvasPattern;
    const calls: Path2D[] = [];
    const ctx = { fill(path: Path2D) { calls.push(path); } };
    paintPortrait(ctx as CanvasRenderingContext2D, "drums", head, texture, null);
    assert.deepEqual(calls, [head]);
    assert.equal((ctx as CanvasRenderingContext2D).fillStyle, texture);
  });

  it("looks along the instrument and blinks independently, keeping eye contact during a short cue", () => {
    const at = (time: number, look = 0) => expressionAt("drums", { ...rest, time, look });
    assert.equal(at(0).open, 0);
    const before = at(5.4);
    assert.ok(before.open > .3);
    assert.equal(at(5.61).open, 0);
    assert.ok(at(5.79).open > .3);
    const reply = at(5.61, -1);
    assert.ok(reply.open > .6 && reply.gaze < before.gaze);
    assert.ok(at(5.61, 1).gaze > before.gaze);
    assert.equal(expressionAt("keys", { ...rest, time: 5.4 }).open, 0);
    assert.deepEqual(at(5.4), before);
  });

  it("keeps hair inertia separate from the expression and returns to the same pose on seek", () => {
    const cue = { time: 17.9, beat: 32.1, lag: 1, expression: .9, look: 1 };
    const pose = expressionAt("guitar", cue);
    assert.equal(pose.trail, 1);
    assert.ok(pose.smile > .8 && pose.part > .5);
    const reverse = expressionAt("guitar", { ...cue, lag: -1 });
    assert.ok(reverse.trail < 0);
    assert.deepEqual({ ...reverse, trail: pose.trail }, pose);
    assert.deepEqual(expressionAt("guitar", cue), pose);
  });

  it("keeps gaze and expression continuous across the independent timing loops", () => {
    const at = (dt: number) => expressionAt("bass", { ...rest, time: 9.5 + dt, beat: 3.9 + dt, expression: .55 });
    assert.deepEqual(at(-.0001), at(.0001));
    assert.ok(expressionAt("bass", { ...rest, beat: 2.4 }).part > .2);
  });
});
