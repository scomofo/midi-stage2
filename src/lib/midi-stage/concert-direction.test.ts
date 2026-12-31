import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ConcertPerformance, concertShot } from "./concert-direction.ts";
import { makeHouseLive } from "./house-encore.ts";
import { makeOpenStage } from "./songs.ts";

describe("concert direction", () => {
  const song = makeOpenStage("standard");

  it("pulls back at each cut, then follows the keys, guitar and drums on successive phrases", () => {
    assert.deepEqual([5, 15, 25].map(t => concertShot(song, t, 1, false).feature?.id), ["keys", "guitar", "drums"]);
    for (const t of [-1, 0, 10, 20, 30, song.duration - 1, song.duration]) {
      assert.equal(concertShot(song, t, 1, true).zoom, 1);
    }
    assert.equal(concertShot(song, 35, 1, true).feature, undefined);
    assert.ok(concertShot(song, 5, 1, true).zoom > concertShot(song, 5, 1, false).zoom);
    // Every camera crop stays within its backdrop, including the stadium shot.
    for (let t = 0; t <= song.duration; t += 0.125) {
      const { zoom, pivot } = concertShot(song, t, 1, true);
      assert.ok(zoom >= 1 && zoom < 1.13 && pivot > 0 && pivot < 1);
    }
  });

  it("keeps House Lights handoffs and gets the same shot on a direct seek", () => {
    const gig = makeHouseLive("standard");
    for (const [name, id] of [["Your riff", "keys"], ["Guitar reply", "guitar"]]) {
      const i = gig.sections.findIndex(s => s.name === name);
      const t = gig.sections[i].time + 2;
      const shot = concertShot(gig, t, 1, true);
      assert.equal(shot.feature?.id, id);
      concertShot(gig, gig.duration, 1, true);
      assert.deepEqual(concertShot(gig, t, 1, true), shot);
    }
  });

  it("features the named instrument on solos and closes a single section wide", () => {
    for (const [name, id] of [["Piano solo", "keys"], ["Bass guitar solo", "bass"], ["Drum solo", "drums"], ["Solo", "guitar"]]) {
      const track = { ...song, sections: [{ time: 0, name }] };
      assert.equal(concertShot(track, 5, 1, false).feature?.id, id);
      assert.equal(concertShot(track, track.duration - 1, 1, false).zoom, 1);
    }
  });

  it("keeps the held piano lead through later short attacks and a backward seek", () => {
    // At 120 BPM each 16-beat phrase lasts eight seconds.
    const keys = song.parts.find(p => p.type === "keys")!;
    const bass = song.parts.find(p => p.type === "bass")!;
    const track = { ...song, bpm: 120, duration: 32, sections: [{ time: 0, name: "Piano" }], parts: [
      { ...keys, notes: [
        { time: 0, duration: 16, pitch: 48, velocity: 90 },
        { time: 3, duration: .2, pitch: 60, velocity: 76 },
        { time: 7, duration: .5, pitch: 64, velocity: 76 },
        { time: 24, duration: 8, pitch: 72, velocity: 90 },
      ] },
      { ...bass, notes: [{ time: 0, duration: 32, pitch: 36, velocity: 90 }] },
    ] };
    const shot = (t: number) => concertShot(track, t, 1, false);
    const held = shot(12);
    assert.equal(held.feature?.id, "keys");
    // Neither the release at 16 nor the next onset at 24 belongs to [16, 24).
    assert.equal(shot(20).feature?.id, "bass");
    assert.equal(shot(26).feature?.id, "keys");
    assert.deepEqual(shot(12), held);
  });

  it("keeps a held chord tone regardless of the order of simultaneous attacks", () => {
    const keys = song.parts.find(p => p.type === "keys")!;
    const long = { time: 0, duration: 18, pitch: 48, velocity: 90 };
    const short = { time: 0, duration: .5, pitch: 60, velocity: 76 };
    for (const notes of [[long, short], [short, long]]) {
      const track = { ...song, bpm: 120, duration: 24, sections: [], parts: [{ ...keys, notes }] };
      assert.equal(concertShot(track, 12, 1, false).feature?.id, "keys");
    }
  });

  it("handles unnamed imports, silent intros and short practice slices", () => {
    const part = { ...song.parts.find(p => p.type === "bass")!, id: "track-7" };
    const imported = { ...song, sections: [], parts: [part] };
    assert.equal(concertShot(imported, 5, 1, false).feature?.id, "bass");
    const gap = { ...imported, parts: [{ ...part, notes: part.notes.filter(n => n.time >= 10) }] };
    assert.equal(concertShot(gap, 5, 1, false).feature, undefined);
    assert.equal(concertShot({ ...imported, duration: 1.9 }, 1, 1, true).zoom, 1);
  });
});

describe("playing to the room", () => {
  it("keeps every chord tone in one gesture and distinguishes a fast second onset", () => {
    const take = new ConcertPerformance();
    const hit = (t: number, pitch: number, note: number) => take.play("keys", t, 1, "perfect", pitch, 0, false, note);
    hit(1.1, 55, 1);
    hit(1.11, 64, 1);
    hit(1.12, 67, 1);
    assert.deepEqual(take.strikes.keys?.pitches, [55, 64, 67]);
    assert.equal(take.strikes.keys?.count, 1);
    assert.equal(take.strikes.keys?.chartTime, 1);
    assert.equal(take.strikes.keys?.time, 1.1);
    hit(1.13, 60, 1.03);
    assert.equal(take.strikes.keys?.count, 2);
  });

  it("builds enthusiasm in real time at every speed and cools off without replaying cheers", () => {
    for (const speed of [0.5, 1, 1.25]) {
      const take = new ConcertPerformance();
      const cues = [];
      for (let i = 0; i < 12; i++) {
        const time = i * 0.5 * speed;
        cues.push(take.play("bass", time, speed, "perfect", 40, 0, false));
        take.play("drums", time, speed, "perfect", 36, 0, false);
      }
      assert.equal(cues.filter(Boolean).length, 1);
      const peak = take.sample(5.5 * speed, speed);
      assert.ok(peak.level > 0.9 && peak.level <= 1 && peak.side > 0);
      const count = take.strikes.bass?.count;
      take.play("bass", 6 * speed, speed, "miss", 40, 0, false);
      const loss = take.sample(6 * speed, speed);
      take.play("bass", 6 * speed, speed, "miss", 41, 1, false);
      assert.deepEqual(take.sample(6 * speed, speed), loss);
      assert.ok(loss.level < peak.level && take.sample(11 * speed, speed).level < loss.level);
      assert.equal(take.strikes.bass?.count, count);
      assert.equal(take.sample(90 * speed, speed).level, 0);
    }
  });

  it("allows the band to move without awarding applause in demo or count-in", () => {
    const take = new ConcertPerformance();
    take.play("keys", -0.04, 1, "perfect", 60, 0, false);
    assert.equal(take.sample(0, 1).level, 0);
    take.play("guitar", 1, 1, "perfect", 72, 0, true);
    assert.equal(take.strikes.guitar?.pitch, 72);
    assert.equal(take.sample(1, 1).level, 0);
    take.play("keys", 2, 1, "great", 60, 0, false);
    const audience = take.sample(2, 1);
    assert.ok(audience.level > 0 && audience.side < 0);
    assert.equal(take.sample(2, 1, false).level, 0);
    assert.deepEqual(take.sample(2, 1), audience);
  });
});
