import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandMotion } from "./band-motion.ts";
import { makeCopperWire } from "./band-songs.ts";
import { defaultPlayers } from "./engine.ts";
import { withPreset } from "./feel.ts";
import { expressionAt } from "./performer-portrait.ts";
import { Phrasing } from "./phrasing.ts";
import type { Instrument } from "./types.ts";

function phrase(id: Instrument, t: number, pitches: number[], previous?: number, backing = true) {
  const part = new Phrasing(id);
  if (previous !== undefined) part.note(t + .37, previous, .75, backing);
  for (const pitch of pitches) part.note(t, pitch, .85, backing);
  return part.pose(0);
}

describe("playing a phrase", () => {
  it("lets a low tom carry Dex across the kit and lifts him out of a crash", () => {
    const rack = phrase("drums", .03, [48]);
    const floor = phrase("drums", .03, [43]);
    assert.ok(rack.twist > .6 && floor.twist < -.6 && floor.chest > rack.chest);
    const before = phrase("drums", -.08, [49]);
    const strike = phrase("drums", .18, [49]);
    const release = phrase("drums", .44, [49]);
    assert.ok(before.chest < -5 && strike.chest > 5 && release.chest < strike.chest);
    assert.ok(strike.exhale > .65 && release.nod < 0);
    assert.deepEqual(phrase("drums", 1, [49]), phrase("drums", 0, []));
  });

  it("gives Mira a single gesture across a spread chord and lets the top note guide her gaze", () => {
    const chord = phrase("keys", .15, [60, 64, 67, 72]);
    assert.deepEqual(chord, phrase("keys", .15, [72, 60, 64, 67, 60]));
    assert.ok(chord.height > 3 && chord.gaze > .7);
    assert.ok(phrase("keys", .15, [48, 60]).gaze < -.7);
    assert.ok(phrase("keys", .15, [60]).height < 1);
    assert.ok(phrase("keys", .44, [60, 72]).exhale > .4);
  });

  it("has Jules lean into the strings and pull back while Sol settles behind a descending line", () => {
    const down = phrase("guitar", .12, [64, 67]);
    const back = phrase("guitar", .45, [64, 67]);
    const low = phrase("bass", .27, [34], 46);
    const high = phrase("bass", .27, [46], 34);
    assert.ok(down.shift > 10 && down.lean > 0 && back.shift < -9 && back.lean < 0);
    assert.ok(down.twist < 0 && back.twist > 0 && back.lag < 0);
    assert.ok(low.sink > high.sink + 6 && low.shift < -12 && high.shift > 0);
    assert.ok(low.sink > phrase("bass", .08, [34], 46).sink + 5);
  });

  it("fades an interval before its reference leaves the history window", () => {
    for (const id of ["bass", "keys", "guitar"] as const) {
      const a = phrase(id, .62999, [42], 57);
      const b = phrase(id, .63, [42]);
      for (const key of Object.keys(a) as (keyof typeof a)[]) {
        assert.ok(Math.abs(a[key] - b[key]) < .002, id + " " + key);
      }
    }
  });

  const song = makeCopperWire("expert");
  const state = { song, t: 0, now: 0, speed: 1, status: "playing", demo: false,
    players: defaultPlayers().map(p => ({ ...p, enabled: p.id === "drums" })),
    judges: new Map(), flashes: [], feel: withPreset("house"), reduced: false };

  it("never anticipates an unplayed fill and reconstructs actual strikes on a seek", () => {
    const strike = { time: 70.98, pitch: 43, lane: 2, grade: "perfect" as const, count: 3 };
    const before = { ...state, t: 70.9 };
    assert.deepEqual(bandMotion({ ...before, strikes: { drums: strike } }, "drums", 127.62),
      bandMotion(before, "drums", 127.62));
    const after = { ...state, t: 71.02, strikes: { drums: strike } };
    const played = bandMotion(after, "drums", 127.836)!;
    assert.ok(played.floorTom > .6 && played.chest > 3);
    assert.equal(bandMotion({ ...after, strikes: {} }, "drums", 127.836)!.floorTom, 0);
    bandMotion({ ...after, t: 90 }, "drums", 162);
    assert.deepEqual(bandMotion({ ...after, now: 42, status: "paused" }, "drums", 127.836), played);
  });

  it("keeps the pupils steady when looking up from a chord to a bandmate", () => {
    const eyes = (look: number) => expressionAt("keys", {
      time: 4, beat: 8, look, expression: .2, lag: 0, gaze: -.74, focus: .9,
    });
    assert.ok(Math.abs(eyes(-.0001).gaze - eyes(.0001).gaze) < .0001);
    assert.ok(eyes(0).open > .5 && eyes(0).gaze < .4);
  });
});
