import assert from "node:assert/strict";
import test from "node:test";
import type { SoloView } from "./solo";
import { soloCue, soloPlacement } from "./solo-art";

test("Solo calls clear the playable highway and multiplayer labels", () => {
  for (const [w, h] of [[684, 390], [795, 520], [1024, 455], [1280, 585], [1920, 934]]) {
    for (const tour of [true, false]) {
      const far = h * (tour ? .345 : .2);
      const call = soloPlacement(w, h, tour, 1, false);
      const depth = (call.y + call.height - far) / (h * .78 - far);
      const rail = (w - Math.min(w * .72, 720) * (.28 + .72 * depth)) / 2;
      assert.ok(call.x + call.width < rail);
      if (tour) assert.ok(call.y + call.height <= h * .635 - 46 * Math.min(1, w / 1440, h / 558));
      const band = soloPlacement(w, h, tour, 4, false);
      assert.ok(band.y + band.height < far - 27);
      assert.ok(band.x + band.width < w * .4);
    }
  }
});

test("Solo calls distinguish the required grade, holds and the final result", () => {
  const playing: SoloView = {
    id: "keys", partner: "guitar", difficulty: "expert", status: "playing",
    done: 1, total: 6, bonus: 1600, next: "perfect",
  };
  assert.equal(soloCue(playing), "PERFECT NEXT");
  assert.equal(soloCue({ ...playing, next: "hold" }), "HOLD IT");
  assert.equal(soloCue({ ...playing, status: "lost", reason: "release" }), "HOLD TO THE END");
  assert.equal(soloCue({ ...playing, status: "lost", reason: "timing" }), "NEEDED PERFECT");
  assert.equal(soloCue({ ...playing, status: "lost", reason: "timing", next: "great" }), "NEEDED GREAT");
  assert.equal(soloCue({ ...playing, status: "won", done: 6 }), "+1,600 PTS");
});
