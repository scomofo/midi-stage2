import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandMotion } from "./band-motion.ts";
import { makeCopperWire } from "./band-songs.ts";
import { withPreset } from "./feel.ts";
import { headOrientation, turnedEyes } from "./head-turn.ts";
import { exchangeAt } from "./stage-exchange.ts";
import { INSTRUMENTS, type Instrument } from "./types.ts";

describe("turning toward the next player", () => {
  const song = makeCopperWire("expert");
  const change = song.sections.find(s => s.name === "DOUBLE TIME")!.time;
  const frame = { song, t: 0, status: "playing", now: 1, speed: 1, demo: true, reduced: false,
    players: [], judges: new Map(), flashes: [], feel: withPreset("house") };

  it("passes through the front view without a jump or a sideways roll", () => {
    for (const id of INSTRUMENTS) {
      const left = headOrientation(id, -1), front = headOrientation(id, -.5), right = headOrientation(id, 0);
      assert.deepEqual([left.facing, front.facing, right.facing], [-1, 0, 1]);
      assert.equal(left.x + right.x, 2 * front.x);
      assert.equal(left.roll, -right.roll);
      assert.equal(front.roll, 0);
      let prev = left;
      for (let i = 1; i <= 100; i++) {
        const current = headOrientation(id, i / 100 - 1);
        assert.ok(current.facing > prev.facing);
        assert.ok(Math.hypot(current.x - prev.x, current.y - prev.y) < 2);
        prev = current;
      }
    }
  });

  it("reveals the hidden eye at the front and keeps both lids on the face", () => {
    const landmark = {
      keys: [371.8, 190.2, 14.8, .43], drums: [415.4, 238.3, 13.5, .43],
      guitar: [338.7, 171, 11.6, .36], bass: [330.7, 158.7, 13.4, .32],
    };
    for (const id of INSTRUMENTS) {
      const [near, far] = turnedEyes(id, -.5, landmark[id]);
      assert.ok(Math.abs(near[0] + near[2] + far[0]) < .001);
      assert.equal(near[2], far[2]);
      for (let i = 0; i <= 32; i++) {
        for (const [x, y, width, tilt] of turnedEyes(id, -i / 32, landmark[id])) {
          assert.ok([x, y, width, tilt].every(Number.isFinite));
          assert.ok(width > 0 && x > -55 && x + width < 55);
        }
      }
    }
  });

  it("leads with the eyes and lets the shoulders settle after the head", () => {
    const cue = (offset: number) => exchangeAt(song, change + offset, 1, "drums")!;
    const early = cue(-1.18), turn = cue(-1), release = cue(.48);
    assert.ok(early.look > 0 && early.turn === 0 && early.twist === 0);
    assert.ok(turn.look > turn.turn && turn.turn > 0 && turn.twist === 0);
    assert.ok(release.turn === 0 && release.twist > 0);
  });

  it("faces the right partner on each side of the kit after a seek", () => {
    const at = (t: number, id: Instrument) => bandMotion({ ...frame, t }, id, t * song.bpm / 60)!;
    const before = at(change - .16, "drums");
    assert.equal(before.turn, 1);
    assert.equal(at(change - .16, "guitar").turn, -1);
    assert.equal(at(80, "bass").turn, -1);
    assert.equal(at(88.75, "drums").turn, -1);
    assert.equal(at(88.75, "keys").turn, 1);
    assert.deepEqual(at(change - .16, "drums"), before);
  });

  it("lets only the featured player face the crowd on the two middle claps", () => {
    const at = (t: number, id: Instrument, demo = false) => bandMotion({ ...frame, t, demo,
      ovation: { time: 1.6, id: "drums", beats: [2, 2.5, 3, 3.5] },
    }, id, t * song.bpm / 60)!;
    for (const t of [2.5, 3]) {
      assert.equal(at(t, "drums").turn, -.5);
      assert.equal(at(t, "drums").portrait?.audience, 1);
      assert.equal(at(t, "bass").portrait?.audience, 0);
      assert.equal(at(t, "drums", true).portrait?.audience, 0);
    }
    for (const t of [2, 3.5]) assert.equal(at(t, "drums").portrait?.audience, 0);
  });
});
