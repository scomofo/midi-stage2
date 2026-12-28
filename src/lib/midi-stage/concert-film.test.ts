import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { newCareer, VENUES } from "./career.ts";
import { makeBSides } from "./b-sides.ts";
import { CHART_SCHEMA } from "./chart-format.ts";
import { archiveFilm, finishFilm, loadFilm, restoreFilm, saveFilm } from "./concert-film.ts";
import { defaultPlayers } from "./engine.ts";
import { withPreset } from "./feel.ts";
import { closeTrack, cueTrack, openDoors } from "./live-performance.ts";
import { liveBill, placeTrack, setlistChoices } from "./live-set.ts";
import { bestKey, TakeRecorder } from "./performance-take.ts";
import { prepareChartImport, songFromSavedChart } from "./song-library.ts";
import { catalog, replayArrangement } from "./songs.ts";
import { defaultStemMix } from "./stem-mix.ts";
import { validTake } from "./take-store.ts";
import type { Song } from "./types.ts";

const settings = { players: defaultPlayers(), difficulty: "chill" as const, feel: withPreset("arena") };
function recordNight(withRecord = false, imports: Song[] = []) {
  const songs = [...catalog("chill"), ...makeBSides("chill"), ...imports];
  const career = {
    ...newCareer(), selectedVenueId: "world-arena", clearedVenueIds: VENUES.map(v => v.id),
    songStars: { "first-rehearsal": 5, "paper-planes": 5, "copper-wire": 5, "open-stage": 3 },
  };
  const standard = liveBill(career, songs, "20100002")!;
  let bill = standard;
  if (withRecord) {
    const id = "b-side-garage";
    assert.ok(!setlistChoices(career, songs).some(s => s.id === id));
    const choices = setlistChoices({ ...career, bSideSongIds: [id] }, songs);
    assert.deepEqual(choices.filter(s => s.id.startsWith("b-side-")).map(s => s.id), [id]);
    bill = placeTrack(standard, 0, choices.find(s => s.id === id)!);
  }
  for (const [i, song] of imports.entries()) {
    const choice = setlistChoices(career, songs, settings.players).find(s => s.id === song.id)!;
    assert.equal(choice.blocked, undefined);
    bill = placeTrack(bill, i, choice);
  }
  const show = openDoors(bill, songs, "chill")!;
  const interval = { energy: .5, duration: 1.1, taps: [{ time: .25, velocity: 91 }] };
  let next = cueTrack(show);
  for (let i = 0; i < bill.tracks.length; i++) {
    const song = next.current!;
    const rec = new TakeRecorder();
    const score = i === 1 ? 0 : 100;
    rec.judge("keys", 1, { grade: score ? "perfect" : "miss", score, delta: 0 }, 0);
    if (score) rec.attack("key", "keys", 1, 64, 100, .75);
    const key = bestKey(song, "chill", .75, settings.players);
    const take = rec.finish(key, song, bill.venueId, .75, score, defaultStemMix(), undefined,
      { targets: 10, energy: next.results.at(-1)?.energy ?? .4 });
    next = closeTrack(next, song, { score, energy: .5, accuracy: 0, stars: 0, combo: 0 }, take);
    if (next.phase === "break") {
      assert.equal(finishFilm(next, settings), null);
      next = cueTrack(next, structuredClone(interval));
      const retry = cueTrack({ ...next, phase: "break", error: "Interrupted" }, interval);
      assert.deepEqual(retry.breaks, next.breaks);
    }
  }
  return next;
}

describe("latest full concert", () => {
  it("restores local imports by chart identity without copying charts, file names or audio into a film", () => {
    const saved = (pitch: number) => prepareChartImport(JSON.stringify({
      schema: CHART_SCHEMA, version: 1, id: "voltage-run", title: "Local title", bpm: 120, duration: 12,
      parts: settings.players.map(p => ({ type: p.type, notes: p.enabled ? [{ pitch, time: 1, duration: .5 }] : [] })),
    }), "private.json").entry;
    const imported = saved(64);
    const recorded = songFromSavedChart({ ...imported, audio: true });
    const midi = songFromSavedChart(saved(65));
    const archive = archiveFilm(finishFilm(recordNight(false, [recorded, midi]), settings)!);
    assert.doesNotMatch(JSON.stringify(archive), /private\.json|Local title|audioAssetId|"parts"/);
    const renamed = songFromSavedChart({ ...imported, fileName: "renamed.json", audio: true });
    const replay = restoreFilm(structuredClone(archive), [midi, renamed])!;
    assert.equal(replay.chapters[0].song, renamed);
    assert.equal(replay.chapters[1].song, midi);
    assert.equal(replay.chapters[2].song.original, true);
    assert.equal(replay.chapters[3].song.variation, "20100002");
    assert.equal(restoreFilm(archive), null);
    for (const wrong of [
      songFromSavedChart(saved(66)), songFromSavedChart(imported),
      { ...recorded, audioAssetId: midi.id }, { ...recorded, duration: 13 }, { ...recorded, parts: [] },
    ]) assert.equal(restoreFilm(archive, [midi, wrong]), null);
    assert.equal(restoreFilm(archive, [recorded, { ...midi, audioAssetId: midi.id }]), null);
  });

  it("keeps films from before local recordings were supported", () => {
    const archive = archiveFilm(finishFilm(recordNight(), settings)!);
    delete archive.recordings;
    assert.ok(restoreFilm(archive));
  });

  it("keeps a collected B-side and its accompaniment in a custom concert after a reload", () => {
    const film = finishFilm(recordNight(true), settings)!;
    const replay = restoreFilm(archiveFilm(film))!;
    assert.equal(replay.chapters[0].song.id, "b-side-garage");
    assert.deepEqual(replay.chapters[0].song.parts, film.chapters[0].song.parts);
    assert.deepEqual(replay.bill, film.bill);
  });

  it("restores the score that accompanied the captured notes before and after a rearrangement", () => {
    const archive = archiveFilm(finishFilm(recordNight(), settings)!);
    const track = archive.takes.findIndex(take => take.songId === "voltage-run");
    assert.equal(archive.takes[track].arrangementVersion, 2);
    const current = restoreFilm(archive)!.chapters[track].song;
    assert.equal(current.arrangementVersion, 2);
    delete archive.takes[track].arrangementVersion;
    const previous = restoreFilm(archive)!.chapters[track].song;
    assert.deepEqual(previous, replayArrangement(current));
    assert.notDeepEqual(previous.parts, current.parts);
    assert.deepEqual(previous.sections, current.sections);
    assert.equal(previous.duration, current.duration);
    assert.equal(previous.parts.find(p => p.id === "keys")!.notes[0].pitch, 64);
    assert.equal(current.parts.find(p => p.id === "keys")!.notes[0].pitch, 76);
  });

  it("keeps the original accompaniment available for both earlier pocket songs", () => {
    for (const song of catalog("standard").filter(s => ["neon-circuit", "after-hours"].includes(s.id))) {
      const previous = replayArrangement(song);
      assert.equal(replayArrangement(song, 2), song);
      assert.deepEqual(previous.sections, song.sections);
      assert.equal(previous.duration, song.duration);
      assert.notDeepEqual(previous.parts, song.parts);
      assert.equal(previous.parts.find(p => p.id === "keys")!.notes[0].pitch, 60);
    }
  });

  it("round trips the actual lineup, tempo, a silent song, intermissions and original stadium variation", () => {
    const original = recordNight();
    const archive = archiveFilm(finishFilm(original, settings)!);
    assert.ok(!("charts" in archive || "players" in archive));
    const film = restoreFilm(structuredClone(archive))!;
    assert.deepEqual(film.bill.tracks, original.bill.tracks);
    assert.equal(film.feel.preset, "arena");
    assert.deepEqual(film.players, settings.players);
    assert.equal(film.chapters[3].song.variation, "20100002");
    assert.equal(film.chapters[2].take.speed, .75);
    assert.deepEqual(film.breaks, original.breaks);
    const { take, song } = film.chapters[1];
    assert.equal(take.events[0].grade, "miss");
    assert.equal(take.notes.length, 0);
    assert.equal(validTake(take, take.key, song, .75, 0), false);
    const again = cueTrack(original);
    assert.deepEqual(again.takes, []);
    assert.deepEqual(again.breaks, []);
    assert.equal(film.chapters.length, 4);
  });

  it("rejects partial recordings, invalid clocks, wrong charts and disconnected crowd history", () => {
    const show = recordNight();
    const file = () => structuredClone(archiveFilm(finishFilm(show, settings)!));
    for (const change of [
      (a: ReturnType<typeof file>) => { a.takes.pop(); },
      (a: ReturnType<typeof file>) => { a.takes[0].score++; },
      (a: ReturnType<typeof file>) => { a.breaks[1].taps[0].time = 3; },
      (a: ReturnType<typeof file>) => { a.breaks[0].duration = Infinity; },
      (a: ReturnType<typeof file>) => { a.takes[1].crowd!.energy = .3; },
      (a: ReturnType<typeof file>) => { a.riff = "20000101"; },
      (a: ReturnType<typeof file>) => { a.enabled = ["bass"]; },
    ]) {
      const a = file();
      change(a);
      assert.equal(restoreFilm(a), null);
    }
    show.takes[1] = null;
    assert.equal(finishFilm(show, settings), null);
  });

  it("keeps the in-memory film when browser storage is unavailable", async () => {
    const film = finishFilm(recordNight(), settings)!;
    assert.equal(await saveFilm(film), false);
    assert.equal(await loadFilm(), null);
    assert.equal(film.chapters.length, 4);
  });
});
