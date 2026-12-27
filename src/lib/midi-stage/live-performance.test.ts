import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FINALE_ID, newCareer, VENUES } from "./career.ts";
import { makeEncoreSongs } from "./encore-songs.ts";
import { defaultPlayers, makeChart } from "./engine.ts";
import { decodeRiff, LIVE_ID, makeHouseLive } from "./house-encore.ts";
import { HOUSE_RIFF } from "./house-lights.ts";
import { closeTrack, cueTrack, openDoors, rallyEnergy, SetCrowd } from "./live-performance.ts";
import { liveBill, type LiveResult } from "./live-set.ts";
import { catalog } from "./songs.ts";

const songs = catalog("chill");
const garage = liveBill(newCareer(), songs, null)!;
const poster = () => openDoors(garage, songs, "chill")!;
const result: LiveResult = { score: 4000, stars: 4, combo: 12, accuracy: .9, energy: .53 };
const arena = {
  ...newCareer(), selectedVenueId: "world-arena", clearedVenueIds: VENUES.map(v => v.id),
  songStars: { "first-rehearsal": 5, "paper-planes": 5, "copper-wire": 5, "open-stage": 3 },
};
const near = (value: number, expected: number) => assert.ok(Math.abs(value - expected) < 1e-9, `${value} ≠ ${expected}`);

describe("concert arrangements", () => {
  it("declines an empty or incomplete running order before the first count", () => {
    assert.equal(openDoors({ ...garage, tracks: [] }, songs, "chill"), null);
    for (const track of garage.tracks) {
      assert.equal(openDoors(garage, songs.filter(s => s.id !== track.id), "chill"), null);
    }
  });

  it("keeps the original order and difficulty when a song unlocks mid-show", () => {
    const library = catalog("chill");
    const bill = liveBill(arena, library, null)!;
    let show = cueTrack(openDoors(bill, library, "chill")!);
    library.splice(0, library.length, ...catalog("expert"), ...makeEncoreSongs("expert"));
    const later = liveBill({ ...arena, encoreSongIds: [FINALE_ID] }, library, null)!;
    assert.equal(later.tracks[2].id, FINALE_ID);
    for (const track of bill.tracks) {
      assert.equal(show.current?.id, track.id);
      assert.notEqual(show.current?.id, FINALE_ID);
      assert.equal(show.current?.arrangement, "chill");
      show = closeTrack(show, show.current!, result);
      if (show.phase === "break") show = cueTrack(show);
    }
    assert.equal(show.phase, "bow");
    assert.equal(show.results.length, 4);
  });

  it("charts the first riff for the stadium, with its own best variation, independently of the latest Studio gig", () => {
    const first = "20100002", latest = "10000001";
    const library = catalog("chill", decodeRiff(latest)!);
    const studio = library.find(t => t.id === LIVE_ID)!;
    const keys = defaultPlayers().find(p => p.id === "keys")!;
    const closer = (riff: string | null) => openDoors(liveBill(arena, library, riff)!, library, "chill")!.charts.at(-1)!;
    const personal = closer(first), house = closer(null);
    assert.equal(personal.id, LIVE_ID);
    assert.equal(personal.variation, first);
    assert.equal(studio.variation, latest);
    assert.equal(house.variation, HOUSE_RIFF.join(""));
    assert.deepEqual(makeChart(personal, keys), makeChart(makeHouseLive("chill", decodeRiff(first)!), keys));
    assert.notDeepEqual(makeChart(personal, keys), makeChart(house, keys));
    assert.deepEqual(makeChart(house, keys), makeChart(makeHouseLive("chill"), keys));
  });
});

describe("concert transitions", () => {
  it("accepts a finish only once and only for the exact take currently playing", () => {
    const doors = poster();
    assert.equal(closeTrack(doors, doors.charts[0], result), doors);
    const first = cueTrack(doors);
    assert.notEqual(first.current, doors.charts[0]);
    assert.equal(closeTrack(first, doors.charts[0], result), first);
    const change = closeTrack(first, first.current!, result);
    assert.equal(change.phase, "break");
    assert.equal(closeTrack(change, first.current!, result), change);
    const second = cueTrack(change, 2);
    assert.equal(cueTrack(second, 2), second);
    assert.equal(closeTrack(second, first.current!, result), second);
    assert.equal(second.current?.id, "paper-planes");
    assert.deepEqual(first.results, []);
    assert.deepEqual(change.results, [result]);
    assert.equal(second.results.length, 1);
    near(second.results[0].energy, .61);
  });

  it("retries an interrupted count with fresh judges and never awards the same crowd rally twice", () => {
    const first = cueTrack(poster());
    const second = cueTrack(closeTrack(first, first.current!, result), 4);
    const retry = cueTrack({ ...second, phase: "break", error: "Audio paused" }, 4);
    assert.equal(retry.error, undefined);
    assert.equal(retry.phase, "playing");
    assert.equal(retry.current?.id, second.current?.id);
    assert.notEqual(retry.current, second.current);
    assert.equal(closeTrack(retry, second.current!, result), retry);
    assert.deepEqual(retry.results, second.results);
    near(new SetCrowd(retry, 32).energy, .69);
  });

  it("finishes the complete show even after a silent song, then starts fresh on play again", () => {
    const first = cueTrack(poster());
    const silent = { score: 0, stars: 0, combo: 0, accuracy: 0, energy: .08 };
    const second = cueTrack(closeTrack(first, first.current!, silent));
    const third = cueTrack(closeTrack(second, second.current!, result));
    const bow = closeTrack(third, third.current!, result);
    assert.equal(bow.phase, "bow");
    assert.deepEqual(bow.results, [silent, result, result]);
    assert.equal(closeTrack(bow, third.current!, result), bow);
    const again = cueTrack(bow, 4);
    assert.equal(again.current?.id, first.current?.id);
    assert.notEqual(again.current, first.current);
    assert.deepEqual(again.results, []);
    assert.equal(new SetCrowd(again, 16).energy, .4);
    assert.equal(bow.results.length, 3);
  });
});

describe("concert crowd", () => {
  it("scales hits and penalties by chart density, including released holds and stray notes", () => {
    for (const targets of [10, 1000]) {
      const crowd = new SetCrowd(poster(), targets);
      for (const grade of ["perfect", "great", "good", "release", "extra", "miss"] as const) {
        for (let n = 0; n < targets / 10; n++) crowd.react(grade);
        const expected = { perfect: .432, great: .454, good: .464, release: .426, extra: .406, miss: .364 };
        near(crowd.energy, expected[grade]);
      }
    }
  });

  it("keeps a floor and ceiling on audience response, including zero targets and excessive taps", () => {
    const crowd = new SetCrowd(poster(), 0);
    for (let n = 0; n < 10; n++) crowd.react("miss");
    near(crowd.energy, .08);
    for (let n = 0; n < 10; n++) crowd.react("perfect");
    near(crowd.energy, 1);
    near(rallyEnergy(.4, -1), .4);
    near(rallyEnergy(.4, 100), .56);
    near(rallyEnergy(.93, 4), 1);
  });
});
