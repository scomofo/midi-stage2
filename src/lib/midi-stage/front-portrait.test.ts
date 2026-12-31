import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { acknowledge, eyeDrop, faceSize, frontWeight, projectSection } from "./front-portrait.ts";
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

  it("keeps a single lash line through the drummer's three-quarter turn", () => {
    const n = faceSize, stride = n * 4;
    function lid(y: number) {
      const data = new Uint8ClampedArray(n * stride).fill(255);
      const off = (n / 2 + y) * stride;
      for (let x = off; x < off + stride; x += 4) data[x] = data[x+1] = data[x+2] = 0;
      return data;
    }
    const front = lid(7), profile = lid(7 + eyeDrop.drums);
    for (const yaw of [8 / 16, 9 / 16, 10 / 16]) {
      const out = new Uint8ClampedArray(n * stride);
      const lines = [];
      for (let y = 2; y < 19; y++) {
        const base = (n / 2 + y) * stride;
        projectSection(out, profile, front, base, 0, n - 1, cheek, y + .5,
          Math.sin(yaw * 1.13) / Math.sin(1.13), yaw, false, eyeDrop.drums);
        if (out[base + n * 2] < 190) lines.push(y);
      }
      assert.ok(lines.length && lines[lines.length - 1] - lines[0] <= 1);
      assert.ok(Math.abs(lines[0] - (7 + eyeDrop.drums * (1 - frontWeight(yaw)))) < 1.5);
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
