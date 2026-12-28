import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandAccent, bandMotion, signaturePose } from "./band-motion.ts";
import { ConcertPerformance } from "./concert-direction.ts";
import { defaultPlayers, Judge, makeChart } from "./engine.ts";
import { withPreset } from "./feel.ts";
import { TakeRecorder } from "./performance-take.ts";
import { ReplayTimeline } from "./replay-timeline.ts";
import { defaultStemMix } from "./stem-mix.ts";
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
  it("shifts weight across the strings players' stance and compresses after a real hit", () => {
    for (const id of ["guitar", "bass"] as const) {
      const state = frame(id, 50);
      const pose = bandMotion({ ...state, t: 1.125 }, id, 2.25)!;
      const miss = bandMotion({ ...state, strikes: {}, t: 1.125 }, id, 2.25)!;
      assert.ok(pose.sink > miss.sink + 6);
      assert.ok(pose.shift * bandMotion({ ...state, t: 2.125 }, id, 4.25)!.shift < 0);
      assert.deepEqual(bandMotion({ ...state, status: "paused", t: 1.125, now: 500 }, id, 2.25), pose);
      assert.deepEqual(bandMotion({ ...state, speed: 0.5, t: 1.0625 }, id, 2.25), pose);
      assert.equal(bandMotion({ ...state, reduced: true }, id, 2), null);
    }
    for (const id of ["keys", "drums"] as const) {
      const fixed = bandMotion(frame(id, 60), id, 2)!;
      assert.equal(fixed.shift, 0);
      assert.equal(fixed.sink, 0);
    }
  });

  it("releases the striking wrist independently on staccato keys", () => {
    const state = frame("keys", 54);
    const after = bandMotion({ ...state, t: 1.18 }, "keys", 2.36)!;
    assert.ok(after.reboundL > .99 && after.reboundR === 0 && after.left < .1);
    assert.equal(bandMotion({ ...state, t: 1.35 }, "keys", 2.7)!.reboundL, 0);
    state.strikes!.keys!.pitches = [54, 68];
    assert.equal(bandMotion({ ...state, t: 1.18 }, "keys", 2.36)!.reboundR, after.reboundL);
  });

  it("routes low and rack toms to separate sticks with independent rebounds", () => {
    for (const pitch of [41, 43]) {
      const state = frame("drums", pitch);
      const low = bandMotion(state, "drums", 2)!;
      assert.deepEqual([low.floorTom, low.tom, low.left, low.right], [1, 0, 0, 0]);
      const after = bandMotion({ ...state, t: 1.15 }, "drums", 2.3)!;
      assert.ok(after.reboundL > 0 && after.reboundR === 0 && after.floorTom === 0);
      state.strikes!.drums!.pitches = [pitch, 45];
      const both = bandMotion(state, "drums", 2)!;
      assert.deepEqual([both.floorTom, both.tom], [1, 1]);
    }
  });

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

describe("playing together", () => {
  it("approaches backing notes, waits for human input and centres both hands on a chord", () => {
    const state = frame("keys", 48);
    const chord = [48, 54, 69, 72];
    state.strikes!.keys!.pitches = chord;
    state.song = { ...song, parts: [{ ...song.parts[0],
      notes: chord.map(pitch => ({ time: 1, pitch, duration: 2, velocity: 100 })) }] };
    const before = { ...state, t: 0.94 };
    assert.equal(bandMotion(before, "keys", 1.88)!.travelL, 0);
    const prepare = bandMotion({ ...before, demo: true }, "keys", 1.88)!;
    assert.ok(prepare.travelL < 0 && prepare.travelR > 0 && prepare.impact === 0);
    const hit = bandMotion({ ...state, t: 1.09 }, "keys", 2.18)!;
    assert.deepEqual([hit.travelL, hit.travelR], [-0.5, 0.75]);
    const hold = bandMotion({ ...state, demo: true, t: 2.4 }, "keys", 4.8)!;
    assert.deepEqual([hold.travelL, hold.travelR], [hit.travelL, hit.travelR]);
    assert.equal(bandMotion({ ...state, demo: true, t: 3.2 }, "keys", 6.4)!.travelL, 0);
  });

  it("uses authored frets for identical pitches and carries the pick through contact", () => {
    const state = frame("guitar", 50);
    state.song = { ...song, guitarMode: "strings", parts: [{ ...song.parts[0], id: "guitar", type: "guitar",
      notes: [
        { time: 1, pitch: 50, duration: 0.4, velocity: 100, guitarPosition: { string: 4, fret: 0 } },
        { time: 1.5, pitch: 50, duration: 2, velocity: 100, guitarPosition: { string: 6, fret: 10 } },
      ] }] };
    const take = new ConcertPerformance();
    take.play("guitar", 1, 1, "perfect", 50, 2, false, 1);
    state.strikes = take.strikes;
    const at = (t: number) => bandMotion({ ...state, t }, "guitar", 2 * t)!;
    assert.equal(at(1).swing, 0);
    assert.ok(at(1.06).swing > 0.6);
    assert.equal(at(1.1).travelL, -1);
    take.play("guitar", 1.5, 1, "great", 50, 0, false, 1.5);
    assert.equal(at(1.5).travelL, -1);
    assert.ok(Math.abs(at(1.539).travelL) < 0.001);
    assert.equal(at(1.6).travelL, 1);
    state.replayHolds = [{ id: "guitar", pitch: 50, end: 3.5 }];
    assert.equal(at(3).travelL, 1);
  });

  it("continues a crash across a kick, distinguishes tom and snare and bounds stroke history", () => {
    const state = frame("drums", 49);
    const take = new ConcertPerformance();
    state.strikes = take.strikes;
    const strike = (time: number, pitch: number) => take.play("drums", time, 1, "perfect", pitch, 1, false, time);
    const at = (t: number) => bandMotion({ ...state, t }, "drums", 2 * t)!;
    strike(1, 49);
    assert.equal(at(1).ringR, 1);
    strike(1.06, 36);
    assert.ok(at(1.06).ringR < 0 && at(1.06).kick === 1 && at(1.06).reboundR > 0);
    strike(1.2, 45);
    assert.deepEqual([at(1.2).tom, at(1.2).snare], [1, 0]);
    assert.equal(at(1.61).ringR, 0);
    for (let i = 0; i < 100; i++) strike(2 + i / 50, 38);
    const history = take.strikes.drums!.recent!;
    assert.ok(history.length <= 12 && history.every(s => !("recent" in s)));
    strike(6, 42);
    assert.equal(take.strikes.drums!.recent, undefined);
    assert.equal(at(6).ringL, 1);
  });

  it("answers the recovering player in order without giving credit for an extra or someone else's note", () => {
    const take = new ConcertPerformance();
    take.play("keys", 0.3, 1, "miss", 60, 0, false);
    take.play("keys", 0.5, 1, "extra", 61, 1, false);
    take.play("bass", 0.8, 1, "great", 40, 0, false);
    assert.equal(take.recovery, undefined);
    take.play("keys", 1, 1, "good", 60, 0, false);
    assert.deepEqual(take.recovery, { time: 1, id: "keys" });
    const delta = (id: Instrument, t: number) => {
      const state = { ...frame("keys", 60), t };
      return bandMotion({ ...state, recovery: take.recovery }, id, 2)!.nod - bandMotion(state, id, 2)!.nod;
    };
    assert.ok(delta("keys", 1.1) < 0);
    assert.equal(delta("drums", 1.1), 0);
    assert.ok(delta("drums", 1.2) < 0 && delta("bass", 1.2) < 0);
    assert.equal(delta("guitar", 1.2), 0);
    assert.ok(delta("guitar", 1.33) < 0);
    assert.equal(delta("guitar", 2.1), 0);
    take.play("bass", 2, 1, "miss", 40, 0, false);
    take.play("bass", 6, 1, "great", 40, 0, false);
    assert.deepEqual(take.recovery, { time: 1, id: "keys" });
  });

  it("rebuilds the same ensemble accent and recovery from saved judgments after rewind", () => {
    const rec = new TakeRecorder();
    rec.judge("keys", 0.4, { grade: "miss", delta: 0 }, 0);
    rec.judge("keys", 1, { grade: "great", delta: 0, score: 75 }, 1);
    rec.attack("key", "keys", 1, 60, 100, 0.2);
    rec.boost(2);
    const timeline = new ReplayTimeline(rec.finish("band", song, "garage", 1, 75, defaultStemMix())!);
    const sample = (t: number) => ({ ...frame("keys", 60), ...timeline.sample(t) });
    const pose = (t: number) => bandMotion(sample(t), "bass", 2 * t)!;
    const response = pose(1.33);
    const lift = pose(2.51);
    assert.ok(lift.lean < bandMotion({ ...sample(2.51), crowdReaction: null }, "bass", 5.02)!.lean);
    assert.equal(sample(0.7).recovery, undefined);
    assert.deepEqual(pose(1.33), response);
    assert.deepEqual(pose(2.51), lift);
    assert.deepEqual(bandMotion({ ...sample(2.51), status: "paused", now: 45 }, "bass", 5.02), lift);
  });
});

describe("playing a phrase together", () => {
  const stage = { ...frame("keys", 53), strikes: {}, song: {
    ...song, sections: [{ time: 1, name: "Bridge" }],
    beats: [{ time: 0, bar: true }, { time: 1, bar: true }, { time: 3, bar: true }],
  } };
  const pose = (t: number, id: Instrument) => bandMotion({ ...stage, t }, id, t * 2)!;

  it("signals an entrance with the drummer, then drops and lifts both necks without playing a human part", () => {
    const early = { ...stage, t: .68 };
    const ghost = (id: Instrument) => bandMotion(early, id, 1.36, null)!;
    assert.ok(pose(.68, "drums").nod < ghost("drums").nod - .09);
    assert.deepEqual(pose(.68, "bass"), ghost("bass"));
    assert.equal(pose(1, "keys").impact, 0);
    for (const id of ["drums", "keys"] as const) assert.equal(pose(1.04, id).dip, 0);
    for (const id of ["guitar", "bass"] as const) {
      const drop = pose(1.04, id);
      assert.ok(drop.dip > 10 && drop.lean > pose(1.31, id).lean);
      assert.equal(drop.pick, 0);
      assert.equal(pose(1.31, id).dip, 0);
    }
    assert.equal(bandAccent({ ...stage, t: 3 }), null, "a bar with no attacks gets no cue");
    assert.equal(bandAccent({ ...stage, t: 1, status: "ready" }), null);
    assert.equal(bandAccent({ ...stage, t: 1, reduced: true }), null);
    assert.equal(bandAccent({ ...stage, t: 1, feel: withPreset("calm") }), null);
  });

  it("keeps time across a tempo change inside the pickup and follows real off-grid rhythm attacks", () => {
    const chart = { ...stage.song, tempoMap: [{ time: 0, bpm: 120 }, { time: .875, bpm: 90 }] };
    const at = (t: number) => bandAccent({ ...stage, t, song: chart })!;
    assert.equal(at(.75).phase, -.4375);
    assert.equal(at(1).phase, 0);
    assert.equal(at(1.25).phase, .375);
    const rhythm: Song = { ...chart, matching: "rhythm",
      parts: [{ ...chart.parts[0], notes: [{ ...chart.parts[0].notes[0], time: 1.12 }] }] };
    const shifted = bandAccent({ ...stage, t: 1.12, song: rhythm });
    assert.deepEqual(shifted, { phase: 0, force: 1 });
    assert.deepEqual(at(1), { phase: 0, force: 1 }, "a different chart with the same ID cannot change the pose");
  });

  it("acknowledges the featured musician on the first clap, then answers towards their side on the second", () => {
    const answer = (id: Instrument, player: Instrument, t: number, paused = false) => bandMotion({
      ...stage, t, ovation: { time: 1.8, id: player, beats: [2.1, 2.67, 3.02, 3.61] },
      status: paused ? "paused" : "playing", now: paused ? 723 : 0,
    }, id, t * 2)!;
    assert.deepEqual(answer("bass", "keys", 1.76), pose(1.76, "bass"));
    assert.ok(answer("keys", "keys", 2.1).nod < pose(2.1, "keys").nod - .2);
    assert.deepEqual(answer("bass", "keys", 2.1), pose(2.1, "bass"));
    const left = answer("guitar", "keys", 2.67);
    assert.ok(left.lean < 0 && left.dip > 0 && left.nod > 0);
    assert.ok(answer("guitar", "bass", 2.67).lean > 0);
    assert.deepEqual(answer("guitar", "keys", 3.12), pose(3.12, "guitar"));
    assert.deepEqual(answer("guitar", "keys", 2.67, true), left);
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
