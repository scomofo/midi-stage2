import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkNewAchievements, getTourProgress, newCareer, parseCareer } from "./career.ts";
import { defaultPlayers, Judge, makeChart } from "./engine.ts";
import { activeReturnShow, RETURN_SHOWS, returnProgress, type ReturnShow } from "./return-shows.ts";
import { catalog } from "./songs.ts";

function performance({ venueId, songId }: ReturnShow) {
  return {
    mode: "performance" as const, venueId, songId, score: 2400, accuracy: 100,
    hits: 16, perfect: 16, miss: 0, holds: 16, holdTargets: 16, maxCombo: 16,
    overdriveActivated: true, isGuitar: false,
  };
}

function firstClears() {
  let data = newCareer();
  for (const show of RETURN_SHOWS) {
    const result = checkNewAchievements(data, performance(show));
    assert.equal(result.tour?.cleared, true);
    assert.equal(result.tour?.returnShow, undefined);
    data = result.updatedData;
  }
  return data;
}

const garage = performance(RETURN_SHOWS[0]);
const records = RETURN_SHOWS.map(show => show.rewardId);

describe("World Tour return shows", () => {
  it("requires a previous clear, the requested song and the room in which play started", () => {
    const data = firstClears();
    assert.ok(getTourProgress(data).complete);
    assert.equal(data.bSideSongIds, undefined);
    const lateClear = checkNewAchievements(data, { ...garage, returnAtStart: false });
    assert.equal(lateClear.tour?.returnShow, undefined);
    assert.equal(lateClear.updatedData.bSideSongIds, undefined);
    for (const show of RETURN_SHOWS) {
      assert.equal(activeReturnShow(data, show.venueId, show.songId), show);
      assert.equal(activeReturnShow(newCareer(), show.venueId, show.songId), undefined);
    }
    for (const set of [{ ...garage, venueId: "neon-club" }, { ...garage, songId: "import-1" }]) {
      const wrong = checkNewAchievements(data, set);
      assert.equal(wrong.tour?.returnShow, undefined);
      assert.equal(wrong.updatedData.bSideSongIds, undefined);
    }
    const revisit = checkNewAchievements({ ...data, selectedVenueId: "music-hall" }, garage);
    assert.ok(revisit.tour?.returnShow?.earned);
    assert.equal(revisit.updatedData.selectedVenueId, "music-hall");
  });

  it("shows progress on a failed attempt and requires the goal and stars in one scored set", () => {
    const data = firstClears();
    for (const mode of ["practice", "autoplay"] as const) {
      const result = checkNewAchievements(data, { mode });
      assert.equal(result.tour, undefined);
      assert.equal(result.updatedData, data);
    }
    for (const set of [{ holds: 0 }, { score: 0 }, { hits: 0, perfect: 0 }]) {
      const failed = checkNewAchievements(data, { ...garage, ...set });
      assert.equal(failed.updatedData, data);
      assert.equal(failed.tour?.returnShow?.earned, false);
      assert.ok(failed.tour?.returnShow?.detail);
    }
    const low = checkNewAchievements(data, { ...garage, holds: 11 });
    assert.equal(low.tour?.stars, 2);
    assert.equal(low.tour?.returnShow?.met, true);
    assert.equal(low.tour?.returnShow?.earned, false);
    const close = [{ perfect: 5 }, { maxCombo: 15 }, { accuracy: 91.99 }, { overdriveActivated: false }, { holds: 15 }];
    for (const [i, show] of RETURN_SHOWS.entries()) {
      const set = { ...performance(show), ...close[i] };
      const { updatedData, tour } = checkNewAchievements(low.updatedData, set);
      assert.ok(tour && tour.stars >= 3);
      const progress = returnProgress(show.venueId, { ...set, stars: tour.stars });
      assert.deepEqual(tour.returnShow, { met: false, earned: false, detail: progress?.detail });
      assert.equal(updatedData.bSideSongIds, undefined);
    }
  });

  it("collects each B-side once in tour order, even on a tied or lower best", () => {
    const initial = firstClears();
    let data = initial;
    const threshold = [{ perfect: 6 }, { maxCombo: 16 }, { accuracy: 92 }, { overdriveActivated: true }, { accuracy: 97 }];
    for (const [i, show] of [...RETURN_SHOWS.entries()].reverse()) {
      const set = { ...performance(show), holds: i === 4 ? 16 : 12, ...threshold[i] };
      const result = checkNewAchievements(data, set);
      assert.ok(result.tour?.returnShow?.earned);
      assert.equal(result.tour.gained, 0);
      assert.deepEqual(result.updatedData.bSideSongIds, records.slice(i));
      data = parseCareer(JSON.stringify(result.updatedData));
      assert.deepEqual(data, result.updatedData);
      assert.equal(activeReturnShow(data, show.venueId, show.songId), undefined);
      assert.equal(checkNewAchievements(data, set).tour?.returnShow, undefined);
    }
    assert.equal(initial.bSideSongIds, undefined);
    assert.deepEqual(data.tourPasses, initial.tourPasses);
    assert.deepEqual(data.encoreSongIds, initial.encoreSongIds);
    assert.deepEqual(data.songStars, initial.songStars);
    assert.equal(data.finaleCleared, false);
  });

  it("preserves legacy careers and lets an encore and a B-side unlock together", () => {
    for (const version of [undefined, 1, 2]) {
      const old = parseCareer(JSON.stringify({
        version, songStars: { "first-rehearsal": 3 }, clearedVenueIds: ["garage"],
        bSideSongIds: version === 2 ? undefined : records,
      }));
      assert.equal(old.bSideSongIds, undefined);
      const result = checkNewAchievements(old, { ...garage, holds: 12 });
      assert.ok(result.tour?.encore?.earned);
      assert.ok(result.tour?.returnShow?.earned);
      assert.deepEqual(result.updatedData.bSideSongIds, [records[0]]);
      assert.deepEqual(parseCareer(JSON.stringify(result.updatedData)), result.updatedData);
    }
  });

  it("rejects duplicates and unsupported, unqualified or uncleared rewards individually", () => {
    const data = firstClears();
    const saved = (bSideSongIds: unknown) => parseCareer(JSON.stringify({ ...data, bSideSongIds })).bSideSongIds;
    assert.deepEqual(saved([null, "unknown", records[1], records[0], records[1]]), records.slice(0, 2));
    assert.equal(saved(records[0]), undefined);
    data.songStars["voltage-run"] = 4;
    data.songStars["after-hours"] = 2;
    assert.deepEqual(saved(records), [records[0], records[1], records[3]]);
    data.clearedVenueIds = ["garage"];
    assert.deepEqual(saved(records), [records[0]]);
    delete data.songStars["first-rehearsal"];
    assert.equal(saved(records), undefined);
  });

  it("can win on any solo instrument at every difficulty using the actual charts", () => {
    const data = firstClears();
    for (const difficulty of ["chill", "standard", "expert"] as const) {
      const songs = catalog(difficulty);
      for (const show of RETURN_SHOWS) {
        const song = songs.find(item => item.id === show.songId)!;
        assert.equal(song.name, show.title);
        for (const player of defaultPlayers()) {
          const chart = makeChart(song, player);
          const judge = new Judge(chart, { difficulty, speed: 1, drums: player.type === "drums", onJudge() {} });
          for (const note of chart.notes) {
            judge.hit(note.time, note.lane, String(note.lane));
            if (show.venueId === "amphitheater" && !judge.overdriveActivated) judge.triggerOverdrive();
          }
          const stats = judge.finish(song.duration + 1);
          const { tour } = checkNewAchievements(data, {
            ...performance(show), ...stats, hits: stats.perfect + stats.great + stats.good,
            holdTargets: judge.notes.filter(note => judge.isHold(note)).length,
            overdriveActivated: judge.overdriveActivated,
          });
          assert.ok(tour?.returnShow?.earned, `${song.name} · ${player.type} · ${difficulty}`);
        }
      }
    }
  });
});
