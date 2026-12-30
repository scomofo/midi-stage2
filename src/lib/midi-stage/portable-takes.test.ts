import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeBSides } from "./b-sides.ts";
import { CHART_SCHEMA } from "./chart-format.ts";
import { makeEncoreSongs } from "./encore-songs.ts";
import { defaultPlayers } from "./engine.ts";
import { makeHouseLive } from "./house-encore.ts";
import { bestKey, TakeRecorder } from "./performance-take.ts";
import { planBests, readBests, validateBests, writePerformances } from "./portable-takes.ts";
import { bestPace } from "./score-chase.ts";
import { prepareChartImport, songFromSavedChart } from "./song-library.ts";
import { catalog, makeFirstRehearsal } from "./songs.ts";
import { defaultStemMix } from "./stem-mix.ts";
import type { Song } from "./types.ts";

const rehearsal = makeFirstRehearsal();
const local = songFromSavedChart(prepareChartImport(JSON.stringify({
  schema: CHART_SCHEMA, version: 1, id: rehearsal.id, title: "My chart", bpm: 120, duration: 4,
  parts: defaultPlayers().map(p => ({ type: p.type, notes: p.enabled ? [{ pitch: 60, time: 1, duration: .5 }] : [] })),
}), "local.json").entry);
const keyFor = (song: Song) => bestKey(song, "standard", .85, defaultPlayers());

function recorded(song = rehearsal) {
  const key = keyFor(song);
  const r = new TakeRecorder();
  r.attack("keys:1", "keys", 1, 60, 90, .5);
  r.judge("keys", 1, { grade: "perfect", delta: 0, score: 100 }, 1);
  r.scoreAt(1, 100);
  r.scoreAt(1.5, 150);
  return { key, score: 150, take: r.finish(key, song, "garage", .85, 150, defaultStemMix())! };
}

describe("portable best scores", () => {
  it("preserves the moving score, old score-only targets, B-sides, encores and distinct first and latest riffs", () => {
    const performances = [
      rehearsal, local, makeBSides("standard")[0], makeEncoreSongs("standard")[0],
      makeHouseLive("standard", [0, 0, 2, 0, 1, 0, 1, 0]), makeHouseLive("standard"),
    ].map(recorded);
    const chord = catalog("standard").find(s => s.id === "backline-drive")!;
    const players = defaultPlayers().map(p => ({ ...p, enabled: p.type === "guitar" }));
    const scores = [...performances, { key: bestKey(chord, "standard", 1, players), score: 300 }];
    const transferred = validateBests(JSON.parse(JSON.stringify(scores)), [local]);
    assert.deepEqual(transferred, JSON.parse(JSON.stringify(scores)));
    assert.deepEqual(bestPace(transferred[1].take!)?.events, [{ time: 1, score: 100 }, { time: 1.5, score: 150 }]);
    assert.equal(transferred.at(-1)?.take, undefined);
    assert.throws(() => validateBests(scores, []), /personal best/);
  });

  it("rejects noncanonical keys, unavailable parts, duplicates and invalid scores before restore", () => {
    const record = recorded();
    const key = record.key;
    const importedKey = keyFor(local);
    const riffKey = keyFor(makeHouseLive("standard"));
    for (const wrong of [
      "midi-stage/song-library", "__proto__", key + "/tail", key.replace("first-rehearsal", "unknown"),
      key.replace("standard", "casual"), key.replace(".85", ".850"), key.replace("0.85", "7"),
      key.replace("keys", ""), key.replace("keys", "piano"), key.replace("keys", "keys,keys"),
      key.replace("keys", "bass,drums"), key.replace("first-rehearsal", "backline-drive"),
      importedKey.replace("keys", "drums"), riffKey.replace(/[012]{8}/, "00000000"),
    ]) assert.throws(() => validateBests([{ key: wrong, score: 12 }], [local]), /personal best/);
    for (const score of [0, Number.MAX_SAFE_INTEGER + 1, 1.5, "150", NaN, -1]) {
      assert.throws(() => validateBests([{ key, score }], []), /personal best/);
    }
    assert.throws(() => validateBests([record, record], []), /repeated/);
    assert.throws(() => validateBests({}, []));
    assert.throws(() => validateBests([null], []));
  });

  it("rejects mismatched timelines, scores, venues and mixed-up players", () => {
    const record = recorded(local);
    for (const change of [
      { key: "other" }, { songId: rehearsal.id }, { score: 100 }, { speed: 1 }, { venue: "lost" },
      { scores: [{ time: 1.5, score: 149 }] }, { duration: 10 },
      { events: [{ ...record.take.events[0], id: "bass" }] }, { notes: [{ ...record.take.notes[0], id: "drums" }] },
    ]) {
      assert.throws(() => validateBests([{ ...record, take: { ...record.take, ...change } }], [local]), /performance/);
    }
  });

  it("only exports scores for known songs and keeps valid finish targets without IndexedDB", async () => {
    const key = keyFor(rehearsal);
    const rows = new Map([["session-id", "private"], [keyFor(local), "200"], [key, "150"], [key.replace("keys", "bass"), "Infinity"]]);
    const storage = {
      length: rows.size, key: (i: number) => [...rows.keys()][i] ?? null,
      getItem: (k: string) => { assert.notEqual(k, "session-id"); return rows.get(k) ?? null; },
    };
    assert.deepEqual(await readBests([], storage), [{ key, score: 150 }]);
    assert.equal((await readBests([local], storage)).length, 2);
  });

  it("retains a stronger local score, fills missing equal-score replays and never combines scores", () => {
    const current = recorded();
    const better = { key: current.key, score: current.score + 10 };
    const equal = { key: current.key, score: current.score };
    const another = recorded(local);
    assert.deepEqual(planBests([better], [current, another]), [another]);
    assert.deepEqual(planBests([current], [equal]), []);
    assert.deepEqual(planBests([equal], [current]), [current]);
    assert.deepEqual(planBests([current], [better]), [better]);
    assert.deepEqual(planBests([current], [current]), []);
  });

  it("commits a score-only save without replay storage and stops before commit when a replay cannot be stored", async () => {
    let commits = 0;
    const commit = () => { commits++; };
    await writePerformances([{ key: keyFor(local), score: 90 }], null, commit);
    assert.equal(commits, 1);
    await assert.rejects(writePerformances([recorded()], null, commit));
    assert.equal(commits, 1);
    await assert.rejects(writePerformances([], null, () => { throw new Error("Quota"); }), /Quota/);
  });
});
