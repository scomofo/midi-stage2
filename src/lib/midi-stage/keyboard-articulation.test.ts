import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandMotion } from "./band-motion";
import { makeCopperWire } from "./band-songs";
import { withPreset } from "./feel";
import { KeyboardArticulation } from "./keyboard-articulation";
import { keyboardFinger } from "./keyboard-fingers";

describe("keyboard articulation", () => {
  it("seats all voices of a chord on the beat and clears the outside fingers separately", () => {
    const chord = (age: number) => {
      const keys = new KeyboardArticulation();
      for (const pitch of [60, 61, 64, 67]) keys.note(age, pitch, .76);
      return keys;
    };
    assert.deepEqual(chord(-.105).right, [0, 0, 0, 0, 0]);
    assert.ok(chord(-.035).right[1] > 0 && chord(-.035).right[1] < 1);
    assert.deepEqual(chord(0).right, [1, 1, 1, 0, 0]);
    assert.deepEqual(chord(0).left, [0, 0, 0, 0, 1]);
    const release = chord(.124).right;
    assert.ok(release[0] > release[1] && release[1] > release[2] && release[2] > 0);
    assert.equal(chord(.2).right.some(Boolean), false);
  });

  it("keeps sustained pads planted during a wrist roll and lifts the other fingers", () => {
    for (const low of [true, false]) {
      for (let i = 0; i < 5; i++) {
        const held = keyboardFinger(low, i, 1, 0, -1, 0);
        const roll = keyboardFinger(low, i, 1, 6, -3, .04);
        const free = keyboardFinger(low, i, 0, 6, -3, .04);
        assert.deepEqual([roll.tipX, roll.tipY], [held.keyX, held.keyY]);
        assert.notEqual(held.rootX, roll.rootX);
        assert.ok(free.tipY < held.tipY - 4);
      }
    }
  });

  it("separates neighbours on the same hand without doubling a held or repeated note", () => {
    const keys = new KeyboardArticulation();
    keys.hold(65, 1);
    keys.note(.11, 65, 1);
    keys.note(0, 66, 1);
    keys.note(.15, 67, 1);
    assert.equal(keys.right.filter(Boolean).length, 3);
    assert.equal(keys.right.filter(p => p === 1).length, 2);
    assert.equal(keys.right[2], 1);
    for (let pitch = 0; pitch < 128; pitch++) keys.note(0, pitch, .85);
    assert.deepEqual(keys.left, [1, 1, 1, 1, 1]);
    assert.deepEqual(keys.right, keys.left);
  });

  it("recovers a two-hand Copper Wire attack and its release after seeking", () => {
    const song = makeCopperWire("expert");
    const state: Parameters<typeof bandMotion>[0] = {
      t: 0, now: 0, speed: 1, song, status: "playing", demo: true, reduced: false,
      feel: withPreset("house"), players: [], judges: new Map(), flashes: [],
    };
    const time = song.parts.find(part => part.type === "keys")!.notes.find(n => n.time > 73.3)!.time;
    const frame = (t: number) => bandMotion({ ...state, t }, "keys", t * song.bpm / 60)!;
    const attack = frame(time);
    assert.equal(attack.keysL?.filter(Boolean).length, 1);
    assert.equal(attack.keysR?.filter(Boolean).length, 2);
    assert.equal(frame(time + .2).keysR?.some(Boolean), false);
    assert.deepEqual(frame(time), attack);
    assert.equal(bandMotion({ ...state, reduced: true }, "keys", 0), null);
  });
});
