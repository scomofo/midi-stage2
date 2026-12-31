import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { StringPerformance } from "./string-performance.ts";
import { guitarReach } from "./picking-hand.ts";

function rotate(x: number, y: number, a: number) {
  return [x * Math.cos(a) - y * Math.sin(a), y * Math.cos(a) + x * Math.sin(a)];
}

describe("string contact", () => {
  it("lands the pick on all six authored strings, including open strings and alternate tunings", () => {
    for (let string = 1; string <= 6; string++) {
      const hands = new StringPerformance("guitar");
      hands.note(0, 48, 1, .9, 0, string);
      assert.deepEqual(hands.pressure, [0, 0, 0, 0]);
      assert.equal(hands.sweep, 0);
      const pose = guitarReach(hands.pickOffset);
      // Forward-project from the elbow through the wrist to the pick.
      const [ex, ey] = rotate(218 - 278, 314 - 368, .38);
      const [dx, dy] = rotate(32 + 13, 12 + 26, pose.wrist);
      const [x, y] = rotate(dx - 13 - ex, dy - 26 - ey, pose.arm);
      const line = (6 - string) * 24 / 5 - (53 + ex + x) / 108 - .375;
      assert.ok(Math.abs(ey + y - line) < .001);
    }
  });

  it("takes one stroke through a chord and lets each fretted note release independently", () => {
    const hands = new StringPerformance("guitar");
    hands.note(.063, 43, 1, 1, 3, 6, "up");
    hands.note(.063, 50, 2, 1, 5, 5, "up");
    assert.equal(hands.sweep, -1);
    assert.ok(hands.pressure[1] > .99);
    assert.deepEqual(hands.pressure, [0, hands.pressure[1], 0, hands.pressure[1]]);
    const held = new StringPerformance("guitar");
    held.hold(43, .25, 3, 6);
    held.hold(50, 1, 5, 5);
    assert.deepEqual(held.pressure, [0, .25, 0, 1]);
    assert.equal(held.sweep, 0);
  });

  it("alternates the bass finger and curls only the working finger after contact", () => {
    const first = new StringPerformance("bass");
    first.note(0, 45, 1, 1);
    assert.deepEqual(first.pluck, [1, 0]);
    assert.deepEqual(first.reach, [1, 0]);
    assert.deepEqual(first.curl, [0, 0]);
    const second = new StringPerformance("bass");
    second.note(.063, 45, 1, 1);
    second.note(0, 28, 2, 1);
    assert.equal(second.pluck[1], 1);
    assert.equal(second.reach[1], 0);
    assert.deepEqual(second.curl, [1, 0]);
    const rest = new StringPerformance("bass");
    rest.note(.25, 45, 1, 1);
    assert.deepEqual(rest, new StringPerformance("bass"));
  });

  it("passes continuously from a fast downstroke into the next upstroke", () => {
    let previous = 0;
    for (let ms = -105; ms <= 400; ms++) {
      const hands = new StringPerformance("guitar");
      hands.note(ms / 1000, 60, 1, 1, 1, 2, "down");
      hands.note((ms - 126) / 1000, 50, 2, 1, 0, 4, "up");
      assert.ok(Math.abs(hands.sweep) <= 1);
      assert.ok(Math.abs(hands.sweep - previous) < .06);
      assert.ok(Math.abs(hands.pickOffset) <= .5);
      previous = hands.sweep;
    }
    assert.equal(previous, 0);
  });
});
