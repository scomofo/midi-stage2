import { INSTRUMENTS, type Instrument, type Player, type Song } from "./types";

export const LANE_BUTTONS = [0, 1, 2, 3, 4, 5, 6, 7, 14, 12, 13, 15] as const;
// Four independent fingers plus a thumb. Keep the D-pad free to strum.
export const FRET_BUTTONS = [4, 6, 5, 7, 0] as const;
export const MENU = 9;
export const VIEW = 8;
export const PAD_LABELS = {
  letters: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L3", "R3", "↑", "↓", "←", "→"],
  symbols: ["×", "○", "□", "△", "L1", "R1", "L2", "R2", "Share", "Options", "L3", "R3", "↑", "↓", "←", "→"],
} as const;

export type PadRoute = "auto" | "off" | Instrument;
export type PadSettings = { route: PadRoute; layout: keyof typeof PAD_LABELS };
export const defaultPad: PadSettings = { route: "auto", layout: "letters" };
const storageKey = "midi-stage/gamepad/v1";

export function loadPadSettings(storage?: Pick<Storage, "getItem">): PadSettings {
  try {
    const saved = JSON.parse((storage ?? window.localStorage).getItem(storageKey) ?? "null");
    return {
      route: saved?.route === "off" || INSTRUMENTS.includes(saved?.route) ? saved.route : "auto",
      layout: saved?.layout === "symbols" ? "symbols" : "letters",
    };
  } catch {
    return defaultPad;
  }
}

export function savePadSettings(settings: PadSettings, storage?: Pick<Storage, "setItem">) {
  try {
    (storage ?? window.localStorage).setItem(storageKey, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function padAssignment(settings: PadSettings, players: readonly Player[], song: Pick<Song, "guitarMode">) {
  const eligible = (player: Player) => player.enabled && !(song.guitarMode === "strings" && player.id === "guitar");
  const player = settings.route === "auto"
    ? players.find(p => eligible(p) && p.id === "keys") ?? players.find(eligible)
    : players.find(p => p.id === settings.route && eligible(p));
  if (!player) return;
  const guitar = song.guitarMode === "fret-strum" && player.id === "guitar";
  const buttons = guitar ? FRET_BUTTONS : LANE_BUTTONS;
  return { id: player.id, guitar, buttons, labels: buttons.map(index => PAD_LABELS[settings.layout][index]) };
}

export type PadAssignment = NonNullable<ReturnType<typeof padAssignment>>;
export type PadDevice = Pick<Gamepad, "index" | "id" | "mapping" | "connected" | "buttons">;
export type PadStatus = "ready" | "waiting" | "unsupported" | "unavailable";

export function availablePad(pads: readonly (PadDevice | null)[], current: number) {
  const standard = (pad: PadDevice | null): pad is PadDevice =>
    !!pad?.connected && pad.mapping === "standard" && pad.buttons.length >= 16;
  const previous = pads[current];
  if (standard(previous)) return previous;
  return pads.find(standard);
}

// Two thresholds avoid repeated attacks when an analog trigger hovers near half travel.
export function buttonMask(buttons: PadDevice["buttons"], previous: number) {
  let mask = 0;
  for (let i = 0; i < 16; i++) {
    const button = buttons[i];
    if (!button) continue;
    const bit = 1 << i;
    const pressed = i === 6 || i === 7 ? button.value >= (previous & bit ? .35 : .55) : button.pressed;
    if (pressed) mask |= bit;
  }
  return mask;
}

// A held button at connection or focus return is a baseline, never a fresh hit.
// Release old frets before placing new ones, then judge a simultaneous strum.
export function playButtons(assignment: PadAssignment, down: number, up: number,
  lane: (index: number, pressed: boolean) => void, strum: (direction: "up" | "down") => void) {
  const buttons = assignment.buttons;
  for (let i = 0; i < buttons.length; i++) if (up & (1 << buttons[i])) lane(i, false);
  for (let i = 0; i < buttons.length; i++) if (down & (1 << buttons[i])) lane(i, true);
  if (assignment.guitar) {
    if (down & (1 << 12)) strum("up");
    else if (down & (1 << 13)) strum("down");
  }
}
