import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { replayFrame } from "./cinematic-stage.ts";
import { concertShot } from "./concert-direction.ts";
import { withPreset } from "./feel.ts";
import { makeOpenStage } from "./songs.ts";
import { depthPlane } from "./stage-depth.ts";

describe("concert depth", () => {
  const song = makeOpenStage("standard");

  it("keeps the wall and stage lip still with the camera parked", () => {
    for (const layer of ["wall", "lip"] as const) {
      assert.deepEqual(depthPlane(1, 0.5, layer), { x: 0, y: 0, scale: 1 });
    }
  });

  it("moves the wall less than the band and the monitors more, around the same floor mark", () => {
    for (const t of [5, 15, 25, 35, 55]) {
      const { zoom, pivot } = concertShot(song, t, 1, true);
      const wall = depthPlane(zoom, pivot, "wall");
      const lip = depthPlane(zoom, pivot, "lip");
      assert.ok(zoom * wall.scale > 1 && wall.scale < 1 && lip.scale > 1);
      for (const plane of [wall, lip]) {
        assert.ok(Math.abs(plane.x + plane.scale * pivot - pivot) < 1e-9);
        assert.ok(Math.abs(plane.y + plane.scale * 0.342 - 0.342) < 1e-9);
      }
    }
  });

  it("covers all four edges throughout a film, including the cut into each close-up", () => {
    for (const [w, h] of [[1024, 768], [1440, 810], [1920, 800]]) {
      for (let t = 0; t < song.duration; t += 0.25) {
        const frame = replayFrame(w, h, { song, t, speed: 1, feel: withPreset("arena"), reduced: false });
        const width = frame.width * frame.zoom;
        const height = frame.height * frame.zoom;
        const plane = depthPlane(frame.zoom, (w / 2 - frame.x) / width, "wall", Math.max(0, -frame.y / height));
        const x = frame.x + plane.x * width, y = frame.y + plane.y * height;
        assert.ok(x <= 1e-6 && y <= 1e-6, `uncovered top or left at ${t}s (${w} × ${h})`);
        assert.ok(x + plane.scale * width >= w && y + plane.scale * height >= h);
      }
    }
  });
});
