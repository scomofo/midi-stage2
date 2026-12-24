import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultPlayers, KEYS, makeChart } from "./engine.ts";
import { practiceSections } from "./practice.ts";
import { catalog } from "./songs.ts";
import type { Instrument, Song } from "./types.ts";

const levels = ["chill", "standard", "expert"] as const;
const newSongs = ["paper-planes", "copper-wire", "satellite-heart"];
const revisedSongs = ["voltage-run", "overdrive-horizon"];
const sets = levels.map((level) => catalog(level));
const players = defaultPlayers();

function notes(song: Song, instrument: Instrument) {
  return song.parts.find((part) => part.type === instrument)!.notes;
}

// Compare the actual score in musical time. Tempo, title and tag changes
// alone should not make two arrangements pass as different songs.
function score(song: Song, instrument: Instrument) {
  const ticks = (seconds: number) => Math.round(seconds * song.bpm * 960 / 60);
  return notes(song, instrument).map((n) => [ticks(n.time), n.pitch, ticks(n.duration)]);
}

describe("new band arrangements", () => {
  it("keeps the beginner hand position while developing a two-note hook", () => {
    const song = sets[0]!.find((s) => s.id === "paper-planes")!;
    const chart = makeChart(song, players.find((p) => p.type === "keys")!);
    assert.deepEqual(chart.lanes.map((lane, i) => [KEYS.keys[i], lane.pitch]), [["KeyA", 64], ["KeyS", 67]]);
    assert.deepEqual(chart.notes.slice(0, 4).map((n) => n.pitch), [64, 67, 64, 67]);
    const phrases = practiceSections(song).map((section) => chart.notes
      .filter((n) => n.time >= section.start && n.time < section.end)
      .map((n) => n.pitch).join(","));
    assert.ok(new Set(phrases).size >= 5);
    // Never ask for faster than quarter notes or a chord on the beginner path.
    chart.notes.slice(1).forEach((n, i) => assert.ok(n.time - chart.notes[i]!.time >= 60 / song.bpm - 1e-6));
  });

  it("gives every role a distinct Voltage Run and varies the Overdrive keys", () => {
    const set = sets[1]!;
    const voltage = set.find((s) => s.id === "voltage-run")!;
    const neon = set.find((s) => s.id === "neon-circuit")!;
    for (const { type } of players) assert.notDeepEqual(score(voltage, type), score(neon, type));
    const horizon = set.find((s) => s.id === "overdrive-horizon")!;
    const bars = new Map<number, string[]>();
    for (const [tick, pitch] of score(horizon, "keys")) {
      const bar = Math.floor(tick! / 3840);
      if (!bars.has(bar)) bars.set(bar, []);
      bars.get(bar)!.push(`${tick! % 3840}:${pitch}`);
    }
    assert.ok(new Set([...bars.values()].map((bar) => bar.join(","))).size >= 10);
  });

  for (const id of [...newSongs, ...revisedSongs]) {
    const versions = sets.map((set) => set.find((song) => song.id === id)!);
    it(`${id} keeps practice landmarks and adds keys work at each difficulty`, () => {
      const [first, second, third] = versions.map((s) => notes(s, "keys").length);
      assert.ok(first! < second! && second! < third!);
      for (const song of versions) {
        assert.equal(song.duration, versions[0]!.duration);
        assert.deepEqual(song.sections, versions[0]!.sections);
        assert.deepEqual(song.harmony, versions[0]!.harmony);
        assert.equal(song.sections[0]!.time, 0);
        assert.ok(song.sections.length >= 4);
        if (newSongs.includes(song.id)) assert.equal(song.harmony!.length * 4 + 1, song.beats.length);
      }
    });

    it(`${id} gives every part playable phrases, including percussion fills`, () => {
      for (const song of versions) for (const player of players) {
        const source = notes(song, player.type);
        const chart = makeChart(song, player);
        const context = `${id} ${song.arrangement} ${player.type}`;
        assert.equal(chart.notes.length, source.length, context);
        assert.ok(chart.lanes.length <= KEYS[player.id].length);
        for (const { start, end } of practiceSections(song)) {
          assert.ok(source.some((n) => n.time >= start && n.time < end), context);
        }
        const ends = new Map<number, number>();
        let previous = -1, hands = 0;
        for (const n of source) {
          assert.ok(n.time >= previous && n.duration > 0 && n.time + n.duration <= song.duration, context);
          assert.ok(Number.isInteger(n.pitch) && n.pitch >= 0 && n.pitch <= 127, context);
          assert.ok(Number.isInteger(n.velocity) && n.velocity > 0 && n.velocity <= 127, context);
          if (player.type === "drums") {
            if (n.time !== previous) hands = 0;
            if (n.pitch !== 36) hands++;
            assert.ok(hands <= 2, context);
          } else {
            // Test the original writing before the engine trims laptop tails.
            const lane = n.pitch % 12;
            assert.ok((ends.get(lane) ?? -1) < n.time, context);
            ends.set(lane, n.time + n.duration);
          }
          previous = n.time;
        }
      }
    });
  }
});
