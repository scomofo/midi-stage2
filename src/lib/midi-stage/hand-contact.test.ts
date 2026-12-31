import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandMotion } from "./band-motion.ts";
import { DrumPerformance, drumPivots } from "./drum-performance.ts";
import { defaultPlayers } from "./engine.ts";
import { withPreset } from "./feel.ts";
import type { Cue, Take } from "./performance-take.ts";
import { ReplayTimeline } from "./replay-timeline.ts";
import { defaultStemMix } from "./stem-mix.ts";
import type { Instrument, Song } from "./types.ts";

function tap(t: number, pitch: number, strength = 1, next?: number) {
  const drums = new DrumPerformance();
  drums.note(t, pitch, 1, 1, strength);
  if (next) drums.note(t - next, pitch, 2, 1, strength);
  return drums.pose(0, 0);
}

// Measure the visible bend at the wrist, including the wrap at ±π.
function wristBend(a: ReturnType<DrumPerformance["pose"]>[number]) {
  const delta = a.palm - Math.atan2(a.wy, a.wx);
  return Math.atan2(Math.sin(delta), Math.cos(delta)) * 180 / Math.PI;
}

describe("the stick fulcrum", () => {
  it("keeps the wrist attached as the stick rolls through a turned fill", () => {
    for (let ms = -330; ms <= 1100; ms += 5) {
      const drums = new DrumPerformance();
      [42, 38, 48, 41, 49, 51].forEach((pitch, i) => drums.note(ms / 1000 - i * .135, pitch, i, 1, .95));
      const arms = drums.pose(.06, 1, 0, 10, -.9);
      arms.forEach((a, i) => {
        const x = a.wx + 19 * Math.cos(a.palm), y = a.wy + 19 * Math.sin(a.palm);
        assert.ok(Math.abs(x - a.dx) < 1e-8 && Math.abs(y - a.dy) < 1e-8);
        // The palm stays rigid as the projected forearm shortens on the rack.
        assert.ok(a.span > 30 && a.span <= 74);
        assert.ok(Math.abs(Math.hypot(x, y) - a.span) < 1e-8);
        assert.ok(Math.abs(wristBend(a)) < 13, `hand ${i} folded at ${ms} ms`);
        assert.ok(a.pinch >= 0 && a.pinch <= 1 && a.trail >= 0 && a.trail <= 1);
      });
    }
  });

  it("lets the stick rebound without snapping the wrist on singles and doubles", () => {
    for (const pitch of [38, 41, 42, 48, 49, 51]) {
      for (const power of [.22, 1]) for (const gap of [0, .115]) {
        let previous: number[] | undefined;
        for (let frame = -20; frame <= 40; frame++) {
          const drums = new DrumPerformance();
          drums.note(frame / 60, pitch, 1, 1, power);
          if (gap) drums.note(frame / 60 - gap, pitch, 2, 1, power);
          const angles = drums.pose(.075, 1, 0, 10, .8).map(wristBend);
          for (const [hand, degrees] of angles.entries()) {
            const at = `hand ${hand} on ${pitch} at frame ${frame}`;
            assert.ok(Math.abs(degrees) < 13, `folded ${at}`);
            if (previous) assert.ok(Math.abs(degrees - previous[hand]) < 6, `snapped ${at}`);
          }
          previous = angles;
        }
      }
    }
  });

  it("sweeps from snare to crash and back without folding a stick over either forearm", () => {
    for (let ms = -320; ms <= 1660; ms += 4) {
      const drums = new DrumPerformance();
      [42, 38, 48, 41, 49, 51, 38, 51, 48, 42].forEach((pitch, i) =>
        drums.note(ms / 1000 - i * .14, pitch, i + 1, 1, .88));
      for (const a of drums.pose(.04, 1, 0, 5, -.35)) {
        const pointing = Math.cos(a.angle - Math.atan2(a.dy, a.dx));
        assert.ok(pointing > 0 && Math.cos(a.angle - a.palm) > 0, `stick folded back at ${ms} ms`);
        assert.ok(a.length > 18, `bead disappeared inside fist at ${ms} ms`);
      }
    }
  });

  it("keeps the bead beyond the index finger at every surface through a torso turn", () => {
    for (const lean of [-.075, 0, .075]) for (const twist of [-1, 0, 1]) {
      for (const pitches of [[42, 38], [41, 48], [38, 51], [38, 49]]) {
        for (let count = 0; count < 8; count++) {
          const drums = new DrumPerformance();
          for (const pitch of pitches) drums.note(0, pitch, count, 1, 1);
          for (const a of drums.pose(lean, 1, 0, 15, twist)) {
            const forward = a.length * Math.cos(a.angle - a.palm);
            assert.ok(forward > 0 && a.length > 24, `reversed or hidden bead on ${pitches}`);
          }
        }
      }
    }
  });

  it("catches a double earlier and opens the trailing fingers after the wrist", () => {
    const snare = (age: number) => tap(age, 38)[1];
    assert.ok(snare(0).pinch > .8);
    assert.equal(snare(0).spring + snare(0).trail, 0);
    assert.ok(snare(.04).spring > snare(.04).trail);
    assert.ok(snare(.095).trail > snare(.095).spring);
    assert.ok(snare(.095).trail > tap(.095, 38, .25)[1].trail);
    const double = tap(.095, 38, 1, .115)[1];
    assert.ok(double.pinch > .65 && double.trail < .2);
    assert.deepEqual(tap(.1, 36)[1], new DrumPerformance().pose(0, 0)[1]);
  });

  it("shows a cymbal contact even when the downbeat falls between frames", () => {
    for (const pitch of [49, 51, 42]) {
      const hand = pitch === 42 ? 0 : 1;
      const height = (t: number) => {
        const a = tap(t, pitch)[hand];
        return drumPivots[hand].ey + a.y + a.dy + Math.sin(a.angle) * a.length;
      };
      assert.ok(Math.abs(height(1 / 120) - height(0)) < 5);
      assert.ok(height(.07) < height(0) - 15);
    }
  });
});

const song: Song = {
  id: "stage", name: "", original: true, art: "open", subtitle: "", tag: "",
  duration: 4, beats: [], bpm: 120, sections: [], parts: [],
};

function event(id: Instrument, time: number, pitch: number, grade: Cue["grade"] = "perfect"): Cue {
  return { id, time, pitch, chartTime: time, grade, points: grade === "perfect" ? 100 : 0, combo: 1, lane: 0 };
}

function film(events: Cue[], speed = 1) {
  const take: Take = { songId: song.id, version: 1, duration: song.duration, key: "show", score: 100, speed,
    venue: "garage", mix: defaultStemMix(), boosts: [], cheers: [], notes: [], events };
  const timeline = new ReplayTimeline(take);
  return (t: number, id: Instrument) => {
    const frame = timeline.sample(t);
    const player = defaultPlayers().find(p => p.id === id)!;
    const pose = bandMotion({ ...frame, speed, song, status: "playing", demo: false, reduced: false,
      feel: withPreset("house"), players: [{ ...player, enabled: true }], judges: new Map(), flashes: [] }, id, t * 2)!;
    return { frame, pose };
  };
}

describe("preparing a saved performance", () => {
  it("reaches for a recorded crash without playing the note or advancing the crowd", () => {
    const at = film([event("drums", 1.04, 49)]);
    const { frame, pose } = at(.91, "drums");
    assert.deepEqual(frame.strikes, {});
    assert.equal(frame.applause.level + frame.combo + pose.impact + pose.ringR, 0);
    assert.notDeepEqual(pose.drumPose, new DrumPerformance().pose(0, 0));
    const previous = at(1.04 - 1 / 60, "drums").pose.drumPose![1];
    const contact = at(1.04, "drums").pose;
    const hit = contact.drumPose![1];
    assert.ok(Math.hypot(hit.x + hit.dx - previous.x - previous.dx, hit.y + hit.dy - previous.y - previous.dy) < 15);
    assert.ok(contact.ringR > .9);
    assert.deepEqual(at(.91, "drums").pose, pose);
  });

  it("ignores misses, extras and releases, with the same approach in playback seconds", () => {
    const empty = film([]);
    const missed = film([event("drums", 1, 49, "miss"), event("drums", 1.04, 38, "extra"), event("keys", 1.1, 50, "release")]);
    for (const id of ["drums", "keys"] as const) assert.deepEqual(missed(.95, id).pose, empty(.95, id).pose);
    const slow = film([event("drums", 1, 49)], .5);
    assert.deepEqual(slow(.8, "drums").frame.replayApproach, {});
    assert.equal(slow(.86, "drums").frame.replayApproach.drums?.length, 1);
  });

  it("keeps rolled chords in one gesture when the playback cursor splits the voices", () => {
    const at = film([event("keys", 1, 53), { ...event("keys", 1.019, 67), chartTime: 1 }, event("keys", 1.17, 55)]);
    const prep = at(.96, "keys");
    assert.ok(prep.pose.left > 0 && prep.pose.right > 0);
    assert.equal(prep.pose.impact, 0);
    const attack = at(1.003, "keys");
    assert.equal(attack.frame.strikes.keys?.pitches, undefined);
    assert.deepEqual(attack.frame.replayApproach.keys?.map(s => s.count), [1, 2]);
    assert.ok(attack.pose.left > .99 && attack.pose.right > .99);
    assert.equal(at(1.02, "keys").frame.strikes.keys?.count, 1);
    assert.deepEqual(at(.96, "keys").pose, prep.pose);
  });
});
