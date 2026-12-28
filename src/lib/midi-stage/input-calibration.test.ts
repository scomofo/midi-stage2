import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzeTaps, BEAT_SECONDS, COUNT_IN, INPUT_OFFSETS_KEY, KEYBOARD_ID, loadInputOffsets,
  MAX_OFFSET_MS, midiProfileId, saveInputOffsets, TAP_COUNT,
} from "./input-calibration.ts";

const firstBeat = 108.357 + COUNT_IN * BEAT_SECONDS;
const tap = (beat: number, ms: number) => firstBeat + beat * BEAT_SECONDS + ms / 1000;
const measure = (...offsets: number[]) => analyzeTaps(firstBeat, offsets.map((ms, beat) => tap(beat, ms)));

describe("input timing calibration", () => {
  it("summarizes browser measurements for the exact taps used by the timing check", () => {
    const taps = [
      { time: tap(-1, 0), gapMs: 180 }, // count-in
      { time: tap(0, -200), gapMs: 100 }, // another tap lands nearer this beat
      { time: tap(0, -20), gapMs: 8 },
      { time: tap(0, -5), gapMs: 90 }, // chord
      { time: tap(1, -20), gapMs: 42 },
      { time: tap(2, -20), gapMs: 0 },
      { time: tap(3, -20), gapMs: 2.5 },
      { time: tap(4, -20), gapMs: null },
      { time: tap(5, -20), gapMs: -1 },
      { time: tap(6, -20), gapMs: NaN },
      { time: tap(7, -20), gapMs: Infinity },
      { time: tap(8, 0), gapMs: 120 },
    ].reverse();
    const { delivery, ...result } = analyzeTaps(firstBeat, taps);
    assert.deepEqual(delivery, { count: 4, medianMs: 5.25, peakMs: 42 });
    assert.deepEqual(result, measure(-20, -20, -20, -20, -20, -20, -20, -20));
  });

  it("reports observed intervals even on a short run, without recommending an offset", () => {
    const result = analyzeTaps(firstBeat, [{ time: tap(2, 40), gapMs: 16.2 }]);
    assert.deepEqual(result.delivery, { count: 1, medianMs: 16.2, peakMs: 16.2 });
    assert.equal(result.offsetMs, null);
    assert.equal(analyzeTaps(firstBeat, [{ time: tap(0, 40), gapMs: null }]).delivery, undefined);
  });

  it("keeps early, on-time and late offsets signed, including both limits", () => {
    for (const ms of [-MAX_OFFSET_MS, -31, 0, 47, MAX_OFFSET_MS]) {
      const samples = Array<number>(TAP_COUNT).fill(ms);
      assert.deepEqual(measure(...samples), { offsetMs: ms, count: 8, spreadMs: 0, reason: null, samples });
    }
  });

  it("keeps missed beats empty and ignores the count-in, stray timestamps and taps after the run", () => {
    const countIn = Array.from({ length: COUNT_IN }, (_, i) => tap(i - COUNT_IN, 60));
    const taps = Object.freeze([...countIn, tap(0, -32), tap(2, 7), tap(7, 24), tap(8, -90), NaN, Infinity].reverse());
    assert.deepEqual(analyzeTaps(firstBeat, taps), {
      offsetMs: null, count: 3, spreadMs: 17, reason: "few", samples: [-32, null, 7, null, null, null, null, 24],
    });
    assert.equal(analyzeTaps(NaN, taps).count, 0);
    assert.equal(analyzeTaps(firstBeat, []).spreadMs, 0);
  });

  it("takes one attack per beat and debounces even across the halfway point", () => {
    const result = analyzeTaps(firstBeat, [
      tap(0, -55), tap(0, -55), tap(0, -49), tap(0, -10), // one chord
      tap(1, -200), tap(1, 15), // later distinct attack nearer the click
      tap(2, 270), tap(3, -280), tap(4, -300),
    ]);
    assert.deepEqual(result.samples, [-55, 15, 270, null, null, null, null, null]);
    assert.equal(result.count, 3);
    assert.equal(result.reason, "few");
  });

  it("accepts six consistent beats even with two missing taps or two outliers", () => {
    const good = [36, 40, 38, 42, 41, 37];
    for (const [result, spread] of [[measure(...good), 2], [measure(-205, ...good, 230), 3]] as const) {
      assert.equal(result.offsetMs, 39);
      assert.equal(result.reason, null);
      assert.equal(result.spreadMs, spread);
    }
    assert.equal(measure(...good.slice(0, 5)).reason, "few");
  });

  it("rejects split timing, excessive variation and fewer than six consistent beats", () => {
    for (const result of [
      measure(-110, 110, -110, 110, -110, 110, -110, 110),
      measure(31, -31, 31, -31, 31, -31),
      measure(10, 10, 10, 10, 10, 56, -90, 180),
    ]) {
      assert.equal(result.reason, "unstable");
      assert.equal(result.offsetMs, null);
    }
    assert.equal(measure(-45, -30, -25, 25, 30, 45).offsetMs, 0);
  });

  it("reports timing outside the correction range without clipping the sample or the recommendation", () => {
    for (const ms of [-220, -151, 151, 220]) {
      const samples = Array<number>(TAP_COUNT).fill(ms);
      assert.deepEqual(measure(...samples), { offsetMs: null, count: 8, spreadMs: 0, reason: "range", samples });
    }
  });
});

describe("saved input offsets", () => {
  it("keeps opaque MIDI IDs distinct from keyboard controls and drops a reset offset", () => {
    const opaque = ' usb:"A":0/1 ';
    assert.equal(midiProfileId(opaque), "midi:" + opaque);
    const offsets = { [KEYBOARD_ID]: 150, [midiProfileId("keyboard")]: -150, [midiProfileId(opaque)]: 39 };
    const data = new Map<string, string>();
    const storage = { setItem: (key: string, raw: string) => data.set(key, raw), getItem: (key: string) => data.get(key) ?? null };
    assert.equal(saveInputOffsets(offsets, storage), true);
    assert.deepEqual(JSON.parse(data.get(INPUT_OFFSETS_KEY)!), { version: 1, offsets });
    assert.deepEqual(loadInputOffsets(storage), offsets);
    assert.equal(saveInputOffsets({ ...offsets, keyboard: 0 }, storage), true);
    assert.deepEqual(loadInputOffsets(storage), { "midi:keyboard": -150, [midiProfileId(opaque)]: 39 });
  });

  it("filters invalid profiles and offsets on both read and write", () => {
    const offsets = JSON.parse(`{
      "__proto__": 7, "constructor": -8, "prototype": 9, "other": 1, "midi:": 2, "midi:   ": 3,
      "midi:zero": 0, "midi:fraction": 1.5, "midi:high": 151, "midi:low": -151, "midi:text": "5",
      "midi:bool": true, "midi:null": null, "keyboard": -6, "midi:port": 50
    }`);
    const expected = { keyboard: -6, "midi:port": 50 };
    assert.deepEqual(loadInputOffsets({ getItem: () => JSON.stringify({ version: 1, offsets }) }), expected);
    let saved = "";
    assert.equal(saveInputOffsets(offsets, { setItem: (_, raw) => { saved = raw; } }), true);
    assert.deepEqual(JSON.parse(saved).offsets, expected);
  });

  it("tolerates corrupt, unavailable, incompatible and full storage", () => {
    for (const raw of [null, "{}", "{", "null", '{"version":1,"offsets":[]}', '{"version":2,"offsets":{"keyboard":5}}']) {
      assert.deepEqual(loadInputOffsets({ getItem: () => raw }), {});
    }
    assert.deepEqual(loadInputOffsets(null), {});
    assert.deepEqual(loadInputOffsets({ getItem: () => { throw Error("blocked"); } }), {});
    assert.equal(saveInputOffsets({ keyboard: 31 }, null), false);
    assert.equal(saveInputOffsets({ keyboard: 31 }, { setItem: () => { throw Error("quota"); } }), false);
  });
});
