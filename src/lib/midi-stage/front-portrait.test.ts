import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { acknowledge, faceSize, frontWeight, projectSection } from "./front-portrait.ts";
import { INSTRUMENTS } from "./types.ts";

describe("front portraits", () => {
  const cheek = { near: -7, ridge: 31, far: 36, width: 32 };
  const pixels = () => new Uint8ClampedArray(faceSize * 4);
  // Different colours on the two sides expose any reflection of the
  // original texture. The asymmetric bounds also test the silhouette.
  const face = pixels(), side = pixels();
  for (let i = 40; i < 125; i++) face.set([i, 0, 0, 255], 4 * i);
  for (let i = 43; i < 132; i++) side.set([0, i, 0, 255], 4 * i);

  function row(yaw: number, left: boolean) {
    const target = pixels();
    projectSection(target, side, face, 0, 43, 131, cheek, 16,
      Math.sin(yaw * 1.13) / Math.sin(1.13), yaw, left);
    return target;
  }

  it("keeps the same hair part and light when crossing the middle from either side", () => {
    const right = row(0, false), left = row(0, true);
    for (let i = 0; i < faceSize; i++) {
      const reverse = faceSize - 1 - i;
      assert.equal(left[4 * reverse + 3], right[4 * i + 3]);
      assert.equal(left[4 * reverse], right[4 * i]);
    }
    assert.ok(right[4 * 46] < right[4 * 110]);
    assert.equal(frontWeight(0), 1);
    assert.equal(frontWeight(1), 0);
  });

  it("keeps a single continuous outline as the far cheek narrows", () => {
    for (const left of [false, true]) {
      for (let i = 0; i <= 16; i++) {
        const yaw = i / 16, result = row(yaw, left);
        const alpha = result.filter((_, n) => n % 4 === 3);
        const visible = alpha.slice(alpha.indexOf(255), alpha.lastIndexOf(255) + 1);
        assert.ok(visible.length > 74 && visible.every(a => a > 128));
        assert.equal(frontWeight(yaw), frontWeight(-yaw));
        assert.deepEqual(row(yaw, left), result);
      }
    }
  });

  it("moves each face with its own timing, including after a pause or rewind", () => {
    const beats = [2, 2.5, 3, 3.5];
    const rolls = new Set<number>();
    for (const id of INSTRUMENTS) {
      assert.equal(acknowledge(id, 1, beats, 0), null);
      const start = acknowledge(id, 2.5, beats, 1)!;
      const finish = acknowledge(id, 3, beats, 1)!;
      rolls.add(start.roll);
      assert.ok(start.roll * finish.roll < 0);
      assert.equal(start.drop + finish.drop, 0);
      const middle = acknowledge(id, 2.75, beats, 1)!;
      assert.ok(middle.drop > 0 && middle.smile > .9);
      assert.deepEqual(acknowledge(id, 2.5, beats, 1), start);
      assert.deepEqual(acknowledge(id, 5.5, beats.map(t => 2 * t), 1), middle);
    }
    assert.equal(rolls.size, 4);
  });
});
