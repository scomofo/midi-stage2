import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandMotion } from "./band-motion.ts";
import { makeCopperWire } from "./band-songs.ts";
import { withPreset } from "./feel.ts";
import { legMarks, standingStance } from "./standing-stance.ts";

const level = { shift: 0, lean: 0, dip: 0, sink: 0, twist: 0 };

describe("standing weight transfer", () => {
  it("rolls only the unloading boot, rotating its ankle about a fixed toe", () => {
    for (const id of ["guitar", "bass"] as const) {
      for (const direction of [-1, 1]) {
        const pose = standingStance(id, { ...level, shift: 26 * direction, sink: 18 });
        const front = direction > 0 ? pose.right : pose.left;
        const rear = direction > 0 ? pose.left : pose.right;
        assert.ok(front.angle === 0 && front.ankleX === 0 && front.ankleY === 0);
        assert.ok(front.hipY > rear.hipY && front.kneeY > rear.kneeY);
        assert.ok(rear.ankleY < -2 && Math.sign(rear.angle) === -direction);
        const { toe, floor, ankle, cuff } = legMarks[id][direction > 0 ? 0 : 1];
        const reach = Math.hypot(ankle - toe, cuff - floor);
        assert.ok(Math.abs(Math.hypot(ankle + rear.ankleX - toe, cuff + rear.ankleY - floor) - reach) < 1e-9);
      }
    }
  });

  it("passes through double support, keeping both knees between the waist and cuffs on a deep dip", () => {
    for (const id of ["guitar", "bass"] as const) {
      for (let x = -30; x <= 30; x += .5) {
        const { left, right } = standingStance(id, { ...level, shift: x, dip: 47 });
        assert.ok(!left.angle || !right.angle);
        if (Math.abs(x) < 2) assert.ok(!left.angle && !right.angle);
        for (const [i, leg] of [left, right].entries()) {
          const { hip, knee, cuff } = legMarks[id][i];
          assert.ok(hip + leg.hipY < knee + leg.kneeY && knee + leg.kneeY < cuff + leg.ankleY);
        }
      }
    }
  });

  it("moves Mira between registers without sliding either ankle or lifting a shoe", () => {
    const low = standingStance("keys", { ...level, lean: -.07, twist: -.35 });
    const high = standingStance("keys", { ...level, lean: .07, twist: .35 });
    assert.ok(low.left.hipX < 0 && high.right.hipX > 0);
    assert.ok(low.left.kneeX < 0 && high.left.kneeX > 0);
    assert.ok(low.left.kneeY > low.right.kneeY && high.left.kneeY < high.right.kneeY);
    for (const leg of [low.left, low.right, high.left, high.right]) {
      assert.ok(!leg.ankleX && !leg.ankleY && !leg.angle);
    }
  });

  it("reconstructs the same posture across a pause or seek and follows both sides of a real phrase", () => {
    const song = makeCopperWire("expert");
    const frame: Parameters<typeof bandMotion>[0] = {
      song, t: 0, now: 0, status: "playing", demo: true, speed: 1,
      players: [], judges: new Map(), flashes: [], reduced: false, feel: withPreset("house"),
    };
    for (const id of ["keys", "guitar", "bass"] as const) {
      const sample = (t: number, paused = false) => standingStance(id, bandMotion({
        ...frame, t, now: paused ? 500 : t, status: paused ? "paused" : "playing",
      }, id, t * song.bpm / 60)!);
      const start = id === "keys" ? 71.45 : id === "guitar" ? 77.53 : 80.4;
      const poses = Array.from({ length: 121 }, (_, i) => sample(start + i / 60));
      assert.ok(poses.some(p => p.load > .4) && poses.some(p => p.load < -.4));
      assert.deepEqual(sample(start, true), poses[0]);
      assert.deepEqual(sample(start + .5), poses[30]);
    }
  });
});
