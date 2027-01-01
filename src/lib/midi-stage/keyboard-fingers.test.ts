import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandMotion } from "./band-motion.ts";
import { makeCopperWire } from "./band-songs.ts";
import { withPreset } from "./feel.ts";
import { keyboardFinger } from "./keyboard-fingers.ts";

const digits = [0, 1, 2, 3, 4];

describe("Mira's hands", () => {
  it("opens one thumb on each inside edge, behind the index knuckle and clear of its pad", () => {
    const left = keyboardFinger(true, 4, 0, 0, 0, 0);
    const right = keyboardFinger(false, 0, 0, 0, 0, 0);
    assert.ok(left.tipX < right.tipX);
    for (const low of [true, false]) {
      const hand = digits.map(i => keyboardFinger(low, i, 0, 0, 0, 0));
      const [thumb, index] = low ? hand.reverse() : hand;
      const inward = low ? 1 : -1;
      const spacing = Math.abs(thumb.keyX - index.keyX);
      assert.deepEqual(hand.filter(p => p.thumb), [thumb]);
      assert.ok(thumb.rootY < index.rootY && inward * (index.rootX - thumb.rootX) > 0);
      assert.ok(inward * (thumb.tipX - thumb.rootX) > Math.abs(thumb.tipY - thumb.rootY));
      assert.ok(inward * (thumb.tipX - index.tipX) > spacing);
      assert.ok(thumb.tipY < index.tipY);
    }
  });

  it("rotates free pads and knuckles as one hand while all ten contacts stay on their keys", () => {
    for (const low of [true, false]) for (const roll of [-.4, .23]) {
      const c = Math.cos(roll), s = Math.sin(roll);
      const rest = digits.map(i => keyboardFinger(low, i, 0, 0, 0, 0));
      const moved = digits.map(i => keyboardFinger(low, i, 0, 5, -4, roll));
      for (const i of digits) {
        for (const [x, y] of [["rootX", "rootY"], ["tipX", "tipY"]] as const) {
          const u = rest[i][x] - rest[2].rootX, v = rest[i][y] - rest[2].rootY;
          assert.ok(Math.abs(moved[i][x] - moved[2].rootX - (c * u - s * v)) < 1e-9);
          assert.ok(Math.abs(moved[i][y] - moved[2].rootY - (s * u + c * v)) < 1e-9);
        }
        const held = keyboardFinger(low, i, 1, 5, -4, roll);
        assert.deepEqual([held.tipX, held.tipY], [rest[i].keyX, rest[i].keyY]);
        if (i) assert.ok(held.tipX > rest[i - 1].keyX);
      }
    }
  });

  it("keeps each thumb clear of the index through Copper Wire chord attacks and releases", () => {
    const song = makeCopperWire("expert");
    const state = { song, status: "playing", now: 1, speed: 1, demo: true, reduced: false,
      players: [], judges: new Map(), flashes: [], feel: withPreset("house") };
    const notes = song.parts.find(p => p.type === "keys")!.notes;
    const contacts = new Set<boolean>(), transitions = new Set<boolean>();
    for (const time of new Set(notes.map(n => n.time))) for (const age of [-.04, 0, .11]) {
      const t = time + age;
      if (t < 0) continue;
      const pose = bandMotion({ ...state, t }, "keys", t * song.bpm / 60)!;
      const chord = [...pose.keysL!, ...pose.keysR!].filter(p => p === 1).length > 1;
      for (const low of [true, false]) {
        const pressure = low ? pose.keysL! : pose.keysR!;
        const wrist = low ? pose.wrists!.left : pose.wrists!.right;
        const hand = pressure.map((p, i) => keyboardFinger(low, i, p, 0, 0, -wrist.pitch * Math.PI / 180,
          Math.max(pressure[i - 1] ?? 0, pressure[i + 1] ?? 0)));
        const [thumb, index] = low ? hand.reverse() : hand;
        const load = pressure[low ? 4 : 0];
        if (chord && load === 1) contacts.add(low);
        if (load > 0 && load < 1) transitions.add(low);
        assert.ok((low ? 1 : -1) * (thumb.tipX - index.tipX) > Math.abs(thumb.keyX - index.keyX) / 2);
      }
    }
    assert.equal(contacts.size, 2);
    assert.equal(transitions.size, 2);
  });
});
