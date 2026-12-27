import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandMotion, signaturePose } from "./band-motion.ts";
import { defaultPlayers, Judge, makeChart } from "./engine.ts";
import { withPreset } from "./feel.ts";
import type { Instrument, Song } from "./types.ts";

const song: Song = {
  id: "show", name: "Show", original: true, art: "open", subtitle: "", tag: "",
  duration: 4, beats: [], bpm: 120, sections: [],
  parts: [{
    id: "keys", type: "keys", name: "Keyboard", channel: 1,
    notes: [53, 67].map(pitch => ({ time: 1, duration: 1, velocity: 96, pitch })),
  }],
};

function frame(id: Instrument, pitch: number): Parameters<typeof bandMotion>[0] {
  return {
    t: 1, now: 10, speed: 1, song, status: "playing", demo: false, reduced: false, feel: withPreset("house"),
    players: defaultPlayers().map(p => ({ ...p, enabled: p.id === id })), judges: new Map(), flashes: [],
    strikes: { [id]: { time: 1, pitch, lane: 0, grade: "perfect", count: 1 } },
  };
}

describe("tour musician articulation", () => {
  it("follows actual strikes in playback seconds and freezes every joint when paused", () => {
    const state = frame("keys", 53);
    state.flashes.push({ player: "keys", lane: 1, kind: "hit", until: 10.1 });
    const live = bandMotion({ ...state, t: 1.125 }, "keys", 2.25)!;
    assert.ok(live.left > 0 && live.left < 1 && live.right === 0 && live.follow > 0);
    assert.deepEqual(bandMotion({ ...state, status: "paused", t: 1.125, now: 100, flashes: [] }, "keys", 2.25), live);
    assert.deepEqual(bandMotion({ ...state, speed: 0.5, t: 1.0625 }, "keys", 2.25), live);
    assert.equal(bandMotion({ ...state, strikes: {} }, "keys", 2)?.impact, 0);
    assert.equal(bandMotion({ ...state, t: 0.99 }, "keys", 2)?.impact, 0);
  });

  it("keeps fingers over sustained keys and lifts each hand separately after release", () => {
    const state = frame("keys", 53);
    const keys = state.players.find(p => p.id === "keys")!;
    const judge = new Judge(makeChart(song, keys), { difficulty: "standard", speed: 1, drums: false, onJudge() {} });
    state.judges.set("keys", judge);
    state.strikes!.keys!.pitches = [53, 67];
    judge.hit(1, 0, "low");
    judge.hit(1, 1, "high");
    const chord = bandMotion(state, "keys", 2)!;
    assert.equal(chord.left, 1);
    assert.equal(chord.right, 1);
    judge.release("low", 1.5);
    const lift = bandMotion({ ...state, t: 1.58 }, "keys", 3.16)!;
    assert.ok(lift.left > 0 && lift.left < lift.right);
    const after = bandMotion({ ...state, t: 1.72 }, "keys", 3.44)!;
    assert.equal(after.left, 0);
    assert.ok(after.right > 0);
  });

  it("plays backing and autoplay chords from the chart even after a seek", () => {
    const state = frame("drums", 36);
    const approach = bandMotion({ ...state, t: 0.96 }, "keys", 1.92)!;
    assert.ok(approach.left > 0 && approach.left < 1 && approach.impact === 0);
    const keys = bandMotion(state, "keys", 2)!;
    assert.ok(keys.left > 0 && keys.right > 0);
    assert.deepEqual(bandMotion({ ...frame("keys", 35), demo: true }, "keys", 2), keys);
    assert.equal(bandMotion({ ...state, t: 1.7 }, "keys", 3.4)?.held, 1);
    assert.equal(bandMotion({ ...state, t: 2.2 }, "keys", 4.4)?.held, 0);
  });

  it("separates kick, cymbals and snare, with a short rebound before shoulders settle", () => {
    const state = frame("drums", 36);
    const pedal = bandMotion(state, "drums", 2)!;
    assert.deepEqual([pedal.kick, pedal.left, pedal.right, pedal.snare], [1, 0, 0, 0]);
    const pedalAfter = bandMotion({ ...state, t: 1.15 }, "drums", 2.3)!;
    assert.equal(pedalAfter.reboundL + pedalAfter.reboundR, 0);
    state.strikes!.drums!.pitches = [36, 38, 42];
    const hit = bandMotion(state, "drums", 2)!;
    assert.deepEqual([hit.kick, hit.left, hit.right, hit.snare], [1, 1, 0, 1]);
    const rebound = bandMotion({ ...state, t: 1.15 }, "drums", 2.3)!;
    assert.ok(rebound.left === 0 && rebound.snare === 0 && rebound.reboundL > 0 && rebound.reboundR > 0);
    assert.equal(bandMotion(frame("drums", 49), "drums", 2)?.right, 1);
  });

  it("aligns the pick with the authored strum and alternates bass strokes", () => {
    const guitar = frame("guitar", 54);
    assert.equal(bandMotion(guitar, "guitar", 2)?.pick, 1);
    guitar.strikes!.guitar!.chartTime = 1.25;
    assert.equal(bandMotion(guitar, "guitar", 2)?.pick, -1);
    const bass = frame("bass", 36);
    assert.equal(bandMotion(bass, "bass", 2)?.pick, 1);
    bass.strikes!.bass!.count++;
    assert.equal(bandMotion(bass, "bass", 2)?.pick, -1);
    bass.feature = { id: "bass", amount: 0.65 };
    assert.equal(bandMotion(bass, "bass", 2)?.feature, 0.65);
    assert.equal(bandMotion(bass, "drums", 2)?.feature, 0);
  });

  it("allows idle warmup presses while respecting count-ins and quiet settings", () => {
    const state = frame("keys", 53);
    state.status = "ready";
    assert.equal(bandMotion(state, "keys", 0), null);
    state.flashes.push({ player: "keys", lane: 0, kind: "press", until: 10.1 });
    assert.ok(bandMotion(state, "keys", 0)!.impact > 0);
    assert.equal(bandMotion({ ...state, now: 11 }, "keys", 0), null);
    for (const quiet of [{ t: -0.1 }, { reduced: true }, { feel: withPreset("calm") }]) {
      assert.equal(bandMotion({ ...state, ...quiet }, "keys", 0), null);
      assert.equal(bandMotion({ ...state, ...quiet, status: "playing" }, "keys", 0), null);
    }
  });
});

describe("bandmate signatures", () => {
  const pose = (id: Instrument, t: number) => signaturePose(id, { id, time: 0 }, t, 1, 100)!;

  it("articulates four different moves and settles before the next cue", () => {
    const early = pose("keys", 0.4), late = pose("keys", 0.67);
    assert.ok(early.left > early.right && late.left < late.right && late.nod < -0.25);
    assert.equal(pose("drums", 0.7).cross, 1);
    assert.equal(pose("drums", 1.27).cross, 0);
    const windmill = pose("guitar", 0.62);
    assert.ok(windmill.lean < -0.2 && windmill.sweep > 0.46 && windmill.sweep < 0.54);
    assert.equal(pose("guitar", 1.2).sweep, 1);
    const first = pose("bass", 0.49), between = pose("bass", 0.76), second = pose("bass", 1);
    assert.ok(first.nod > between.nod && second.nod > between.nod && first.dip > between.dip && second.dip > between.dip);
    for (const id of ["keys", "drums", "guitar", "bass"] as const) {
      assert.equal(pose(id, -0.1), null);
      assert.equal(pose(id, 1.6), null);
      for (const t of [0.001, 1.599]) {
        const { lean, nod, light, dip } = pose(id, t);
        assert.ok(Math.abs(lean) + Math.abs(nod) + light + dip < 0.001);
      }
    }
  });

  it("answers half a beat later, including when playback speed changes", () => {
    const cue = { id: "drums", time: 1, partner: "keys" } as const;
    for (const speed of [0.5, 1, 1.25]) {
      assert.equal(signaturePose("keys", cue, 1.24, speed, 120), null);
      assert.ok(signaturePose("keys", cue, 1.26, speed, 120));
      assert.equal(signaturePose("bass", cue, 1.26, speed, 120), null);
      assert.ok(signaturePose("drums", cue, 1.24, speed, 120));
    }
    const answer = signaturePose("keys", cue, 1.6, 1, 120)!;
    assert.ok(answer.right > answer.left && answer.light < 1);
    assert.deepEqual(signaturePose("drums", { ...cue, partner: "drums" }, 1.5, 1, 120),
      signaturePose("drums", cue, 1.5, 1, 120));
  });

  it("keeps the original playing data and freezes the gesture on pause", () => {
    const state = { ...frame("keys", 53), signature: { time: 0.5, id: "keys" as const } };
    const keys = bandMotion(state, "keys", 2)!;
    assert.ok(keys.move && keys.left === 1 && keys.impact === 1);
    assert.deepEqual(bandMotion({ ...state, status: "paused", now: 400 }, "keys", 2), keys);
    assert.deepEqual(bandMotion({ ...state, signature: { ...state.signature, time: 0.75 }, speed: 0.5 }, "keys", 2), keys);
    assert.equal(bandMotion({ ...state, demo: true }, "keys", 2)?.move, null);
    assert.equal(bandMotion({ ...state, reduced: true }, "keys", 2), null);
    assert.equal(bandMotion({ ...state, feel: withPreset("calm") }, "keys", 2), null);
  });
});
