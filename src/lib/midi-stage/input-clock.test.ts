import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AudioEngine } from "./audio.ts";
import { inputStamp } from "./input-clock.ts";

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
