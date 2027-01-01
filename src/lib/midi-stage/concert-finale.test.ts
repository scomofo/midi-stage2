import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandMotion } from "./band-motion.ts";
import { makeCopperWire } from "./band-songs.ts";
import { replayFrame } from "./cinematic-stage.ts";
import { ConcertPerformance } from "./concert-direction.ts";
import { beginFinale, endingFrame, FINISH_GRACE, sampleFinale } from "./concert-finale.ts";
import { drumPivots } from "./drum-performance.ts";
import { defaultPlayers, Judge, makeChart } from "./engine.ts";
import { withPreset } from "./feel.ts";
import type { DrawState } from "./renderer.ts";
import { INSTRUMENTS, type Instrument } from "./types.ts";

const take = { demo: false, practice: false, reduced: false, feel: withPreset("house"), hits: 12, accuracy: 90 };
const plan = beginFinale(take, 10)!;
const at = (age: number) => sampleFinale(plan, 10 + age, take)!;
const song = makeCopperWire("expert");

function stage(speed = 1): DrawState {
  return {
    ...take, song, speed, t: song.duration, now: 10, status: "ready",
    players: defaultPlayers().map(p => ({ ...p, enabled: p.id === "drums" })),
    judges: new Map(), strikes: {}, energy: .6, trauma: .2, bloom: .4, combo: 12, overdriveActive: true,
    particles: [], flashes: [{ player: "drums", lane: 4, kind: "hit", until: 10.1 }], callouts: [], pressed: new Map(),
  };
}

function pose(state: DrawState, age: number, id: Instrument) {
  const frame = endingFrame(state, at(age));
  return bandMotion(frame, id, frame.t * frame.song.bpm / 60)!;
}

describe("concert finale", () => {
  it("respects presentation settings at the cut and while holding the shot", () => {
    for (const settings of [{ reduced: true }, { feel: withPreset("calm") },
      { feel: { ...take.feel, tour: false } }, { feel: { ...take.feel, camera: false } }]) {
      const disabled = { ...take, ...settings };
      assert.equal(beginFinale(disabled, 10), undefined);
      assert.equal(sampleFinale(plan, 11, disabled), undefined);
    }
    assert.equal(beginFinale({ ...take, practice: true }, 10), undefined);
    assert.equal(beginFinale({ ...take, hits: 0 }, 10), undefined);
    assert.ok(beginFinale({ ...take, hits: 0, demo: true }, 10));
  });

  it("starts on the first frame even with an early RAF stamp and ends after 2.25 real seconds", () => {
    assert.deepEqual(at(-.008), at(0));
    assert.equal(at(0).response, 0);
    assert.equal(at(1.7).fade, 0);
    assert.ok(at(2.24).fade > .99);
    assert.equal(sampleFinale(plan, 12.25, take), undefined);
    assert.equal(sampleFinale(plan, 90, take), undefined);
    for (const speed of [.5, 1, 1.25]) {
      const frame = endingFrame(stage(speed), at(1));
      assert.equal(frame.t, song.duration + (FINISH_GRACE + 1) * speed);
    }
  });

  it("scales applause with the completed performance and gives demos a consistent response", () => {
    const level = (accuracy: number, demo = false) => {
      const cue = beginFinale({ ...take, accuracy, demo }, 10)!;
      const frame = endingFrame(stage(), sampleFinale(cue, 11, take)!);
      return frame.applause!.level;
    };
    assert.ok(0 < level(10) && level(10) < level(60) && level(60) < level(100));
    assert.equal(level(100), 1);
    assert.equal(level(0, true), level(100, true));
  });

  it("lets Jules look up first and Dex last, keeping the seated rigs planted", () => {
    for (const speed of [.5, 1.25]) {
      const state = stage(speed);
      const audience = (id: Instrument) => pose(state, .45, id).portrait!.audience;
      assert.ok(audience("guitar") > audience("keys") && audience("keys") > audience("bass"));
      assert.ok(audience("bass") > 0 && audience("drums") === 0);
      for (const id of INSTRUMENTS) {
        const bow = pose(state, 1.12, id);
        assert.equal(bow.portrait!.audience, 1);
        assert.ok(bow.portrait!.thanks!.drop > 0);
        if (id === "keys" || id === "drums") assert.equal(bow.dip, 0);
        else assert.ok(bow.dip > 0);
        assert.equal(pose(state, 2, id).portrait!.thanks!.smile, 1);
        assert.deepEqual(pose(state, 1.12, id), bow);
      }
    }
  });

  it("draws the hat hand in and lets both sticks settle clear of the tom", () => {
    const state = stage();
    const before = pose(state, 0, "drums").drumPose!;
    assert.ok(before[0].dx < 0);
    for (const age of [.9, 1.3, 1.8, 2.2]) {
      const arms = pose(state, age, "drums").drumPose!;
      const tips = arms.map((arm, i) => drumPivots[i].ex + arm.x + arm.dx + Math.cos(arm.angle) * arm.length);
      assert.ok(arms[0].dx > 0 && arms[1].dx < 0);
      assert.ok(tips[0] > 315 && tips[0] < tips[1] && tips[1] < 440);
      for (const arm of arms) assert.ok(Math.abs(arm.palm - arm.bend) < .1);
    }
  });

  it("releases a played crash without inventing a missed one or altering the completed take", () => {
    for (const played of [false, true]) {
      const state = stage();
      const player = state.players.find(p => p.enabled)!;
      const last = song.duration - .01;
      state.song = { ...song, parts: song.parts.filter(p => p.type === "drums").map(p => ({ ...p,
        notes: [1, last].map(time => ({ time, pitch: 49, duration: .01, velocity: 110 })),
      })) };
      const performance = new ConcertPerformance();
      const judge = new Judge(makeChart(state.song, player), {
        difficulty: "expert", speed: 1, drums: true,
        onJudge: ({ grade, note }, t) => performance.play("drums", t, 1, grade, note!.pitch, note!.lane, false),
      });
      state.judges.set("drums", judge);
      state.strikes = performance.strikes;
      judge.hit(1, 4);
      if (played) judge.hit(last, 4);
      const result = judge.finish(song.duration + 1);
      assert.equal(result.miss, played ? 0 : 1);
      const snapshot = () => structuredClone({ ...state, judges: [judge.stats, judge.notes] });
      const before = snapshot();
      const frame = endingFrame(state, at(0));
      assert.equal(frame.status, "playing");
      assert.equal(frame.combo, 0);
      assert.deepEqual(frame.flashes, []);
      assert.equal(frame.overdriveActive, false);
      assert.equal(pose(state, 0, "drums").ringR !== 0, played);
      for (const age of [0, .1, .5, 1.5, 2.24]) assert.equal(pose(state, age, "drums").impact, 0);
      assert.equal(pose(state, .5, "drums").ringR, 0);
      assert.deepEqual(snapshot(), before);
    }
  });

  it("holds a director wide and preserves a manually selected lens", () => {
    const state = { ...stage(), demo: true };
    for (const bandView of ["director", "band", "kit", ...INSTRUMENTS] as const) {
      const shot = (age: number) => replayFrame(1440, 900, endingFrame({ ...state, bandView }, at(age)));
      const first = shot(0);
      assert.equal(first.close, bandView !== "director" && bandView !== "band");
      assert.deepEqual(first, replayFrame(1440, 900, { ...state, bandView, overdriveActive: false }));
      assert.deepEqual(shot(2.1), first);
    }
  });
});
