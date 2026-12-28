import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkNewAchievements, FINALE_ID, newCareer, parseCareer, type CareerData } from "./career.ts";
import { RETURN_SHOWS } from "./return-shows.ts";
import { exportTour, MAX_TOUR_BYTES, mergeTour, readTour } from "./tour-save.ts";

function fullTour() {
  let data = newCareer();
  function gig(venueId: string, songId: string) {
    data = checkNewAchievements(data, {
      mode: "performance", venueId, songId, score: 2000, accuracy: 100, hits: 16,
      perfect: 16, maxCombo: 16, miss: 0, holds: 16, holdTargets: 16, overdriveActivated: true, isGuitar: false,
    }).updatedData;
  }
  for (const { venueId, songId } of RETURN_SHOWS) {
    gig(venueId, songId);
    gig(venueId, songId);
  }
  gig("world-arena", FINALE_ID);
  data.selectedVenueId = "world-arena";
  data.band!.partner = "drums";
  return data;
}

function transfer(data: CareerData) {
  const restored = readTour(exportTour(data));
  assert.ok(restored);
  return restored;
}

describe("portable World Tour saves", () => {
  it("restores a finished tour on a fresh device including its chosen stage, records and band", () => {
    const data = fullTour();
    assert.ok(data.finaleCleared);
    assert.equal(data.bSideSongIds?.length, 5);
    assert.equal(Object.keys(data.tourPasses!).length, 5);
    // A player can win the last encore before going back for earlier ones.
    const file = transfer({ ...data, encoreSongIds: [...data.encoreSongIds].reverse(),
      unlockedAchievements: [...data.unlockedAchievements].reverse() });
    assert.deepEqual(file, data);
    assert.deepEqual(mergeTour(newCareer(), file), data);
    assert.deepEqual(mergeTour(data, newCareer()), data);
    assert.deepEqual(mergeTour(data, file), data);
    assert.deepEqual(transfer(newCareer()), newCareer());
  });

  it("takes a migrated legacy career with no passes or band history to another device", () => {
    const raw = JSON.stringify({ version: 1, songStars: { "first-rehearsal": 4, "import-1": 3 },
      totalScore: 1200, selectedVenueId: "music-hall", unlockedAchievements: ["first_gig"] });
    assert.equal(readTour(raw), null);
    const old = parseCareer(raw);
    assert.deepEqual(old.clearedVenueIds, ["garage", "neon-club"]);
    const moved = mergeTour(newCareer(), transfer(old));
    assert.deepEqual(moved, old);
    assert.equal(moved.bSideSongIds, undefined);
    assert.equal(moved.tourPasses, undefined);
    assert.equal(moved.band, undefined);
  });

  it("combines two careers without sacrificing local passes, selection, memories or higher song bests", () => {
    const local: CareerData = {
      ...newCareer(), totalScore: 7300, selectedVenueId: "neon-club", clearedVenueIds: ["garage"],
      songStars: { "first-rehearsal": 3, "after-hours": 5, "import-1": 4, "import-2": 1 },
      tourPasses: { garage: { songId: "first-rehearsal", score: 900, stars: 3, accuracy: 80,
        maxCombo: 7, holds: 12, holdTargets: 16 } },
      unlockedAchievements: ["first_gig", "overdrive_master"], encoreSongIds: ["encore-ignition"],
      bSideSongIds: ["b-side-garage"],
      band: { songs: { keys: ["import-1", "after-hours", "first-rehearsal", "import-2"] }, partner: "keys" },
    };
    const incoming = transfer({
      ...newCareer(), totalScore: 8900, selectedVenueId: "music-hall", clearedVenueIds: ["garage", "neon-club"],
      songStars: { "first-rehearsal": 5, "after-hours": 3, "neon-circuit": 5, "import-3": 4 },
      tourPasses: {
        garage: { songId: "first-rehearsal", score: 1900, stars: 5, accuracy: 100, maxCombo: 16, holds: 16, holdTargets: 16 },
        "neon-club": { songId: "neon-circuit", score: 2200, stars: 5, accuracy: 100, maxCombo: 20, holds: 0, holdTargets: 0 },
      },
      unlockedAchievements: ["first_gig", "flawless_virtuoso"], encoreSongIds: ["encore-afterglow"],
      bSideSongIds: ["b-side-neon-club"],
      band: { songs: { keys: ["first-rehearsal", "neon-circuit", "import-3"], bass: ["neon-circuit"] }, partner: "bass" },
    });
    const before = structuredClone([local, incoming]);
    const merged = mergeTour(local, incoming);
    assert.deepEqual([local, incoming], before);
    assert.deepEqual(merged.songStars, {
      "first-rehearsal": 5, "after-hours": 5, "neon-circuit": 5, "import-1": 4, "import-2": 1, "import-3": 4,
    });
    assert.equal(merged.totalScore, 8900);
    assert.equal(merged.selectedVenueId, "neon-club");
    assert.deepEqual(merged.clearedVenueIds, ["garage", "neon-club"]);
    assert.deepEqual(merged.tourPasses, { ...incoming.tourPasses, ...local.tourPasses });
    assert.deepEqual(merged.band, { partner: "keys", songs: {
      keys: ["import-1", "after-hours", "first-rehearsal", "import-2", "neon-circuit"], bass: ["neon-circuit"],
    } });
    assert.deepEqual(merged.encoreSongIds, ["encore-ignition", "encore-afterglow"]);
    assert.deepEqual(merged.bSideSongIds, ["b-side-garage", "b-side-neon-club"]);
    assert.deepEqual(merged.unlockedAchievements, ["first_gig", "overdrive_master", "flawless_virtuoso"]);
    assert.deepEqual(mergeTour(transfer(merged), incoming), merged);
    assert.deepEqual(mergeTour(merged, local), merged);
  });

  it("rejects malformed, unsupported and incomplete backups before merging any progress", () => {
    const blank = JSON.parse(exportTour(newCareer()));
    for (const raw of ["", "{", "null", "[]", JSON.stringify(newCareer()),
      JSON.stringify({ ...blank, format: "unrelated" }), JSON.stringify({ ...blank, career: null })]) {
      assert.equal(readTour(raw), null);
    }
    for (const patch of [
      { version: 3 }, { totalScore: -1 }, { totalScore: 1.5 }, { totalScore: Number.MAX_SAFE_INTEGER + 1 },
      { songStars: [] }, { songStars: { x: 6 } }, { clearedVenueIds: ["neon-club"] },
      { encoreSongIds: ["encore-ignition"] }, { bSideSongIds: ["b-side-garage"] },
      { encoreSongIds: "" }, { bSideSongIds: {} }, { unlockedAchievements: undefined },
      { unlockedAchievements: ["unknown"] }, { finaleCleared: true }, { selectedVenueId: "world-arena" },
    ]) {
      assert.equal(readTour(JSON.stringify({ ...blank, career: { ...blank.career, ...patch } })), null, JSON.stringify(patch));
    }
  });

  it("rejects damaged passes, band memories and repeated rewards even inside a valid career", () => {
    const data = fullTour();
    for (const patch of [
      { tourPasses: { ...data.tourPasses, garage: { ...data.tourPasses!.garage, holds: 999 } } },
      { band: { ...data.band, songs: { ...data.band!.songs, keys: ["missing-song"] } } },
      { encoreSongIds: [...data.encoreSongIds, FINALE_ID] },
      { bSideSongIds: [...data.bSideSongIds!, "b-side-garage"] },
    ]) {
      assert.equal(readTour(exportTour({ ...data, ...patch })), null, Object.keys(patch)[0]);
    }
  });

  it("enforces the transfer limit in UTF-8 bytes, including multibyte text", () => {
    const raw = exportTour(newCareer());
    const exact = raw.padEnd(MAX_TOUR_BYTES);
    assert.deepEqual(readTour(exact), newCareer());
    assert.equal(readTour(exact + " "), null);
    const multibyte = exportTour({ ...newCareer(), songStars: { ["é".repeat(MAX_TOUR_BYTES / 2)]: 1 } });
    assert.ok(multibyte.length < MAX_TOUR_BYTES);
    assert.equal(readTour(multibyte), null);
  });
});
