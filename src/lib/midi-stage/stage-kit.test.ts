import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { kitHit, renderKit } from "./stage-kit.ts";

function energy(samples: Float32Array, start = 0, end = samples.length) {
  let sum = 0;
  for (let i = start; i < end; i++) sum += samples[i] ** 2;
  return sum;
}

describe("stage drum kit", () => {
  it("keeps the sample bank bounded across velocities, pitches and repeated takes", () => {
    const keys = new Set<string>();
    for (let pitch = 0; pitch < 128; pitch++) {
      let previous = 0;
      for (let velocity = 0; velocity < 128; velocity++) {
        const hit = kitHit(pitch, velocity);
        assert.ok(velocity ? hit.level > previous : hit.level === 0);
        assert.ok(hit.level <= 0.64 && Math.abs(hit.pan) <= 0.4);
        assert.ok(hit.rate > 0.7 && hit.rate < 1.5);
        previous = hit.level;
        keys.add(hit.key);
      }
    }
    assert.ok(keys.size <= 16);
    let bytes = 0;
    for (const key of keys) {
      const pcm = renderKit(key, 48000);
      assert.deepEqual(renderKit(key, 48000), pcm);
      bytes += pcm.byteLength;
    }
    assert.ok(bytes < 2 * 1024 * 1024);
  });

  it("starts promptly, retains dynamics headroom and tapers every voice to silence", () => {
    for (const rate of [8000, 44100, 48000, 96000]) {
      for (const pitch of [36, 37, 38, 39, 42, 45, 46, 49, 51, 53]) {
        const hit = kitHit(pitch, 111);
        const pcm = renderKit(hit.key, rate);
        assert.ok(pcm[0] === 0 && pcm.at(-1) === 0);
        assert.ok(energy(pcm, 0, Math.floor(0.002 * rate)) > 0.01);
        let peak = 0;
        for (const x of pcm) peak = Math.max(peak, Math.abs(x));
        assert.equal(peak, 1);
        const last = energy(pcm, pcm.length - Math.floor(0.012 * rate));
        assert.ok(last < 0.0001 * energy(pcm), hit.key);
      }
    }
  });

  it("separates the two hat closures from open hats, ride bells and cymbal swells", () => {
    assert.equal(kitHit(42, 80).hat, "closed");
    assert.equal(kitHit(44, 80).hat, "closed");
    assert.equal(kitHit(46, 80).hat, "open");
    assert.equal(kitHit(49, 80).hat, undefined);
    assert.notEqual(kitHit(51, 100).key, kitHit(53, 100).key);
    const tail = (pitch: number, from: number) => {
      const pcm = renderKit(kitHit(pitch, 100).key, 48000);
      return energy(pcm, from * 48000) / energy(pcm);
    };
    assert.ok(tail(46, 0.1) > 10 * tail(42, 0.1));
    assert.ok(tail(49, 0.5) > 2 * tail(51, 0.5));
  });

  it("changes the attack with force and tunes the six toms from floor to rack", () => {
    const change = (pitch: number, velocity: number) => {
      const pcm = renderKit(kitHit(pitch, velocity).key, 48000);
      let sum = 0;
      for (let i = 1; i < pcm.length; i++) sum += (pcm[i] - pcm[i - 1]) ** 2;
      return sum / energy(pcm);
    };
    assert.ok(change(36, 110) > 2 * change(36, 50));
    assert.ok(change(38, 110) > 10 * change(36, 110));
    assert.notEqual(kitHit(38, 40).key, kitHit(38, 115).key);
    const toms = [41, 43, 45, 47, 48, 50].map(p => kitHit(p, 100));
    for (let i = 1; i < toms.length; i++) {
      assert.equal(toms[i].key, toms[0].key);
      assert.ok(toms[i].pan > toms[i - 1].pan && toms[i].rate > toms[i - 1].rate);
    }
  });
});
