import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { knockBuffer } from "./door-knock.ts";

// No playback or wall clock: only the context's sample rate and PCM storage.
function context(sampleRate = 48000) {
  return {
    sampleRate,
    createBuffer(count: number, length: number, rate: number) {
      const channels = Array.from({ length: count }, () => new Float32Array(length));
      return { numberOfChannels: count, duration: length / rate, sampleRate: rate, getChannelData: (i: number) => channels[i] };
    },
  } as unknown as BaseAudioContext;
}

function energy(buffer: AudioBuffer, start = 0, end = buffer.duration) {
  const first = Math.floor(start * buffer.sampleRate), last = Math.floor(end * buffer.sampleRate);
  const sum = (data: Float32Array) => data.subarray(first, last).reduce((acc, x) => acc + x * x, 0);
  return sum(buffer.getChannelData(0)) + sum(buffer.getChannelData(1));
}

describe("backstage knock", () => {
  it("starts promptly, fades cleanly and stays below clipping for four simultaneous strikes", () => {
    for (const rate of [8000, 44100, 48000, 96000]) {
      const ctx = context(rate);
      for (const venue of ["direct", "garage", "neon-club", "music-hall", "amphitheater", "world-arena", "platinum"]) {
        const hit = knockBuffer(ctx, venue, venue !== "direct");
        assert.equal(hit.numberOfChannels, 2);
        assert.equal(hit.sampleRate, rate);
        assert.ok(hit.duration >= .12 && hit.duration <= .45);
        assert.ok(energy(hit, 0, .005) > .001);
        let peak = 0;
        for (const channel of [0, 1]) {
          const samples = hit.getChannelData(channel);
          assert.ok(samples[0] === 0 && samples.at(-1) === 0);
          for (const x of samples) peak = Math.max(peak, Math.abs(x));
        }
        assert.ok(peak > .2 && 4 * peak < .9, `${venue} at ${rate} Hz, peak ${peak}`);
      }
    }
  });

  it("uses the same dry contact on the road and returns to the garage for platinum", () => {
    const ctx = context();
    const dry = knockBuffer(ctx, "garage", false);
    const garage = knockBuffer(ctx, "garage", true);
    assert.ok(energy(dry, .06) < energy(dry) * .001);
    assert.notDeepEqual(dry.getChannelData(0), dry.getChannelData(1));
    for (const side of [0, 1]) {
      assert.deepEqual(knockBuffer(ctx, "world-arena", false).getChannelData(side), dry.getChannelData(side));
      assert.deepEqual(knockBuffer(ctx, "platinum", true).getChannelData(side), garage.getChannelData(side));
    }
  });

  it("adds more arrivals in the club, long hall reflections and a broad stadium stomp", () => {
    const ctx = context();
    const reply = (venue: string) => knockBuffer(ctx, venue, true);
    const garage = reply("garage"), club = reply("neon-club"), hall = reply("music-hall");
    const field = reply("amphitheater"), stadium = reply("world-arena");
    assert.ok(energy(club, .015, .05) > energy(garage, .015, .05));
    assert.ok(energy(hall, .16) > energy(field, .16));
    assert.ok(energy(field, .035, .08) > energy(club, .035, .08));
    assert.ok(energy(stadium, .06, .1) > energy(field, .06, .1));
    assert.ok(energy(stadium, .3) > 0);
  });
});
