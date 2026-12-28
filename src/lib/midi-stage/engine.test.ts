import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { approachingPitches, currentHarmony, defaultPlayers, expectedPitches, Judge, laneForPitch, makeChart } from "./engine.ts";
import { practiceSong } from "./practice.ts";
import { makeOpenStage } from "./songs.ts";
import type { Instrument, Note, Player, Song } from "./types.ts";

const player = (type: Instrument): Player => defaultPlayers().find((p) => p.type === type)!;

function fixture(notes: Note[], type: Instrument = "keys"): Song {
  const song = makeOpenStage();
  return { ...song, parts: [{ id: type, name: type, type, channel: 1, notes }] };
}

function note(time: number, pitch: number, duration = 1, velocity = 80): Note {
  return { time, pitch, duration, velocity };
}

describe("piano and harmony windows", () => {
  const keys = player("keys");
  const chord = (time: number, roman: string) => ({ time, name: "C", roman, duration: 1 });

  it("matches the complete score across seeks, exact attack and release boundaries, and practice slices", () => {
    const notes = Array.from({ length: 276 }, (_, i) =>
      note(Math.floor(i / 3) * 0.125, 40 + i % 16, i % 51 === 0 ? 4.5 : i % 2 ? 0.02 : 0.38));
    const full = { ...fixture(notes), harmony: [chord(1, "I"), chord(1, "V"), chord(3, "IV")] };
    const slice = practiceSong(full, { id: "a", name: "A", start: 1.25, end: 3.5 });
    for (const song of [full, slice, fixture([])]) {
      const source = song.parts[0]!.notes;
      const times = source.flatMap(n => [n.time - 0.04, n.time, n.time + Math.max(0.12, n.duration)]);
      for (const t of [13, 0, -1, 1, 0.96, 2.25, ...times.reverse()]) {
        const sounding = source.filter(n => t >= n.time - 0.04 && t <= n.time + Math.max(n.duration, 0.12));
        assert.deepEqual(expectedPitches(song, t, keys), sounding.map(n => n.pitch));
        for (const look of [0.04, 0.55, 1.25]) {
          const incoming = source.filter(n => n.time > t + 0.04 && n.time <= t + look);
          assert.deepEqual(approachingPitches(song, t, keys, look), incoming.map(n => n.pitch));
        }
        assert.equal(currentHarmony(song, t), song.harmony?.filter(h => h.time <= t).at(-1) ?? null);
      }
    }
  });

  it("keeps the first nearby harmony for each chord, excluding markers exactly 80 ms away", () => {
    const starts = [0, 0.08, 0.12, 1, 1.25, 1.5, 3];
    const harmony = [chord(0, "I"), chord(0.08, "IV"), chord(0.08, "V"), chord(1.06, "vi"), chord(2.97, "ii")];
    const song = { ...fixture(starts.flatMap(t => [note(t, 60), note(t, 64), note(t, 67)])), harmony };
    const chart = makeChart(song, keys);
    assert.equal(chart.notes.length, 3 * starts.length);
    for (const n of chart.notes) {
      assert.equal(n.roman, harmony.find(h => Math.abs(h.time - n.time) < 0.08)?.roman);
    }
    assert.equal(currentHarmony(song, 0.08)?.roman, "V", "the live chord uses the last marker at the playhead");
  });

  it("bounds the work after indexing 60,000 notes even with a hold spanning the entire chart", () => {
    let reads = 0;
    const notes = Array.from({ length: 60000 }, (_, i) => ({
      ...note(i / 20, i === 0 ? 36 : 60, i === 0 ? 3000 : 0.03),
      get time() { reads++; return i / 20; },
    }));
    const harmony = Array.from({ length: 20000 }, (_, i) => ({
      ...chord(i / 8, "I"),
      get time() { reads++; return i / 8; },
    }));
    const song = { ...fixture(notes), harmony, duration: 3000 };
    expectedPitches(song, 0, keys);
    for (const t of [2400, 45, 1500]) {
      reads = 0;
      assert.deepEqual(expectedPitches(song, t, keys), [36, 60, 60, 60]);
      assert.equal(approachingPitches(song, t, keys).length, 11);
      assert.equal(currentHarmony(song, t), harmony[t * 8]);
      assert.ok(reads < 250, `read ${reads} timestamps at ${t} seconds`);
    }
  });

  it("walks harmony once while building a dense chord chart", () => {
    let reads = 0;
    const harmony = Array.from({ length: 500 }, (_, i) => ({
      ...chord(i / 10, "V"),
      get time() { reads++; return i / 10; },
    }));
    const notes = harmony.flatMap((_, i) => [note(i / 10, 60), note(i / 10, 64), note(i / 10, 67)]);
    const chart = makeChart({ ...fixture(notes), harmony, duration: 51 }, keys);
    assert.equal(chart.notes.length, 1500);
    assert.ok(chart.notes.every(n => n.roman === "V"));
    assert.ok(reads <= harmony.length * 3, `read ${reads} harmony timestamps`);
  });
});

it("remembers successful Overdrive activation after it expires", () => {
  const chart = makeChart(fixture([note(1, 60)]), player("keys"));
  const judge = new Judge(chart, { difficulty: "standard", speed: 1, drums: false, onJudge: () => {} });

  assert.equal(judge.triggerOverdrive(), false);
  assert.equal(judge.overdriveActivated, false);
  judge.overdriveMeter = 30;
  assert.equal(judge.triggerOverdrive(), true);
  assert.equal(judge.overdriveActive, true);
  judge.updateOverdrive(3);
  assert.equal(judge.overdriveActive, false);
  assert.equal(judge.overdriveActivated, true);
});

describe("hold feedback", () => {
  it("records actual auto-completion and early release without altering judgments", () => {
    const grades: string[] = [];
    const judge = new Judge(makeChart(fixture([note(1, 60), note(3, 60)]), player("keys")), {
      difficulty: "standard", speed: 1, drums: false, onJudge: ({ grade }) => grades.push(grade),
    });
    const lane = judge.notes[0]!.lane;
    judge.hit(1, lane, "first");
    judge.tick(1.8);
    assert.equal(judge.holdOutcomes.size, 0);
    judge.tick(1.94);
    assert.deepEqual(judge.holdOutcomes.get(lane), { time: 1.94, completed: true });
    judge.hit(3, lane, "second");
    assert.equal(judge.holdOutcomes.size, 0);
    judge.release("second", 3.4);
    assert.deepEqual(judge.holdOutcomes.get(lane), { time: 3.4, completed: false });
    assert.equal(judge.stats.score, 250);
    assert.deepEqual(grades, ["perfect", "perfect", "release"]);
  });

  it("records manual completion inside the existing release tolerance", () => {
    const speed = 0.75;
    const judge = new Judge(makeChart(fixture([note(1, 60)]), player("keys")), {
      difficulty: "standard", speed, drums: false, onJudge() {},
    });
    const lane = judge.notes[0]!.lane;
    const releaseTime = 2 - speed * 0.08;
    judge.hit(1, lane, "held");
    judge.release("held", releaseTime);
    assert.deepEqual(judge.holdOutcomes.get(lane), { time: releaseTime, completed: true });
    assert.equal(judge.stats.holds, 1);
    assert.equal(judge.stats.holdBreaks, 0);
  });

});

describe("rhythm-only charts", () => {
  for (const type of ["drums", "keys", "guitar", "bass"] as const) {
    it(`accepts any MIDI note on the ${type} rhythm lane without requiring a hold`, () => {
      const song: Song = { ...fixture([note(1, 60, 2)], type), matching: "rhythm" };
      const chart = makeChart(song, player(type));
      assert.equal(chart.lanes.length, 1);
      assert.equal(chart.lanes[0]!.short, "HIT");
      assert.equal(chart.lanes[0]!.any, true);
      for (let pitch = 0; pitch <= 127; pitch++) {
        const lane = laneForPitch(pitch, player(type), chart.lanes);
        assert.equal(lane, 0);
        const judge = new Judge(chart, { difficulty: "expert", speed: 0.5, drums: type === "drums", onJudge: () => {} });
        judge.hit(1, lane, `midi:${pitch}`, pitch);
        judge.release(`midi:${pitch}`, 1.001);
        const result = judge.finish(4);
        assert.equal(result.perfect, 1);
        assert.equal(result.miss, 0);
        assert.equal(result.holds, 0);
        assert.equal(result.holdBreaks, 0);
      }
    });
  }

  it("grades simultaneous source pitches once while retaining separate later onsets", () => {
    const song: Song = { ...fixture([note(1, 60), note(1, 64, 2, 100), note(2, 67)]), matching: "rhythm" };
    const original = structuredClone(song);
    const chart = makeChart(song, player("keys"));
    assert.deepEqual(chart.notes.map((n) => [n.time, n.duration, n.lane]), [[1, 0.06, 0], [2, 0.06, 0]]);
    assert.equal(chart.notes[0]!.velocity, 100);
    assert.equal(chart.notes[0]!.chord, undefined);
    const judge = new Judge(chart, { difficulty: "standard", speed: 1, drums: false, onJudge: () => {} });
    judge.hit(1, 0, "first", 42);
    judge.hit(2, 0, "second", 83);
    const result = judge.finish(4);
    assert.equal(result.perfect, 2);
    assert.equal(result.score, 200);
    assert.equal(result.miss, 0);
    assert.deepEqual(song, original);
  });

  it("does not invent a pitch target or playable lane for an empty rhythm part", () => {
    const song: Song = { ...fixture([]), matching: "rhythm" };
    assert.deepEqual(makeChart(song, player("keys")), { lanes: [], notes: [] });
    const populated = { ...fixture([note(1, 60)]), matching: "rhythm" as const };
    assert.deepEqual(expectedPitches(populated, 1, player("keys")), []);
    assert.deepEqual(approachingPitches(populated, 0.8, player("keys")), []);
  });

  it("keeps tap timing within a cropped section", () => {
    const song: Song = { ...fixture([note(0, 60), note(1, 64), note(2, 67)]), matching: "rhythm" };
    const chart = makeChart(song, player("keys"), 1, 1.03);
    assert.equal(chart.notes.length, 1);
    assert.equal(chart.notes[0]!.time, 1);
    assert.ok(Math.abs(chart.notes[0]!.duration - 0.03) < 1e-8);
  });
});

describe("playable melodic charts", () => {
  it("labels transposed chords in every key, including inversions and octave doubles", () => {
    const roots = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
    const shapes = [
      ["maj7", [0, 4, 7, 11]], ["7", [0, 4, 7, 10]], ["m7", [0, 3, 7, 10]],
      ["", [0, 4, 7]], ["m", [0, 3, 7]], ["dim", [0, 3, 6]], ["5", [0, 7]],
    ] as const;
    const groups = roots.flatMap((root, index) => shapes.map(([suffix, intervals]) => ({
      name: root + suffix,
      pitches: [...intervals, 12].map(i => 60 + index + (i === 7 ? -5 : i)),
      lanes: intervals.length,
    })));
    const notes = groups.flatMap(({ pitches }, time) => pitches.map(pitch => note(time, pitch)));
    const chart = makeChart({ ...fixture(notes), duration: groups.length }, player("keys"));
    assert.deepEqual(chart.notes.map(n => n.name), groups.flatMap(g => Array(g.lanes).fill(g.name)));
  });

  it("keeps the first matching root for ambiguous shapes and ignores unknown pitch sets", () => {
    const cases = [
      [[64, 68, 72], "Caug"], // Also Eaug and G♯aug.
      [[62, 67, 72], "Csus2"], // Also Gsus4.
      [[65, 67, 72], "Csus4"], // Also Fsus2.
      [[71, 73, 78], "F♯sus4"], // Also Bsus2.
      [[60, 72], undefined],
      [[60, 61], undefined],
      [[60, 62, 64, 67, 71], undefined],
      [[60, 63.5, 67], undefined],
    ] as const;
    const notes = cases.flatMap(([pitches], time) => pitches.map(pitch => note(time, pitch)));
    const chart = makeChart(fixture(notes), player("keys"));
    for (const [time, [, expected]] of cases.entries()) {
      const group = chart.notes.filter(n => n.time === time);
      assert.ok(group.length);
      for (const n of group) {
        assert.equal(n.name, expected);
        assert.equal(n.chord, expected ? true : undefined);
      }
    }
  });

  it("scores every visible lane of the expert opening chord without hidden octave misses", () => {
    const chart = makeChart(makeOpenStage("expert"), player("keys"), 0, 1);
    assert.equal(chart.notes.length, 4, "five source pitches occupy four playable lanes");
    const judge = new Judge(chart, { difficulty: "expert", speed: 1, drums: false, onJudge: () => {} });
    for (const lane of new Set(chart.notes.map((n) => n.lane))) {
      judge.hit(0, lane, `key:${lane}`);
    }
    const result = judge.finish(1);
    assert.equal(result.perfect, 4);
    assert.equal(result.miss, 0);
    assert.equal(result.accuracy, 100);
    assert.equal(result.holds, 4);
  });

  it("preserves full chord voicings and leaves the source arrangement unchanged", () => {
    const song = makeOpenStage("expert");
    const before = structuredClone(song);
    const opening = makeChart(song, player("keys"), 0, 1).notes;
    for (const n of opening) {
      assert.equal(n.name, "Cmaj7");
      assert.deepEqual(n.pitches, [48, 60, 64, 67, 71]);
      assert.equal(n.lanes?.length, 4);
    }
    assert.deepEqual(song, before);
  });

  it("accepts the full expert MIDI voicing while scoring each lane once", () => {
    const chart = makeChart(makeOpenStage("expert"), player("keys"), 0, 1);
    const judgements: string[] = [];
    const judge = new Judge(chart, {
      difficulty: "expert", speed: 1, drums: false, onJudge: (r) => judgements.push(r.grade),
    });
    for (const [index, pitch] of [48, 60, 64, 67, 71].entries()) {
      const lane = chart.lanes.findIndex((l) => l.pc === pitch % 12);
      judge.hit(index * 0.003, lane, `midi:${pitch}`, pitch);
    }
    assert.deepEqual(judgements, ["perfect", "perfect", "perfect", "perfect"]);
    assert.equal(judge.stats.extra, 0);
    assert.equal(judge.stats.combo, 4);
    assert.equal(judge.stats.score, 400);
    assert.equal(judge.accuracy, 100);
  });

  it("keeps a doubled lane's sustain with its first physical key", () => {
    const chart = makeChart(fixture([note(0, 60), note(0, 72)]), player("keys"));
    const judge = new Judge(chart, { difficulty: "standard", speed: 1, drums: false, onJudge: () => {} });
    judge.hit(0, 0, "first", 72);
    judge.hit(0.02, 0, "octave", 60);
    judge.release("octave", 0.1);
    assert.equal(judge.notes[0]!.hold, "held");
    judge.release("first", 1);
    assert.equal(judge.stats.holds, 1);
    assert.equal(judge.stats.holdBreaks, 0);
    assert.equal(judge.stats.score, 150);
  });

  it("does not forgive repeated pitches, unrelated octaves, or late doubled strikes", () => {
    for (const [firstPitch, secondPitch, secondTime] of [[60, 60, 0.01], [60, 84, 0.01], [60, 72, 0.05]]) {
      const chart = makeChart(fixture([note(0, 60), note(0, 72)]), player("keys"));
      const judge = new Judge(chart, { difficulty: "standard", speed: 1, drums: false, onJudge: () => {} });
      judge.hit(0, 0, "first", firstPitch);
      judge.hit(secondTime!, 0, "second", secondPitch);
      assert.equal(judge.stats.extra, 1);
      assert.equal(judge.stats.score, 100);
    }
  });

  it("prefers an octave double over a more distant next note but keeps closer next targets playable", () => {
    const chart = makeChart(fixture([note(0, 60), note(0, 72), note(0.04, 60)]), player("keys"));
    const judge = new Judge(chart, { difficulty: "standard", speed: 1, drums: false, onJudge: () => {} });
    judge.hit(0, 0, "first", 60);
    judge.hit(0.01, 0, "octave", 72);
    assert.equal(judge.stats.perfect, 1);
    judge.hit(0.04, 0, "next", 72);
    assert.equal(judge.stats.perfect, 2);
    assert.equal(judge.stats.extra, 0);
  });

  for (const type of ["keys", "guitar", "bass"] as const) {
    it(`keeps the longest clipped tail for simultaneous ${type} octave doubles`, () => {
      const chart = makeChart(fixture([note(0, 60, 0.5), note(0, 72, 2, 100)], type), player(type), 0, 1.5);
      assert.equal(chart.notes.length, 1);
      assert.equal(chart.notes[0]!.duration, 1.5);
      assert.equal(chart.notes[0]!.velocity, 100);
      assert.deepEqual(chart.notes[0]!.pitches, [60, 72]);
      const judge = new Judge(chart, { difficulty: "standard", speed: 1, drums: false, onJudge: () => {} });
      judge.hit(0, 0, "key");
      judge.tick(0.5);
      assert.equal(judge.notes[0]!.hold, "held", "the shorter octave must not end the hold");
      judge.release("key", 1.5);
      assert.equal(judge.stats.holds, 1);
    });
  }

  it("keeps staggered same-lane notes separate and orders the chart without sorting the source", () => {
    const input = [note(2, 60), note(0.0001, 72), note(0, 60)];
    const chart = makeChart(fixture(input), player("keys"));
    assert.deepEqual(chart.notes.map((n) => n.time), [0, 0.0001, 2]);
    assert.deepEqual(input.map((n) => n.time), [2, 0.0001, 0]);
    assert.equal(new Set(chart.notes.map((n) => n.id)).size, 3);
  });

  it("retains simultaneous percussion targets sharing a drum lane", () => {
    const chart = makeChart(fixture([note(0, 42), note(0, 46)], "drums"), player("drums"));
    assert.equal(chart.notes.length, 2);
    assert.equal(chart.notes[0]!.lane, chart.notes[1]!.lane);
    assert.deepEqual(chart.notes.map((n) => n.pitch), [42, 46]);
  });
});
