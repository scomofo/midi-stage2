import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { defaultPlayers } from "./engine.ts";
import { availablePad, buttonMask, defaultPad, loadPadSettings, padAssignment, playButtons, savePadSettings, type PadDevice } from "./gamepad.ts";
import { GAMEPAD_ID, KEYBOARD_ID, loadInputOffsets, midiProfileId, saveInputOffsets } from "./input-calibration.ts";

const band = defaultPlayers().map(p => ({ ...p, enabled: true }));
const guitar = band.filter(p => p.id === "guitar");
const button = (value: number) => ({ pressed: value > .5, touched: value > 0, value });
const device = (index: number): PadDevice => ({
  id: "pad", index, mapping: "standard", connected: true, buttons: Array.from({ length: 16 }, () => button(0)),
});

describe("standard controller", () => {
  it("sticks to the active controller and skips missing, short and unmapped devices", () => {
    const a = device(0), b = device(2);
    assert.equal(availablePad([a, null, b], 2), b);
    assert.equal(availablePad([a, null, { ...b, connected: false }], 2), a);
    assert.equal(availablePad([{ ...a, mapping: "" }, null, { ...b, buttons: [] }], -1), undefined);
  });

  it("filters trigger chatter without slowing face buttons", () => {
    let mask = 0;
    const history = [.54, .55, .52, .36, .35, .34, .51, 1].map(value => {
      const buttons = [...device(0).buttons];
      buttons[0] = button(value);
      buttons[6] = buttons[7] = button(value);
      return mask = buttonMask(buttons, mask);
    });
    assert.deepEqual(history, [1, 193, 193, 192, 192, 0, 1, 193]);
  });

  it("auto selects keys then falls back to an enabled part, respecting explicit assignments", () => {
    assert.equal(padAssignment(defaultPad, band, {})?.id, "keys");
    assert.equal(padAssignment(defaultPad, guitar, {})?.id, "guitar");
    assert.equal(padAssignment({ ...defaultPad, route: "drums" }, band, {})?.id, "drums");
    assert.equal(padAssignment({ ...defaultPad, route: "keys" }, guitar, {}), undefined);
    assert.equal(padAssignment(defaultPad, band.map(p => ({ ...p, enabled: false })), {}), undefined);
    assert.equal(padAssignment({ ...defaultPad, route: "off" }, band, {}), undefined);
    assert.equal(padAssignment(defaultPad, guitar, { guitarMode: "strings" }), undefined);
  });

  it("maps 12 lanes left to right without playing transport buttons or strums", () => {
    const keys = padAssignment(defaultPad, band, {})!;
    assert.deepEqual(keys.labels, ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "←", "↑", "↓", "→"]);
    const hits: number[] = [];
    for (const index of [0, 1, 2, 3, 4, 5, 6, 7, 14, 12, 13, 15, 8, 9, 10, 11]) {
      playButtons(keys, 1 << index, 0, lane => hits.push(lane), () => assert.fail("unexpected strum"));
    }
    assert.deepEqual(hits, Array.from({ length: 12 }, (_, i) => i));
  });

  it("places a new chord before judging a simultaneous strum", () => {
    const frets = padAssignment({ layout: "symbols", route: "auto" }, guitar, { guitarMode: "fret-strum" })!;
    assert.deepEqual(frets.labels, ["L1", "L2", "R1", "R2", "×"]);
    const events: string[] = [];
    const lane = (n: number, pressed: boolean) => events.push((pressed ? "+" : "-") + n);
    const strum = (direction: string) => events.push(direction);
    playButtons(frets, (1 << 6) | (1 << 5) | (1 << 13), 1 << 4, lane, strum);
    playButtons(frets, 1 << 12, 0, lane, strum);
    assert.deepEqual(events, ["-0", "+1", "+2", "down", "up"]);
  });

  it("keeps controller timing separate from keyboard and a MIDI device named gamepad", () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) };
    const offsets = { [GAMEPAD_ID]: 101, [KEYBOARD_ID]: -20, [midiProfileId("gamepad")]: 34 };
    const settings = { route: "bass", layout: "symbols" } as const;
    assert.ok(saveInputOffsets(offsets, storage));
    assert.ok(savePadSettings(settings, storage));
    assert.deepEqual(loadPadSettings(storage), settings);
    assert.deepEqual(loadInputOffsets(storage), offsets);
  });

  it("falls back cleanly if preferences are invalid or storage is unavailable", () => {
    for (const value of ["{", "null", '{"route":"voice","layout":"unknown"}']) {
      assert.deepEqual(loadPadSettings({ getItem: () => value }), defaultPad);
    }
    assert.equal(savePadSettings(defaultPad, { setItem() { throw new Error("full"); } }), false);
  });
});
