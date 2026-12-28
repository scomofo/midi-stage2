import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { concertCue, nextCrowdReaction } from "./concert-cues.ts";
import { closingLight } from "./curtain-lights.ts";
import { makeEncoreSongs } from "./encore-songs.ts";
import { withPreset } from "./feel.ts";
import { practiceSections, practiceSong } from "./practice.ts";
import { celebrationCue } from "./tour-celebration.ts";

const frame = {
  t: 12, speed: 1, demo: false, status: "playing", reduced: false, feel: withPreset("arena"),
  song: {
    id: "open-stage", original: true, bpm: 120, duration: 32,
    sections: [{ name: "Intro", time: 0 }, { name: "Chorus", time: 16 }],
  },
};
const lastBar = { ...frame, t: 31, song: { ...frame.song, id: "encore-headliner" } };
const scored = { ...lastBar, strikes: { keys: { time: 8, lane: 0, count: 1, pitch: 64, grade: "great" as const } } };

describe("tour light cues", () => {
  it("plays the same wave for a streak or boost, at any playback speed", () => {
    for (const kind of ["overdrive", "streak"] as const) {
      const crowdReaction = nextCrowdReaction(null, kind, 12, 1, 25);
      const state = { ...frame, t: 12.5, crowdReaction };
      const wave = celebrationCue(state, null)!;
      assert.ok(wave.light > 0);
      assert.deepEqual(celebrationCue({ ...state, status: "paused" }, null), wave);
      assert.deepEqual(celebrationCue({ ...state, t: 12.25, speed: 0.5 }, null), wave);
      for (const invalid of [{ t: 11 }, { t: 14 }, { demo: true }, { status: "ready" }]) {
        assert.equal(celebrationCue({ ...state, ...invalid }, null), null);
      }
    }
  });

  it("reserves the double burst for the final chord of the full Last Light arrangement", () => {
    assert.equal(celebrationCue(frame, 0.5), null);
    const arrangements = makeEncoreSongs("standard");
    assert.equal(arrangements.length, 5);
    for (const song of arrangements) {
      const t = song.sections[1].time + 60 / song.bpm;
      const transition = celebrationCue({ ...frame, song, t }, concertCue(song, t, false).sectionProgress)!;
      const end = celebrationCue({ ...frame, song, t: song.duration - 120 / song.bpm }, null)!;
      assert.ok(transition.light > 0 && end.light > transition.light);
      assert.equal(transition.finale, false);
      assert.equal(end.finale, song.id === "encore-headliner");
      const slice = practiceSong(song, practiceSections(song).at(-1)!);
      assert.equal(celebrationCue({ ...frame, song: slice, t: slice.duration - 120 / slice.bpm }, null), null);
    }
    assert.equal(celebrationCue({ ...lastBar, t: 29.9 }, null), null);
    assert.equal(celebrationCue({ ...lastBar, t: 32 }, null), null);
    assert.equal(celebrationCue({ ...lastBar, song: { ...lastBar.song, original: false } }, 0.5), null);
  });

  it("respects lights, hit effects, scenery, Calm and reduced motion even on the final chord", () => {
    for (const quiet of [{ reduced: true }, { tour: false }, { feel: withPreset("calm") },
      { feel: { ...frame.feel, lights: 0 } }, { status: "ready" }, { t: -1 }]) {
      assert.equal(celebrationCue({ ...lastBar, ...quiet }, 0.5), null);
    }
    const dim = celebrationCue({ ...lastBar, feel: { ...frame.feel, lights: 0.5, juice: 0 } }, null)!;
    assert.equal(dim.light, 0.5);
    assert.equal(dim.particles, 0);
  });

  it("builds the scored closing lights over the last four beats and restores the exact pose on seek", () => {
    const mid = closingLight(scored)!;
    assert.equal(mid.light, 1);
    assert.equal(mid.finale, true);
    assert.equal(closingLight({ ...scored, t: 30 })!.light, 0);
    assert.ok(closingLight({ ...scored, t: 30.12 })!.light < mid.light);
    assert.ok(closingLight({ ...scored, t: 31.92 })!.light < mid.light);
    assert.equal(closingLight({ ...scored, t: 32 }), null);
    assert.deepEqual(closingLight({ ...scored, status: "paused", speed: .75 }), mid);
    const song = makeEncoreSongs("standard")[0];
    const encore = closingLight({ ...scored, song, t: song.duration - 120 / song.bpm })!;
    assert.equal(encore.tier, "encore");
    assert.equal(encore.finale, false);
    const imported = closingLight({ ...scored, song: { ...scored.song, original: false } })!;
    assert.equal(imported.tier, "set");
    assert.ok(imported.light > 0 && imported.light < mid.light);
    assert.deepEqual(closingLight(scored), mid);
  });

  it("requires a played set, dims the installation and lets players disable all flying effects", () => {
    for (const changes of [{ practice: true }, { demo: true }, { strikes: {} }, { reduced: true },
      { tour: false }, { feel: withPreset("calm") }, { feel: { ...frame.feel, lights: 0 } }]) {
      assert.equal(closingLight({ ...scored, ...changes }), null);
    }
    const dim = closingLight({ ...scored, feel: { ...frame.feel, lights: .25, juice: .4 } })!;
    assert.equal(dim.light, .25);
    assert.equal(dim.particles, .1);
    const still = closingLight({ ...scored, feel: { ...frame.feel, juice: 0 } })!;
    assert.equal(still.light, 1);
    assert.equal(still.particles, 0);
  });
});
