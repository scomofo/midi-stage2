import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { concertCut, cutAt, singleCut } from "./concert-cut.ts";
import type { Take } from "./performance-take.ts";
import { emptyParts } from "./song-score.ts";
import { defaultStemMix } from "./stem-mix.ts";
import type { Song } from "./types.ts";

function chapter(id: string, speed: number) {
  const song: Song = {
    id, name: id, subtitle: "", tag: "", art: "open", bpm: 100, duration: 10,
    original: true, sections: [], beats: [], parts: emptyParts(),
  };
  song.parts[0].notes.push({ time: 8, pitch: 42, duration: 2.5, velocity: 90 });
  const take: Take = {
    key: id, songId: id, speed, version: 1, score: 300, venue: "garage", duration: 10,
    mix: defaultStemMix(), events: [], cheers: [{ time: 5, duration: .8, intensity: .4 }], boosts: [],
    notes: [{ id: "keys", time: -.125, duration: .625, pitch: 64, velocity: 88 },
      { id: "keys", time: 9, duration: 3, pitch: 67, velocity: 80 },
      { id: "keys", time: 10.1, duration: .1, pitch: 69, velocity: 80 }],
  };
  return { song, take };
}

const chapters = [chapter("a", 1.25), chapter("b", .5), chapter("c", 1)];
const breaks = [
  { duration: 7, energy: .88, taps: [1, 2, 3, 4].map(time => ({ time, velocity: 80 + time })) },
  { duration: 0, energy: .3, taps: [] },
];

describe("continuous concert replay", () => {
  it("respects chart speed, preserves wall-clock breaks and lands exactly on the next chapter", () => {
    const cut = concertCut({ chapters, breaks });
    assert.equal(cut.soundtrack.song.duration, 45);
    assert.equal(cut.soundtrack.speed, 1);
    assert.deepEqual(cut.chapters.map(c => [c.start, c.end]), [[0, 8], [15, 35], [35, 45]]);
    for (const [position, index, time] of [[0, 0, 0], [4, 0, 5], [8, 0, 10], [15, 1, 0],
      [21, 1, 3], [35, 2, 0], [45, 2, 10], [4, 0, 5]]) {
      const cue = cutAt(cut, position);
      assert.equal(cue.chapter.index, index);
      assert.equal(cue.time, time);
      assert.equal(!!cue.bridge, position === 8);
    }
  });

  it("clips backing and performed notes to the right chapter without changing source charts", () => {
    const before = structuredClone(chapters);
    const { soundtrack } = concertCut({ chapters, breaks });
    assert.deepEqual(soundtrack.song.parts[0].notes.map(n => [n.time, n.duration]),
      [[6.4, 1.6], [31, 4], [43, 2]]);
    assert.deepEqual(soundtrack.notes.map(n => [n.time, n.duration]),
      [[0, .4], [7.2, .8], [15, 1], [33, 2], [35, .5], [44, 1]]);
    assert.deepEqual(chapters, before);
  });

  it("places applause, recorded stomps and the fourth-tap reply at the right offsets, even on rewind", () => {
    const cut = concertCut({ chapters, breaks });
    assert.deepEqual(cut.soundtrack.cheers!.map(c => c.time), [4, 8, 12, 25, 35, 40]);
    assert.deepEqual(cut.soundtrack.stomps!.map(t => [t.room, t.time, t.velocity]),
      [1, 2, 3, 4].map(t => ["garage", 8 + t, 80 + t]));
    assert.equal(cutAt(cut, 12).bridge?.energy, 1);
    assert.equal(cutAt(cut, 14.99).bridge?.taps, 4);
    assert.equal(cutAt(cut, 9).bridge?.taps, 1);
    assert.equal(cutAt(cut, 8.9).bridge?.energy, .88);
    assert.equal(cutAt(cut, 7.99).bridge, undefined);
    assert.equal(cutAt(cut, 15).bridge, undefined);
  });

  it("keeps ordinary take replays in chart time with their own unmodified backing", () => {
    const { take, song } = chapters[0];
    const cut = singleCut(song, take);
    assert.equal(cut.soundtrack.song, song);
    assert.equal(cut.soundtrack.notes, take.notes);
    assert.equal(cut.soundtrack.speed, 1.25);
    assert.equal(cutAt(cut, 4).time, 4);
  });
});
