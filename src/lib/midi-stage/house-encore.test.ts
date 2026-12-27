import assert from "node:assert/strict";
import { describe, it, type TestContext } from "node:test";
import { defaultPlayers, makeChart } from "./engine.ts";
import {
  LIVE_ID,
  RIFF_STORAGE,
  decodeRiff,
  firstHouseRiff,
  loadGig,
  makeHouseLive,
  rememberHouseTake,
} from "./house-encore.ts";
import { HOUSE_RIFF, WRITE, newTake, replay, strike } from "./house-lights.ts";
import { practiceSections } from "./practice.ts";
import { resolveRehearsalBookmark, type RehearsalBookmark } from "./rehearsal-bookmark.ts";
import { catalog } from "./songs.ts";

const keys = defaultPlayers().find((p) => p.id === "keys")!;

function browser(t: TestContext) {
  const data = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { value: { localStorage }, configurable: true });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  });
  return data;
}

describe("stadium encore", () => {
  it("remembers the first completed live hook and keeps the latest Studio gig independent", (t) => {
    const data = browser(t);
    const take = strike(strike(newTake(), WRITE, 1), WRITE + 10, 2);
    rememberHouseTake({ status: "playing", take });
    rememberHouseTake({ status: "paused", take });
    for (const other of [
      newTake(),
      newTake("demo"),
      strike(newTake("fixed"), WRITE, 2),
      replay(take.riff),
    ]) {
      rememberHouseTake({ status: "complete", take: other });
    }
    assert.equal(firstHouseRiff(), null);
    assert.equal(data.size, 0);
    rememberHouseTake({ status: "complete", take });
    assert.equal(data.get(RIFF_STORAGE), undefined);
    assert.deepEqual(firstHouseRiff(), decodeRiff("00200000"));
    rememberHouseTake({ status: "complete", take: strike(newTake(), WRITE, 1) });
    loadGig("#gig-10000000");
    assert.deepEqual(loadGig("").riff, decodeRiff("10000000"));
    assert.deepEqual(firstHouseRiff(), take.riff);
  });

  it("retains the earliest known live handoff across an upgrade and a later gig", (t) => {
    const data = browser(t);
    data.set(RIFF_STORAGE, "10002000");
    assert.deepEqual(firstHouseRiff(), decodeRiff("10002000"));
    loadGig("#gig-20000001");
    assert.deepEqual(firstHouseRiff(), decodeRiff("10002000"));
    assert.deepEqual(loadGig("").riff, decodeRiff("20000001"));
    data.clear();
    loadGig("#gig-20000001");
    loadGig("#gig-10002000");
    assert.deepEqual(firstHouseRiff(), decodeRiff("20000001"));
  });

  it("ignores damaged or default handoffs but recognizes a hook the player matched by ear", (t) => {
    const data = browser(t);
    data.set("midi-stage/first-house-riff-v1", "00000000");
    data.set(RIFF_STORAGE, "123");
    assert.equal(firstHouseRiff(), null);
    loadGig("#gig-" + HOUSE_RIFF.join(""));
    assert.equal(firstHouseRiff(), null);
    const take = HOUSE_RIFF.reduce(
      (bar, key, i) => (key ? strike(bar, WRITE + i, key) : bar),
      newTake(),
    );
    rememberHouseTake({ status: "complete", take });
    assert.deepEqual(firstHouseRiff(), HOUSE_RIFF);
  });

  it("can carry the first hook into Studio when storage is disabled", (t) => {
    const data = browser(t);
    const storage = window.localStorage;
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("Blocked");
      },
    });
    const take = strike(newTake(), WRITE, 1);
    rememberHouseTake({ status: "complete", take });
    assert.deepEqual(loadGig("#gig-02000010").riff, decodeRiff("02000010"));
    assert.deepEqual(firstHouseRiff(), take.riff);
    Object.defineProperty(window, "localStorage", { value: storage });
    loadGig("#gig-02000010");
    assert.equal(data.get("midi-stage/first-house-riff-v1"), take.riff.join(""));
  });
});

describe("opening gig", () => {
  it("accepts only a playable eight-step handoff and tolerates unavailable storage", () => {
    for (const value of [null, "", "00000000", "21113220", "1122", "121212120", "1111111e"]) {
      assert.equal(decodeRiff(value), null);
      assert.deepEqual(loadGig("#gig-" + value), { riff: HOUSE_RIFF, enterGig: false });
    }
    assert.deepEqual(loadGig("#gig-20000010"), { riff: [2, 0, 0, 0, 0, 0, 1, 0], enterGig: true });
    assert.equal(loadGig("#other-20000010").enterGig, false);
  });

  it("gives the same phrase to the player, guitarist and band including syncopation and rests", () => {
    for (const pattern of ["00000002", "20120010", "21212121", "11111111"]) {
      const riff = decodeRiff(pattern)!;
      const song = catalog("chill", riff).find((item) => item.id === LIVE_ID)!;
      const chart = makeChart(song, keys);
      assert.deepEqual(
        chart.lanes.map((l) => l.pitch),
        [64, 67],
      );
      assert.equal(song.variation, pattern);
      assert.ok(Math.abs(song.duration - 57.6) < 1e-8);
      const beat = 60 / song.bpm;
      const expected = riff.flatMap((key, slot) => (key ? [[slot, key === 1 ? 64 : 67]] : []));
      for (const [bar, part, shift] of [
        [4, "keys", 0],
        [8, "guitar", 12],
        [12, "keys", 0],
        [20, "guitar", 12],
      ] as const) {
        const events = song.parts
          .find((p) => p.id === part)!
          .notes.filter(
            (n) =>
              n.time >= bar * 4 * beat && n.time < (bar + 1) * 4 * beat && n.pitch >= 64 + shift,
          )
          .map((n) => [Math.round(2 * (n.time / beat - bar * 4)), n.pitch - shift]);
        assert.deepEqual(events, expected);
      }
      for (const part of song.parts) {
        assert.ok(part.notes.length > 0);
        assert.ok(part.notes.every((n) => n.time >= 0 && n.time + n.duration <= song.duration));
      }
    }
  });

  it("keeps A/S on the beginner path and adds playable parts on higher difficulties", () => {
    const set = catalog("chill");
    for (const id of ["first-rehearsal", LIVE_ID, "paper-planes"]) {
      const chart = makeChart(
        set.find((song) => song.id === id)!,
        keys,
      );
      assert.deepEqual(
        chart.lanes.map((l) => l.pc),
        [4, 7],
      );
      assert.equal(new Set(chart.notes.map((n) => n.time)).size, chart.notes.length);
    }
    const counts = (["chill", "standard", "expert"] as const).map(
      (level) => makeChart(makeHouseLive(level), keys).notes.length,
    );
    assert.ok(counts[0] < counts[1] && counts[1] < counts[2]);
  });

  it("never reopens an old rehearsal against a different riff", () => {
    const song = makeHouseLive("chill");
    const section = practiceSections(song)[1]!;
    const bookmark: RehearsalBookmark = {
      version: 1,
      songId: song.id,
      variation: song.variation,
      section,
      setup: {
        difficulty: "chill",
        speed: 0.75,
        enabledPlayers: ["keys"],
        guide: true,
        metronome: true,
        strumGuide: false,
        repeat: true,
      },
    };
    assert.ok(resolveRehearsalBookmark(bookmark, [song]));
    assert.equal(
      resolveRehearsalBookmark(bookmark, [makeHouseLive("chill", decodeRiff("20000001")!)]),
      null,
    );
  });
});
