import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BAND_ORDER, bandGoals, parseBonds, updateBonds, type BandBonds } from "./band-bonds.ts";

const shy = { perfect: 3, maxCombo: 7, holds: 3, overdriveActivated: false };
const show = { perfect: 4, maxCombo: 8, holds: 4, overdriveActivated: true };

describe("bandmate memories", () => {
  it("awards the goals independently and in stage order", () => {
    assert.deepEqual(bandGoals(shy), []);
    assert.deepEqual(bandGoals({ ...shy, perfect: 4 }), ["keys"]);
    assert.deepEqual(bandGoals({ ...shy, maxCombo: 8 }), ["drums"]);
    assert.deepEqual(bandGoals({ ...shy, holds: 4 }), ["bass"]);
    assert.deepEqual(bandGoals({ ...shy, overdriveActivated: true }), ["guitar"]);
    assert.deepEqual(bandGoals(show), ["keys", "drums", "bass", "guitar"]);
  });

  it("lets a 12-note streak stand in for sustained notes", () => {
    assert.deepEqual(bandGoals({ ...shy, holds: 0, maxCombo: 11 }), ["drums"]);
    assert.deepEqual(bandGoals({ ...shy, holds: 0, maxCombo: 12 }), ["drums", "bass"]);
    assert.deepEqual(bandGoals({ ...shy, holds: 4, maxCombo: 12 }), ["drums", "bass"]);
  });

  it("keeps a replay available for a different bandmate and preserves the chosen partner", () => {
    assert.deepEqual(updateBonds(undefined, "a", shy), { bonds: undefined, earned: [], met: [] });
    const first = updateBonds(undefined, "a", { ...shy, perfect: 4 }).bonds!;
    assert.deepEqual(first, { songs: { keys: ["a"] } });
    const picked: BandBonds = { ...first, partner: "keys" };
    const replay = updateBonds(picked, "a", show);
    assert.deepEqual(replay.met, BAND_ORDER);
    assert.deepEqual(replay.earned, ["drums", "bass", "guitar"]);
    assert.deepEqual(replay.bonds, {
      songs: { keys: ["a"], drums: ["a"], bass: ["a"], guitar: ["a"] }, partner: "keys",
    });
    const again = updateBonds(replay.bonds, "a", show);
    assert.equal(again.bonds, replay.bonds);
    assert.deepEqual(again.earned, []);
    assert.deepEqual(again.met, BAND_ORDER);
    assert.deepEqual(picked, { songs: { keys: ["a"] }, partner: "keys" });
  });

  it("keeps distinct songs in performance order through the third and fifth memories", () => {
    let current: BandBonds | undefined;
    const set = ["d", "c", "b", "e", "a"];
    for (const [i, song] of set.entries()) {
      const previous = current;
      current = updateBonds(current, song, { ...shy, perfect: 4 }).bonds!;
      assert.deepEqual(current.songs.keys, set.slice(0, i + 1));
      assert.deepEqual(previous?.songs.keys ?? [], set.slice(0, i));
    }
    const sixth = updateBonds(current, "f", show);
    assert.deepEqual(sixth.bonds?.songs.keys, set);
    assert.deepEqual(sixth.bonds?.songs.bass, ["f"]);
    assert.deepEqual(sixth.earned, ["drums", "bass", "guitar"]);
    assert.deepEqual(sixth.met, BAND_ORDER);
  });
});

describe("reading bandmate memories", () => {
  it("never infers a memory or partner from legacy stars or malformed data", () => {
    for (const raw of [null, undefined, 1, [], { partner: "keys" }, { songs: null },
      { songs: [] }, { songs: { keys: "a" } }, { songs: { voice: ["a"] } }]) {
      assert.equal(parseBonds(raw, { a: 5 }), undefined);
    }
    assert.equal(parseBonds({ songs: { drums: ["a"] }, partner: "drums" }, {}), undefined);
    for (const partner of ["bass", "unknown", ["keys"], null]) {
      assert.deepEqual(parseBonds({ songs: { keys: ["a"], bass: ["missing"] }, partner }, { a: 5 }),
        { songs: { keys: ["a"] } });
    }
  });

  it("restores the first five valid unique IDs and requires at least one star", () => {
    const songStars = { a: 0, b: 1, c: 2, d: 3, e: 4, f: 5, g: 6, h: -1, i: 2.5, j: NaN, k: 5, "": 4 };
    const raw = { songs: {
      keys: [12, null, "", "toString", "missing", "a", "g", "h", "i", "j", "c", "d", "c", "f", "b", "e", "k"],
      drums: ["b"], guitar: [], bass: 7, other: ["e"],
    }, partner: "keys" };
    const expected = { songs: { keys: ["c", "d", "f", "b", "e"], drums: ["b"] }, partner: "keys" };
    assert.deepEqual(parseBonds(raw, songStars), expected);
    assert.deepEqual(parseBonds(JSON.parse(JSON.stringify(expected)), songStars), expected);
  });

  it("ignores inherited bests, song lists and partner selections", () => {
    const bests = Object.assign(Object.create({ ghost: 3 }), { song: 4 });
    const songs = Object.assign(Object.create({ guitar: ["song"] }), { bass: ["song", "ghost"] });
    const raw = Object.assign(Object.create({ partner: "bass" }), { songs });
    assert.deepEqual(parseBonds(raw, bests), { songs: { bass: ["song"] } });
  });
});
