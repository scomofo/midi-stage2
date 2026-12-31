import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { StringPerformance } from "./string-performance.ts";
import { bassReach, guitarReach } from "./picking-hand.ts";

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

  it("separates a compact pick from a forearm-led chord while preserving contact", () => {
    function hand(age: number, chord: boolean) {
      const hands = new StringPerformance("guitar");
      hands.note(age, 44, 1, 1, 4, 6, "down");
      if (chord) hands.note(age, 50, 2, 1, 5, 5, "down");
      return hands;
    }
    const early = hand(.045, true), late = hand(.063, true);
    assert.ok(early.arm > early.sweep && early.arm > 1.8 * hand(.045, false).arm);
    assert.ok(late.arm < early.arm && late.sweep > early.sweep);
    assert.equal(hand(0, true).arm, 0);
    assert.equal(hand(0, false).arm, 0);
    assert.ok(hand(-.06, true).arm < 0);
    assert.deepEqual(hand(.045, true), early);
  });

  it("keeps close alternations on the current course until the pick crosses it", () => {
    for (const gap of [.055, .085, .105]) {
      const hands = new StringPerformance("guitar");
      hands.note(0, 64, 1, 1, 0, 1, "up");
      hands.note(-gap, 40, 2, 1, 0, 6, "down");
      hands.note(-gap, 45, 3, 1, 0, 5, "down");
      assert.equal(hands.sweep, 0);
      assert.equal(hands.arm, 0);
      assert.equal(hands.pickOffset, .5);
    }
  });

  it("keeps alternating bass fingertips on all four strings through the previous release", () => {
    for (const x of [-2, 8]) {
      for (const string of [1, 2, 3, 4]) {
        const hands = new StringPerformance("bass");
        const count = x === 8 ? 3 : 2;
        hands.note(.046, 40, count - 1, 1, 1, 1);
        hands.note(0, 31, count, 1, 3, string);
        const wrist = -.17 * hands.sweep, arm = .092 * hands.arm;
        assert.ok(arm > 0 && wrist < 0);
        const y = bassReach(x, hands.reach[x === 8 ? 0 : 1], arm, wrist);
        const [ex, ey] = rotate(192 - 230, 326 - 370, .38);
        const [px, py] = rotate(x + 8, y + 36, wrist);
        const [dx, dy] = rotate(px - 8 - ex, py - 36 - ey, arm);
        const line = 11 + 8 * (4 - string) - (38 + ex + dx) / 110;
        assert.ok(Math.abs(ey + dy - line) < .001);
      }
    }
  });

  it("lets fretting fingers lift at different rates while keeping held notes down", () => {
    const hands = new StringPerformance("guitar");
    hands.note(.14, 45, 1, 1, 1, 5);
    hands.note(.14, 50, 2, 1, 3, 4);
    assert.ok(Math.abs(hands.pressure[1] - hands.pressure[3]) > .1);
    assert.ok(hands.roll > 0 && hands.roll < 1);
    hands.hold(45, 1, 1, 5);
    assert.equal(hands.pressure[3], 1);
    assert.ok(hands.pressure[1] < 1);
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
