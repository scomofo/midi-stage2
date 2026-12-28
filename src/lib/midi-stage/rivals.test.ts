import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BAND_ORDER } from "./band-bonds.ts";
import { checkNewAchievements, newCareer, parseCareer, type CareerData } from "./career.ts";
import { defaultPlayers } from "./engine.ts";
import { RIVALS, rivalOpen, rivalSetup, rivalTake, type Rival } from "./rivals.ts";
import { catalog } from "./songs.ts";
import { exportTour, mergeTour, readTour } from "./tour-save.ts";

const gig = {
  mode: "performance" as const, venueId: "garage", songId: "first-rehearsal", accuracy: 100,
  perfect: 16, hits: 16, maxCombo: 16, holds: 16, holdTargets: 16, miss: 0, score: 3450,
  overdriveActivated: false, isGuitar: false, solos: 0,
};
const duel: Rival = { id: "keys", signature: false };
const rematch = { ...duel, signature: true };
const play = (data: CareerData, rival = duel, extra = {}) =>
  checkNewAchievements(data, { ...gig, rival, ...extra });

function qualified() {
  let data = newCareer();
  for (const id of BAND_ORDER) {
    const { songId, venueId } = RIVALS[id];
    data = checkNewAchievements(data, { ...gig, songId, venueId, overdriveActivated: true }).updatedData;
  }
  return data;
}

describe("Head to Head career", () => {
  it("requires both a shared song and a clear, independent of the order earned", () => {
    const first = play(newCareer());
    assert.deepEqual(first.tour?.invitations, ["keys"]);
    assert.equal(first.tour?.rival, undefined);
    assert.equal(first.updatedData.rivals, undefined);
    assert.equal(rivalOpen(first.updatedData, duel), true);
    assert.equal(rivalOpen(first.updatedData, rematch), false);
    assert.equal(rivalOpen(first.updatedData, { id: "drums", signature: false }), false);
    const late = checkNewAchievements(newCareer(), { ...gig, perfect: 0 });
    assert.ok(late.tour?.cleared);
    assert.equal(late.tour?.invitations, undefined);
    assert.deepEqual(play(late.updatedData).tour?.invitations, ["keys"]);
    assert.deepEqual(play(first.updatedData, duel, { venueId: "neon-club" }).tour?.invitations, ["drums"]);
  });

  it("never grants a duel from an ordinary repeat, another song or the wrong venue", () => {
    const data = qualified();
    for (const set of [gig, { ...gig, rival: duel, songId: "neon-circuit" },
      { ...gig, rival: duel, venueId: "neon-club" }, { ...gig, rival: rematch },
      { mode: "practice" as const }, { mode: "autoplay" as const }]) {
      const replay = checkNewAchievements(data, set);
      assert.equal(replay.updatedData.rivals, undefined);
      assert.equal(replay.tour?.rival, undefined);
    }
  });

  it("checks difficulty, lineup, speed, room and original chart for the live ticket", () => {
    const song = catalog("standard").find(s => s.id === gig.songId)!;
    const players = defaultPlayers();
    assert.ok(rivalSetup(duel, song, "garage", "standard", 1, players));
    assert.ok(!rivalSetup(duel, song, "garage", "expert", 1, players));
    assert.ok(!rivalSetup(duel, song, "garage", "standard", .75, players));
    assert.ok(!rivalSetup(duel, song, "music-hall", "standard", 1, players));
    assert.ok(!rivalSetup(duel, { ...song, original: false }, "garage", "standard", 1, players));
    assert.ok(!rivalSetup(duel, song, "garage", "standard", 1, players.map(p => ({ ...p, enabled: true }))));
    assert.ok(!rivalSetup(duel, song, "garage", "standard", 1, players.map(p => ({ ...p, source: "bass" }))));
  });

  it("ties and low mastery lose, even when Overdrive or a solo supplies enough points", () => {
    const data = qualified();
    for (const extra of [{ score: rivalTake(duel).score }, { score: 5000, accuracy: 50, solos: 1 },
      { hits: 0, score: 0, perfect: 0, holds: 0, accuracy: 0 }]) {
      const lost = play(data, duel, extra);
      assert.equal(lost.tour?.rival?.won, false);
      assert.equal(lost.updatedData.rivals, undefined);
    }
  });

  it("has separate duel and rematch records while ordinary rewards still apply once", () => {
    const data = qualified();
    const win = play(data);
    assert.ok(win.tour?.returnShow?.earned);
    assert.equal(win.tour?.rival?.first, true);
    assert.equal(win.updatedData.totalScore, data.totalScore + gig.score);
    assert.equal(win.updatedData.tourPasses, data.tourPasses);
    assert.deepEqual(win.updatedData.rivals?.keys, { duel: 3450 });
    const next = play(win.updatedData, rematch);
    assert.equal(next.tour?.rival?.first, true);
    assert.deepEqual(next.updatedData.rivals?.keys, { duel: 3450, signature: 3450 });
    const another = play(next.updatedData, duel, { score: 3000 });
    assert.equal(another.tour?.rival?.first, false);
    assert.equal(another.tour?.rival?.best, 3450);
    assert.deepEqual(another.updatedData.rivals, next.updatedData.rivals);
    assert.equal(another.tour?.invitations, undefined);
  });

  for (const id of BAND_ORDER) {
    it("requires the " + RIVALS[id].name + " goal during the rematch itself", () => {
      const rival = { id, signature: false };
      const show = RIVALS[id];
      const field = { keys: "perfect", drums: "maxCombo", bass: "holds", guitar: "solos" }[id];
      const stats = { venueId: show.venueId, songId: show.songId, hits: 48, holdTargets: 48, holds: 48,
        score: rivalTake({ id, signature: true }).score + 1000 };
      const won = play(qualified(), rival, { ...stats, [field]: show.target });
      const miss = play(won.updatedData, { id, signature: true }, { ...stats, [field]: show.target - 1 });
      assert.equal(miss.tour?.rival?.won, false);
      assert.ok(miss.tour!.stars >= 3);
      const win = play(miss.updatedData, { id, signature: true }, { ...stats, [field]: show.target });
      assert.ok(win.tour?.rival?.won);
      assert.equal(readTour(exportTour(win.updatedData))?.rivals?.[id]?.signature, stats.score);
    });
  }

  it("preserves the best score at each tier across devices without adding career totals", () => {
    const first = play(qualified()).updatedData;
    const a = play(first, duel, { score: 4450 }).updatedData;
    const b = play(first, rematch).updatedData;
    const merged = mergeTour(a, b);
    assert.deepEqual(merged.rivals, { keys: { duel: 4450, signature: 3450 } });
    assert.equal(merged.totalScore, Math.max(a.totalScore, b.totalScore));
    assert.deepEqual(mergeTour(merged, merged), merged);
    assert.deepEqual(readTour(exportTour(merged)), merged);
    assert.equal(mergeTour(newCareer(), qualified()).rivals, undefined);
  });

  it("ignores invalid local records and rejects a partial backup without discarding a legacy save", () => {
    const data = qualified();
    assert.equal(readTour(exportTour(data))?.rivals, undefined);
    for (const row of [{ signature: 5000 }, { duel: -1 }, { duel: 2260 }, { duel: 3450.5 },
      { duel: 3450, signature: 3010 }, { duel: 3450, signature: data.totalScore + 1 }]) {
      const file = { ...data, rivals: { keys: row } };
      assert.equal(readTour(JSON.stringify({ format: "midi-stage/world-tour/v1", career: file })), null);
      const loaded = parseCareer(JSON.stringify(file));
      assert.equal(loaded.rivals?.keys?.signature, undefined);
      assert.equal(loaded.totalScore, data.totalScore);
    }
  });
});
