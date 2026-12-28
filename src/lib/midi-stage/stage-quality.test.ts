import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PlayRate, StageBudget, stageSize } from "./stage-quality.ts";

describe("adaptive stage rendering", () => {
  it("ignores isolated stalls, pause time, redraws and long gaps between callbacks", () => {
    const budget = new StageBudget();
    for (let i = 0; i < 200; i++) {
      const stamp = i * 500;
      for (const dt of [0, 16, 32, 98, 114, 130]) {
        assert.equal(budget.sample("auto", stamp + dt), "full");
      }
    }
    for (const stamp of [undefined, 0, 0, -1, NaN, Infinity, 10000]) {
      assert.equal(budget.sample("auto", stamp), "full");
    }
  });

  it("steps down under sustained pressure and waits for four stable seconds at each level", () => {
    const budget = new StageBudget();
    let stamp = 0;
    const play = (count: number, ms: number) => {
      for (let i = 0; i < count; i++) budget.sample("auto", stamp += ms);
      return budget.quality;
    };
    budget.sample("auto", stamp);
    assert.equal(play(9, 25), "full");
    assert.equal(play(1, 25), "balanced");
    assert.equal(play(5, 40), "performance");
    assert.equal(budget.sample(), "performance");
    assert.equal(play(100, 16), "performance");
    assert.equal(play(1, 8000), "performance");
    assert.equal(play(249, 16), "performance");
    assert.equal(play(1, 16), "balanced");
    assert.equal(play(250, 16), "full");
  });

  it("applies manual choices immediately and starts a fresh sample after resize or override", () => {
    const budget = new StageBudget();
    for (let i = 0; i < 180; i++) assert.equal(budget.sample("full", i * 60), "full");
    for (let i = 0; i < 600; i++) assert.equal(budget.sample("performance", i * 16), "performance");
    assert.equal(budget.sample("auto", 10000), "full");
    for (let i = 1; i <= 15; i++) budget.sample("auto", 10000 + i * 30);
    assert.equal(budget.quality, "balanced");
    budget.reset();
    assert.equal(budget.quality, "full");
  });

  it("keeps stage textures bounded at high DPI and preserves aspect across desktop sizes", () => {
    for (const [w, h, dpr] of [[1280, 720, 1], [1024, 768, 1.25], [2560, 1080, 2], [1920, 1200, 1.5]]) {
      assert.deepEqual(stageSize("full", w, h, dpr), { width: w * dpr, height: h * dpr });
      const low = stageSize("performance", w, h, dpr);
      const mid = stageSize("balanced", w, h, dpr);
      assert.ok(low.width <= 800 && low.height <= 500);
      assert.ok(mid.width <= 1152 && mid.height <= 720 && mid.width > low.width);
      for (const size of [low, mid]) assert.ok(Math.abs(size.height - size.width * h / w) <= 1);
    }
  });

  it("reserves headroom only after sustained slow Performance frames, including in Auto", () => {
    for (const mode of ["auto", "performance"] as const) {
      const budget = new StageBudget();
      let stamp = 0;
      const frames = (n: number, gap: number) => {
        for (let i = 0; i < n; i++) budget.sample(mode, stamp += gap);
      };
      frames(mode === "auto" ? 11 : 1, 40);
      assert.equal(budget.quality, "performance");
      frames(5, 40);
      assert.equal(budget.underLoad, false);
      frames(1, 40);
      assert.equal(budget.underLoad, true);
      assert.deepEqual(stageSize(budget.quality, 1280, 720, 1, budget.underLoad),
        { width: 640, height: 360 });
      budget.sample(mode);
      frames(1, 2000);
      frames(199, 20);
      assert.equal(budget.underLoad, true);
      frames(1, 20);
      assert.equal(budget.underLoad, false);
      assert.equal(budget.quality, "performance");
      frames(6, 45);
      assert.equal(budget.underLoad, true);
      assert.equal(budget.sample("full", stamp + 45), "full");
      assert.equal(budget.underLoad, false);
    }
  });

  it("reports the last complete second of live play and excludes idle, pause and resume gaps", () => {
    const rate = new PlayRate();
    const update = (stamp?: number) => rate.record(stamp, "auto", "balanced");
    for (let i = 0; i < 50; i++) update(i * 20);
    assert.equal(rate.recent, undefined);
    update(1000);
    update();
    update(100000);
    assert.deepEqual(rate.recent, { mode: "auto", detail: "balanced", fps: 50 });
    for (let i = 1; i <= 40; i++) rate.record(100000 + i * 25, "performance", "still");
    assert.deepEqual(rate.recent, { mode: "performance", detail: "still", fps: 40 });
  });

  it("keeps late frames in the set distribution and excludes pause or background time", () => {
    const rate = new PlayRate();
    let now = 0;
    const sample = (gap: number) => rate.record(now += gap, "auto", "full");
    sample(0);
    for (let i = 0; i < 18; i++) sample(16.7);
    sample(55);
    assert.equal(rate.summary(), undefined);
    rate.reset();
    sample(450);
    sample(350);
    sample(5000);
    assert.deepEqual(rate.summary(), { frames: 20, p95: 55, longest: 350 });
    for (let i = 0; i < 80; i++) sample(16.7);
    assert.deepEqual(rate.summary(), { frames: 100, p95: 17, longest: 350 });
    rate.beginSet();
    assert.equal(rate.recent, undefined);
    assert.equal(rate.summary(), undefined);
    for (let i = 0; i <= 20; i++) sample(20);
    assert.deepEqual(rate.summary(), { frames: 20, p95: 20, longest: 20 });
  });
});
