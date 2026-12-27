import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkNewAchievements, encoreBlocker, getTourProgress, newCareer, parseCareer, suggestedSet, ENCORES, FINALE_ID, VENUES } from "./career.ts";
import { makeEncoreSongs } from "./encore-songs.ts";
import { defaultPlayers, Judge, makeChart } from "./engine.ts";
import { makeFirstRehearsal } from "./songs.ts";

const performance = {
  mode: "performance",
  songId: "first-rehearsal",
  venueId: "garage",
  score: 1000,
  accuracy: 98,
  hits: 16,
  perfect: 16,
  miss: 0,
  holds: 16,
  holdTargets: 16,
  maxCombo: 16,
  overdriveActivated: true,
  isGuitar: false,
} as const;

describe("career results", () => {
  it("remembers a new connection on an old best, without changing stars or past shows", () => {
    const old = parseCareer(JSON.stringify({ ...newCareer(), songStars: { "first-rehearsal": 5 } }));
    assert.equal(old.band, undefined);
    const first = checkNewAchievements(old, { ...performance, accuracy: 40, overdriveActivated: false });
    assert.deepEqual(first.tour?.band?.earned, ["keys", "drums", "bass"]);
    assert.equal(first.tour?.gained, 0);
    const selected = { ...first.updatedData, band: { ...first.updatedData.band!, partner: "drums" as const } };
    const next = checkNewAchievements(selected, performance);
    assert.deepEqual(next.tour?.band?.earned, ["guitar"]);
    assert.equal(selected.band.songs.guitar, undefined);
    assert.equal(next.updatedData.band?.partner, "drums");
    assert.deepEqual(next.updatedData.songStars, old.songStars);
    assert.deepEqual(parseCareer(JSON.stringify(next.updatedData)), next.updatedData);
    assert.deepEqual(checkNewAchievements(next.updatedData, performance).tour?.band?.earned, []);
  });

  it("doesn't manufacture memories from partial tour credit, a demo or a rehearsal", () => {
    const career = newCareer();
    for (const result of [
      checkNewAchievements(career, { ...performance, accuracy: 29 }),
      checkNewAchievements(career, { ...performance, holds: 0 }),
      checkNewAchievements(career, { mode: "practice" }),
      checkNewAchievements(career, { mode: "autoplay" }),
    ]) {
      assert.equal(result.updatedData.band, undefined);
      assert.equal(result.tour?.band, undefined);
    }
  });

  it("checks what each lineup can achieve before asking for an encore", () => {
    assert.ok(encoreBlocker("garage", [5, 5], true));
    assert.equal(encoreBlocker("garage", [1, 8], true), undefined);
    assert.ok(encoreBlocker("neon-club", [5, 6], true));
    assert.equal(encoreBlocker("neon-club", [5, 7], true), undefined);
    assert.ok(encoreBlocker("music-hall", [], true));
    assert.ok(encoreBlocker("amphitheater", [50], false));
    assert.ok(encoreBlocker("amphitheater", [8, 8], true));
    assert.equal(encoreBlocker("amphitheater", [9], true), undefined);
    assert.equal(encoreBlocker("world-arena", [1], true), undefined);
  });

  it("links every venue to a playable song without requiring a previous encore", () => {
    const shows = makeEncoreSongs("chill");
    assert.deepEqual(ENCORES.map(e => e.venueId), VENUES.map(v => v.id));
    assert.deepEqual(ENCORES.map(e => [e.songId, e.title]), shows.map(s => [s.id, s.name]));
    let career = newCareer();
    for (const [index, { venueId, songId }] of ENCORES.entries()) {
      assert.equal(suggestedSet(newCareer(), venueId).songId, "first-rehearsal");
      const previous = suggestedSet(career, venueId);
      assert.equal(previous.songId, shows[index - 1]?.id ?? "first-rehearsal");
      assert.equal(getTourProgress(career).current.id, venueId);
      const session = { ...performance, venueId, songId: previous.songId };
      const show = checkNewAchievements(career, session);
      assert.ok(show.tour?.encore?.earned);
      assert.ok(!career.encoreSongIds.includes(songId));
      career = parseCareer(JSON.stringify(show.updatedData));
      assert.ok(career.encoreSongIds.includes(songId));
      assert.equal(checkNewAchievements(career, session).tour?.encore, undefined);
    }
    assert.equal(career.encoreSongIds.length, 5);
    assert.equal(career.finaleCleared, false);
    const closer = { ...performance, songId: FINALE_ID, venueId: "world-arena" };
    for (const set of [{ ...closer, venueId: "garage" }, { ...closer, accuracy: 74.99 }]) {
      assert.equal(checkNewAchievements(career, set).updatedData.finaleCleared, false);
    }
    const win = checkNewAchievements(career, { ...closer, accuracy: 75 });
    assert.equal(win.tour?.platinum, true);
    const saved = parseCareer(JSON.stringify(win.updatedData));
    assert.ok(saved.finaleCleared);
    assert.equal(checkNewAchievements(saved, closer).tour?.platinum, undefined);
  });

  it("keeps stars and optional challenges independent and supports revisits", () => {
    const nearMisses = [{ maxCombo: 7 }, { perfect: 11 }, { accuracy: 89.99 }, { overdriveActivated: false }, { miss: 1 }];
    let career = parseCareer(JSON.stringify({ songStars: { a: 5, b: 5, c: 5, d: 5 } }));
    for (const [index, venue] of VENUES.entries()) {
      const set = { ...performance, venueId: venue.id };
      const below = checkNewAchievements(career, { ...set, accuracy: 74.99 });
      assert.equal(below.tour?.encore?.earned, false);
      const missed = checkNewAchievements(career, { ...set, ...nearMisses[index] });
      assert.ok(missed.tour!.stars >= 3);
      assert.equal(missed.tour?.encore?.met, false);
      assert.deepEqual(missed.updatedData.encoreSongIds, []);
      career = missed.updatedData;
    }
    assert.ok(getTourProgress(career).complete);
    assert.equal(checkNewAchievements(career, { ...performance, venueId: "world-arena", holds: 15 }).tour?.encore?.earned, false);
    const revisit = checkNewAchievements(career, { ...performance, maxCombo: 8 });
    assert.equal(revisit.tour?.gained, 0);
    assert.deepEqual(revisit.updatedData.encoreSongIds, ["encore-ignition"]);
    assert.deepEqual(career.encoreSongIds, []);
  });

  it("discards fake rewards, duplicate records and platinum without a qualifying finale", () => {
    const locked = checkNewAchievements(newCareer(), { ...performance, venueId: "world-arena" });
    assert.deepEqual(locked.updatedData.encoreSongIds, []);
    const old = parseCareer(JSON.stringify({ songStars: { a: 5 }, encoreSongIds: ["encore-ignition"] }));
    assert.deepEqual(old.encoreSongIds, []);
    const saved = parseCareer(JSON.stringify({ ...old, finaleCleared: true,
      encoreSongIds: ["unknown", FINALE_ID, "encore-ignition", "encore-ignition", "encore-afterglow"] }));
    assert.deepEqual(saved.encoreSongIds, ["encore-ignition"]);
    assert.equal(saved.finaleCleared, false);
  });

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

  it("keeps the first qualifying set for each room even after better shows and reloads", () => {
    const below = checkNewAchievements(newCareer(), { ...performance, holds: 11 }).updatedData;
    assert.equal(below.tourPasses, undefined);
    const first = checkNewAchievements(below, { ...performance, holds: 12, accuracy: 91.25, maxCombo: 7 }).updatedData;
    const garage = { songId: "first-rehearsal", stars: 3, score: 1000, maxCombo: 7, accuracy: 91.25, holds: 12, holdTargets: 16 };
    assert.deepEqual(first.tourPasses, { garage });
    assert.deepEqual(first.encoreSongIds, []);
    const better = checkNewAchievements(first, { ...performance, score: 2400 }).updatedData;
    assert.equal(better.songStars[performance.songId], 5);
    const club = checkNewAchievements(better, { ...performance, venueId: "neon-club", holds: 0, holdTargets: 0 });
    assert.equal(club.tour?.gained, 0);
    assert.equal(club.tour?.unlocked, undefined);
    assert.deepEqual(better.tourPasses, { garage });
    assert.deepEqual(parseCareer(JSON.stringify(club.updatedData)).tourPasses, {
      garage,
      "neon-club": { ...garage, stars: 5, accuracy: 98, maxCombo: 16, holds: 0, holdTargets: 0 },
    });
  });

  it("keeps existing clears without inventing past shows or awarding passes on revisits", () => {
    const { updatedData } = checkNewAchievements(newCareer(), performance);
    for (const version of [undefined, 1, 2]) {
      const saved = parseCareer(JSON.stringify({ ...updatedData, version, tourPasses: version === 2 ? undefined : updatedData.tourPasses }));
      assert.deepEqual(saved.clearedVenueIds, ["garage"]);
      assert.equal(saved.tourPasses, undefined);
      const revisit = checkNewAchievements(saved, performance).updatedData;
      assert.equal(revisit.tourPasses, undefined);
      const club = checkNewAchievements(revisit, { ...performance, venueId: "neon-club" }).updatedData;
      assert.deepEqual(Object.keys(club.tourPasses!), ["neon-club"]);
    }
  });

  it("drops invalid passes individually and never uses a pass to clear a room", () => {
    const first = checkNewAchievements(newCareer(), performance).updatedData;
    const second = checkNewAchievements(first, { ...performance, venueId: "neon-club" }).updatedData;
    const pass = first.tourPasses!.garage;
    const invalid = [
      null, [], { ...pass, songId: "missing" }, { ...pass, score: -1 }, { ...pass, score: 2001 },
      { ...pass, maxCombo: 1.5 }, { ...pass, accuracy: "98" }, { ...pass, accuracy: 101 },
      { ...pass, holds: 17 }, { ...pass, holdTargets: -1 }, { ...pass, stars: 2 },
      { ...pass, stars: 4 }, { ...pass, holds: 11 },
    ];
    for (const garage of invalid) {
      const tourPasses = { garage, "neon-club": pass, "music-hall": pass, unknown: pass };
      const saved = parseCareer(JSON.stringify({ ...second, tourPasses }));
      assert.deepEqual(saved, { ...second, tourPasses: { "neon-club": pass } });
    }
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
