import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Judge } from "./engine.ts";
import { TakeRecorder } from "./performance-take.ts";
import { ReplayTimeline } from "./replay-timeline.ts";
import { SoloRun, SOLOS } from "./solo.ts";
import { makeFirstRehearsal } from "./songs.ts";
import { defaultStemMix } from "./stem-mix.ts";
import { validTake } from "./take-store.ts";
import type { ChartNote, Difficulty, Instrument } from "./types.ts";

function rig(difficulty: Difficulty = "standard", partner?: Instrument, speed = 1, voices = 1) {
  const run = new SoloRun(difficulty, speed, partner);
  const notes: ChartNote[] = Array.from({ length: 16 * voices }, (_, id) => ({
    id, lane: id % voices, pitch: 60 + id % voices, time: (1 + Math.floor(id / voices)) * speed,
    velocity: 90, duration: .1, state: 0, hold: null,
  }));
  const judge = new Judge({ notes, lanes: [] }, {
    difficulty, speed, drums: false, maxInputDelayMs: 170,
    onJudge: ({ grade }, t) => { run.update(t, grade === "extra" ? "keys" : undefined); },
  });
  const stage = new Map<Instrument, Judge>([["keys", judge]]);
  judge.overdriveMeter = 30;
  const hit = (i: number, ms = 0, correction = 0) => {
    const n = judge.notes[i]!;
    judge.hit(n.time + ms * speed / 1000, n.lane, "key" + i, undefined, correction);
  };
  return { run, stage, judge, hit };
}

describe("taking a solo", () => {
  it("checks the actual meter, status and future targets before spending charge", () => {
    const { run, stage, judge } = rig();
    for (const t of [-1, NaN, 12]) assert.equal(run.call(stage, t), false);
    assert.equal(run.preview(stage, 12)?.status, "short");
    assert.equal(judge.overdriveMeter, 30);
    judge.overdriveMeter = 29.99;
    assert.equal(run.call(stage, 0), false);
    judge.overdriveMeter = 81;
    assert.ok(judge.triggerOverdrive());
    assert.equal(run.call(stage, 0), false);
    judge.overdriveActive = false;
    assert.ok(run.call(stage, 0));
    assert.equal(run.call(stage, 0), false);
    assert.equal(judge.overdriveMeter, 51);
    assert.equal(run.moments.length, 1);
  });

  it("keeps a real-time lead and respects input correction at every tempo", () => {
    for (const speed of [.5, .75, 1, 1.25]) {
      const { run, judge, stage, hit } = rig("standard", undefined, speed);
      assert.ok(run.call(stage, .55 * speed));
      assert.equal(run.frame(.6 * speed)?.marked.get(judge.notes[4]!), "perfect");
      for (let i = 0; i < 5; i++) hit(i, 145, 145);
      assert.equal(run.points, 1000);
      assert.equal(judge.stats.perfect, 5);
      assert.equal(judge.stats.score, 500);
      assert.equal(judge.overdriveActivated, false);
      assert.equal(run.frame(7.2 * speed), undefined);
    }
  });

  for (const difficulty of ["chill", "standard", "expert"] as const) {
    it("uses the inclusive grade boundary on every " + difficulty + " accent", () => {
      const { run, judge, stage, hit } = rig(difficulty);
      const rules = SOLOS[difficulty];
      assert.ok(run.call(stage, .1));
      assert.deepEqual([...run.frame(.1)!.marked.values()], rules.marks);
      rules.marks.forEach((mark, i) => hit(i, 1000 * judge.windows[mark === "perfect" ? 0 : mark === "great" ? 1 : 2]!));
      assert.equal(run.points, rules.bonus);
      run.update(10);
      assert.equal(run.report()?.wins, 1);
      assert.equal(run.points, rules.bonus);
      assert.equal(run.frame(10), undefined);
    });
  }

  it("requires every chord tone including the last star and keeps the base grade", () => {
    const { run, judge, stage, hit } = rig("standard", undefined, 1, 2);
    assert.ok(run.call(stage, .1));
    assert.equal(run.frame(.1)?.marked.size, 10);
    for (let i = 0; i < 9; i++) hit(i);
    assert.equal(run.frame(5)?.view.done, 4);
    hit(9, 46);
    assert.equal(judge.stats.great, 1);
    assert.equal(judge.stats.combo, 10);
    assert.equal(run.report()?.last.next, "perfect");
    assert.equal(run.report()?.last.reason, "timing");
    assert.equal(run.points, 0);
  });

  it("waits for all tails, including a held tone under later attacks", () => {
    for (const broken of [false, true]) {
      const { run, judge, hit, stage } = rig("standard", "bass", 1, 2);
      judge.notes[0]!.duration = 5;
      judge.notes[1]!.duration = .8;
      assert.ok(run.call(stage, .1));
      for (let i = 0; i < 10; i++) hit(i);
      assert.equal(run.points, 0);
      assert.equal(run.frame(5)?.view.next, "hold");
      judge.release("key0", broken ? 5.5 : 6);
      run.update(6);
      assert.equal(run.points, broken ? 0 : 1000);
      assert.equal(run.report()?.last.reason, broken ? "release" : undefined);
      assert.equal(run.report()?.assists, broken ? 0 : 1);
    }
  });

  it("fails only for the caller’s extras, missing attacks or a cut-off phrase", () => {
    for (const reason of ["extra", "miss", "end"]) {
      const { run, stage, judge } = rig();
      const other = rig().judge;
      other.overdriveMeter = 20;
      stage.set("bass", other);
      assert.ok(run.call(stage, .2));
      run.update(.6, "bass");
      assert.equal(run.playing, true);
      assert.equal(other.overdriveMeter, 20);
      if (reason === "extra") judge.hit(.7, 1);
      else if (reason === "miss") judge.tick(1.5);
      else run.update(.9, undefined, true);
      assert.equal(run.report()?.last.reason, reason);
      assert.equal(run.points, 0);
    }
  });

  it("charges the leading player, blocks a second part until the response ends and then reselects", () => {
    const { run, stage, judge } = rig();
    const other = rig().judge;
    other.overdriveMeter = 35;
    stage.set("bass", other);
    assert.ok(run.call(stage, 0));
    assert.equal(run.frame(0)?.id, "bass");
    assert.equal(other.overdriveMeter, 5);
    run.update(.25, "bass");
    assert.equal(run.call(stage, 2.24), false);
    assert.ok(run.call(stage, 2.25));
    assert.equal(run.frame(2.25)?.id, "keys");
    assert.equal(judge.overdriveMeter, 0);
    assert.equal(run.report()?.attempts, 2);
  });

  it("a paired player earns one bounded assist per qualifying win", () => {
    for (const partner of ["keys", "drums", "bass", "guitar", undefined] as const) {
      const { run, stage, judge, hit } = rig("standard", partner);
      judge.stats.combo = 7;
      assert.ok(run.call(stage, 0));
      for (let i = 0; i < 5; i++) hit(i);
      run.update(5.1);
      const assisted = !!partner && partner !== "bass";
      assert.equal(run.report()?.assists, +assisted);
      assert.equal(judge.overdriveMeter, assisted ? 27.5 : 17.5);
    }
    const { run, stage, judge, hit } = rig("standard", "keys");
    judge.overdriveMeter = 100;
    assert.ok(run.call(stage, .1));
    judge.overdriveMeter = 80;
    for (let i = 0; i < 5; i++) hit(i);
    assert.equal(judge.overdriveMeter, 100);
  });

  it("replays the partner response across backward seeks without creating a second award", () => {
    const song = makeFirstRehearsal();
    const { run, hit, stage } = rig("standard", "guitar");
    run.call(stage, .1);
    for (let i = 0; i < 5; i++) hit(i);
    const recorder = new TakeRecorder();
    recorder.attack("one", "keys", 1, 60, 90, .2);
    recorder.judge("keys", 1, { grade: "perfect", score: 100, delta: 0 }, 1);
    const take = recorder.finish("setup", song, "garage", 1, 1500, defaultStemMix(), "guitar", undefined, run.moments)!;
    const valid = () => validTake(take, "setup", song, 1, 1500);
    assert.ok(valid());
    const timeline = new ReplayTimeline(take);
    const win = timeline.sample(5.25);
    assert.equal(win.solo?.view.support, true);
    assert.equal(win.signature?.id, "guitar");
    assert.equal(timeline.sample(8).solo, undefined);
    assert.equal(timeline.sample(2.2).solo?.view.done, 2);
    assert.deepEqual(timeline.sample(5.25).solo, win.solo);
    assert.equal(timeline.sample(0).solo, undefined);
    assert.equal(run.points, 1000);
    take.solos![0]!.view.total = 99;
    assert.equal(valid(), false);
    delete take.solos;
    assert.ok(valid());
  });
});
