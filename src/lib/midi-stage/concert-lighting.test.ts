import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { VENUES } from "./career";
import { concertCue } from "./concert-cues";
import { concertLighting, paintConcertWing, paintIris, studioLighting } from "./concert-lighting";
import { withPreset } from "./feel";
import { paintLightShaft } from "./light-shaft";
import { beats } from "./song-score";
import { tourColors } from "./tour-art";

const song = {
  bpm: 120, duration: 32, beats: beats(32, 0.5),
  sections: [{ name: "Verse", time: 0 }, { name: "Chorus", time: 16 }],
};
const stage = { song, t: 4, concertEnergy: 0.4, feel: withPreset("house"), reduced: false };
const sample = (t: number) => concertLighting({ ...stage, t }, concertCue(song, t, false))!;

function mockSurface() {
  const textures: Uint8ClampedArray[] = [];
  const ownerDocument = {
    createElement: () => ({
      getContext: () => ({
        createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: (image: ImageData) => textures.push(image.data),
      }),
    }),
  };
  return { ownerDocument, textures };
}

describe("live concert lighting", () => {
  it("opens over the count and first two beats, closes over the final three, then holds", () => {
    assert.deepEqual([-2, -1, 0, 1, 30.5, 31.25, 32, 32.25].map(t => sample(t).iris),
      [0, 0, 0.5, 1, 1, 0.5, 0, 0]);
    assert.ok(sample(0.5).iris > sample(0).iris);
    assert.ok(sample(31.9).iris < sample(31.8).iris);
  });

  it("keeps the iris out of ordinary songs, classic scenery and static or unlit stages", () => {
    for (const off of [{ concertEnergy: undefined }, { tour: false }, { reduced: true },
      { feel: withPreset("calm") }, { feel: { ...stage.feel, lights: 0 } }]) {
      assert.equal(concertLighting({ ...stage, ...off }, concertCue(song, stage.t, false)), null);
    }
  });

  it("phrases Studio fixtures by venue, widens for a chorus and respects Park and Overdrive", () => {
    const verse = concertCue(song, 4, false);
    const chorus = concertCue(song, 20, false);
    for (const activeVenue of VENUES) {
      const { id } = activeVenue;
      const studio = studioLighting(id, verse, 1, false, false);
      assert.equal(studio.iris, 1);
      assert.equal(studio.phase, concertLighting({ ...stage, activeVenue }, verse)!.phase);
      const parked = studioLighting(id, verse, 1, false, true);
      assert.equal(parked.phase, 0);
      const live = concertLighting({ ...stage, activeVenue, feel: { ...stage.feel, heads: "park" } }, chorus)!;
      assert.equal(live.phase, 0);
      assert.equal(live.spread, parked.spread);
      assert.ok(studioLighting(id, chorus, 1, false, false).spread > studio.spread);
      assert.ok(studioLighting(id, verse, 1, true, false).power < studio.power);
      assert.equal(studioLighting(id, verse, 0, false, false).power, 0);
    }
  });

  it("shares a soft shaft texture across moving, reversed and resized projections", () => {
    const canvas = mockSurface();
    const ctx = { canvas, save() {}, restore() {}, drawImage() {}, transform() {} } as unknown as CanvasRenderingContext2D;
    paintLightShaft(ctx, 0, 0, 200, 375, 20, "#fed123");
    paintLightShaft(ctx, 50, 375, 110, 0, 110, "#fed123");
    assert.equal(canvas.textures.length, 1);
    const pixels = canvas.textures[0]!;
    const alpha = pixels.filter((_, i) => i % 4 === 3);
    assert.ok(new Set(alpha).size > 128);
    assert.equal(alpha[0], 0);
    assert.equal(alpha.at(-1), 0);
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
      const canvas = mockSurface();
      let depth = 0;
      const ctx = new Proxy({}, {
        get: (_, key) => key === "canvas" ? canvas : (...args: unknown[]) => {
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
