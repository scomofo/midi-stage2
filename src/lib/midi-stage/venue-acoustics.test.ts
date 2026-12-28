import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { VENUES } from "./career.ts";
import { roomImpulse } from "./venue-acoustics.ts";

function energy(data: Float32Array) {
  let power = 0;
  for (const sample of data) power += sample * sample;
  return power;
}

// Difference energy highlights high frequencies independent of overall gain.
function brightness(data: Float32Array) {
  let power = 0;
  for (let i = 1; i < data.length; i++) power += (data[i] - data[i - 1]) ** 2;
  return power / energy(data);
}

describe("venue acoustics", () => {
  it("keeps the direct attack dry, the stereo field wide and the return level bounded at different rates", () => {
    for (const rate of [8000, 44100, 48000, 96000]) {
      let onset = 0;
      for (const { id } of VENUES) {
        const [left, right] = roomImpulse(id, rate);
        const first = left.findIndex(sample => sample !== 0);
        assert.ok(first > onset && first >= rate * .004 && first < rate * .033);
        assert.equal(first, right.findIndex(sample => sample !== 0));
        onset = first;
        assert.equal(left.length, right.length);
        assert.ok(left.length < 2 * rate);
        const l = Math.sqrt(energy(left)), r = Math.sqrt(energy(right));
        assert.ok(l >= .12 && l <= .28 && Math.abs(l - r) < .001);
        let shared = 0;
        for (let i = 0; i < left.length; i++) shared += left[i] * right[i];
        assert.ok(Math.abs(shared / (l * r)) < .35, id);
        assert.ok(left.at(-1) === 0 && right.at(-1) === 0);
      }
    }
  });

  it("leaves space between outdoor echoes and sustains the return in the hall and stadium", () => {
    const rate = 48000;
    const after = VENUES.map(({ id }) => {
      const [left] = roomImpulse(id, rate);
      const tail = left.subarray(.16 * rate);
      return energy(tail) / energy(left);
    });
    const [garage, club, hall, field, stadium] = after;
    assert.ok(garage < club && club < hall);
    assert.ok(field < .02 && hall > .15 && stadium > hall);
  });

  it("damps treble over time and rejects sub-bass rumble", () => {
    const rate = 48000;
    for (const { id } of VENUES) {
      for (const data of roomImpulse(id, rate)) {
        const early = data.subarray(0, data.length * .1);
        const late = data.subarray(data.length * .5);
        assert.ok(brightness(late) < .85 * brightness(early), id);
        // Magnitude of the wet response at 40 Hz.
        let sine = 0, cosine = 0;
        for (let i = 0; i < data.length; i++) {
          const phase = 2 * Math.PI * 40 * i / rate;
          sine += data[i] * Math.sin(phase);
          cosine += data[i] * Math.cos(phase);
        }
        assert.ok(Math.hypot(sine, cosine) < .055, id);
      }
    }
  });

  it("repeats the room on a seek and gives unknown venue IDs the garage response", () => {
    const saved = roomImpulse("world-arena", 44100);
    assert.deepEqual(roomImpulse("missing", 44100), roomImpulse("garage", 44100));
    assert.deepEqual(roomImpulse("world-arena", 44100), saved);
  });
});
