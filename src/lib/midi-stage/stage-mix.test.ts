import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { StageMix } from "./stage-mix.ts";

function setup() {
  const fades: number[][] = [];
  let disconnected = 0;
  const node = () => ({ connect() {}, disconnect() { disconnected++; } });
  const ctx = {
    currentTime: 1, sampleRate: 8000,
    createBuffer: (_channels: number, frames: number, hz: number) =>
      ({ duration: frames / hz, copyToChannel() {} }),
    createBiquadFilter: () => ({ ...node(), frequency: {}, Q: {} }),
    createConvolver: node,
    createGain: () => ({ ...node(), gain: { setTargetAtTime(...args: number[]) { fades.push(args); } } }),
  };
  const mix = new StageMix();
  const open = (venue: string) => mix.open(ctx as unknown as BaseAudioContext, {} as GainNode, venue);
  const close = (ringOut?: boolean) => mix.close(ctx as unknown as BaseAudioContext, ringOut);
  return { ctx, fades, disconnected: () => disconnected, open, close };
}

describe("stage room at the end of a take", () => {
  it("allows only an opted-in ending to decay for the venue's impulse duration", t => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const room = setup();
    room.open("garage");
    room.close(true);
    t.mock.timers.tick(360);
    assert.equal(room.disconnected(), 0);
    t.mock.timers.tick(100);
    assert.equal(room.disconnected(), 3);
    room.open("world-arena");
    room.close(true);
    t.mock.timers.tick(1800);
    assert.equal(room.disconnected(), 3);
    t.mock.timers.tick(200);
    room.close();
    assert.equal(room.disconnected(), 6);
    assert.deepEqual(room.fades, []);
  });

  for (const action of ["stop", "restart"]) {
    it(`cancels the detached room on ${action} without touching a new room`, t => {
      t.mock.timers.enable({ apis: ["setTimeout"] });
      const room = setup();
      room.open("world-arena");
      room.close(true);
      t.mock.timers.tick(250);
      room.ctx.currentTime = 1.25;
      if (action === "stop") room.close();
      else room.open("garage");
      assert.deepEqual(room.fades, [[0, 1.25, .006]]);
      if (action === "stop") room.open("garage");
      t.mock.timers.tick(60);
      assert.equal(room.disconnected(), 3);
      t.mock.timers.tick(2000);
      assert.equal(room.disconnected(), 3);
      room.close();
      assert.equal(room.fades.length, 2);
      t.mock.timers.tick(60);
      assert.equal(room.disconnected(), 6);
    });
  }
});
