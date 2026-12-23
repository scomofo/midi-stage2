import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkNewAchievements, getTourProgress, newCareer, parseCareer, VENUES } from "./career.ts";
import { defaultPlayers, Judge, makeChart } from "./engine.ts";
import { makeFirstRehearsal } from "./songs.ts";

const performance = {
  mode: "performance",
  songId: "first-rehearsal",
  venueId: "garage",
  score: 1000,
  accuracy: 98,
  hits: 16,
  holds: 16,
  holdTargets: 16,
  maxCombo: 16,
  overdriveActivated: true,
  isGuitar: false,
} as const;

describe("career results", () => {
  it("leaves a new career untouched by autoplay, practice and empty or passive sets", () => {
    const initial = newCareer();
    for (const mode of ["practice", "autoplay"] as const) {
      const result = checkNewAchievements(initial, { mode });
      assert.strictEqual(result.updatedData, initial);
      assert.deepEqual(result.newlyUnlocked, []);
      assert.equal(result.tour, undefined);
    }
    for (const accuracy of [0, 100]) {
      const result = checkNewAchievements(initial, {
        ...performance, score: 0, hits: 0, holds: 0, holdTargets: 0, accuracy,
      });
      assert.strictEqual(result.updatedData, initial);
      assert.deepEqual(result.newlyUnlocked, []);
      assert.equal(result.tour?.credited, false);
    }
  });

  it("requires sustained notes even when every attack is Perfect", () => {
    const song = makeFirstRehearsal();
    const keys = defaultPlayers().find((p) => p.enabled)!;
    for (const [completed, earned] of [[0, 0], [11, 2], [12, 3], [15, 4], [16, 5]]) {
      const judge = new Judge(makeChart(song, keys), {
        difficulty: "chill", speed: 0.75, drums: false, onJudge: () => {},
      });
      for (const [i, note] of judge.notes.entries()) {
        judge.hit(note.time, note.lane);
        judge.release("keyboard", note.time + (i < completed ? note.duration : 0.02));
      }
      const stats = judge.finish(song.duration + 1);
      assert.equal(stats.accuracy, 100);
      assert.equal(stats.holdBreaks, 16 - completed);
      const initial = newCareer();
      const result = checkNewAchievements(initial, {
        ...performance, hits: stats.perfect, score: stats.score, accuracy: stats.accuracy, holds: stats.holds,
        holdTargets: judge.notes.filter((note) => judge.isHold(note)).length,
      });
      if (!completed) assert.strictEqual(result.updatedData, initial);
      assert.equal(result.tour?.stars, earned);
      assert.equal(result.tour?.cleared, completed >= 12);
      assert.equal(result.updatedData.unlockedAchievements.includes("flawless_virtuoso"), completed === 16);
    }
  });

  it("uses attack accuracy on tap-only charts and keeps partial points separate from gig clears", () => {
    const initial = newCareer();
    const taps = { ...performance, holds: 0, holdTargets: 0 };
    for (const [accuracy, stars] of [[74.99, 2], [75, 3], [90, 4], [97, 5]]) {
      const result = checkNewAchievements(initial, { ...taps, accuracy });
      assert.equal(result.tour?.stars, stars);
      assert.equal(result.tour?.cleared, accuracy >= 75);
    }
    const partial = checkNewAchievements(initial, { ...performance, score: 150, accuracy: 1, hits: 1, holds: 1 });
    assert.equal(partial.updatedData.totalScore, 150);
    assert.deepEqual(partial.updatedData.unlockedAchievements, ["overdrive_master"]);
    assert.deepEqual(partial.updatedData.songStars, {});
  });

  it("accumulates scored performances and keeps the best stars and the active venue", () => {
    const first = checkNewAchievements(newCareer(), performance);
    assert.deepEqual(first.newlyUnlocked.map((achievement) => achievement.id), [
      "first_gig",
      "overdrive_master",
      "flawless_virtuoso",
    ]);

    const second = checkNewAchievements(
      { ...first.updatedData, selectedVenueId: "neon-club" },
      { ...performance, venueId: "neon-club", songId: "open-stage", score: 500, accuracy: 75, overdriveActivated: false },
    );
    const replay = checkNewAchievements(
      second.updatedData,
      { ...performance, score: 200, accuracy: 40, overdriveActivated: false },
    );
    assert.deepEqual(replay.updatedData.songStars, { "first-rehearsal": 5, "open-stage": 3 });
    assert.equal(replay.updatedData.totalScore, 1700);
    assert.equal(replay.updatedData.selectedVenueId, "neon-club");
    assert.deepEqual(second.newlyUnlocked, []);
    assert.deepEqual(replay.newlyUnlocked, []);
    assert.equal(replay.tour?.gained, 0);
    assert.deepEqual(second.updatedData.clearedVenueIds, ["garage", "neon-club"]);
  });

  it("banks star totals without skipping rooms and rewards a qualifying encore in each new venue", () => {
    let career = newCareer();
    for (const songId of ["first-rehearsal", "after-hours", "neon-circuit", "voltage-run"]) {
      const result = checkNewAchievements(career, { ...performance, songId });
      career = parseCareer(JSON.stringify(result.updatedData));
    }
    assert.equal(getTourProgress(career).totalStars, 20);
    assert.equal(getTourProgress(career).unlocked.length, 2);
    assert.deepEqual(career.clearedVenueIds, ["garage"]);
    assert.equal(career.unlockedAchievements.includes("tour_legend"), false);

    for (const [index, venue] of VENUES.entries()) {
      if (!index) continue;
      const goal = getTourProgress(career);
      assert.equal(goal.current.id, venue.id);
      const before = { ...career, selectedVenueId: venue.id };
      // Changing the selection in another tab or during pause cannot move the gig.
      const previous = checkNewAchievements(before, performance);
      assert.equal(previous.tour?.cleared, false);
      const result = checkNewAchievements(before, { ...performance, venueId: venue.id });
      assert.equal(result.tour?.gained, 0);
      assert.equal(result.tour?.cleared, true);
      assert.equal(result.tour?.unlocked, VENUES[index + 1]);
      career = parseCareer(JSON.stringify(result.updatedData));
      assert.equal(career.unlockedAchievements.includes("tour_legend"), index >= 3);
      assert.equal(career.unlockedAchievements.includes("world_arena_rockstar"), index === 4);
    }
    assert.equal(getTourProgress(career).complete, true);
  });

  it("remembers a cleared gig when the star requirement is met later", () => {
    const debut = checkNewAchievements(newCareer(), { ...performance, accuracy: 75 });
    const replay = checkNewAchievements(debut.updatedData, { ...performance, venueId: "neon-club" });
    assert.equal(replay.tour?.gained, 2);
    const saved = parseCareer(JSON.stringify(replay.updatedData));
    assert.equal(getTourProgress(saved).needed, 2);
    assert.equal(getTourProgress(saved).cleared, true);
    const later = checkNewAchievements(saved, { ...performance, songId: "after-hours", accuracy: 70 });
    assert.equal(later.tour?.unlocked?.id, "music-hall");
  });

  it("preserves legacy song bests, awards and unlocked rooms without inventing a stadium clear", () => {
    const legacy = {
      totalScore: 2380, songStars: { a: 5, b: 5, c: 5, d: 5 },
      unlockedAchievements: ["first_gig", "tour_legend"], selectedVenueId: "world-arena",
    };
    const migrated = parseCareer(JSON.stringify(legacy));
    assert.equal(migrated.version, 2);
    assert.equal(migrated.totalScore, legacy.totalScore);
    assert.deepEqual(migrated.songStars, legacy.songStars);
    assert.deepEqual(migrated.unlockedAchievements, legacy.unlockedAchievements);
    assert.equal(migrated.selectedVenueId, "world-arena");
    assert.equal(getTourProgress(migrated).unlocked.length, 5);
    assert.equal(getTourProgress(migrated).complete, false);
    assert.deepEqual(parseCareer(JSON.stringify(migrated)), migrated);
    const headliner = parseCareer(JSON.stringify({ ...legacy, unlockedAchievements: ["world_arena_rockstar"] }));
    assert.equal(getTourProgress(headliner).complete, true);
    const partial = parseCareer(JSON.stringify({ ...legacy, songStars: { a: 5, b: 2 }, selectedVenueId: "music-hall" }));
    assert.deepEqual(partial.clearedVenueIds, ["garage", "neon-club"]);
    assert.equal(partial.selectedVenueId, "music-hall");
  });

  it("repairs corrupt or locked selections and rejects non-sequential venue clear records", () => {
    assert.deepEqual(parseCareer("{"), newCareer());
    const recovered = parseCareer(JSON.stringify({
      version: 2, songStars: { fine: 5, bad: 200, other: "12" }, selectedVenueId: "world-arena",
      clearedVenueIds: ["neon-club", "world-arena"], totalScore: -3, unlockedAchievements: ["unknown"],
    }));
    assert.deepEqual(recovered, { ...newCareer(), songStars: { fine: 5 } });
    assert.equal(getTourProgress(recovered).unlocked.length, 1);
  });
});
