import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeHouseLive } from "./house-encore.ts";
import { practiceSections, practiceSong } from "./practice.ts";
import { tourBandFocus } from "./tour-band.ts";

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
