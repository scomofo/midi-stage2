import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandMotion } from "./band-motion.ts";
import { withPreset } from "./feel.ts";
import type { Instrument, Song } from "./types.ts";

function stage(id: Instrument, pitch: number, velocity = 127, duration = .15) {
  const song: Song = {
    id: "show", name: "Show", original: true, art: "open", subtitle: "", tag: "",
    duration: 10, beats: [], bpm: 120, sections: [],
    parts: [{ id, type: id, name: id, channel: 1, notes: [{ time: 1, duration, velocity, pitch }] }],
  };
  const state: Parameters<typeof bandMotion>[0] = {
    song, t: 0, now: 0, status: "playing", demo: true, speed: 1,
    players: [], judges: new Map(), flashes: [], reduced: false, feel: withPreset("house"),
  };
  return (time: number, paused = false) => bandMotion({
    ...state, t: time, status: paused ? "paused" : "playing", now: paused ? 779 : time,
  }, id, 2 * time)!;
}

describe("performers shift their weight with the music", () => {
  it("keeps time on the hats with minimal head movement, reaches across the kit and lets the neck follow", () => {
    const crash = stage("drums", 49);
    const hat = stage("drums", 42);
    const floorTom = stage("drums", 41);
    assert.ok(crash(1.08).lean > .035 && floorTom(1.19).lean < -.025);
    assert.ok(crash(1.19).nod > hat(1.19).nod + .12);
    assert.ok(crash(1.19).headY > crash(1.08).headY + 3);
    assert.ok(crash(1.19).headY > stage("drums", 49, 32)(1.19).headY + 2);
    assert.deepEqual(crash(1.19, true), crash(1.19));
  });

  it("leans towards the keyboard register and treats a louder bass note as a deeper knee bend", () => {
    assert.ok(stage("keys", 72)(1.2).lean > stage("keys", 48)(1.2).lean + .07);
    assert.ok(stage("bass", 40)(1.16).sink > stage("bass", 40, 27)(1.16).sink + 7);
  });

  it("eases into long notes without snapping into a new stance when the strings start to ring", () => {
    for (const id of ["guitar", "keys", "bass"] as const) {
      const pose = stage(id, 53, 90, 2);
      const before = pose(.99999), held = pose(1);
      assert.equal(before.held, 0);
      assert.equal(held.held, 1);
      assert.ok(Math.abs(before.lean - held.lean) < .0001);
      assert.ok(Math.abs(before.nod - held.nod) < .0001);
      assert.ok(Math.abs(before.shift - held.shift) < .01);
      assert.deepEqual(pose(1.7), pose(1.7, true));
    }
  });

  it("settles after a phrase, with quiet independent resting poses and no extra downbeats", () => {
    const guitar = stage("guitar", 57);
    const bass = stage("bass", 36);
    const hit = guitar(1.13);
    const rest = guitar(3.13);
    assert.ok(hit.sink > 6 && rest.sink === 0);
    assert.ok(Math.abs(hit.shift) > Math.abs(rest.shift) + 8);
    assert.notEqual(rest.nod, bass(3.13).nod);
    assert.notEqual(rest.headY, guitar(6).headY);
    assert.deepEqual(guitar(1.13), hit);
  });
});
