export const MAX_OFFSET_MS = 150;
export const BEAT_SECONDS = 0.6;
export const COUNT_IN = 4;
export const TAP_COUNT = 8;

const MIN_CONSISTENT = 6;
const INLIER_MS = 45; // Standard's Perfect window.
const MAX_SPREAD_MS = 30;
const DOUBLE_TAP_SECONDS = 0.1;

export type TapAnalysis = {
  offsetMs: number | null;
  /** Occupied beats, including outliers, for live progress. */
  count: number;
  /** Median absolute deviation from the signed offset. */
  spreadMs: number;
  reason: "few" | "unstable" | "range" | null;
  samples: (number | null)[];
};

function median(values: number[]) {
  if (!values.length) return 0;
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

/** Both clocks are in output seconds. firstBeat follows the count-in.
 * Positive samples mean the tap arrived after its click. */
export function analyzeTaps(firstBeat: number, taps: readonly number[]): TapAnalysis {
  const samples = Array<number | null>(TAP_COUNT).fill(null);
  let previous = -Infinity;
  for (const tap of taps.filter(Number.isFinite).sort((a, b) => a - b)) {
    // Treat a chord or contact bounce as one attack, even across a beat boundary.
    if (tap - previous < DOUBLE_TAP_SECONDS) continue;
    previous = tap;
    const beat = Math.round((tap - firstBeat) / BEAT_SECONDS);
    if (!Number.isFinite(beat) || beat < 0 || beat >= TAP_COUNT) continue;
    const ms = Math.round((tap - (firstBeat + beat * BEAT_SECONDS)) * 1000) || 0;
    if (Math.abs(ms) >= BEAT_SECONDS * 500) continue; // Halfway between clicks.
    const prior = samples[beat];
    if (prior === null || Math.abs(ms) < Math.abs(prior)) samples[beat] = ms;
  }

  const hits = samples.filter((ms): ms is number => ms !== null);
  const center = median(hits);
  const deviations = hits.map(ms => Math.abs(ms - center));
  const spreadMs = Math.round(median(deviations));
  const consistent = deviations.filter(ms => ms <= INLIER_MS).length;
  const reason = hits.length < MIN_CONSISTENT ? "few"
    : consistent < MIN_CONSISTENT || spreadMs > MAX_SPREAD_MS ? "unstable"
    : Math.abs(center) > MAX_OFFSET_MS ? "range" : null;
  const offsetMs = reason ? null : Math.round(center) || 0;
  return { offsetMs, count: hits.length, spreadMs, reason, samples };
}

export type InputOffsets = Record<string, number>;
export const KEYBOARD_ID = "keyboard";
export const GAMEPAD_ID = "gamepad";
export const INPUT_OFFSETS_KEY = "midi-stage/input-offsets/v1";
const MIDI_PREFIX = "midi:";

export function midiProfileId(inputId: string): string {
  return MIDI_PREFIX + inputId;
}

function validOffsets(value: unknown): InputOffsets {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const offsets: InputOffsets = {};
  for (const [id, ms] of Object.entries(value)) {
    if (id !== KEYBOARD_ID && id !== GAMEPAD_ID && !(id.startsWith(MIDI_PREFIX) && id.slice(MIDI_PREFIX.length).trim())) continue;
    if (Number.isInteger(ms) && ms !== 0 && Math.abs(ms) <= MAX_OFFSET_MS) offsets[id] = ms;
  }
  return offsets;
}

export function loadInputOffsets(storage?: Pick<Storage, "getItem"> | null): InputOffsets {
  try {
    const source = storage === undefined ? (typeof window === "undefined" ? null : window.localStorage) : storage;
    const saved = JSON.parse(source?.getItem(INPUT_OFFSETS_KEY) ?? "null");
    return saved?.version === 1 ? validOffsets(saved.offsets) : {};
  } catch {
    return {};
  }
}

export function saveInputOffsets(offsets: InputOffsets, storage?: Pick<Storage, "setItem"> | null): boolean {
  try {
    const target = storage === undefined ? (typeof window === "undefined" ? null : window.localStorage) : storage;
    if (!target) return false;
    target.setItem(INPUT_OFFSETS_KEY, JSON.stringify({ version: 1, offsets: validOffsets(offsets) }));
    return true;
  } catch {
    return false;
  }
}
