import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeHouseLive } from "./house-encore.ts";
import { withPreset } from "./feel.ts";
import { practiceSections, practiceSong } from "./practice.ts";
import { ovationSpotlight, tourBandFocus } from "./tour-band.ts";

it("holds a warm pool on the player across all four claps even with the camera off", () => {
  const beats = [1.23, 1.63, 2.08, 2.78];
  const state = { t: 1.23, speed: .5, status: "playing", reduced: false,
    feel: { ...withPreset("house"), camera: false }, ovation: { id: "bass" as const, time: 1, beats } };
  const at = (t: number) => ovationSpotlight({ ...state, t }, "bass");
  assert.equal(at(1), 0);
  assert.ok(at(1.05) > 0 && at(1.05) < at(1.4));
  assert.ok(at(1.4) > 0 && beats.every(t => at(t) > at(1.4)));
  assert.ok(at(2.84) < at(2.78) && at(2.84) > 0);
  assert.equal(at(2.96), 0);
  assert.equal(ovationSpotlight({ ...state, status: "paused" }, "bass"), at(1.23));
  assert.equal(ovationSpotlight(state, "drums"), 0);
  for (const quiet of [{ reduced: true }, { feel: withPreset("calm") }, { feel: { ...state.feel, lights: 0 } },
    { status: "ready" }, { ovation: undefined }]) {
    assert.equal(ovationSpotlight({ ...state, ...quiet }, "bass"), 0);
  }
});

describe("House Lights Live lighting", () => {
  const song = makeHouseLive("chill");
  const sections = practiceSections(song);

  it("hands off from keys to guitar and brings up the full band at each chorus", () => {
    assert.deepEqual(
      sections.map(({ start }) => tourBandFocus(song, start, false)),
      [null, "keys", "guitar", "band", "break", "band"],
    );
    // A direct seek and a zero-based rehearsal start use the same cue.
    for (const section of sections) {
      assert.equal(
        tourBandFocus(practiceSong(song, section), 0, false),
        tourBandFocus(song, section.end - 0.01, false),
      );
    }
  });

  it("parks spotlights for quiet modes, count-ins and unrelated player charts", () => {
    for (const { start } of sections) assert.equal(tourBandFocus(song, start, true), null);
    assert.equal(tourBandFocus(practiceSong(song, sections[1]), -0.01, false), null);
    assert.equal(tourBandFocus({ ...song, id: "import" }, sections[2].start, false), null);
    assert.equal(tourBandFocus({ id: "import", sections: [] }, 0, false), null);
  });
});
