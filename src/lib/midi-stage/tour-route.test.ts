import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkNewAchievements, ENCORES, FINALE_ID, newCareer, VENUES } from "./career.ts";
import { makeEncoreSongs } from "./encore-songs.ts";
import { catalog } from "./songs.ts";
import { nextTourSet } from "./tour-route.ts";

const originals = catalog("chill");
const all = [...originals, ...makeEncoreSongs("chill")];
const garage = { ...newCareer(), songStars: { "first-rehearsal": 5 }, clearedVenueIds: ["garage"] };
const club = { ...garage, clearedVenueIds: [...garage.clearedVenueIds, "neon-club"] };

describe("next World Tour set", () => {
  it("takes a new band through every encore and the stadium finale", () => {
    let career = newCareer();
    for (const stop of ENCORES) {
      const set = nextTourSet(career, all)!;
      assert.equal(set.kind, "clear");
      assert.equal(set.venueId, stop.venueId);
      assert.equal(set.songId, stop.suggestedSongId);
      career = checkNewAchievements(career, {
        mode: "performance", songId: set.songId, venueId: set.venueId, score: 5000, accuracy: 99,
        hits: 16, perfect: 15, miss: 0, maxCombo: 16, holds: 8, holdTargets: 8,
        overdriveActivated: true, isGuitar: false,
      }).updatedData;
    }
    const finale = nextTourSet(career, all)!;
    assert.equal(finale.kind, "finale");
    assert.equal(finale.venueId, "world-arena");
    assert.equal(finale.songId, FINALE_ID);
    assert.equal(nextTourSet({ ...career, finaleCleared: true }, all)?.kind, "complete");
  });

  it("recommends a fresh band song if the previous encore was missed", () => {
    const set = nextTourSet(garage, all)!;
    assert.equal(set.venueId, "neon-club");
    assert.equal(set.songId, "paper-planes");
    assert.equal(set.title, "Paper Planes");
    assert.equal(nextTourSet(garage, [originals[1]])?.songId, "first-rehearsal");
  });

  it("fills a star gap with the latest available encore, independently of the selected venue", () => {
    const data = { ...club, encoreSongIds: ["encore-ignition", "encore-afterglow"] };
    const set = nextTourSet(data, all)!;
    assert.equal(set.kind, "stars");
    assert.equal(set.venueId, "neon-club");
    assert.equal(set.songId, "encore-afterglow");
    assert.match(set.reason, /2 more stars.*Metropolis Music Hall/);
    assert.equal(data.selectedVenueId, "garage");
    assert.deepEqual(data.encoreSongIds, ["encore-ignition", "encore-afterglow"]);
  });

  it("skips capped songs, locked encores, special charts and imports", () => {
    const unavailable = all.filter(s => s.guitarMode || s.id === "house-lights-live" ||
      s.id === "first-rehearsal" || s.id.startsWith("encore-"));
    assert.equal(nextTourSet(club, [...unavailable, { id: "import-1", name: "My song" }]), null);
    assert.equal(nextTourSet(club, []), null);
    const partway = { ...club, songStars: { ...club.songStars, "after-hours": 1 } };
    const set = nextTourSet(partway, [...unavailable, { id: "after-hours", name: "After Hours" }])!;
    assert.equal(set.songId, "after-hours");
    assert.match(set.reason, /1 more star .*from 1 to 2/);
  });

  it("explains when one five-star show cannot cover the jump to the stadium", () => {
    const data = { ...newCareer(), clearedVenueIds: VENUES.slice(0, 4).map(v => v.id),
      songStars: { "first-rehearsal": 5, "paper-planes": 4, "neon-circuit": 3 } };
    const set = nextTourSet(data, all)!;
    assert.equal(set.venueId, "amphitheater");
    assert.match(set.reason, /6 more stars across multiple songs.*World Arena Stadium/);
    assert.ok(!Object.hasOwn(data.songStars, set.songId));
  });

  it("targets Last Light before revisiting missed encores", () => {
    const stadium = { ...newCareer(), clearedVenueIds: VENUES.map(v => v.id),
      songStars: { a: 5, b: 5, c: 5, d: 3 } };
    const set = nextTourSet(stadium, all)!;
    assert.equal(set.kind, "encore");
    assert.equal(set.venueId, "world-arena");
    assert.match(set.reason, /Last Light.*every hold.*3-star/);
    const finale = { ...stadium, encoreSongIds: [FINALE_ID] };
    assert.equal(nextTourSet(finale, all)?.kind, "finale");
    assert.equal(nextTourSet(finale, originals), null);
    const reprise = nextTourSet({ ...finale, finaleCleared: true }, all)!;
    assert.equal(reprise.kind, "encore");
    assert.equal(reprise.venueId, "garage");
    assert.match(reprise.reason, /First Sparks.*8-note streak/);
  });
});
