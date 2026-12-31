import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bandMark, replayFrame } from "./cinematic-stage.ts";
import { withPreset } from "./feel.ts";
import { makeOpenStage } from "./songs.ts";
import { INSTRUMENTS } from "./types.ts";

describe("concert film", () => {
  const state = { song: makeOpenStage("standard"), speed: 1, feel: withPreset("arena"), t: 5, reduced: false };
  const viewports = [[1024, 768], [1440, 810], [1920, 800]];

  it("cuts to the named musician and keeps the face and hands in shot after a seek", () => {
    for (const [w, h] of viewports) {
      for (const [t, id] of [[5, "keys"], [15, "guitar"], [25, "drums"], [55, "bass"]] as const) {
        const frame = replayFrame(w, h, { ...state, t });
        assert.equal(frame.feature?.id, id);
        assert.ok(frame.close);
        const { center, floor, size } = bandMark(frame.width, frame.height, id);
        const x = center * frame.zoom + frame.x;
        assert.ok(Math.abs(x - w / 2) < 0.03 * w);
        const y = (fraction: number) => (floor - size * fraction) * frame.zoom + frame.y;
        assert.ok(y(id === "drums" ? 0.77 : 0.84) > 0);
        assert.ok(y(0.45) < h);
        assert.notDeepEqual(replayFrame(w, h, { ...state, t: t + 0.5 }), frame);
        assert.deepEqual(replayFrame(w, h, { ...state, t }), frame);
      }
    }
  });

  it("fills the viewport and keeps all four players visible across wide shots", () => {
    for (const [w, h] of viewports) {
      for (let t = 0; t <= state.song.duration; t += 0.1) {
        const { width, height, zoom, x, y, close } = replayFrame(w, h, { ...state, t });
        assert.ok(x <= 0 && y <= 0 && x + width * zoom >= w && y + height * zoom >= h);
        if (close) continue;
        for (const id of INSTRUMENTS) {
          const { center, size, floor } = bandMark(width, height, id);
          assert.ok(x + (center - size * 0.36) * zoom >= 0 && x + (center + size * 0.36) * zoom <= w);
          assert.ok(y + (floor - size * 0.85) * zoom > 0 && y + floor * zoom < h * 0.7);
        }
      }
    }
  });

  it("locks the chosen lens while the same song continues under it", () => {
    for (const [w, h] of viewports) {
      for (const bandView of [...INSTRUMENTS, "band"] as const) {
        const { feature, ...shot } = replayFrame(w, h, { ...state, bandView });
        assert.deepEqual(feature, replayFrame(w, h, state).feature);
        assert.equal(shot.close, bandView !== "band");
        for (const t of [0, 15, 45]) {
          const still = replayFrame(w, h, { ...state, bandView, reduced: true, t });
          assert.deepEqual(still, { ...shot, feature: undefined });
        }
        const { width, height, zoom, x, y } = shot;
        assert.ok(x <= 0 && y <= 0 && x + width * zoom >= w && y + height * zoom >= h);
        for (const id of bandView === "band" ? INSTRUMENTS : [bandView]) {
          const mark = bandMark(width, height, id);
          const cx = mark.center * zoom + x;
          const floor = mark.floor * zoom + y;
          const size = mark.size * zoom;
          assert.ok(cx > 0 && cx < w && floor - size * (id === "drums" ? .77 : .85) > 0);
          assert.ok(floor - size * .34 < h);
        }
      }
    }
  });

  it("holds the full kit from overhead lift to footboards without moving the spotlight", () => {
    for (const [w, h] of viewports) {
      for (const reduced of [false, true]) {
        const scene = { ...state, reduced, t: 25 };
        const frame = replayFrame(w, h, { ...scene, bandView: "kit" });
        const { x, y, width, height, zoom } = frame;
        const { center, floor, size } = bandMark(width, height, "drums");
        const top = y + zoom * (floor - size * (720 - 110) / 768);
        assert.ok(frame.close && top > 0 && y + zoom * floor < h * .95);
        assert.ok(x + zoom * (center - size * .43) > 0 && x + zoom * (center + size * .43) < w);
        assert.deepEqual(frame.feature, replayFrame(w, h, scene).feature);
        assert.deepEqual(replayFrame(w, h, { ...scene, bandView: "kit", tour: false }),
          replayFrame(w, h, { ...scene, tour: false }));
      }
    }
  });

  it("parks for quiet modes, the club, Overdrive and the closing bar", () => {
    const wide = replayFrame(1280, 720, { ...state, t: 0 });
    for (const change of [{ reduced: true }, { feel: withPreset("calm") }, { tour: false },
      { feel: { ...state.feel, camera: false } }, { overdriveActive: true }, { t: state.song.duration - 1 }]) {
      assert.deepEqual(replayFrame(1280, 720, { ...state, ...change }), wide);
    }
    assert.equal(replayFrame(1280, 720, { ...state, t: 35 }).close, false);
  });
});
