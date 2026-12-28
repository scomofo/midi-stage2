import assert from "node:assert/strict";
import test from "node:test";
import { loadFeel, matchFeelPreset, parseFeel, saveFeel, withPreset } from "./feel";
import { HIGH_CONTRAST } from "./highway-contrast";

test("high contrast requires an explicit opt-in, including in older saved rooms and takes", () => {
  assert.ok(!withPreset("house").highContrast);
  for (const highContrast of [undefined, false, null, 1, "true", "false"]) {
    const saved = JSON.stringify({ highContrast });
    assert.equal(parseFeel(JSON.parse(saved)).highContrast, false);
  }
  const room = parseFeel({ highContrast: true });
  assert.equal(room.highContrast, true);
  assert.equal(room.preset, "house");
});

test("graphics quality defaults to automatic for new, legacy and malformed rooms", () => {
  assert.equal(withPreset("house").quality, "auto");
  for (const quality of [undefined, null, "", false, 0, "Full", "fast", ["full"], { name: "performance" }]) {
    assert.equal(parseFeel(JSON.parse(JSON.stringify({ quality }))).quality, "auto");
  }
});

test("changing graphics quality preserves the lighting mix", () => {
  for (const quality of ["auto", "full", "performance"] as const) {
    const next = { ...withPreset("arena"), quality };
    assert.equal(matchFeelPreset(next), "arena");
    assert.equal(parseFeel(next).quality, quality);
    assert.equal(parseFeel({ ...next, lights: 0.52 }).preset, "custom");
  }
});

test("contrast and quality persist locally and survive changing the lighting preset", (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: values.get.bind(values), setItem: values.set.bind(values) },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  assert.ok(!loadFeel().highContrast);
  const preferences = { highContrast: true, camera: false, tour: false, gradeSounds: true, quality: "performance" } as const;
  saveFeel({ ...withPreset("arena"), ...preferences });
  for (const preset of ["calm", "house", "arena"] as const) {
    const room = withPreset(preset, loadFeel());
    assert.deepEqual(room, { ...withPreset(preset), ...preferences });
    saveFeel(room);
    assert.deepEqual(loadFeel(), room);
  }
  saveFeel({ ...loadFeel(), highContrast: false });
  assert.equal(loadFeel().highContrast, false);
});

function luminance(hex: string) {
  const linear = (start: number) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

test("notes, holds, labels and lane edges stay distinct in grayscale on both lane surfaces", () => {
  const { ink, alternate, divider, strike, face, hold, error } = HIGH_CONTRAST;
  for (const lane of [ink, alternate]) {
    const ratio = (light: string) => (luminance(light) + 0.05) / (luminance(lane) + 0.05);
    for (const color of [face, strike, hold]) assert.ok(ratio(color) >= 10);
    assert.ok(ratio(error) >= 7);
    assert.ok(ratio(divider) >= 3);
  }
});
