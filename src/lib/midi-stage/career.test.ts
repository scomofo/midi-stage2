import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkNewAchievements, type CareerData } from "./career.ts";

const newCareer = (): CareerData => ({
  songStars: {},
  unlockedAchievements: [],
  totalScore: 0,
  selectedVenueId: "garage",
});

describe("career results", () => {
  it("grants First Gig for full-song autoplay and keeps practice out of the career record", () => {
    const initial = newCareer();
    const practice = checkNewAchievements(initial, { mode: "practice" });
    assert.strictEqual(practice.updatedData, initial);
    assert.deepEqual(practice.newlyUnlocked, []);

    const debut = checkNewAchievements(initial, { mode: "autoplay" });
    assert.deepEqual(debut.updatedData, { ...initial, unlockedAchievements: ["first_gig"] });
    assert.deepEqual(debut.newlyUnlocked.map((achievement) => achievement.id), ["first_gig"]);

    const repeat = checkNewAchievements(debut.updatedData, { mode: "autoplay" });
    assert.strictEqual(repeat.updatedData, debut.updatedData);
    assert.deepEqual(repeat.newlyUnlocked, []);
  });

  it("accumulates scored performances and keeps the best stars and the active venue", () => {
    const performance = {
      mode: "performance",
      songId: "first-rehearsal",
      score: 1000,
      accuracy: 98,
      stars: 5,
      maxCombo: 20,
      overdriveActivated: true,
      isGuitar: false,
    } as const;
    const first = checkNewAchievements(newCareer(), performance);
    assert.deepEqual(first.newlyUnlocked.map((achievement) => achievement.id), [
      "first_gig",
      "overdrive_master",
      "flawless_virtuoso",
    ]);

    const second = checkNewAchievements(
      { ...first.updatedData, selectedVenueId: "neon-club" },
      { ...performance, songId: "open-stage", score: 500, accuracy: 75, stars: 3, overdriveActivated: false },
    );
    const replay = checkNewAchievements(
      second.updatedData,
      { ...performance, score: 200, accuracy: 40, stars: 1, overdriveActivated: false },
    );
    assert.deepEqual(replay.updatedData.songStars, { "first-rehearsal": 5, "open-stage": 3 });
    assert.equal(replay.updatedData.totalScore, 1700);
    assert.equal(replay.updatedData.selectedVenueId, "neon-club");
    assert.deepEqual(second.newlyUnlocked, []);
    assert.deepEqual(replay.newlyUnlocked, []);
  });
});
