import assert from "node:assert/strict";
import { test } from "node:test";
import { loadHandMesh } from "./hand-mesh.ts";

const { positions, delta, normals, triangles, nails, occlusion } = loadHandMesh();
const count = positions.length / 3;

test("Dex’s hand is a closed, connected mesh with no open wrist or fingertip edges", () => {
  assert.equal(count, occlusion.length);
  assert.equal(count, nails.length);
  assert.equal(delta.length, positions.length);
  assert.equal(normals.length, positions.length);
  assert.equal(triangles.length % 3, 0);
  const edges = new Set<number>();
  const adjacent = Array.from({ length: count }, () => [] as number[]);
  for (let i = 0; i < triangles.length; i++) {
    const a = triangles[i];
    const b = triangles[i % 3 === 2 ? i - 2 : i + 1];
    assert.ok(a < count && b < count && a !== b);
    assert.ok(!edges.has(a * count + b));
    edges.add(a * count + b);
    adjacent[a].push(b);
  }
  for (const edge of edges) {
    assert.ok(edges.has((edge % count) * count + Math.floor(edge / count)));
  }
  const reached = new Set([0]);
  for (const i of reached) for (const j of adjacent[i]) reached.add(j);
  assert.equal(reached.size, count);
});

test("Dex’s fingers move at the hinge limits while the wrist stays seated", () => {
  assert.ok(nails.some(x => x > .5));
  let active = 0;
  for (let i = 0; i < count; i++) {
    assert.ok(occlusion[i] > 0 && occlusion[i] <= 1);
    assert.ok(nails[i] >= 0 && nails[i] <= 1);
    const j = 3 * i;
    assert.ok(Math.abs(Math.hypot(normals[j], normals[j + 1], normals[j + 2]) - 1) < .008);
    const travel = 13 * Math.hypot(delta[j], delta[j + 1], delta[j + 2]);
    if (positions[j + 1] < 0) assert.equal(travel, 0);
    if (travel > 1) active++;
  }
  assert.ok(active > count / 5);
  for (const hinge of [40, 43, 46, 49, 53]) {
    const p = positions.map((x, i) => x + (hinge - 46) * delta[i]);
    for (let j = 0; j < triangles.length; j += 3) {
      const a = 3 * triangles[j], b = 3 * triangles[j + 1], c = 3 * triangles[j + 2];
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const nx = normals[a] + normals[b] + normals[c];
      const ny = normals[a + 1] + normals[b + 1] + normals[c + 1];
      const nz = normals[a + 2] + normals[b + 2] + normals[c + 2];
      const orientation = (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz;
      assert.ok(orientation > 0, `Inverted triangle ${j / 3} at ${hinge}°`);
    }
  }
});
