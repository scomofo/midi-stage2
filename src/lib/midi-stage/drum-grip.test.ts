import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gripView } from "./drum-grip.ts";
import { DrumPerformance } from "./drum-performance.ts";

describe("Dex's grip", () => {
  it("keeps a full pad over the stick at the side change for either hand", () => {
    for (const arm of new DrumPerformance().pose(0, 0)) {
      const edge = gripView({ ...arm, outside: .5 });
      const inner = gripView({ ...arm, outside: 0 });
      const outer = gripView({ ...arm, outside: 1 });
      assert.ok(inner.projection > 0 && outer.projection < 0);
      assert.ok(edge.depth > .8 && edge.edge > 0);
      assert.ok(edge.thumbY > outer.thumbY && edge.thumbY < inner.thumbY);
      assert.ok(Math.abs(edge.thumbY + 3) < 1);
    }
  });

  it("rolls the thumb across the fulcrum without a flip on the way to the crash", () => {
    const views = Array.from({ length: 226 }, (_, i) => {
      const drums = new DrumPerformance();
      drums.note((i - 225) / 1000, 49, 1, 1, .94);
      return gripView(drums.pose(0, 0)[1]);
    });
    assert.ok(views[0].projection > 0 && views.at(-1)!.projection < 0);
    for (let i = 1; i < views.length; i++) {
      const a = views[i - 1], b = views[i];
      assert.ok(b.depth > .8 && b.depth <= 1);
      assert.ok(Math.abs(b.thumbY - a.thumbY) < .35);
      assert.ok(Math.abs(b.projection - a.projection) < .1);
    }
  });
});
