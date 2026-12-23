// All positions below are in eighth notes. The response starts one bar after
// writing ends so the whole riff is known before the band must be scheduled.
export const EIGHTH = 60 / 100 / 2;
export const TOTAL_STEPS = 12 * 8;
export const WARM_UP = 2 * 8;
export const WRITE = 4 * 8;
export const BREAK = 6 * 8;
export const ANSWER = 7 * 8;
export const CADENCE = 11 * 8;

export type HouseNote = 0 | 1 | 2;
export type HouseKey = Exclude<HouseNote, 0>;
export type Riff = readonly HouseNote[];
export type Reply = "house" | "player" | "demo" | "fixed";

export const HOUSE_RIFF: Riff = [1, 0, 2, 1, 0, 0, 1, 2];
const EXAMPLE: Riff = [2, 0, 0, 1, 2, 0, 1, 0];
const RESTS: Riff = [0, 0, 0, 0, 0, 0, 0, 0];

export type Take = {
  mode: "live" | "demo" | "fixed" | "replay";
  bars: readonly Riff[];
  reply: Reply;
  riff: Riff;
};

export function newTake(mode: "live" | "demo" | "fixed" = "live"): Take {
  if (mode === "demo") {
    return { mode, bars: [RESTS, RESTS, HOUSE_RIFF, EXAMPLE], reply: "demo", riff: EXAMPLE };
  }
  return {
    mode,
    bars: [RESTS, RESTS, RESTS, RESTS],
    reply: "house",
    riff: HOUSE_RIFF,
  };
}

export function replay(riff: Riff, reply: "player" | "fixed" = "player"): Take {
  return { mode: "replay", bars: [], reply, riff };
}

export function canPlay(take: Take, position: number) {
  return (take.mode === "live" || take.mode === "fixed") && position >= WARM_UP && position < BREAK;
}

// Keep the last active writing bar. A tap in the final half-step belongs to
// the bar being played. Multiple taps in one slot resolve to the last note.
export function strike(take: Take, position: number, key: HouseKey): Take {
  if (!canPlay(take, position)) return take;
  const index = Math.floor((position - WARM_UP) / 8);
  const slot = Math.min(7, Math.round(position % 8));
  const bars = take.bars.slice();
  const riff = bars[index].slice();
  riff[slot] = key;
  bars[index] = riff;
  if (position < WRITE) return { ...take, bars };
  if (take.mode === "fixed") return { ...take, bars, reply: "fixed" };
  return { ...take, bars, reply: "player", riff };
}

export function displayRiff(take: Take, step: number): Riff {
  if (step < WARM_UP) return HOUSE_RIFF;
  if (step >= BREAK) return take.riff;
  return take.bars[Math.floor((step - WARM_UP) / 8)] ?? RESTS;
}

// The player's own sound is monitored immediately. Never play it a second
// time when the scheduler catches up, even on a busy animation frame.
export function bandNote(take: Take, step: number): HouseNote {
  if (step >= WARM_UP && step < BREAK && take.mode !== "demo") return 0;
  if ((step >= BREAK && step < ANSWER) || step >= CADENCE || step < 0) return 0;
  return displayRiff(take, step)[step % 8];
}

export function midiKey(note: number): HouseKey | null {
  return note % 12 === 4 ? 1 : note % 12 === 7 ? 2 : null;
}
