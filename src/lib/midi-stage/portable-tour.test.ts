import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { newCareer } from "./career.ts";
import { CHART_SCHEMA } from "./chart-format.ts";
import { LIVE_ID } from "./house-encore.ts";
import { packBackup } from "./portable-file.ts";
import { commitBackup, openBackup, validateBackup } from "./portable-tour.ts";
import { prepareChartImport, saveSongLibrary } from "./song-library.ts";
import { defaultStemMix } from "./stem-mix.ts";
import { exportTour } from "./tour-save.ts";

const chart = prepareChartImport(JSON.stringify({
  schema: CHART_SCHEMA, version: 1, id: "a", title: "Recording", bpm: 120, duration: 4,
  parts: ["drums", "keys", "guitar", "bass"].map(type => ({
    type, notes: type === "drums" ? [{ pitch: 36, time: 1, duration: .2 }] : [],
  })),
}), "pulse.wav").entry;
const audio = new Map([[chart.id, { version: 1 as const, original: new Blob(["abc"]), stems: { drums: new Blob(["def"]) } }]]);

function manifest() {
  let library;
  saveSongLibrary([{ ...chart, audio: true }], { setItem: (_, raw) => { library = JSON.parse(raw); } });
  const mix = defaultStemMix();
  mix.channels.drums.level = 32;
  return { createdAt: 123456, tour: JSON.parse(exportTour(newCareer())), library,
    bests: [], mixes: { [chart.id]: mix }, riff: "12121212", firstRiff: "12102001", film: null,
    setlists: { garage: { tracks: [chart.id, "paper-planes", "copper-wire"], chase: "off" } } };
}

describe("portable tour", () => {
  it("opens an offline chart, its original, drum stem, level, both riffs and custom order", async () => {
    const source = manifest();
    const result = await openBackup(await packBackup(source, audio));
    assert.deepEqual(result.setlists, source.setlists);
    assert.deepEqual(result.mixes, source.mixes);
    assert.equal(result.entries[0].id, chart.id);
    assert.equal(await result.audio.get(chart.id)?.stems.drums?.text(), "def");
    assert.equal(result.riff, source.riff);
    assert.equal(result.firstRiff, source.firstRiff);
  });

  it("rejects unpaired audio, altered chart IDs, repeated charts and invalid setlists before preview", () => {
    const raw = manifest();
    const entry = { ...chart, audio: true };
    assert.throws(() => validateBackup(raw, new Map()));
    for (const entries of [[], [{ ...entry, id: "wrong" }], [entry, entry]]) {
      assert.throws(() => validateBackup({ ...raw, library: { version: 1, entries } }, audio));
    }
    const { tracks } = raw.setlists.garage;
    for (const setlists of [{ unknown: tracks }, { garage: [LIVE_ID, ...tracks.slice(1)] },
      { garage: ["paper-planes", ...tracks.slice(1)] }, { garage: { tracks, chase: "anything" } }]) {
      assert.throws(() => validateBackup({ ...raw, setlists }, audio));
    }
    for (const bad of [{ film: {} }, { riff: "00000000" }, { mixes: { fake: {} } }, { tour: null }]) {
      assert.throws(() => validateBackup({ ...raw, ...bad }, audio));
    }
  });

  it("restores replaced and newly inserted values after a quota failure, then detects stale local data", async () => {
    const data = new Map([["first", "original"]]);
    const originals = new Map<string, string | null>([["first", "original"], ["second", null], ["last", null]]);
    const writes = new Map([["first", "new"], ["second", "new"], ["last", "new"]]);
    const storage = {
      getItem(key: string) { return data.get(key) ?? null; },
      setItem(key: string, value: string) {
        if (key === "last") throw new DOMException("quota", "QuotaExceededError");
        data.set(key, value);
      },
      removeItem(key: string) { data.delete(key); },
    } as Storage;
    const attempt = () => commitBackup(storage, originals, writes, new Map(), [], null);
    await assert.rejects(attempt, /free space/);
    assert.deepEqual([...data], [["first", "original"]]);
    data.set("first", "better");
    await assert.rejects(attempt, /Another tab/);
    assert.deepEqual([...data], [["first", "better"]]);
  });
});
