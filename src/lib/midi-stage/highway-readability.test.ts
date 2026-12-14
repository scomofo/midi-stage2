import { describe, expect, it } from "./test-compat.ts";
import { highwayReadability, sectionApproach } from "./highway-readability.ts";

function note(time: number, state: 0 | 1 | 2 = 0) {
  return { time, state };
}

describe("highway readability", () => {
  it("compresses attack faces and hides chord labels only in very dense passages", () => {
    const dense = Array.from({ length: 40 }, (_, i) => note(i * 0.06));
    const r = highwayReadability(dense, 0, 1);
    expect(r.attackScale).toBeLessThan(1);
    expect(r.showChordLabels).toBe(false);
  });
  it("leaves ordinary passages full size", () => {
    const r = highwayReadability([note(0.5), note(1), note(1.5)], 0, 1);
    expect(r.attackScale).toBe(1);
    expect(r.showChordLabels).toBe(true);
  });
  it("announces only upcoming nearby sections", () => {
    expect(
      sectionApproach(
        [
          { time: 5, name: "Verse" },
          { time: 20, name: "Solo" },
        ],
        2,
        4,
      ),
    ).toEqual({ name: "Verse", seconds: 3 });
    expect(sectionApproach([{ time: 20, name: "Solo" }], 2, 4)).toBeNull();
  });

  it("keeps both inclusive window edges, counts each unresolved attack once and supports seeks", () => {
    const notes = [
      note(0.5),
      note(1.849),
      note(1.85),
      note(2, 1),
      note(2.01, 2),
      note(2.015),
      note(2.015),
      note(2.1, 1),
      note(2.2, 2),
      note(3.4),
      note(3.401),
      note(4.8),
      note(4.801),
    ];
    for (const [now, speed] of [
      [2, 1],
      [10, 1],
      [0, 0.25],
      [2, 0.5],
      [0.5, 1.25],
    ]) {
      const width = Math.max(1.2, 2.8 * speed);
      const visible = notes.filter(
        (n) => !n.state && n.time >= now - 0.15 && n.time <= now + width,
      );
      const expected = new Set(visible.map((n) => Math.round(n.time / 0.035))).size;
      expect(highwayReadability(notes, now, speed).visibleDensity).toBe(expected / width);
    }
  });

  it("skips the rest of a long imported arrangement", () => {
    let reads = 0;
    const notes = new Proxy(
      Array.from({ length: 60_000 }, (_, i) => note(i * 0.1)),
      {
        get(target, key, receiver) {
          if (typeof key === "string" && /^\d+$/.test(key)) reads++;
          return Reflect.get(target, key, receiver);
        },
      },
    );
    expect(highwayReadability(notes, 3_000, 1).visibleDensity).toBeGreaterThan(9);
    expect(reads).toBeLessThan(60);
  });
});
