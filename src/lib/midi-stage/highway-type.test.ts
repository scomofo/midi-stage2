import assert from "node:assert/strict";
import test from "node:test";
import { laneLettering } from "./highway-type";

const solo = { width: 53, wideSolo: true, players: 1, drums: false, strings: false, compact: false };
const band = { ...solo, wideSolo: false, players: 4, compact: true };

test("solo labels emphasize the key to press, or the authored string over its tuning", () => {
  const keyboard = laneLettering(solo);
  assert.equal(keyboard.key, 19);
  assert.ok(keyboard.key > keyboard.pitch);
  const guitar = laneLettering({ ...solo, strings: true });
  assert.ok(guitar.pitch > guitar.tuning);
  assert.equal(guitar.stagger, false);
});

test("tight chromatic lanes stagger whole sharp labels without touching the next label on the same row", () => {
  for (const width of [12, 14, 17, 20, 24, 32]) {
    const { pitch, stagger, available } = laneLettering({ ...band, width });
    assert.ok(pitch >= 9 && pitch <= 12);
    assert.ok(pitch * 1.6 <= available);
    assert.equal(available, width * (stagger ? 2 : 1) - 2);
  }
  assert.ok(laneLettering({ ...band, width: 14 }).stagger);
  assert.equal(laneLettering({ ...band, width: 24 }).stagger, false);
});

test("drums and compact string labels reserve space for more than a pitch", () => {
  const drums = laneLettering({ ...band, width: 30, drums: true });
  assert.ok(drums.pitch * 2.75 <= drums.available);
  assert.equal(drums.stagger, false);
  const strings = laneLettering({ ...band, width: 22, strings: true });
  assert.ok(strings.pitch * 2.4 <= strings.available);
  assert.equal(laneLettering({ ...band, width: 36, drums: true }).pitch, 12);
});
