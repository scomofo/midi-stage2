import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeCopperWire } from "./band-songs";
import { VENUES } from "./career";
import { concertCue } from "./concert-cues";
import { concertLighting } from "./concert-lighting";
import { withPreset, type HeadCue } from "./feel";
import { faceSize } from "./front-portrait";
import { incident, playerLight, tourTruss } from "./performance-light";
import { reflection } from "./portrait-light";

const song = makeCopperWire("expert");
function truss(t: number, room = 1, heads: HeadCue = "fan", lights = .78) {
  const state = { song, t, reduced: false, activeVenue: VENUES[room], concertEnergy: .6,
    feel: { ...withPreset("house"), heads, lights } };
  const cue = concertCue(song, t, false);
  return tourTruss(state, cue, concertLighting(state, cue));
}

describe("performance lighting", () => {
  it("projects the visible truss onto both sides of the stage at the correct depth", () => {
    const rig = truss(71.12);
    const beam = rig.lamps.find(lamp => lamp.amount > 0 && !lamp.side && lamp.x !== lamp.aim)!;
    const one = { ...rig, lamps: [beam] };
    const x = (beam.x + beam.aim) / 2, y = (beam.y + 425) / 2;
    const middle = incident(one, x, y);
    const opposite = incident({ ...rig, lamps: [{ ...beam, side: 1 }] }, 1440 - x, y);
    assert.ok(middle.left > 0 && middle.right === 0);
    assert.ok(Math.abs(middle.left - opposite.right) < 1e-10);
    assert.ok(incident(one, x + beam.width, y).left < middle.left);
    assert.equal(incident(one, x, beam.y - 1).left, 0);
    assert.equal(incident(one, x, 425).left, 0);
    assert.ok(incident(one, x - 12, y).moment > 0 && incident(one, x + 12, y).moment < 0);
  });

  it("reproduces the same wash after a seek, with a separate reflection at instrument height", () => {
    const dex = (t: number, room: number) => playerLight(truss(t, room), 616, 184, 224, .43, 0, 0);
    const palettes = new Set<string>();
    for (const [room] of VENUES.entries()) {
      const atCrash = dex(71.12, room);
      palettes.add(atCrash.edge + atCrash.fill);
      // The outdoor sun stays behind Dex. The moving fixtures there
      // sweep past the wings, outside the kit at both sample times.
      const spill = (t: number) => truss(t, room).lamps.filter(l => l.amount > 0).map(l => l.aim);
      assert.notDeepEqual(spill(71.12), spill(71.9));
      if (VENUES[room].id === "neon-club") assert.notDeepEqual(atCrash, dex(71.9, room));
      assert.deepEqual(dex(71.12, room), atCrash);
      for (const value of [atCrash.left, atCrash.right, atCrash.glint, atCrash.key, atCrash.shade]) {
        assert.ok(value >= 0 && value <= 1);
      }
    }
    assert.equal(palettes.size, 5);
    const rig = truss(71.12);
    const raised = playerLight(rig, 616, 184, 168, .43, 0, 0);
    const lowered = playerLight(rig, 616, 184, 320, .43, 0, 0);
    assert.equal(raised.left, lowered.left);
    assert.notEqual(raised.glint, lowered.glint);
    assert.ok(playerLight(rig, 616, 184, 168, .43, 0, 1).key > raised.key);
  });

  it("parks moving heads and extinguishes both banks and highlights with lights off", () => {
    for (const [room] of VENUES.entries()) {
      for (const t of [1, 63, 71.12, song.duration - .2]) {
        const parked = truss(t, room, "park");
        assert.ok(parked.lamps.every(lamp => lamp.x === lamp.aim));
        const off = truss(t, room, "cross", 0);
        const p = playerLight(off, 398, 190, 234, .82, 1, 0);
        assert.equal(p.left + p.right + p.key + p.glint + p.shade, 0);
      }
    }
  });

  it("keeps reflected colour inside the silhouette and on the edge facing the lamp", () => {
    const data = new Uint8ClampedArray(faceSize * faceSize * 4);
    const pixel = (x: number, y: number) => (y * faceSize + x) * 4;
    for (let y = 44; y < 133; y++) for (let x = 44; x < 128; x++) {
      data.set([120, 94, 70, 255], pixel(x, y));
    }
    const left = new Uint8ClampedArray(data.length);
    const right = new Uint8ClampedArray(data.length);
    reflection("drums", data, left, -1, "#fb487c");
    reflection("drums", data, right, 1, "#3de9ec");
    const l = pixel(44, 72), r = pixel(127, 72);
    assert.ok(left[l+3] > right[l+3] && right[r+3] > left[r+3]);
    assert.deepEqual([...left.slice(l, l+3)], [251, 72, 124]);
    assert.deepEqual([...right.slice(r, r+3)], [61, 233, 236]);
    for (let i = 3; i < data.length; i += 4) {
      assert.ok(left[i] <= data[i] && right[i] <= data[i]);
    }
  });
});
