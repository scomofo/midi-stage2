import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandMotion } from "./band-motion.ts";
import { makeCopperWire } from "./band-songs.ts";
import { withPreset } from "./feel.ts";
import { playingWrist } from "./keyboard-hands.ts";
import { keyboardFinger, keyJoints, playingFingers } from "./keyboard-fingers.ts";

const digits = [0, 1, 2, 3, 4];

describe("Mira's hands", () => {
  it("keeps adjacent pads clear on a fast release and anchors full presses during preparation", () => {
    const dx = 3.44455, dy = -2.18775, roll = -.01411;
    const preparation = [.5047, .0002, .79355, .85598, .81266];
    for (const low of [true, false]) {
      for (const pressure of [[0, 0, 0, .0222, .0567], [0, 1, .18, 1, 0], [1, 1, 1, 1, 1]]) {
        const poses = playingFingers(low, pressure, dx, dy, roll, .8732, preparation);
        const pads = poses.map(p => keyJoints(low, p, dx, dy, roll).end);
        for (const i of digits) {
          const p = poses[i];
          if (pressure[i] === 1) assert.deepEqual([p.tipX, p.tipY], [p.keyX, p.keyY]);
          else assert.ok(p.tipY < p.keyY);
          if (!i) continue;
          const prev = poses[i - 1];
          assert.ok(p.tipX > prev.tipX);
          assert.ok(Math.hypot(p.tipX - prev.tipX, p.tipY - prev.tipY) >= pads[i].r + pads[i - 1].r);
        }
      }
    }
  });

  it("opens one thumb on each inside edge, behind the index knuckle and clear of its pad", () => {
    const left = keyboardFinger(true, 4, 0, 0, 0, 0);
    const right = keyboardFinger(false, 0, 0, 0, 0, 0);
    assert.ok(left.tipX < right.tipX);
    for (const low of [true, false]) {
      const hand = digits.map(i => keyboardFinger(low, i, 0, 0, 0, 0));
      const [thumb, index] = low ? hand.reverse() : hand;
      const inward = low ? 1 : -1;
      const spacing = Math.abs(thumb.keyX - index.keyX);
      assert.deepEqual(hand.filter(p => p.thumb), [thumb]);
      assert.ok(thumb.rootY < index.rootY && inward * (index.rootX - thumb.rootX) > 0);
      assert.ok(inward * (thumb.tipX - thumb.rootX) > 0);
      const gap = inward * (thumb.tipX - index.tipX);
      assert.ok(gap > .65 * spacing && gap < 1.15 * spacing);
      assert.ok(thumb.tipY < index.tipY);
    }
  });

  it("rotates free pads and knuckles as one hand while all ten contacts stay on their keys", () => {
    for (const low of [true, false]) for (const roll of [-.4, .23]) {
      const c = Math.cos(roll), s = Math.sin(roll);
      const rest = digits.map(i => keyboardFinger(low, i, 0, 0, 0, 0));
      const moved = digits.map(i => keyboardFinger(low, i, 0, 5, -4, roll));
      for (const i of digits) {
        for (const [x, y] of [["rootX", "rootY"], ["tipX", "tipY"]] as const) {
          const u = rest[i][x] - rest[2].rootX, v = rest[i][y] - rest[2].rootY;
          assert.ok(Math.abs(moved[i][x] - moved[2].rootX - (c * u - s * v)) < 1e-9);
          const rotatedY = moved[2].rootY + s * u + c * v;
          // The key bed stops a free pad on a steep wrist roll.
          const expectedY = y === "tipY" ? Math.min(rotatedY, moved[i].keyY - .8) : rotatedY;
          assert.ok(Math.abs(moved[i][y] - expectedY) < 1e-9);
        }
        const held = keyboardFinger(low, i, 1, 5, -4, roll);
        assert.deepEqual([held.tipX, held.tipY], [rest[i].keyX, rest[i].keyY]);
        if (i) assert.ok(held.tipX > rest[i - 1].keyX);
      }
    }
  });

  it("lets fingers release without pulling the wrist off the keyboard in one frame", () => {
    const song = makeCopperWire("expert");
    const at = (t: number) => {
      const m = bandMotion({ song, t, now: t, speed: 1, demo: true, status: "playing", reduced: false,
        players: [], judges: new Map(), flashes: [], feel: withPreset("house") }, "keys", t * song.bpm / 60)!;
      return playingWrist(m.travelR, m.right, m.move?.right ?? 0, m.feature, m.reboundR, m.wrists?.right, m.keysR);
    };
    const frames = Array.from({ length: 25 }, (_, i) => at(6.55 + i / 60));
    for (let i = 1; i < frames.length; ++i) {
      const a = frames[i - 1], b = frames[i];
      assert.ok(Math.hypot(a.rise - b.rise, a.travelX - b.travelX) < 3);
      assert.ok(Math.abs(a.lift - b.lift) < .04);
    }
    assert.ok(frames[18].rise > frames[7].rise + 2);
  });

  it("leaves room for the ring finger when the high wrist reaches its limit", () => {
    // Copper Wire at 1:11.52. The hand is still rolling as the middle
    // finger comes down. Keep at least one pad width between the centres.
    for (const load of [.85, .93, 1]) {
      const middle = keyboardFinger(false, 2, load, 3.1, 1.66, .053);
      const ring = keyboardFinger(false, 3, 0, 3.1, 1.66, .053, load);
      const a = keyJoints(false, middle, 3.1, 1.66, .053).end;
      const b = keyJoints(false, ring, 3.1, 1.66, .053).end;
      assert.ok(ring.tipX - middle.tipX > a.r + b.r);
      assert.ok(ring.tipY < middle.tipY);
    }
  });

  it("keeps each thumb clear of the index through Copper Wire chord attacks and releases", () => {
    const song = makeCopperWire("expert");
    const state = { song, status: "playing", now: 1, speed: 1, demo: true, reduced: false,
      players: [], judges: new Map(), flashes: [], feel: withPreset("house") };
    const notes = song.parts.find(p => p.type === "keys")!.notes;
    const contacts = new Set<boolean>(), transitions = new Set<boolean>();
    for (const time of new Set(notes.map(n => n.time))) for (const age of [-.04, 0, .11]) {
      const t = time + age;
      if (t < 0) continue;
      const pose = bandMotion({ ...state, t }, "keys", t * song.bpm / 60)!;
      const chord = [...pose.keysL!, ...pose.keysR!].filter(p => p === 1).length > 1;
      for (const low of [true, false]) {
        const pressure = low ? pose.keysL! : pose.keysR!;
        const wrist = low ? pose.wrists!.left : pose.wrists!.right;
        const hand = pressure.map((p, i) => keyboardFinger(low, i, p, 0, 0, -wrist.pitch * Math.PI / 180,
          Math.max(pressure[i - 1] ?? 0, pressure[i + 1] ?? 0)));
        const [thumb, index] = low ? hand.reverse() : hand;
        const load = pressure[low ? 4 : 0];
        if (chord && load === 1) contacts.add(low);
        if (load > 0 && load < 1) transitions.add(low);
        assert.ok((low ? 1 : -1) * (thumb.tipX - index.tipX) > Math.abs(thumb.keyX - index.keyX) / 2);
      }
    }
    assert.equal(contacts.size, 2);
    assert.equal(transitions.size, 2);
  });

  it("articulates all ten digits through a chord without stretching a bone or moving the contact pad", () => {
    type Joint = ReturnType<typeof keyJoints>["root"];
    const distance = (a: Joint, b: Joint) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    for (const low of [true, false]) for (const index of digits) {
      let lengths: number[] | undefined;
      for (const f of [0, .25, .55, .75, 1, .82, .4, 0]) {
        const dx = (low ? .7 : 4) + f, dy = -2 + f * 3.5, roll = -.03 + f * .08;
        const pose = keyboardFinger(low, index, f, dx, dy, roll, .2);
        const { root, p, q, end } = keyJoints(low, pose, dx, dy, roll);
        const now = [distance(root, p), distance(p, q), distance(q, end)];
        lengths ??= now;
        for (let i = 0; i < 3; i++) assert.ok(Math.abs(lengths[i] - now[i]) < 1e-8);
        // Test the hinge against the root-to-pad ray. An angled palm can
        // place the pad farther forward than the final knuckle.
        const axis = [end.x - root.x, end.y - root.y, end.z - root.z];
        const along = (q.x - root.x) * axis[0] + (q.y - root.y) * axis[1] + (q.z - root.z) * axis[2];
        assert.ok(p.z > root.z && q.z > root.z + axis[2] * along / (distance(root, end) ** 2));
        const x = (low ? 317 : 431) + dx + end.x * Math.cos(roll) - end.y * Math.sin(roll);
        const y = (low ? 358 : 352) + dy + end.x * Math.sin(roll) + end.y * Math.cos(roll);
        assert.ok(Math.hypot(x - pose.tipX, y + end.r - pose.tipY) < 1e-8);
      }
    }
  });

  it("opposes the two thumbs under the index and keeps the last knuckles distinct", () => {
    for (const low of [true, false]) for (const load of [0, .5, 1]) {
      const dx = low ? 1.5 : 4.1;
      const chain = digits.map(i =>
        keyJoints(low, keyboardFinger(low, i, load, dx, 1.2, .05), dx, 1.2, .05));
      const [thumb, index] = low ? chain.reverse() : chain;
      const inward = low ? 1 : -1;
      assert.ok(thumb.root.z < index.root.z);
      // The index can overlap the thumb in projection, with depth
      // separating the joints and both pads visible at the keyboard.
      const a = thumb.q, b = index.q;
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > a.r + b.r);
      assert.ok((thumb.end.x - index.end.x) * inward > thumb.end.r + index.end.r);
    }
  });

  it("gathers the free fingers and lets each one extend independently to the ivory", () => {
    for (const low of [true, false]) {
      const dx = low ? .7 : 4;
      const at = (load: number) => digits.map(i => keyboardFinger(low,i,load,dx,0,0));
      const free = at(0), held = at(1);
      const spread = (f: typeof free) => f[4].tipX - f[0].tipX;
      assert.ok(spread(free) < spread(held) - 3);
      assert.ok(Math.abs(free[2].tipX - (low ? 317 : 431) - dx) < 22);
      for (const i of digits) {
        const pad = free[i];
        assert.ok(pad.tipY < pad.keyY - 1 && pad.tipY >= pad.keyY - 6);
        assert.equal(held[i].tipY, pad.keyY);
        if (i) assert.ok(pad.tipX > free[i-1].tipX + 4);
      }
    }
  });
});
