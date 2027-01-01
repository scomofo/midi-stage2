import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandMotion } from "./band-motion";
import { makeCopperWire } from "./band-songs";
import { defaultPlayers } from "./engine";
import { withPreset } from "./feel";
import { KeyboardArticulation } from "./keyboard-articulation";
import { keyboardFinger } from "./keyboard-fingers";
import { keyWristPose } from "./keyboard-hands";

describe("keyboard articulation", () => {
  it("prepares both hands without pressing a key or anticipating a live player's input", () => {
    const song = makeCopperWire("expert");
    const part = song.parts.find(p => p.type === "keys")!;
    part.notes = [60, 65, 69].map(pitch => ({ pitch, time: 1, velocity: 100, duration: .14 }));
    const state: Parameters<typeof bandMotion>[0] = {
      t: .825, now: 0, speed: 1, song, status: "playing", demo: true, reduced: false,
      feel: withPreset("house"), players: defaultPlayers().map(p => ({ ...p, enabled: p.id === "keys" })),
      judges: new Map(), flashes: [],
    };
    const pose = (changes: Partial<typeof state> = {}) => bandMotion({ ...state, ...changes }, "keys", 2)!;
    const before = pose();
    const shape = before.keyPreparation!;
    assert.ok(shape.left[4] > 0 && shape.left[4] < 1);
    assert.equal(shape.right.filter(Boolean).length, 2);
    assert.ok(!before.keysL!.some(Boolean) && !before.keysR!.some(Boolean));
    assert.equal(before.impact, 0);
    assert.deepEqual(pose({ status: "paused", now: 100 }).keyPreparation, shape);
    assert.deepEqual(pose({ t: .9125, speed: .5 }).keyPreparation, shape);
    const live = pose({ demo: false }).keyPreparation!;
    assert.ok(!live.left.some(Boolean) && !live.right.some(Boolean));
    assert.equal(pose({ t: 1 }).keysL![4], 1);
    assert.equal(pose({ t: 1.24 }).keysL![4], 0);
    assert.ok(pose({ t: 1.24 }).keyPreparation!.left[4] > 0);
    assert.deepEqual(pose().keyPreparation, shape);
  });

  it("keeps nearby pitches distinct within a chord and never adds pressure across repetitions", () => {
    const fingers = new KeyboardArticulation();
    for (const age of [-.07, .06]) {
      for (const pitch of [65, 66, 65]) fingers.prepare(age, pitch, 1);
    }
    const { left, right } = fingers.preparation;
    assert.equal(left.some(Boolean), false);
    assert.equal(right.filter(Boolean).length, 2);
    assert.ok(right.every(p => p >= 0 && p <= 1));
    assert.equal(fingers.right.some(Boolean), false);
  });

  it("lets the high wrist clear first and transfers the weight across the shoulders", () => {
    const at = (age: number, pitches = [54, 66]) => {
      const keys = new KeyboardArticulation();
      for (const pitch of pitches) keys.note(age, pitch, 1);
      return keys.wrists;
    };
    const rise = (age: number) => {
      const { left, right } = at(age);
      return [left, right].map(wrist => keyWristPose(0, 0, 0, 0, 1, wrist).rise);
    };
    const early = rise(.1), late = rise(.26);
    assert.ok(early[1] > early[0] + 6 && late[0] > late[1] + 2);
    assert.ok(at(.26).left.shoulder > 0 && at(.26).right.shoulder < 0);
    assert.equal(at(.1, [54]).right.height, 0);
    assert.deepEqual(at(.1, [54, 55, 58, 66, 68]), at(.1));
    assert.deepEqual(at(.34), at(-.105));
  });

  it("uses one descent and release per digit, even when neighbouring fingers lift", () => {
    for (const pitch of [48, 51, 54, 57, 60, 61, 63, 66, 69, 72]) {
      let last = 0;
      for (let ms = -105; ms <= 200; ms++) {
        const keys = new KeyboardArticulation();
        keys.note(ms / 1000, pitch, 1);
        const pressure = Math.max(...(pitch <= 60 ? keys.left : keys.right));
        assert.ok(pressure >= 0 && pressure <= 1);
        assert.ok(ms <= 0 ? pressure >= last : pressure <= last);
        if (ms === 0) assert.equal(pressure, 1);
        last = pressure;
      }
      assert.equal(last, 0);
    }
    const at = (press: number, neighbour: number) => keyboardFinger(true, 3, press, 2, -4, .05, neighbour);
    const rise = at(0, 0).tipY - at(0, 1).tipY;
    assert.ok(rise > 1 && rise < 1.5);
    assert.deepEqual(at(1, 1), at(1, 0));
  });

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

  it("spreads the release over multiple frames at playing speed", () => {
    for (const pitch of [48, 54, 60, 61, 66, 72]) {
      let previous = 1;
      for (let i = 0; i <= 12; ++i) {
        const keys = new KeyboardArticulation();
        keys.note(i / 60, pitch, 1);
        const amount = Math.max(...keys.left, ...keys.right);
        assert.ok(previous - amount < .3 && previous >= amount);
        previous = amount;
      }
      assert.equal(previous, 0);
    }
  });
});
