import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandMotion } from "./band-motion.ts";
import { DrumFootwork } from "./drum-footwork.ts";
import { pedalLink } from "./drum-pedals.ts";
import { DrumPerformance } from "./drum-performance.ts";
import { defaultPlayers } from "./engine.ts";
import { withPreset } from "./feel.ts";
import type { Cue, Take } from "./performance-take.ts";
import { ReplayTimeline } from "./replay-timeline.ts";
import { defaultStemMix } from "./stem-mix.ts";

type Event = [time: number, pitch: number, strength?: number];
function feet(t: number, ...events: Event[]) {
  const pedals = new DrumFootwork(true);
  for (const [time, pitch, strength] of events) pedals.note(t - time, pitch, strength ?? 1);
  return pedals.pose();
}

describe("Dex's footwork", () => {
  it("prepares the heel before the beater and lets it settle after the spring returns", () => {
    for (const pitch of [35, 36]) {
      const at = (t: number, strength = 1) => feet(t, [0, pitch, strength]);
      assert.ok(at(-.09).heel > .5 && at(-.09).kick === 0);
      assert.ok(at(-.09).heel > at(-.09, .2).heel);
      assert.equal(at(0, .2).kick, 1);
      assert.ok(at(.12).kick === 0 && at(.12).heel > .2);
      assert.ok(at(-.05).seatX < 0 && at(0).seatY < 0 && at(.12).seatY > 0);
      assert.deepEqual(at(.5), feet(0));
    }
  });

  it("keeps the knee raised through fast doubles with exactly one beater release", () => {
    for (const gap of [.06, .09, .125]) {
      const at = (t: number) => feet(t, [0, 36], [gap, 35]);
      let releases = 0;
      for (let i = 1; i < 100; i++) {
        const { kick, heel } = at(gap * i / 100);
        assert.ok(heel > .45 && kick < 1);
        if (kick <= at(gap * (i - 1) / 100).kick && kick < at(gap * (i + 1) / 100).kick) releases++;
      }
      assert.equal(releases, 1);
      assert.equal(at(0).kick, 1);
      assert.equal(at(gap).kick, 1);
    }
  });

  it("opens for 46, closes on 42 or 44 and never reopens for an old attack", () => {
    for (const close of [42, 44]) {
      const at = (t: number) => feet(t, [0, 46], [.06, close], [.1, 46], [.24, close]);
      assert.equal(at(0).hat, 1);
      assert.ok(at(.03).hat > 0 && at(.03).hat < 1);
      assert.equal(at(.06).hat, 0);
      assert.ok(at(.08).hat > 0 && at(.08).hat < 1);
      assert.equal(at(.1).hat, 1);
      for (let i = 240; i <= 990; i += 10) assert.equal(at(i / 1000).hat, 0);
    }
    assert.deepEqual(feet(.81, [0, 46]), feet(0));
    assert.deepEqual(feet(-.08, [0, 42]), feet(0));
  });

  it("leaves the sticks free for a two-handed fill over a pedal closure", () => {
    assert.ok(feet(-.07, [0, 44]).hat > .8);
    assert.ok(feet(0, [0, 44]).hatHeel > .7);
    for (const t of [-.11, 0, .08, .3]) {
      const pose = (pitches: number[]) => {
        const drums = new DrumPerformance();
        for (const pitch of pitches) drums.note(t, pitch, 1, 1, 1);
        return drums.pose(0, 0);
      };
      assert.deepEqual(pose([44, 36]), pose([]));
      assert.deepEqual(pose([44, 41, 48]), pose([41, 48]));
    }
  });

  it("shifts support from the rack to the floor tom without resetting on impact", () => {
    const fill: Event[] = [[0, 48], [.24, 43], [.51, 49]];
    assert.ok(feet(0, ...fill).seatX > 4);
    assert.ok(feet(.27, ...fill).seatX < -4);
    assert.ok(feet(.57, ...fill).seatX > 5);
    for (let ms = -250; ms < 1310; ms++) {
      const a = feet(ms / 1000, ...fill);
      const b = feet((ms + 1) / 1000, ...fill);
      assert.ok(Math.abs(a.seatX - b.seatX) < .1 && Math.abs(a.seatY - b.seatY) < .1);
    }
  });
});

const state: Parameters<typeof bandMotion>[0] = {
  t: 1, now: 0, status: "playing", speed: 1, demo: false, reduced: false,
  players: defaultPlayers().map(player => ({ ...player, enabled: player.id === "drums" })),
  feel: withPreset("house"), judges: new Map(), flashes: [],
  song: {
    id: "test", name: "", original: true, subtitle: "", tag: "", art: "open", duration: 4, bpm: 120,
    beats: [], sections: [], parts: [{ id: "drums", type: "drums", channel: 9, name: "",
      notes: [36, 44].map(pitch => ({ time: 1, pitch, velocity: 127, duration: .1 })) }],
  },
};

function at(t: number, patch: Partial<typeof state>) {
  return bandMotion({ ...state, ...patch, t }, "drums", t * 2);
}

describe("pedals in a performance", () => {
  it("only anticipates the backing player or demo and keeps impacts on the note", () => {
    const lead = at(.9375, { demo: true })!;
    assert.ok(lead.footwork!.kick > 0 && lead.footwork!.hat > 0);
    assert.equal(lead.kick + lead.impact + lead.left + lead.ringL, 0);
    assert.deepEqual(lead.footwork, at(.96875, { players: [], speed: .5 })!.footwork);
    assert.deepEqual(lead, at(.9375, { demo: true, status: "paused", now: 88 }));
    const hit = at(1, { demo: true })!;
    assert.equal(hit.kick, 1);
    assert.equal(hit.footwork!.hat + hit.left + hit.ringL + hit.reboundL, 0);
    assert.equal(at(1, { demo: true, reduced: true }), null);
    assert.equal(at(1, { demo: true, feel: withPreset("calm") }), null);
  });

  it("does not borrow the chart or a future live hit", () => {
    const strikes = { drums: { time: 1, pitch: 46, count: 1, lane: 2, grade: "great" as const } };
    assert.deepEqual(at(.93, { strikes })!.footwork, feet(0));
    assert.deepEqual(at(1, {})!.footwork, feet(0));
    assert.equal(at(1, { strikes })!.footwork!.hat, 1);
    assert.equal(at(1, { strikes })!.footwork!.kick, 0);
  });

  it("prepares recorded successes only and recovers the same position after a rewind", () => {
    const event = (time: number, pitch: number, grade: Cue["grade"]): Cue => ({
      time, pitch, chartTime: time, id: "drums", grade, points: grade === "perfect" ? 100 : 0, combo: 1, lane: 0,
    });
    const take: Take = { songId: "test", version: 1, duration: 4, key: "test", score: 200, speed: 1,
      venue: "garage", mix: defaultStemMix(), boosts: [], cheers: [], notes: [],
      events: [event(1, 36, "miss"), event(1.1, 44, "extra"), event(2, 36, "perfect"), event(2, 44, "perfect")] };
    const film = new ReplayTimeline(take);
    const pose = (t: number) => at(t, film.sample(t))!;
    assert.deepEqual(pose(.95).footwork, feet(0));
    assert.deepEqual(pose(1.04).footwork, feet(0));
    const prep = pose(1.94);
    assert.ok(prep.footwork!.kick > 0 && prep.footwork!.hat > 0 && prep.impact === 0);
    assert.equal(pose(2).footwork!.kick, 1);
    assert.deepEqual(pose(2.8).footwork, feet(0));
    assert.deepEqual(pose(1.94), prep);
  });
});

describe("pedal contact", () => {
  it("keeps the ball of the boot on the board while the heel rises independently", () => {
    for (let i = 0; i <= 20; i++) {
      const atRest = pedalLink(i / 20, 0);
      for (let j = 0; j <= 20; j++) {
        const { board, boot, toeX, toeY, ankleX, ankleY } = pedalLink(i / 20, j / 20);
        assert.equal(toeX, atRest.toeX);
        assert.equal(toeY, atRest.toeY);
        assert.ok(Math.abs(toeX * Math.sin(board) - toeY * Math.cos(board)) < 1e-8);
        assert.ok(Math.abs(Math.hypot(toeX - ankleX, toeY - ankleY) - Math.hypot(43, 38)) < 1e-8);
        assert.ok(!j || (boot > board && ankleY < atRest.ankleY));
      }
    }
  });
});
