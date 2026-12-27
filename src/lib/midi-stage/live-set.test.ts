import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ENCORES, FINALE_ID, newCareer, VENUES, type CareerData } from "./career.ts";
import { makeEncoreSongs } from "./encore-songs.ts";
import { defaultPlayers, makeChart } from "./engine.ts";
import { LIVE_ID } from "./house-encore.ts";
import { liveBill, stageBanter, type LiveResult } from "./live-set.ts";
import { catalog } from "./songs.ts";
import { INSTRUMENTS } from "./types.ts";

const all = [...catalog("chill"), ...makeEncoreSongs("chill")];
const riff = "20000101";
const career = (selectedVenueId: string): CareerData => ({
  ...newCareer(), selectedVenueId,
  clearedVenueIds: VENUES.map(v => v.id),
  songStars: { "first-rehearsal": 5, "paper-planes": 5, "copper-wire": 5, "open-stage": 3 },
});

describe("live concert bills", () => {
  it("starts in the garage and follows the selected unlocked room", () => {
    const bill = liveBill(newCareer(), all, riff)!;
    assert.equal(bill.venueName, "The Rehearsal Garage");
    assert.equal(bill.riff, null);
    assert.deepEqual(bill.tracks.map(t => t.name), ["First Rehearsal", "Paper Planes", "Copper Wire"]);
    assert.deepEqual(liveBill(career("garage"), all, null), bill);
    assert.equal(liveBill({ ...newCareer(), selectedVenueId: "world-arena" }, all, riff), null);
    assert.equal(liveBill(career("closed"), all, null), null);
  });

  it("books distinct arrangements for every room and every lineup without requiring bonus songs", () => {
    for (const level of ["chill", "standard", "expert"] as const) {
      const songs = [...catalog(level), ...makeEncoreSongs(level)];
      const programs = new Set<string>();
      for (const venue of VENUES) {
        const data = career(venue.id);
        const basic = liveBill(data, songs, null)!;
        assert.equal(basic.tracks.length, venue.id === "world-arena" ? 4 : 3);
        assert.ok(!basic.tracks.some(t => t.id.startsWith("encore-")));
        programs.add(basic.tracks.map(t => t.id).join(","));
        data.encoreSongIds = ENCORES.map(e => e.songId);
        const full = liveBill(data, songs, riff)!;
        if (venue.id !== "garage") {
          const bonus = ENCORES.find(e => e.venueId === venue.id)!;
          assert.equal(full.tracks[0].id, bonus.suggestedSongId);
          assert.ok(full.tracks.some(t => t.id === bonus.songId));
        }
        for (const bill of [basic, full]) {
          assert.equal(new Set(bill.tracks.map(t => t.id)).size, bill.tracks.length);
          for (const track of bill.tracks) {
            const song = songs.find(s => s.id === track.id)!;
            assert.equal(track.duration, song.duration);
            assert.equal(track.bpm, song.bpm);
            for (const player of defaultPlayers()) assert.ok(makeChart(song, player).notes.length);
          }
        }
      }
      assert.equal(programs.size, VENUES.length);
    }
  });

  it("locks the running order, partner and riff even when the next show changes", () => {
    const data = career("world-arena");
    data.band = { partner: "bass", songs: { bass: ["open-stage"] } };
    const first = liveBill(data, all, riff)!;
    data.encoreSongIds.push(FINALE_ID);
    data.band.partner = undefined;
    assert.equal(first.partner, "bass");
    assert.equal(first.riff, riff);
    assert.equal(first.tracks[2].id, "overdrive-horizon");
    assert.equal(first.tracks[3].id, LIVE_ID);
    for (const invalid of [null, "", "00000000", "2000210", "10000221!"]) {
      const next = liveBill(data, all, invalid)!;
      assert.equal(next.partner, undefined);
      assert.equal(next.tracks[2].id, FINALE_ID);
      assert.equal(next.tracks[3].id, LIVE_ID);
      assert.equal(next.riff, null);
    }
  });

  it("uses the fallback for a missing bonus chart and never drops a required part or the encore", () => {
    const data = career("world-arena");
    data.encoreSongIds = [FINALE_ID];
    assert.equal(liveBill(data, catalog("chill"), riff)!.tracks[2].id, "overdrive-horizon");
    assert.equal(liveBill(data, all.filter(s => s.id !== LIVE_ID), riff), null);
    const partial = all.map(s => s.id === "voltage-run" ? { ...s, parts: s.parts.slice(1) } : s);
    assert.equal(liveBill(data, partial, riff), null);
    const imported = all.map(s => s.id === "paper-planes" ? { ...s, original: false } : s);
    assert.equal(liveBill(newCareer(), imported, null), null);
  });
});

const strong: LiveResult = { score: 12000, stars: 5, combo: 16, accuracy: 1, energy: .95 };
const quiet: LiveResult = { score: 0, stars: 0, combo: 0, accuracy: 0, energy: .1 };

describe("between songs", () => {
  it("keeps exchanges brief with two different musicians, including the current partner", () => {
    for (const venue of VENUES) {
      const bill = liveBill(career(venue.id), all, riff)!;
      assert.deepEqual(stageBanter(bill, []), []);
      for (const partner of [undefined, ...INSTRUMENTS]) {
        for (const result of [quiet, strong]) {
          const exchanges = new Set<string>();
          const completed: LiveResult[] = [];
          for (const track of bill.tracks) {
            completed.push(result);
            const lines = stageBanter({ ...bill, partner }, completed);
            assert.equal(lines.length, 2, track.name);
            assert.notEqual(lines[0].id, lines[1].id);
            if (partner) assert.ok(lines.some(l => l.id === partner));
            assert.ok(lines.every(l => l.line.length <= 70 && !/[:;]/.test(l.line)));
            exchanges.add(JSON.stringify(lines));
          }
          assert.equal(exchanges.size, completed.length);
        }
      }
    }
  });

  it("reacts to the streak, room energy and top score, including a quiet show", () => {
    const bill = liveBill(newCareer(), all, null)!;
    assert.match(stageBanter(bill, [strong])[0].line, /16 in a row/);
    assert.match(stageBanter(bill, [quiet])[0].line, /together/);
    assert.notEqual(stageBanter(bill, [strong, strong])[1].line, stageBanter(bill, [strong, quiet])[1].line);
    assert.match(stageBanter(bill, [quiet, strong, quiet])[0].line, /Paper Planes/);
    assert.doesNotMatch(stageBanter(bill, [quiet, quiet, quiet])[0].line, /score/);
  });

  it("credits the player's riff on the way into the stadium encore and at the bow only when available", () => {
    const bill = liveBill(career("world-arena"), all, riff)!;
    for (const n of [3, 4]) {
      const done = Array<LiveResult>(n).fill(strong);
      assert.match(stageBanter(bill, done)[0].line, /your .*riff/);
      assert.match(stageBanter({ ...bill, riff: null }, done)[0].line, /house riff/);
    }
  });
});
