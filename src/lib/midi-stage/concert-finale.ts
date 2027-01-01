import type { DrawState } from "./renderer";
import type { Instrument } from "./types";

// Both clocks meet here. The last judgement window belongs to gameplay.
// Everything after it is a view of an already completed take.
export const FINISH_GRACE = .35;
const duration = 2.25;
const ease = (n: number) => {
  const t = Math.max(0, Math.min(1, n));
  return t * t * (3 - 2 * t);
};

type Settings = Pick<DrawState, "reduced" | "feel">;
type Finish = Settings & Pick<DrawState, "practice" | "demo"> & { hits: number; accuracy: number };
export type ConcertFinale = { start: number; strength: number };

function enabled({ reduced, feel }: Settings) {
  return !reduced && feel.tour !== false && feel.camera !== false && feel.preset !== "calm";
}

export function beginFinale(take: Finish, start: number): ConcertFinale | undefined {
  if (!enabled(take) || take.practice || (!take.demo && !take.hits)) return;
  return { start, strength: take.demo ? .72 : .28 + .72 * ease(take.accuracy / 100) };
}

export function sampleFinale(plan: ConcertFinale, now: number, settings: Settings) {
  // The RAF timestamp can precede the finish callback by a few milliseconds.
  const age = Math.max(0, now - plan.start);
  if (age >= duration || !enabled(settings)) return;
  const rise = ease((age - .28) / .64);
  const fade = ease((age - 1.78) / (duration - 1.78));
  return {
    age, fade, rise, key: .78 * ease(age / .42) * (1 - .55 * fade),
    response: plan.strength * rise * (1 - .42 * fade),
  };
}

export type FinaleFrame = NonNullable<ReturnType<typeof sampleFinale>>;

// Jules breaks eye contact with the fretboard first. Dex finishes the
// rebound at the kit before he looks up. Keep the feet and stool planted.
const timing = {
  guitar: { wait: .06, tilt: .12, depth: 12 },
  keys: { wait: .24, tilt: -.085, depth: 5 },
  bass: { wait: .37, tilt: -.13, depth: 9 },
  drums: { wait: .52, tilt: .09, depth: 6 },
};

export function finaleGesture(frame: FinaleFrame, id: Instrument) {
  const { wait, tilt, depth } = timing[id];
  const t = frame.age - wait;
  const turn = ease(t / .45);
  const nod = ease((t - .38) / .36) * (1 - ease((t - .74) / .54));
  return {
    settle: ease(frame.age / .72), rest: ease((frame.age - .12) / .72), turn, dip: depth * nod,
    thanks: {
      roll: tilt * turn * (1 - 1.35 * ease((t - .4) / .76)),
      drop: 7 * nod, smile: ease((t - .53) / .48),
    },
  };
}

export function endingFrame(state: DrawState, finale: FinaleFrame): DrawState {
  // Continue sampling the genuine releases beyond the cut. Never advance
  // the transport, change who played a part or manufacture a final strike.
  return {
    ...state, finale, status: "playing", t: state.song.duration + (FINISH_GRACE + finale.age) * state.speed,
    concertEnergy: undefined, bloom: 0, trauma: 0, combo: 0, overdriveActive: false,
    flashes: [], signature: undefined, solo: undefined, feature: undefined, recovery: undefined,
    ovation: undefined, crowdReaction: null, music: undefined,
    applause: { level: finale.response, side: 0, lift: finale.response },
  };
}
