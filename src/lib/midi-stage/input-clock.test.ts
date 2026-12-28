import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AudioEngine } from "./audio.ts";
import { inputStamp, TapClock } from "./input-clock.ts";

const physical = (timeStamp: number) => ({ isTrusted: true, timeStamp });

describe("stage input clock", () => {
  it("accepts a queued event only during the current transport and within 250 ms", () => {
    assert.equal(inputStamp(physical(917), 850, 1000), 917);
    assert.equal(inputStamp(physical(850), 850, 1000), 850);
    assert.equal(inputStamp(physical(849), 850, 1000), null);
    assert.equal(inputStamp(physical(750), 0, 1000), 750);
    assert.equal(inputStamp(physical(749), 0, 1000), null);
  });

  it("uses dispatch time for polling, synthetic events and incompatible timestamps", () => {
    assert.equal(inputStamp(undefined, 850, 1000), 1000);
    assert.equal(inputStamp({ isTrusted: false, timeStamp: 911 }, 850, 1000), 1000);
    for (const stamp of [0, -1, NaN, Infinity, 1e12, 1001]) {
      assert.equal(inputStamp(physical(stamp), 850, 1000), 1000);
    }
  });

  it("maps contact to audible song time, including count-in and practice speed", t => {
    t.mock.method(performance, "now", () => 1000);
    const audio = new AudioEngine();
    const stamp = 925;
    audio.ctx = {
      getOutputTimestamp: () => ({ contextTime: 13.05, performanceTime: stamp + 50 }),
    } as unknown as AudioContext;
    for (const speed of [0.5, 1, 1.25]) {
      audio.speed = speed;
      audio.origin = 10;
      assert.equal(audio.inputAt(physical(stamp)), 3 * speed);
      audio.origin = 14;
      assert.equal(audio.inputAt(physical(stamp)), -speed);
    }
  });

  it("uses output latency once when the platform lacks output timestamps", t => {
    t.mock.method(performance, "now", () => 1000);
    const audio = new AudioEngine();
    audio.ctx = { currentTime: 10.1, outputLatency: 0.03, baseLatency: 0.02 } as AudioContext;
    audio.origin = 9;
    assert.ok(Math.abs(audio.inputAt(physical(930))! - 1) < 1e-8);
    assert.equal(audio.inputAt(physical(710)), null);
  });
});

describe("Soundcheck browser measurements", () => {
  it("keeps the original tap stamp separate from delivery delay", () => {
    const clock = new TapClock(900);
    assert.deepEqual(clock.read(physical(925.5), 1000), { stamp: 925.5, gapMs: 74.5 });
    assert.deepEqual(clock.read(physical(1000), 1000), { stamp: 1000, gapMs: 0 });
    assert.equal(clock.read(physical(899), 1000), null);
    assert.equal(clock.read(physical(925), 1176), null);
  });

  it("does not report zero delay when the event clock is unavailable", () => {
    const clock = new TapClock(900);
    for (const event of [undefined, { isTrusted: false, timeStamp: 1000 },
      physical(0), physical(NaN), physical(1001), physical(1e12)]) {
      assert.deepEqual(clock.read(event, 1000), { stamp: 1000, gapMs: null });
    }
  });

  it("measures consecutive gamepad reads without subtracting the interval from the tap", () => {
    const clock = new TapClock(900);
    clock.poll(905);
    assert.deepEqual(clock.read(undefined, 906), { stamp: 906, gapMs: null });
    clock.poll(921);
    clock.poll(954);
    assert.deepEqual(clock.read(undefined, 955), { stamp: 955, gapMs: 33 });
    clock.poll(970.5);
    assert.deepEqual(clock.read(undefined, 971), { stamp: 971, gapMs: 16.5 });
    const retry = new TapClock(972);
    retry.poll(980);
    assert.equal(retry.read(undefined, 981)?.gapMs, null);
  });
});
