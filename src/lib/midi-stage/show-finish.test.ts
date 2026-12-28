import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { newCareer, VENUES } from "./career.ts";
import { showFinish, tourHighlights } from "./show-finish.ts";

const stadium = { venueId: "world-arena", stars: 3, gained: 0, credited: true, cleared: false };
function completeTour() {
  return {
    ...newCareer(),
    clearedVenueIds: VENUES.map(v => v.id),
    songStars: Object.fromEntries(VENUES.map(v => [v.id, 5])),
    totalScore: 47219,
  };
}

describe("the final curtain", () => {
  it("reserves the milestones for their first clear, even on a repeat five-star stadium show", () => {
    assert.equal(showFinish(), undefined);
    for (const stars of [0, 1, 2]) assert.equal(showFinish({ ...stadium, stars }), "retry");
    for (const stars of [3, 4, 5]) assert.equal(showFinish({ ...stadium, stars }), "clear");
    assert.equal(showFinish({ ...stadium, venueId: "garage", cleared: true }), "clear");
    assert.equal(showFinish({ ...stadium, cleared: true }), "tour");
    assert.equal(showFinish({ ...stadium, cleared: true, platinum: true }), "platinum");
    assert.equal(showFinish({ ...stadium, platinum: true }), "platinum");
  });

  it("requires all five stamps and keeps a legacy tour free of invented scores", () => {
    const data = completeTour();
    const film = tourHighlights(data, [])!;
    assert.equal(film.platinum, false);
    assert.equal(film.score, 47219);
    assert.equal(film.stars, 25);
    assert.deepEqual(film.stops.map(s => s.venue.id), data.clearedVenueIds);
    assert.ok(film.stops.every(s => !s.title && !s.pass));
    data.clearedVenueIds.pop();
    assert.equal(tourHighlights(data, []), null);
  });

  it("uses first-clear scores even if an imported song later improves or disappears", () => {
    const pass = { songId: "garage", stars: 3, accuracy: 79, maxCombo: 10, score: 950, holds: 0, holdTargets: 0 };
    const data = { ...completeTour(), finaleCleared: true, tourPasses: { garage: pass } };
    const before = structuredClone(data);
    const film = tourHighlights(data, [{ id: "garage", name: "A long song title" }])!;
    assert.equal(film.platinum, true);
    assert.equal(film.stops[0]!.title, "A long song title");
    assert.equal(film.stops[0]!.pass?.stars, 3);
    const removed = tourHighlights(data, [])!.stops[0]!;
    assert.equal(removed.title, undefined);
    assert.deepEqual(removed.pass, pass);
    assert.deepEqual(data, before);
  });
});
