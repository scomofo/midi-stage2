import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeCopperWire } from "./band-songs.ts";
import { activeTorso, jointOffset } from "./torso-turn.ts";
import { bandMotion } from "./band-motion.ts";
import { drumPivots, DrumPerformance } from "./drum-performance.ts";
import { defaultPlayers } from "./engine.ts";
import { withPreset } from "./feel.ts";

type Arms = ReturnType<DrumPerformance["pose"]>;

function play(age: number, pitches: number[], strength = 1, lean = 0, count = 1, chest = 0, twist = 0) {
  const drums = new DrumPerformance();
  for (const pitch of pitches) drums.note(age, pitch, count, 1, strength);
  return drums.pose(lean, 0, 0, chest, twist);
}

// Forward-transform the painted grip and tip into the stationary kit's plane.
function tip(arms: Arms, hand: 0 | 1, lean = 0, chest = 0) {
  const { ex, ey } = drumPivots[hand];
  const { x, y, dx: reachX, dy: reachY, angle, length } = arms[hand];
  const gripX = x + ex + reachX;
  const gripY = y + ey + reachY;
  const dx = gripX + length * Math.cos(angle) - 386;
  const dy = gripY + length * Math.sin(angle) - 411;
  return {
    x: 386 + dx * Math.cos(lean) - dy * Math.sin(lean),
    y: 411 + chest + dx * Math.sin(lean) + dy * Math.cos(lean),
  };
}

describe("Dex's sticks", () => {
  it("lands each tip on its own surface while the torso moves", () => {
    for (const [lean, chest] of [[-0.075, 14.52], [-0.075, -5.28], [0, 0], [0.075, -5.28], [0.075, 14.52]]) {
      for (const [pitches, lx, ly, rx, ry] of [
        [[36, 42, 38], 141, 318, 435, 433],
        [[41, 48], 249, 440, 485, 373],
        [[38, 51], 408, 434, 644, 323],
        [[49, 38], 408, 434, 652, 323],
      ] as [number[], number, number, number, number][]) {
        const arms = play(0, pitches, 1, lean, 1, chest);
        const left = tip(arms, 0, lean, chest), right = tip(arms, 1, lean, chest);
        assert.ok(Math.abs(left.x - lx) <= 3 && Math.abs(left.y - ly) < 0.001);
        assert.ok(Math.abs(right.x - rx) <= 3 && Math.abs(right.y - ry) < 0.001);
        assert.deepEqual(arms, play(0, [...pitches].reverse(), 1, lean, 1, chest));
      }
    }
  });

  it("counter-rotates the shoulders without moving either stick off the kit", () => {
    for (const lean of [-.075, .075]) {
      for (const pitches of [[42, 38], [38, 51], [41, 48], [49, 38]]) {
        const chest = 13;
        const facing = play(0, pitches, 1, lean, 1, chest);
        for (const twist of [-1, -.49, .49, 1]) {
          const turned = play(0, pitches, 1, lean, 1, chest, twist);
          for (const hand of [0, 1] as const) {
            const dy = turned[hand].shoulderY - facing[hand].shoulderY;
            assert.ok(dy * twist * (hand ? -1 : 1) > 0);
            const a = tip(facing, hand, lean, chest), b = tip(turned, hand, lean, chest);
            assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1e-8);
          }
        }
      }
    }
  });

  it("accelerates through a stronger preparation and releases the wrist before the elbow", () => {
    const snare = (age: number, strength = 1) => play(age, [38], strength);
    const y = (age: number, strength = 1) => tip(snare(age, strength), 1).y;
    assert.ok(y(-0.1) + 55 < y(-0.1, 0.25));
    assert.ok(y(-0.04) - y(-0.07) > y(-0.07) - y(-0.1));
    assert.ok(y(-0.015) > 425 && y(0) > y(-0.015) && y(0) > y(0.015));
    assert.ok(y(0.08) + 40 < y(0.08, 0.25));
    const early = snare(0.08)[1], late = snare(0.14)[1];
    assert.ok(late.angle < early.angle && late.bend > early.bend);
    assert.deepEqual(snare(0.5), play(0, []));
  });

  it("keeps a low ready position, ignores the pedal and varies repeated taps deterministically", () => {
    const ready = play(0, []);
    assert.deepEqual(play(0, [35, 36]), ready);
    assert.ok(tip(ready, 0).y > 260 && tip(ready, 1).y > 380);
    const taps = [1, 2, 3, 4, 5].map(count => {
      const arms = play(-0.09, [42], 0.8, 0, count);
      assert.deepEqual(arms, play(-0.09, [42], 0.8, 0, count));
      assert.deepEqual(arms[1], ready[1]);
      return tip(arms, 0).y;
    });
    assert.ok(Math.max(...taps) - Math.min(...taps) > 18);
  });

  it("carries a ride pattern between backbeats and keeps a rapid fill continuous", () => {
    const sample = (time: number) => {
      const drums = new DrumPerformance();
      const events = [[0, 38], [0, 51], [0.25, 51], [0.5, 38], [0.5, 51],
        [0.75, 48], [0.84, 47], [0.94, 41], [1, 49]];
      events.forEach(([t, pitch], i) => drums.note(time - t, pitch, i, 1, 0.82));
      return drums.pose(0, 0);
    };
    assert.ok(tip(sample(0.25), 0).x > 360);
    let previous = sample(-0.35);
    for (let frame = -349; frame < 1550; frame++) {
      const arms = sample(frame / 1000);
      for (const hand of [0, 1] as const) {
        const a = tip(previous, hand), b = tip(arms, hand);
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 10, `hand ${hand} jumped at ${frame} ms`);
      }
      previous = arms;
    }
  });

  it("leads a loud snare with the shoulder, then carries the weight after contact", () => {
    const arm = (age: number, velocity = 1) => play(age, [38], velocity)[1];
    const soft = arm(-0.13, 0.2), raised = arm(-0.13), hit = arm(0), follow = arm(0.066);
    assert.ok(raised.y + 14 < follow.y && raised.shoulderY + 9 < follow.shoulderY);
    assert.ok(raised.shoulderX > hit.shoulderX && hit.shoulderX > follow.shoulderX);
    assert.ok(follow.shoulderY > hit.shoulderY && follow.angle > hit.angle);
    assert.ok(Math.abs(soft.y - arm(0, 0.2).y) < 2);
    assert.ok(Math.abs(soft.angle - arm(0, 0.2).angle) > 0.6);
    assert.deepEqual(play(-0.13, [38])[0], play(0, [])[0]);
  });

  it("keeps the grip travelling while the snare rebounds and curls each trailing finger separately", () => {
    const at = (ms: number, power = 1) => play(ms / 1000, [38], power);
    const hand = (pose: Arms) => pose[1].y + pose[1].dy;
    assert.ok(hand(at(25)) > hand(at(0)));
    assert.ok(tip(at(25), 1).y < tip(at(0), 1).y - 15);
    assert.ok(Math.abs(hand(at(-100, .2)) - hand(at(0, .2))) < 7);
    const a = at(55)[1];
    assert.ok(Math.abs(a.ring - (a.spring + a.trail) / 2) > .025);
    assert.deepEqual(at(55), at(55));
  });

  it("projects the bead above the floor tom through vertical on accents and taps", () => {
    for (const lean of [-.075, 0, .075]) for (const strength of [.2, 1]) {
      for (let ms = -95; ms <= 140; ms += 5) {
        const arms = play(ms / 1000, [41], strength, lean, 1, 6, .7);
        const y = tip(arms, 0, lean, 6).y;
        assert.ok(ms ? y < 440 : Math.abs(y - 440) < 1e-8, `floor at ${ms} ms`);
        assert.ok(arms[0].length > 24);
      }
    }
  });

  it("keeps the stick clear of Dex’s moving jaw during the Copper Wire outro", () => {
    const song = makeCopperWire("expert");
    for (let ms = 105440; ms <= 105600; ms += 4) {
      const t = ms / 1000;
      const pose = bandMotion({
        t, now: t, speed: 1, status: "playing", demo: true, reduced: false,
        players: [], judges: new Map(), flashes: [], feel: withPreset("arena"), song,
      }, "drums", t * song.bpm / 60)!;
      const a = pose.drumPose![1];
      const turn = activeTorso("drums", pose.twist);
      const neck = turn ? jointOffset(turn, 385, 254) : { x: 0, y: 0 };
      const x = drumPivots[1].ex + a.x + a.dx - 385 - neck.x - 35 * Math.cos(pose.nod) + 18 * Math.sin(pose.nod);
      const y = drumPivots[1].ey + a.y + a.dy - 254 - neck.y - pose.headY - 35 * Math.sin(pose.nod) - 18 * Math.cos(pose.nod);
      const dx = Math.cos(a.angle), dy = Math.sin(a.angle);
      const nearest = Math.max(0, Math.min(a.length, -x * dx - y * dy));
      assert.ok(Math.hypot(x + nearest * dx, y + nearest * dy) > 16, `chin at ${ms} ms`);
    }
  });

  it("leads a crash with the elbow and follows through after the bead leaves the plate", () => {
    for (const count of [1, 2, 3]) {
      const at = (ms: number) => {
        const arms = play(ms / 1000, [49], 1, 0, count);
        const a = arms[1];
        return { elbow: a.y, grip: a.y + a.dy, bead: tip(arms, 1).y };
      };
      const prep = Array.from({ length: 51 }, (_, i) => at(-210 + i * 4));
      const highest = (key: keyof typeof prep[number]) => {
        const ys = prep.map(point => point[key]);
        return ys.indexOf(Math.min(...ys));
      };
      assert.ok(highest("elbow") < highest("grip"));
      assert.ok(highest("grip") + 4 < highest("bead"));
      const hit = at(0), follow = at(25);
      assert.ok(follow.bead < hit.bead - 10);
      assert.ok(follow.elbow > hit.elbow && follow.grip > hit.grip);
      assert.ok(at(100).grip < hit.grip);
      assert.deepEqual(at(0), hit);
    }
  });

  it("carries the hat and ride through the look-ahead without a second tap", () => {
    const gap = 60 / 108 / 2;
    for (const [pitch, hand] of [[42, 0], [51, 1]] as const) {
      const heights = Array.from({ length: 101 }, (_, i) => {
        const drums = new DrumPerformance();
        const t = gap * i / 100;
        drums.note(t, pitch, 1, 1, 1);
        drums.note(t - gap, pitch, 2, 1, 1);
        return tip(drums.pose(0, 0), hand).y;
      });
      const top = heights.indexOf(Math.min(...heights));
      assert.ok(top > 55 && top < 80);
      for (let i = 1; i < heights.length; i++) {
        const travel = (heights[i] - heights[i - 1]) * (i <= top ? -1 : 1);
        assert.ok(travel >= -.05, `extra dip on ${pitch} at ${i}%`);
      }
    }
  });

  it("keeps the sleeves attached through a crash and a two-handed fill", () => {
    const events = [[0, 49], [0.28, 48], [0.39, 41], [0.52, 38], [0.52, 51]];
    for (let frame = -30; frame < 150; frame++) {
      const drums = new DrumPerformance();
      events.forEach(([time, pitch], i) => drums.note(frame / 100 - time, pitch, i, 1, 1));
      const arms = drums.pose(0.075, 1);
      for (const hand of [0, 1] as const) {
        const { ex, ey, sx, sy } = drumPivots[hand];
        const { x, y, shoulderX, shoulderY } = arms[hand];
        const length = Math.hypot(ex + x - sx - shoulderX, ey + y - sy - shoulderY);
        assert.ok(Math.abs(length - Math.hypot(ex - sx, ey - sy)) < 1e-8);
      }
    }
  });

  it("bends the elbow ahead of the stick on repeated hat and ride accents", () => {
    for (const [pitch, hand] of [[42, 0], [51, 1]] as const) {
      const { sx, sy, ex, ey } = drumPivots[hand];
      const at = (time: number) => {
        const drums = new DrumPerformance();
        // Identical note variation isolates motion between the two contacts.
        for (const t of [0, .25]) drums.note(time - t, pitch, 1, 1, 1);
        const a = drums.pose(0, 0)[hand];
        const x = sx + a.shoulderX - ex - a.x, y = sy + a.shoulderY - ey - a.y;
        const opening = Math.acos((x * a.dx + y * a.dy) / (Math.hypot(x, y) * a.span));
        return { opening, roll: a.roll, angle: a.angle };
      };
      const contact = at(0), rebound = at(.125);
      assert.ok(contact.opening - rebound.opening > .15);
      assert.ok(Math.abs(contact.roll - rebound.roll) > .065);
      assert.ok(Math.abs(at(.1).roll - contact.roll) > Math.abs(at(.15).roll - contact.roll));
      assert.ok(Math.abs(at(.1).angle - contact.angle) < Math.abs(at(.15).angle - contact.angle));
      assert.deepEqual(at(.25), contact);
    }
  });

  it("holds the outside arm steady on soft ride taps", () => {
    const poses = Array.from({ length: 51 }, (_, frame) => {
      const drums = new DrumPerformance();
      for (let i = 0; i < 6; i++) drums.note(frame / 100 - i * 0.25, 51, i, 1, 0.28);
      return drums.pose(0, 0)[1];
    });
    const range = (key: "shoulderY" | "y" | "angle") => {
      const values = poses.map(arm => arm[key]);
      return Math.max(...values) - Math.min(...values);
    };
    assert.ok(range("shoulderY") < 0.5 && range("y") < 2 && range("angle") > 0.3);
  });

  it("links two taps with one rebound and abbreviates the lift for a fast double", () => {
    const heights = (gap: number) => Array.from({ length: 101 }, (_, i) => {
      const drums = new DrumPerformance();
      const t = gap * i / 100;
      drums.note(t, 38, 1, 1, .92);
      drums.note(t - gap, 38, 2, 1, .92);
      return tip(drums.pose(0, 0), 1).y;
    });
    const short = heights(.125), long = heights(.25);
    assert.ok(Math.min(...short) > Math.min(...long) + 30);
    for (const ys of [short, long]) {
      const peak = ys.indexOf(Math.min(...ys));
      assert.ok(peak > 30 && peak < 70);
      assert.ok(Math.abs(ys[0] - 433) < .001 && Math.abs(ys[100] - 433) < .001);
      // Allow subpixel compression into the head at impact. Any extra
      // visible reversal would create a false tap between the hits.
      let reversal = 0;
      for (let i = 1; i <= 100; i++) {
        reversal += Math.max(0, (ys[i] - ys[i - 1]) * (i <= peak ? 1 : -1));
      }
      assert.ok(reversal < 1);
    }
  });

  it("takes a quiet snare between ride notes with the waiting hand", () => {
    const gap = 60 / 108 / 4;
    const at = (t: number, hat = false, future = true) => {
      const drums = new DrumPerformance();
      drums.note(t, 51, 1, 1, .45);
      drums.note(t - gap, 38, 2, 1, .4);
      if (hat) drums.note(t - gap, 42, 2, 1, .4);
      if (future) drums.note(t - 2 * gap, 51, 3, 1, .6);
      return drums.pose(0, 0);
    };
    const hit = tip(at(gap), 0);
    assert.ok(Math.abs(hit.x - 408) <= 3 && Math.abs(hit.y - 434) < .001);
    assert.deepEqual(tip(at(gap, false, false), 0), hit);
    assert.ok(Math.abs(tip(at(gap, true), 1).y - 433) < .001);
    for (let i = 0; i <= 100; i++) {
      const ride = tip(at(i * 2 * gap / 100), 1);
      assert.ok(ride.x > 610 && ride.y <= 323.001);
    }
  });

  it("keeps the free hand inside after the floor tom as the ride takes over", () => {
    for (let ms = 200; ms < 650; ms += 5) {
      const drums = new DrumPerformance();
      const t = ms / 1000;
      drums.note(t, 41, 1, 1, .95);
      drums.note(t - .28, 49, 2, 1, 1);
      drums.note(t - .55, 51, 3, 1, .85);
      const arms = drums.pose(0, 0);
      assert.ok(arms[0].dx > 0 && tip(arms, 0).x > 290, `returned toward hat at ${ms} ms`);
    }
  });

  it("settles over the snare after the toms without swinging out to the old ride", () => {
    for (let ms = 100; ms < 500; ms++) {
      const drums = new DrumPerformance();
      drums.note(ms / 1000 + .4, 51, 1, 1, .5);
      drums.note(ms / 1000 + .14, 48, 2, 1, .65);
      drums.note(ms / 1000, 47, 3, 1, .7);
      assert.ok(tip(drums.pose(0, 0), 1).x < 450);
    }
  });

  it("prepares only the backing player, freezes a pause and respects quiet modes", () => {
    const state: Parameters<typeof bandMotion>[0] = {
      t: 0.84, now: 1, speed: 1, status: "playing", demo: false, reduced: false,
      players: [], judges: new Map(), flashes: [], feel: withPreset("house"),
      song: {
        id: "stage", original: true, name: "", subtitle: "", tag: "", art: "open",
        duration: 4, beats: [], sections: [], bpm: 120,
        parts: [{ id: "drums", type: "drums", name: "", channel: 9,
          notes: [{ time: 1, pitch: 49, duration: 0.1, velocity: 120 }] }],
      },
    };
    const view = (patch: Partial<typeof state>) => bandMotion({ ...state, ...patch }, "drums", 1.68)?.drumPose;
    const posing = view({});
    assert.ok(posing);
    assert.notDeepEqual(posing, play(0, []));
    const players = defaultPlayers().map(player => ({ ...player, enabled: player.id === "drums" }));
    assert.deepEqual(view({ players }), play(0, []));
    const strikes = { drums: { time: 1, pitch: 49, count: 1, lane: 0, grade: "perfect" as const } };
    assert.deepEqual(view({ players, strikes }), play(0, []));
    assert.notDeepEqual(view({ players, strikes, t: 1 }), play(0, []));
    assert.deepEqual(view({ status: "paused", now: 48 }), posing);
    assert.equal(view({ reduced: true }), undefined);
    assert.equal(view({ feel: withPreset("calm") }), undefined);
  });
});
