import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { activeTorso, jointOffset, torsoTurn } from "./torso-turn.ts";
import { INSTRUMENTS } from "./types.ts";

describe("upper body turns", () => {
  it("shifts the chest toward the glance as the shoulders narrow in opposite arcs", () => {
    for (const id of INSTRUMENTS) {
      assert.equal(activeTorso(id, 0), undefined);
      for (const twist of [-1, -.5, .5, 1]) {
        const turn = torsoTurn(id, twist);
        const { x, anchor, height, radius } = turn;
        const y = anchor - height;
        const left = jointOffset(turn, x - radius, y), right = jointOffset(turn, x + radius, y);
        assert.ok(left.x > 0 && right.x < 0);
        assert.ok(left.y * twist > 0 && right.y * twist < 0);
        assert.ok(jointOffset(turn, x, y).x * twist > 0);
        assert.deepEqual(jointOffset(turn, x, anchor), { x: 0, y: 0 });
        assert.deepEqual(jointOffset(turn, x + radius, anchor + 30), { x: 0, y: 0 });
      }
    }
  });

  it("keeps the chest and sleeve joined all the way down to a stationary waist", () => {
    for (const id of INSTRUMENTS) {
      for (let i = -20; i <= 20; i++) {
        const { x, anchor, height, radius, left, right } = torsoTurn(id, i / 20);
        for (const side of [left, right]) {
          const [a, b, c, d, e, f] = side.shoulder;
          const [, , u, v, p, q] = side.sleeve;
          assert.ok(a * d - b * c > .5 && v > .5);
          for (const t of [0, .5, 1]) {
            const px = x + (side === left ? -radius : radius) * t;
            const py = anchor - height * t;
            assert.ok(Math.abs(a * px + c * py + e - (px + u * py + p)) < 1e-9);
            assert.ok(Math.abs(b * px + d * py + f - (v * py + q)) < 1e-9);
          }
          assert.ok(Math.abs(u * anchor + p) < 1e-9);
          assert.ok(Math.abs(v * anchor + q - anchor) < 1e-9);
        }
      }
    }
  });
});
