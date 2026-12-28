import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultPlayers, Judge, makeChart } from "./engine.ts";
import { buildRivalTake, rivalScoreAt, type RivalTake } from "./rival-take.ts";
import { catalog } from "./songs.ts";
import type { Chart, Instrument } from "./types.ts";

const matches = [
  ["keys", "first-rehearsal", 2260, 3100],
  ["drums", "neon-circuit", 75565, 98800],
  ["bass", "after-hours", 13080, 18400],
  ["guitar", "overdrive-horizon", 32730, 39410],
] as const;

function playerJudge(chart: Chart, id: Instrument) {
  return new Judge(chart, { difficulty: "standard", speed: 1, drums: id === "drums", onJudge: () => {} });
}

// Reconstruct the playable inputs from the published score times, without
// knowing the rival's timing pattern, skipped beats or internal combo.
function verifyRace(take: RivalTake, chart: Chart, id: Instrument, duration: number) {
  const judge = playerJudge(chart, id);
  let previous = -1, score = 0;
  for (const event of take.events) {
    const { time } = event;
    assert.ok(time > previous && time <= duration);
    assert.ok(event.score > score);
    assert.equal(rivalScoreAt(take, time - 1e-6), score);
    assert.equal(rivalScoreAt(take, time), event.score);
    judge.tick(time);
    const group = chart.notes.filter(n => Math.abs(n.time - time) <= judge.windows[2]!);
    for (const n of group) judge.hit(time, n.lane, String(n.lane));
    assert.equal(judge.stats.score, event.score);
    previous = time;
    score = event.score;
  }
  const final = judge.finish(duration);
  assert.equal(final.extra, 0);
  assert.equal(take.score, final.score);
  assert.equal(rivalScoreAt(take, duration + 1), take.score);
  assert.equal(rivalScoreAt(take, -1), 0);
  assert.ok(final.great > 0 && final.perfect > 0);
}

describe("rival performances", () => {
  const songs = catalog("standard");
  for (const [id, songId, opening, signature] of matches) {
    const song = songs.find(s => s.id === songId)!;
    const chart = makeChart(song, defaultPlayers().find(p => p.id === id)!);
    for (const rematch of [false, true]) {
      it(`${song.name} · ${rematch ? "signature" : "opening"} is reproducible and beatable without charge`, () => {
        const before = structuredClone(chart);
        const take = buildRivalTake(chart, id, rematch);
        assert.deepEqual(chart, before);
        assert.deepEqual(take, buildRivalTake(chart, id, rematch));
        assert.equal(take.score, rematch ? signature : opening);
        verifyRace(take, chart, id, song.duration);
        const perfect = playerJudge(chart, id);
        perfect.advanceDemo(song.duration, id);
        const best = perfect.finish(song.duration);
        assert.ok(best.score > signature && signature > opening);
        assert.ok(opening >= .6 * best.score && signature >= .75 * best.score);
      });
    }
  }

  it("scores holds separately, leaves a missed attack blank and rewinds to the attack", () => {
    const song = songs.find(s => s.id === "first-rehearsal")!;
    const chart = makeChart(song, defaultPlayers().find(p => p.id === "keys")!);
    const take = buildRivalTake(chart, "keys", false);
    assert.equal(take.events.length, 30);
    assert.equal(rivalScoreAt(take, 1), 150);
    assert.equal(rivalScoreAt(take, 15.95), rivalScoreAt(take, 14.95));
    assert.equal(rivalScoreAt(take, .1), 100);
  });

  it("keeps an empty chart at zero", () => {
    const take = buildRivalTake({ lanes: [], notes: [] }, "keys", true);
    assert.deepEqual(take, { events: [], score: 0 });
    assert.equal(rivalScoreAt(take, 0), 0);
  });
});
