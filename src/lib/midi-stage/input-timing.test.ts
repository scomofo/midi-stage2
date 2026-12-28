import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultPlayers, Judge, makeChart, WINDOWS } from "./engine.ts";
import type { Difficulty, JudgeResult, Note, Song } from "./types.ts";

function note(time: number, pitch = 60, duration = 0.05): Note {
  return { time, pitch, duration, velocity: 90 };
}

function setup(notes: Note[], options: {
  difficulty?: Difficulty;
  speed?: number;
  maxInputDelayMs?: number;
  guitarMode?: Song["guitarMode"];
} = {}) {
  const { difficulty = "expert", speed = 1, maxInputDelayMs, guitarMode } = options;
  const type = guitarMode ? "guitar" : "keys";
  const player = defaultPlayers().find(p => p.id === type)!;
  const song: Song = {
    id: "timing", name: "Timing", subtitle: "", tag: "", art: "rehearsal", original: true,
    duration: 15, bpm: 120, beats: [], sections: [], guitarMode,
    parts: [{ id: type, type, name: type, channel: 1, notes }],
  };
  const events: JudgeResult[] = [];
  const times: number[] = [];
  const chart = makeChart(song, player);
  const judge = new Judge(chart, {
    difficulty, speed, maxInputDelayMs, drums: false,
    onJudge: (e, time) => { events.push(e); times.push(time); },
  });
  return { chart, judge, events, times };
}

describe("calibrated attacks", () => {
  it("records actual attack, hold break and extra times without applying calibration twice", () => {
    for (const speed of [0.5, 1, 1.25]) for (const offset of [-30, 50]) {
      const { judge, events, times } = setup([note(1, 60, 1)], { speed, maxInputDelayMs: Math.max(0, offset) });
      const attack = 1 + offset * speed / 1000;
      const release = attack + 0.5;
      assert.equal(judge.hit(attack, 0, "midi", 60, offset)?.grade, "perfect");
      judge.release("midi", release);
      judge.hit(2.5, 0, "midi", 60, offset);
      assert.deepEqual(events.map(e => e.grade), ["perfect", "release", "extra"]);
      assert.deepEqual(times, [attack, release, 2.5]);
    }
  });

  it("keeps late MIDI targets pending without widening the keyboard window", () => {
    const { judge } = setup([note(1)], { maxInputDelayMs: 150 });
    judge.tick(1.12);
    assert.equal(judge.hit(1.12, 0, "keyboard"), null);
    assert.equal(judge.stats.extra, 1);
    assert.equal(judge.stats.miss, 0);
    assert.equal(judge.hit(1.15, 0, "midi", 60, 150)?.grade, "perfect");
    assert.equal(judge.finish(1.15).miss, 0);
  });

  it("allows a later keyboard note to arrive first on the same lane", () => {
    const { judge } = setup([note(1), note(1.12)], { maxInputDelayMs: 150 });
    assert.equal(judge.hit(1.12, 0)?.time, 1.12);
    assert.equal(judge.hit(1.15, 0, "midi", 60, 150)?.time, 1);
    assert.equal(judge.stats.perfect, 2);
    assert.equal(judge.stats.miss, 0);
  });

  it("updates expiry when inputs connect or leave without resetting or restoring judged notes", () => {
    const { judge } = setup([note(1), note(2), note(3)], { speed: 0.5 });
    judge.tick(1.05);
    judge.setMaxInputDelayMs(150);
    assert.equal(judge.hit(1.075, 0, "late", 60, 150), null);
    judge.tick(2.05);
    assert.equal(judge.hit(2.075, 0, "late", 60, 150)?.grade, "perfect");
    judge.tick(3.05);
    assert.equal(judge.stats.miss, 1);
    judge.setMaxInputDelayMs(0);
    judge.tick(3.05);
    assert.equal(judge.stats.miss, 2);
    assert.equal(judge.stats.perfect, 1);
  });

  it("does not advance the shared clock for an early input or resurrect an expired target", () => {
    const { judge } = setup([note(1), note(1.15), note(2)]);
    assert.equal(judge.hit(1, 0, "early", undefined, -150)?.time, 1.15);
    assert.equal(judge.hit(1.01, 0)?.grade, "perfect");
    judge.tick(2.091);
    assert.equal(judge.stats.miss, 1);
    assert.equal(judge.hit(1.85, 0, "early", undefined, -150), null);
    assert.equal(judge.notes[2].state, 2);
  });

  it("applies signed real milliseconds at every grade edge and keeps corrected feedback", () => {
    for (const difficulty of ["chill", "standard", "expert"] as const) {
      for (const speed of [0.5, 1, 1.25]) for (const offset of [-150, 0, 87.5, 150]) {
        const options = { difficulty, speed, maxInputDelayMs: Math.max(0, offset) };
        const center = 1 + offset * speed / 1000;
        for (const sign of [-1, 1]) {
          for (const [index, grade] of ["perfect", "great", "good"].entries()) {
            const { judge, events } = setup([note(1)], options);
            const seconds = sign * WINDOWS[difficulty][index];
            const result = judge.hit(center + seconds * speed, 0, "test", undefined, offset);
            assert.equal(result?.grade, grade);
            assert.equal(result!.hitAt, center + seconds * speed, "the pop starts at the actual input");
            assert.ok(Math.abs(judge.stats.offsets[0] - seconds * 1000) < 1e-8);
            assert.equal(events[0].delta, judge.stats.offsets[0]);
          }
          const { judge } = setup([note(1)], options);
          const outside = center + sign * (WINDOWS[difficulty][2] * speed + 1e-6);
          assert.equal(judge.hit(outside, 0, "test", undefined, offset), null);
        }
      }
    }
  });

  it("expires a missed note just beyond the latest legal input and flushes the last pending head", () => {
    for (const speed of [0.5, 1.25]) {
      const { judge } = setup([note(1), note(2)], { speed, maxInputDelayMs: 150 });
      const deadline = 1 + (0.15 + WINDOWS.expert[2]) * speed;
      judge.tick(deadline);
      assert.equal(judge.stats.miss, 0);
      judge.tick(deadline + 1e-6);
      assert.equal(judge.stats.miss, 1);
      assert.equal(judge.finish(2).miss, 2);
      assert.equal(judge.finish(2).miss, 2);
    }
  });
});

describe("combos while a compensated target remains open", () => {
  function run(maxInputDelayMs: number, tail: Note[] = [note(9), note(9.12)]) {
    const group = setup([...Array.from({ length: 9 }, (_, i) => note(i)), ...tail], { maxInputDelayMs });
    for (let i = 0; i < 9; i++) group.judge.hit(i, 0);
    return group;
  }

  it("scores a keyboard streak after a gap exactly as it does without a delayed device", () => {
    const baseline = run(0), mixed = run(150);
    for (const { judge, events } of [baseline, mixed]) {
      judge.hit(9.12, 0);
      assert.equal(events.at(-1)?.score, 100);
      assert.equal(judge.stats.score, 1000);
      assert.equal(judge.stats.combo, 1);
      assert.equal(judge.stats.maxCombo, 9);
    }
    assert.equal(mixed.judge.stats.miss, 0);
    assert.deepEqual(mixed.judge.finish(10), baseline.judge.finish(10));
  });

  it("restores both multipliers and the next sustain when MIDI fills the gap", () => {
    const tail = [note(9), note(9.12, 60, 1)];
    const { judge, events } = run(150, tail);
    const keyboard = judge.hit(9.12, 0, "keyboard");
    assert.equal(keyboard?.holdMultiplier, 1);
    assert.equal(judge.hit(9.15, 0, "midi", 60, 150)?.hitAt, 9.15);
    assert.equal(keyboard?.holdMultiplier, 2);
    assert.equal(judge.stats.combo, 11);
    assert.equal(judge.stats.maxCombo, 11);
    assert.equal(judge.stats.score, 1300);
    assert.equal(events.length, 11, "a correction must not replay feedback");
    judge.release("keyboard", 10.12);
    assert.equal(judge.finish(11).score, 1400);
  });

  it("handles an early keyboard jumping over a pointer target without a positive device delay", () => {
    for (const recovery of [false, true]) {
      const { judge } = run(0);
      assert.equal(judge.hit(8.97, 0, "keyboard", undefined, -150)?.time, 9.12);
      assert.equal(judge.stats.combo, 1);
      assert.equal(judge.stats.maxCombo, 9);
      assert.equal(judge.stats.score, 1000);
      assert.equal(judge.stats.miss, 0);
      if (recovery) assert.equal(judge.hit(9, 0, "pointer")?.time, 9);
      judge.tick(9.1);
      assert.equal(judge.stats.miss, recovery ? 0 : 1);
      assert.equal(judge.stats.combo, recovery ? 11 : 1);
      assert.equal(judge.stats.score, recovery ? 1300 : 1000);
    }
  });

  it("preserves intervening Overdrive and a real break when a delayed note arrives", () => {
    const { judge } = run(150, [note(9), note(9.12), note(9.2)]);
    assert.ok(judge.triggerOverdrive());
    judge.hit(9.12, 0);
    judge.updateOverdrive(10);
    judge.hit(9.13, 1);
    judge.hit(9.15, 0, "midi", 60, 150);
    assert.equal(judge.stats.score, 900 + 200 + 400);
    assert.equal(judge.stats.maxCombo, 11);
    assert.equal(judge.stats.combo, 0);
    judge.hit(9.2, 0);
    assert.equal(judge.stats.combo, 1);
    assert.equal(judge.stats.score, 1600);
  });

  it("keeps a later run intact when one pending gap is filled and another expires", () => {
    for (const filled of [9, 9.04]) {
      const { judge } = run(150, [note(9), note(9.04, 64), note(9.14)]);
      judge.hit(9.14, 0);
      judge.hit(filled + 0.15, filled === 9 ? 0 : 1, "midi", filled === 9 ? 60 : 64, 150);
      judge.tick(9.29);
      assert.equal(judge.stats.miss, 1);
      assert.equal(judge.stats.maxCombo, filled === 9 ? 10 : 9);
      assert.equal(judge.stats.combo, filled === 9 ? 1 : 2);
      assert.equal(judge.stats.score, filled === 9 ? 1200 : 1100);
    }
  });
});

describe("per-note sustain timing", () => {
  it("uses the attacking device for focus-loss releases and raw song time for visual outcomes", () => {
    const { judge } = setup([note(1, 60, 1), note(1, 64, 1)], { maxInputDelayMs: 150 });
    judge.hit(1, 0, "keyboard");
    judge.hit(1.15, 1, "midi", 64, 150);
    judge.setMaxInputDelayMs(0);
    judge.tick(1.95);
    assert.equal(judge.notes[0].hold, "complete");
    assert.equal(judge.notes[1].hold, "held");
    for (const token of [...judge.held.keys()]) judge.release(token, 1.95);
    assert.deepEqual(judge.holdOutcomes.get(0), { time: 1.95, completed: true });
    assert.deepEqual(judge.holdOutcomes.get(1), { time: 1.95, completed: false });
    assert.equal(judge.activeHolds.size, 0);
    assert.equal(judge.stats.score, 250);
  });

  it("does not auto-complete another device's hold when matching an early attack", () => {
    const { judge } = setup([note(1, 60, 1), note(2, 64)]);
    judge.hit(1, 0, "keyboard");
    judge.hit(1.85, 1, "early", 64, -150);
    assert.equal(judge.stats.perfect, 2);
    assert.equal(judge.notes[0].hold, "held");
    judge.release("keyboard", 1.86);
    assert.equal(judge.stats.holdBreaks, 1);
  });

  it("preserves the release and auto-completion tolerances across input directions and speeds", () => {
    for (const speed of [0.5, 1, 1.25]) for (const offset of [-150, 150]) {
      const start = () => {
        const { judge } = setup([note(1, 60, 1)], { speed, maxInputDelayMs: Math.max(0, offset) });
        judge.hit(1 + offset * speed / 1000, 0, "held", 60, offset);
        return judge;
      };
      const releaseAt = 2 + (offset - 90) * speed / 1000;
      const early = start();
      early.release("held", releaseAt - 1e-6);
      assert.equal(early.stats.holdBreaks, 1);
      const manual = start();
      manual.release("held", releaseAt);
      assert.deepEqual(manual.holdOutcomes.get(0), { time: releaseAt, completed: true });

      const auto = start();
      const tickAt = 2 + (offset - 65) * speed / 1000;
      auto.tick(tickAt - 1e-6);
      assert.equal(auto.activeHolds.size, 1);
      auto.tick(tickAt);
      assert.deepEqual(auto.holdOutcomes.get(0), { time: tickAt, completed: true });
      assert.equal(start().finish(2).holds, 1);
    }
  });

  it("accepts octave doubles in corrected time without transferring the hold", () => {
    const { judge } = setup([note(1, 60, 1), note(1, 72, 1)], { maxInputDelayMs: 150 });
    const owner = judge.hit(1, 0, "low", 60);
    assert.equal(judge.hit(1.19, 0, "high", 72, 150), owner);
    judge.release("high", 1.2);
    assert.equal(owner?.hold, "held");
    judge.tick(1.94);
    assert.equal(owner?.hold, "complete");
    assert.equal(judge.stats.perfect, 1);
    assert.equal(judge.stats.extra, 0);
  });

  it("starts the hit animation on arrival but checks the first octave in corrected time", () => {
    const { judge } = setup([note(1, 60), note(1, 72)], { maxInputDelayMs: 150 });
    const owner = judge.hit(1.15, 0, "low", 60, 150);
    assert.equal(owner?.hitAt, 1.15);
    assert.equal(judge.hit(1.16, 0, "high", 72, 90), null);
    assert.equal(judge.hit(1.18, 0, "high", 72, 150), owner);
    assert.equal(judge.stats.perfect, 1);
    assert.equal(judge.stats.extra, 1);
  });
});

describe("guitar and automatic playback", () => {
  it("selects the correct same-pitch guitar target and keeps octave matching exact", () => {
    const { judge } = setup([
      { ...note(1, 45, 1), guitarPosition: { string: 6, fret: 5 } },
      { ...note(1.13, 45, 1), guitarPosition: { string: 5, fret: 0 } },
    ], { guitarMode: "strings", maxInputDelayMs: 150 });
    assert.equal(judge.hitPitch(1.15, 57, "wrong", 150), null);
    assert.equal(judge.hitPitch(1.15, 45, "one", 150)?.lane, 0);
    assert.equal(judge.hitPitch(1.28, 45, "two", 150)?.lane, 1);
    assert.equal(judge.stats.perfect, 2);
    judge.release("one", 2);
    judge.release("two", 2.28);
    assert.deepEqual(judge.notes.map(n => n.hold), ["broken", "complete"]);
  });

  it("chooses a whole chord in corrected time and applies the correction only once per fret", () => {
    const { judge } = setup([
      { ...note(1, 52, 1), arcadeFret: 0 },
      { ...note(1, 55, 1), arcadeFret: 1 },
      { ...note(1.13, 62, 1), arcadeFret: 4 },
    ], { guitarMode: "fret-strum", maxInputDelayMs: 150 });
    assert.deepEqual(judge.strum(1.15, [4], undefined, 150), []);
    assert.equal(judge.strum(1.15, [1, 0], lane => "fret" + lane, 150).length, 2);
    assert.equal(judge.strum(1.28, [4], undefined, 150).length, 1);
    assert.equal(judge.stats.perfect, 3);
    judge.release("fret0", 2);
    judge.release("fret1", 2.15);
    judge.release("strum:4", 2.28);
    assert.deepEqual(judge.notes.map(n => n.hold), ["broken", "complete", "complete"]);
  });

  it("leaves demo timing and the source chart untouched even with delayed devices available", () => {
    const { judge, chart } = setup([note(0, 60, 1), note(1, 64, 1)], { maxInputDelayMs: 150 });
    const before = structuredClone(chart);
    judge.advanceDemo(2, "keys");
    const result = judge.finish(2);
    assert.equal(result.perfect, 2);
    assert.equal(result.holds, 2);
    assert.deepEqual(result.offsets, [0, 0]);
    assert.deepEqual(chart, before);
  });
});
