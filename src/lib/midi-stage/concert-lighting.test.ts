import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { VENUES } from "./career";
import { concertCue } from "./concert-cues";
import { concertLighting, paintConcertWing, paintIris } from "./concert-lighting";
import { withPreset } from "./feel";
import { beats } from "./song-score";
import { tourColors } from "./tour-art";

const song = {
  bpm: 120, duration: 32, beats: beats(32, 0.5),
  sections: [{ name: "Verse", time: 0 }, { name: "Chorus", time: 16 }],
};
const stage = { song, t: 4, concertEnergy: 0.4, feel: withPreset("house"), reduced: false };
const sample = (t: number) => concertLighting({ ...stage, t }, concertCue(song, t, false))!;

describe("live concert lighting", () => {
  it("opens over the count and first two beats, closes over the final three, then holds", () => {
    assert.deepEqual([-2, -1, 0, 1, 30.5, 31.25, 32, 32.25].map(t => sample(t).iris),
      [0, 0, 0.5, 1, 1, 0.5, 0, 0]);
    assert.ok(sample(0.5).iris > sample(0).iris);
    assert.ok(sample(31.9).iris < sample(31.8).iris);
  });

  it("leaves ordinary songs, classic scenery and static or unlit stages unchanged", () => {
    for (const off of [{ concertEnergy: undefined }, { tour: false }, { reduced: true },
      { feel: withPreset("calm") }, { feel: { ...stage.feel, lights: 0 } }]) {
      assert.equal(concertLighting({ ...stage, ...off }, concertCue(song, stage.t, false)), null);
    }
  });

  it("follows chart beats through seeks and lets the crowd and chorus widen the look", () => {
    const verse = concertCue(song, 4, false);
    const loud = concertLighting({ ...stage, concertEnergy: 1 }, verse)!;
    const quiet = concertLighting({ ...stage, concertEnergy: 0 }, verse)!;
    assert.ok(loud.power > quiet.power && loud.spread > quiet.spread);
    assert.equal(loud.phase, quiet.phase);
    assert.ok(sample(20).spread > sample(4).spread);
    assert.deepEqual(concertLighting(stage, concertCue(song, 4, false, { level: 1, bass: 1 })), sample(4));
    const beat = concertLighting(stage, { ...verse, beatPosition: 2 })!;
    assert.equal(beat.phase, Math.PI / 2);
    assert.ok(concertLighting({ ...stage, overdriveActive: true }, verse)!.power < sample(4).power);
  });

  it("renders five different fixture paths and restores the canvas before the highway", () => {
    const paths = new Set<string>();
    for (const activeVenue of VENUES) {
      const path: string[] = [];
      let depth = 0;
      const ctx = new Proxy({}, {
        get: (_, key) => (...args: unknown[]) => {
          for (const arg of args) if (typeof arg === "number") assert.ok(Number.isFinite(arg));
          path.push(String(key));
          if (key === "save") depth++;
          if (key === "restore") depth--;
          assert.ok(depth >= 0);
          return { addColorStop() {} };
        },
      }) as CanvasRenderingContext2D;
      const lighting = concertLighting({ ...stage, activeVenue }, concertCue(song, 4, false))!;
      paintIris(ctx, 1280, 720, lighting);
      assert.equal(path.length, 0);
      paintConcertWing(ctx, lighting, 0, tourColors(activeVenue.id)[0]);
      paths.add(path.join(","));
      paintIris(ctx, 1280, 720, sample(0));
      assert.ok(path.includes("fillRect"));
      assert.equal(depth, 0);
    }
    assert.equal(paths.size, VENUES.length);
  });
});
