import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeCopperWire, makeVoltageRun } from "./band-songs.ts";
import { replayFrame } from "./cinematic-stage.ts";
import { withPreset } from "./feel.ts";
import { makeFirstRehearsal, makePocketSong } from "./songs.ts";
import { coverageAt, stageKey } from "./stage-direction.ts";
import { openingHold } from "./stage-opening.ts";
import type { Song } from "./types.ts";

describe("musical entrances in Director", () => {
  const voltage = makeVoltageRun("expert");
  const state = { song: voltage, feel: withPreset("house"), reduced: false, speed: 1 };
  const shot = (song: Song, t: number, speed = 1) =>
    replayFrame(1280, 720, { ...state, song, t, speed, bandView: "director" });

  it("holds Mira, Jules and the rhythm section, then cuts with room for the reply", () => {
    const pick = 5.5 * 60 / 144, hit = 8 * 60 / 144;
    const first = shot(voltage, 0);
    assert.equal(first.coverage?.kind, "ensemble");
    assert.equal(stageKey(first.coverage, "keys"), 1);
    assert.equal(stageKey(first.coverage, "guitar"), 0);
    for (const t of [1, 2.1, pick, hit, hit + .9, 4.8]) {
      const frame = shot(voltage, t);
      assert.deepEqual([frame.x, frame.y, frame.zoom, frame.close], [first.x, first.y, 1, false]);
    }
    const answer = shot(voltage, pick + .15);
    assert.ok(stageKey(answer.coverage, "guitar") > stageKey(answer.coverage, "keys"));
    assert.equal(stageKey(answer.coverage, "bass"), 0);
    assert.equal(shot(voltage, 4.9).coverage?.kind, "duet");
    assert.deepEqual(shot(voltage, pick + .15), answer);
  });

  it("raises one smooth light for simultaneous attacks at every practice speed", () => {
    const hit = 8 * 60 / 144;
    for (let n = 50; n <= 125; n += 5) {
      const speed = n / 100;
      let previous = -1;
      for (let i = -40; i <= 10; i++) {
        const cue = shot(voltage, hit + i / 100 * speed, speed).coverage;
        assert.ok(cue?.kind === "ensemble" && cue.opening);
        const lamps = cue.opening;
        assert.deepEqual(lamps.drums, lamps.bass);
        assert.ok(lamps.drums.key >= previous && lamps.drums.key <= 1);
        assert.ok(lamps.drums.shade >= 0 && lamps.drums.shade <= 1);
        previous = lamps.drums.key;
      }
      assert.ok(previous > .9999);
      const tail = shot(voltage, hit + 1.049 * speed, speed);
      assert.ok(stageKey(tail.coverage, "drums") < .0001);
    }
  });

  it("keeps simultaneous openings, pickups, silent tracks and short imports on the existing edit", () => {
    for (const song of [makeFirstRehearsal(), makeCopperWire("expert"),
      { ...voltage, parts: voltage.parts.filter(p => p.type === "keys") },
      { ...voltage, matching: "rhythm" as const }]) {
      assert.equal(openingHold(song, 1, 10), undefined);
    }
    assert.equal(openingHold(voltage, 1, 4.3), undefined);
    assert.equal(coverageAt(makeCopperWire("expert"), 2.11, 1).kind, "portrait");
    const late = makePocketSong(1);
    assert.equal(shot(late, 5.6).close, false);
    assert.equal(shot(late, 6.6).coverage?.kind, "portrait");
    assert.equal(shot({ ...voltage, duration: 4 }, 1).coverage, undefined);
    assert.equal(shot(voltage, -1).coverage, undefined);
  });

  it("groups duplicate part IDs by instrument and respects a late marker and a tempo change", () => {
    const keys = voltage.parts.find(p => p.type === "keys")!;
    const bass = voltage.parts.find(p => p.type === "bass")!;
    const note = (time: number) => ({ time, pitch: 52, duration: .4, velocity: 90 });
    const imported: Song = { ...voltage, original: false, bpm: 120, beats: [],
      sections: [{ name: "Intro", time: .08 }], duration: 16,
      tempoMap: [{ time: 0, bpm: 120 }, { time: 2, bpm: 240 }],
      parts: [{ ...keys, notes: [note(0)] }, { ...bass, id: "b1", notes: [note(5)] },
        { ...bass, id: "b2", notes: [note(3.8)] }, { ...keys, notes: [] }] };
    assert.equal(stageKey(shot(imported, 0).coverage, "keys"), 1);
    assert.equal(stageKey(shot(imported, 3.1).coverage, "bass"), 0);
    assert.ok(stageKey(shot(imported, 3.95).coverage, "bass") > .99);
    assert.equal(openingHold({ ...imported, parts: imported.parts.slice(0, 2) }, 1, 10), undefined);
    const shifted = { ...voltage, sections: voltage.sections.map((s, i) => i ? s : { ...s, time: .08 }) };
    for (const t of [0, .08, 2.12, 2.5, 3.33]) {
      assert.deepEqual(shot(shifted, t).coverage, shot(voltage, t).coverage);
    }
  });

  it("keeps fixed cameras, quiet settings, crowd and overdrive out of the reveal", () => {
    for (const overrides of [{ reduced: true }, { feel: withPreset("calm") }, { crowdView: true },
      { tour: false }, { feel: { ...state.feel, camera: false } }, { overdriveActive: true },
      { bandView: "band" as const }, { bandView: "kit" as const }, { bandView: "keys" as const }]) {
      const frame = replayFrame(1280, 720, { ...state, t: 1, ...overrides });
      assert.equal(frame.coverage, undefined);
    }
  });
});
