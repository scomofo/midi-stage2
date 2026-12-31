import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandMotion } from "./band-motion.ts";
import { makeCopperWire } from "./band-songs.ts";
import { withPreset } from "./feel.ts";
import { exchangeAt, recognition } from "./stage-exchange.ts";
import { INSTRUMENTS, type Song } from "./types.ts";

describe("band cues", () => {
  const song = makeCopperWire("expert");
  const downbeat = song.sections.find(s => s.name === "DOUBLE TIME")!.time;

  it("lets Dex lead with his eyes, then turns Jules in time to answer", () => {
    const early = exchangeAt(song, downbeat - 1.12, 1, "drums")!;
    assert.ok(early.look > 0 && early.bend === 0);
    assert.equal(exchangeAt(song, downbeat - 1.12, 1, "guitar"), undefined);
    const cue = exchangeAt(song, downbeat - .16, 1, "drums")!;
    const answer = exchangeAt(song, downbeat - .16, 1, "guitar")!;
    assert.equal(cue.other, "guitar");
    assert.equal(answer.other, "drums");
    assert.ok(cue.look > .9 && answer.look < -.9);
    assert.ok(cue.nod > 0 && answer.nod < 0);
    assert.equal(exchangeAt(song, downbeat, 1, "keys"), undefined);
    assert.equal(exchangeAt(song, downbeat, 1, "bass"), undefined);
    assert.equal(exchangeAt(song, 80, 1, "guitar")?.other, "bass");
    assert.equal(exchangeAt(song, 80, 1, "bass")?.other, "guitar");
    assert.equal(exchangeAt(song, 81.5, 1, "guitar"), undefined);
  });

  it("staggers the weight shift and lets Dex see the reply", () => {
    assert.ok(exchangeAt(song, 79.93, 1, "guitar")!.sink > exchangeAt(song, 79.93, 1, "bass")!.sink);
    assert.ok(exchangeAt(song, 80.15, 1, "bass")!.sink > exchangeAt(song, 80.15, 1, "guitar")!.sink);
    assert.ok(exchangeAt(song, downbeat + .34, 1, "drums")!.look > .3);
  });

  it("answers a recovery with an active partner and leaves space for charted cues", () => {
    const recovery = { id: "bass" as const, time: 3 };
    const duet = { ...song, sections: [], beats: [], parts: song.parts.map(p => ({ ...p,
      notes: [{ time: 3, pitch: 48, velocity: 90, duration: .1 }],
    })) };
    for (const speed of [.5, 1, 1.25]) {
      const at = (age: number, id: "guitar" | "bass") =>
        recognition(duet, 3 + age * speed, speed, id, recovery);
      assert.equal(at(-.1, "guitar"), undefined);
      assert.ok(at(.26, "guitar")!.look > .9);
      assert.equal(at(.26, "bass"), undefined);
      const reply = at(.54, "bass")!;
      assert.equal(reply.other, "guitar");
      assert.ok(reply.look < -.9 && at(.54, "guitar")!.look > .9);
      assert.equal(at(1.2, "bass"), undefined);
      assert.deepEqual(at(.54, "bass"), reply);
    }
    const trio = { ...duet, parts: duet.parts.filter(p => p.type !== "guitar") };
    assert.equal(recognition(trio, 3.54, 1, "bass", recovery)?.other, "drums");
    const solo = { ...trio, parts: trio.parts.filter(p => p.type === "bass") };
    assert.equal(recognition(solo, 3.54, 1, "bass", recovery), undefined);
    assert.equal(recognition({ ...duet, matching: "rhythm" }, 3.54, 1, "guitar", recovery), undefined);
    for (const id of INSTRUMENTS) {
      assert.equal(recognition(song, 79, 1, id, { id: "bass", time: 78.5 }), undefined);
    }
  });

  it("uses an actual pickup and entrance, including on a tempo-changing import", () => {
    const duet: Song = { ...song, id: "duet", original: false, beats: [],
      sections: [{ time: 8, name: "Verse" }], tempoMap: [{ time: 0, bpm: 90 }, { time: 8, bpm: 140 }],
      parts: song.parts.filter(p => p.type === "keys" || p.type === "bass").map(p => ({ ...p,
        notes: [{ time: p.type === "keys" ? 7.85 : 8, pitch: 48, velocity: 90, duration: .1 }],
      })) };
    for (const speed of [.5, 1, 1.25]) {
      assert.equal(exchangeAt(duet, 8, speed, "keys")?.other, "bass");
      assert.equal(exchangeAt(duet, 8, speed, "bass")?.other, "keys");
      assert.equal(exchangeAt(duet, 8 + 1.42 * speed, speed, "keys"), undefined);
    }
    const noPickup = duet.parts.map(p => ({ ...p, notes: p.notes.map(n => ({ ...n, time: 8 })) }));
    const missing = duet.parts.map(p => p.type === "bass" ? { ...p, notes: [] } : p);
    for (const variant of [{ parts: missing }, { parts: noPickup }, { matching: "rhythm" as const }]) {
      for (const id of INSTRUMENTS) assert.equal(exchangeAt({ ...duet, ...variant }, 8, 1, id), undefined);
    }
  });

  it("reconstructs a paused glance and stick position from song time", () => {
    const t = downbeat - .23;
    const frame = { song, t, status: "playing", now: 1, speed: 1, demo: true, reduced: false,
      players: [], judges: new Map(), flashes: [], feel: withPreset("house") };
    const beat = t * song.bpm / 60;
    const pose = bandMotion(frame, "drums", beat);
    assert.ok(pose?.portrait?.look && pose.drumPose);
    bandMotion({ ...frame, t: 80 }, "drums", 144);
    assert.deepEqual(bandMotion({ ...frame, now: 792, status: "paused" }, "drums", beat), pose);
    assert.equal(bandMotion({ ...frame, reduced: true }, "drums", beat), null);
    assert.equal(bandMotion({ ...frame, feel: withPreset("calm") }, "drums", beat), null);
  });
});
