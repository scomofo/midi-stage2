import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CHART_SCHEMA,
  ChartFormatError,
  parseSharedChart,
  parseSharedChartText,
  serializeSharedChart,
  sharedChartToSong,
  validateSharedChart,
} from "./chart-format.ts";
import { Judge, makeChart } from "./engine.ts";
import type { Player } from "./types.ts";

function keysPlayer(): Player {
  return { id: "keys", type: "keys", label: "Keys", enabled: true, source: "keys" };
}

function drumsPlayer(): Player {
  return { id: "drums", type: "drums", label: "Drums", enabled: true, source: "drums" };
}

function minimalChart(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema: CHART_SCHEMA,
    version: 1,
    id: "chart-test",
    title: "Test Chart",
    bpm: 100,
    duration: 20,
    parts: [
      { type: "drums", notes: [{ time: 0, duration: 0.12, pitch: 36, velocity: 98 }] },
      { type: "keys", notes: [{ time: 0, duration: 1.5, pitch: 64 }] },
      { type: "guitar", notes: [{ time: 0, duration: 1.65, pitch: 40 }] },
      { type: "bass", notes: [{ time: 0, duration: 1.65, pitch: 28 }] },
    ],
    ...overrides,
  };
}

function expectCode(fn: () => unknown, code: string) {
  assert.throws(
    fn,
    (err: unknown) => err instanceof ChartFormatError && (err as ChartFormatError).code === code,
    `expected ChartFormatError with code ${code}`,
  );
}

describe("shared chart format", () => {
  it("parses a minimal valid chart into a playable Song", () => {
    const song = parseSharedChart(minimalChart());
    assert.equal(song.id, "chart-test");
    assert.equal(song.name, "Test Chart");
    assert.equal(song.tag, "IMPORT");
    assert.equal(song.original, false);
    assert.equal(song.bpm, 100);
    assert.equal(song.duration, 20);
    assert.deepEqual(
      song.parts.map((p) => p.type),
      ["drums", "keys", "guitar", "bass"],
    );
    assert.deepEqual(
      song.parts.map((p) => p.channel),
      [10, 1, 2, 3],
    );
    // velocity defaults to 100 when omitted
    assert.equal(song.parts[1]!.notes[0]!.velocity, 100);
    assert.equal(song.parts[0]!.notes[0]!.velocity, 98);
    // beats generated from bpm when omitted: 60/100 = 0.6s spacing
    assert.ok(song.beats.length > 10);
    assert.equal(song.beats[0]!.time, 0);
    assert.equal(song.beats[0]!.bar, true);
    assert.ok(Math.abs(song.beats[1]!.time - 0.6) < 1e-9);
    assert.equal(song.beats[4]!.bar, true);
    // defaults
    assert.deepEqual(song.sections, [{ time: 0, name: "Test Chart" }]);
    assert.deepEqual(song.tempoMap, [{ time: 0, bpm: 100 }]);
    assert.equal(song.audioOffset, 0);
    assert.equal(song.audioName, "");
    assert.equal(song.art, "open");
  });

  it("sorts notes and drops exact duplicates", () => {
    const song = parseSharedChart(
      minimalChart({
        parts: [
          { type: "drums", notes: [] },
          {
            type: "keys",
            notes: [
              { time: 2, duration: 0.5, pitch: 67 },
              { time: 1, duration: 0.5, pitch: 64 },
              { time: 1, duration: 0.5, pitch: 64 },
            ],
          },
          { type: "guitar", notes: [] },
          { type: "bass", notes: [] },
        ],
      }),
    );
    assert.deepEqual(
      song.parts[1]!.notes.map((n) => [n.time, n.pitch]),
      [
        [1, 64],
        [2, 67],
      ],
    );
  });

  it("honours firstBeat when generating beats", () => {
    const song = parseSharedChart(minimalChart({ firstBeat: 0.5, bpm: 60 }));
    assert.equal(song.beats[0]!.time, 0.5);
    assert.ok(Math.abs(song.beats[1]!.time - 1.5) < 1e-9);
  });

  it("collapses a constant multi-entry tempo map", () => {
    const chart = validateSharedChart(
      minimalChart({ tempoMap: [{ time: 0, bpm: 100 }, { time: 10, bpm: 100 }] }),
    );
    assert.deepEqual(chart.tempoMap, [{ time: 0, bpm: 100 }]);
  });

  it("generates beats without resetting their phase at tempo changes or the first downbeat", () => {
    const chart = validateSharedChart(minimalChart({
      bpm: 90, firstBeat: 0.5, duration: 3,
      tempoMap: [
        { time: 0, bpm: 60 }, { time: 0.25, bpm: 120 }, { time: 0.75, bpm: 60 },
        { time: 1.25, bpm: 60 }, { time: 1.75, bpm: 240 },
      ],
    }));
    assert.equal(chart.bpm, 60);
    assert.equal(chart.tempoMap.length, 4);
    const song = sharedChartToSong(chart);
    assert.deepEqual(song.beats.map((b) => b.time), [0.5, 1.25, 1.875, 2.125, 2.375, 2.625, 2.875]);
    assert.deepEqual(song.beats.filter((b) => b.bar).map((b) => b.time), [0.5, 2.375]);
    assert.deepEqual(parseSharedChartText(serializeSharedChart(chart)), chart);
    assert.deepEqual(parseSharedChart(serializeSharedChart(chart)), song);
  });

  it("uses the nominal tempo before a delayed first change and honours explicit beat markers", () => {
    const beats = [{ time: 0.25, bar: true }, { time: 0.94, bar: false }, { time: 1.7, bar: true }];
    const song = parseSharedChart(minimalChart({ beats, tempoMap: [{ time: 1, bpm: 80 }] }));
    assert.deepEqual(song.tempoMap, [{ time: 0, bpm: 100 }, { time: 1, bpm: 80 }]);
    assert.deepEqual(song.beats, beats);
    assert.equal(song.parts[1]!.notes[0]!.duration, 1.5, "note seconds must not be retimed");
  });

  it("keeps the wire identity of stale constant maps and plays them at their original nominal tempo", () => {
    const chart = validateSharedChart(minimalChart({ tempoMap: [{ time: 0, bpm: 88 }] }));
    assert.equal(chart.bpm, 100);
    assert.deepEqual(chart.tempoMap, [{ time: 0, bpm: 88 }]);
    const wire = serializeSharedChart(chart);
    const song = parseSharedChart(wire);
    assert.equal(serializeSharedChart(parseSharedChartText(wire)), wire);
    assert.equal(song.bpm, 100);
    assert.deepEqual(song.tempoMap, [{ time: 0, bpm: 100 }]);
    assert.equal(song.beats[1]!.time, 0.6);
  });

  it("retains the full hour of generated beats at maximum tempo without lifting input limits", () => {
    const song = parseSharedChart(minimalChart({ bpm: 400, duration: 3600 }));
    assert.equal(song.beats.length, 24001);
    assert.deepEqual(song.beats.at(-1), { time: 3600, bar: true });
    expectCode(() => parseSharedChart(minimalChart({ beats: song.beats, duration: 3600 })), "OUT_OF_RANGE");
    const changes = Array.from({ length: 20000 }, (_, i) => ({ time: (i + 1) / 1000, bpm: i % 2 ? 100 : 120 }));
    expectCode(() => parseSharedChart(minimalChart({ tempoMap: changes })), "OUT_OF_RANGE");
  });

  it("maps drum pitches to lanes through makeChart", () => {
    const song = parseSharedChart(
      minimalChart({
        parts: [
          {
            type: "drums",
            notes: [
              { time: 0, duration: 0.1, pitch: 36 },
              { time: 0.5, duration: 0.1, pitch: 38 },
              { time: 1, duration: 0.1, pitch: 42 },
            ],
          },
          { type: "keys", notes: [] },
          { type: "guitar", notes: [] },
          { type: "bass", notes: [] },
        ],
      }),
    );
    const chart = makeChart(song, drumsPlayer());
    assert.deepEqual(
      chart.notes.map((n) => n.lane),
      [0, 1, 2],
    );
  });

  it("plays long notes as holds through Judge", () => {
    const song = parseSharedChart(minimalChart());
    const chart = makeChart(song, keysPlayer());
    const judge = new Judge(chart, { difficulty: "standard", speed: 1, drums: false, onJudge: () => {} });
    const note = judge.hit(0, 0);
    assert.ok(note);
    assert.equal(note.grade, "perfect");
    assert.equal(note.hold, "held");
    judge.release("keyboard", 1.5);
    assert.equal(note.hold, "complete");
    assert.equal(judge.stats.holds, 1);
  });

  it("groups simultaneous keys notes into named chords, with harmony roman numerals", () => {
    const song = parseSharedChart(
      minimalChart({
        parts: [
          { type: "drums", notes: [] },
          {
            type: "keys",
            notes: [
              { time: 1, duration: 1.5, pitch: 60 },
              { time: 1, duration: 1.5, pitch: 64 },
              { time: 1, duration: 1.5, pitch: 67 },
            ],
          },
          { type: "guitar", notes: [] },
          { type: "bass", notes: [] },
        ],
        chordHighways: {
          keys: [{ time: 1, duration: 1.5, pitches: [60, 64, 67], name: "C", roman: "I" }],
          guitar: [],
        },
      }),
    );
    assert.deepEqual(song.harmony, [{ time: 1, duration: 1.5, name: "C", roman: "I" }]);
    const chart = makeChart(song, keysPlayer());
    assert.equal(chart.notes.length, 3);
    for (const n of chart.notes) {
      assert.equal(n.chord, true);
      assert.equal(n.name, "C");
      assert.equal(n.roman, "I");
    }
  });

  it("rejects invalid input with coded errors", () => {
    expectCode(() => parseSharedChartText("{oops"), "BAD_JSON");
    expectCode(() => parseSharedChart({ ...minimalChart(), schema: "nope" }), "BAD_SCHEMA");
    expectCode(() => parseSharedChart({ ...minimalChart(), version: 9 }), "UNSUPPORTED_VERSION");
    expectCode(
      () => parseSharedChart({ ...minimalChart(), version: 2 }),
      "UNSUPPORTED_MATCHING",
    );
    expectCode(() => parseSharedChart(minimalChart({ version: 2, matching: "pitch" })), "UNSUPPORTED_MATCHING");
    expectCode(() => parseSharedChart(minimalChart({ matching: "unknown" })), "UNSUPPORTED_MATCHING");
    expectCode(() => parseSharedChart({ ...minimalChart(), title: "  " }), "INVALID_STRING");
    expectCode(() => parseSharedChart({ ...minimalChart(), bpm: 500 }), "OUT_OF_RANGE");
    expectCode(() => parseSharedChart({ ...minimalChart(), duration: 0.1 }), "OUT_OF_RANGE");
    expectCode(
      () =>
        parseSharedChart(
          minimalChart({
            parts: [
              { type: "drums", notes: [{ time: 0, duration: 0.1, pitch: 21 }] },
              { type: "keys", notes: [] },
              { type: "guitar", notes: [] },
              { type: "bass", notes: [] },
            ],
          }),
        ),
      "DRUM_PITCH_UNMAPPED",
    );
    expectCode(
      () =>
        parseSharedChart(
          minimalChart({
            parts: [
              { type: "drums", notes: [] },
              { type: "keys", notes: [{ time: 25, duration: 0.5, pitch: 64 }] },
              { type: "guitar", notes: [] },
              { type: "bass", notes: [] },
            ],
          }),
        ),
      "OUT_OF_RANGE",
    );
    expectCode(
      () => parseSharedChart(minimalChart({ tempoMap: [{ time: 5, bpm: 100 }, { time: 2, bpm: 100 }] })),
      "OUT_OF_RANGE",
    );
    for (const point of [
      { time: 0, bpm: 120 }, { time: 21, bpm: 120 }, { time: 5, bpm: 401 },
      { time: 5, bpm: 19 }, { time: 5, bpm: NaN },
    ]) {
      expectCode(() => parseSharedChart(minimalChart({ tempoMap: [{ time: 0, bpm: 100 }, point] })), "OUT_OF_RANGE");
    }
    expectCode(
      () =>
        parseSharedChart(
          minimalChart({ chordHighways: { keys: [{ time: 1, duration: 1, pitches: [60] }], guitar: [] } }),
        ),
      "OUT_OF_RANGE",
    );
    expectCode(
      () => parseSharedChart(minimalChart({ parts: [{ type: "drums", notes: [] }] })),
      "INVALID_PARTS",
    );
    expectCode(() => parseSharedChart(null), "NOT_AN_OBJECT");
  });

  it("round-trips explicit version 2 rhythm charts into any-note tap highways", () => {
    const chart = validateSharedChart(minimalChart({
      version: 2,
      matching: "rhythm",
      origin: "audio-rhythm",
      audioName: "my-song.flac",
      parts: [
        { type: "drums", notes: [{ time: 1, duration: 0.06, pitch: 60 }] },
        { type: "keys", notes: [{ time: 1, duration: 0.06, pitch: 60 }, { time: 1, duration: 0.06, pitch: 64 }] },
        { type: "guitar", notes: [] },
        { type: "bass", notes: [] },
      ],
    }));
    const wire = serializeSharedChart(chart);
    assert.equal(JSON.parse(wire).matching, "rhythm");
    assert.equal(JSON.parse(wire).version, 2);
    assert.deepEqual(parseSharedChartText(wire), chart);
    const song = sharedChartToSong(chart);
    assert.equal(song.matching, "rhythm");
    assert.equal(song.audioName, "my-song.flac");
    for (const p of [keysPlayer(), drumsPlayer()]) {
      const playable = makeChart(song, p);
      assert.equal(playable.lanes.length, 1);
      assert.equal(playable.lanes[0]!.any, true);
      assert.equal(playable.notes.length, 1);
    }
  });

  it("keeps pitch serialization unchanged when matching is omitted or explicitly pitch", () => {
    const omitted = validateSharedChart(minimalChart());
    const explicit = validateSharedChart(minimalChart({ matching: "pitch" }));
    assert.equal(serializeSharedChart(explicit), serializeSharedChart(omitted));
    assert.equal(Object.hasOwn(JSON.parse(serializeSharedChart(omitted)), "matching"), false);
    assert.equal(sharedChartToSong(explicit).matching, undefined);
  });

  it("round-trips through serialize", () => {
    const chart = validateSharedChart(
      minimalChart({
        audioOffset: 0.25,
        audioName: "take.wav",
        origin: "midi",
        tempoMap: [{ time: 0, bpm: 100 }],
        beats: [{ time: 0, bar: true }, { time: 0.6, bar: false }],
        sections: [{ time: 0, name: "Intro" }],
        chordHighways: {
          keys: [{ time: 1, duration: 1.5, pitches: [60, 64, 67], name: "C", roman: "I" }],
          guitar: [],
        },
      }),
    );
    assert.equal(chart.version, 3);
    const text = serializeSharedChart(chart);
    const reparsed = parseSharedChartText(text);
    assert.deepStrictEqual(reparsed, chart);
    // validation is idempotent on canonical form
    assert.deepStrictEqual(validateSharedChart(JSON.parse(text)), chart);
    // song conversion is stable across the round-trip
    assert.deepStrictEqual(sharedChartToSong(reparsed), sharedChartToSong(chart));
  });

  it("accepts a workshop-shaped chart end to end", () => {
    const workshop = {
      schema: "midi-stage-chart",
      version: 1,
      id: "chart-workshop-example",
      title: "Workshop Example",
      bpm: 100,
      duration: 20,
      firstBeat: 0,
      audioOffset: 0,
      audioName: "",
      origin: "practice",
      parts: [
        {
          type: "drums",
          notes: [
            { time: 0, duration: 0.072, pitch: 36, velocity: 100 },
            { time: 0.6, duration: 0.072, pitch: 38, velocity: 96 },
          ],
        },
        { type: "keys", notes: [{ time: 0, duration: 1.2, pitch: 60, velocity: 90 }] },
        { type: "guitar", notes: [] },
        { type: "bass", notes: [] },
      ],
      tempoMap: [],
      beats: [],
    };
    const song = parseSharedChart(JSON.stringify(workshop));
    const chart = makeChart(song, drumsPlayer());
    assert.equal(chart.notes.length, 2);
    assert.deepEqual(
      chart.notes.map((n) => n.lane),
      [0, 1],
    );
  });
});
