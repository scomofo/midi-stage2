import { clamp } from "./engine";
import { Phrasing } from "./phrasing";
import type { Instrument } from "./types";

// These are places to settle, not beats to mark. Hold one side across a
// phrase, then transfer weight. Jules steps early, Sol stays back longer.
// The shoulders and head arrive after the feet, on slightly different paths.
const stance = {
  keys:   { length: 3.2, weights: [-.6, .84, .41, -.45, -.88, .26, .12, .7, -.29] },
  drums:  { length: 2.6, weights: [.33, -.72, -.43, .91, .18, .4, -.21, -.85, .63, .12] },
  guitar: { length: 2.1, weights: [.14, -.92, .85, .56, .94, -.41, -.86, .31, .18, -.35, .73] },
  bass:   { length: 2.7, weights: [-.27, .98, -.86, -.6, .45, -.11, -.18, .66, .39] },
};

function ease(n: number) {
  const t = clamp(n, 0, 1);
  return t * t * (3 - 2 * t);
}

function weight(id: Instrument, beat: number) {
  const { length, weights } = stance[id];
  const phase = beat / length;
  const cycle = Math.floor(phase);
  const i = (cycle % weights.length + weights.length) % weights.length;
  const from = weights[i], to = weights[(i + 1) % weights.length];
  const transfer = ease((phase - cycle - .06) / (.46 + .26 * Math.abs(from)));
  return from + (to - from) * transfer;
}

// Keep hats and ride time in the hands. Move across the kit for fills;
// a crash pulls the right shoulder around, a kick moves the chest.
function drumWeight(pitch: number) {
  switch (pitch) {
    case 35: case 36: return .5;
    case 42: case 44: case 46: return .1;
    case 51: case 53: case 59: return .23;
    case 49: case 52: case 55: case 57: return 1;
    default: return .78;
  }
}

function direction(id: Instrument, pitch: number) {
  if (id === "keys") return clamp((pitch - 60) / 10, -1, 1);
  if (id !== "drums") return 0;
  if ([41, 42, 43, 44, 46].includes(pitch)) return -1;
  if (pitch >= 49 && pitch !== 50) return 1;
  return pitch === 35 || pitch === 36 ? 0 : .24;
}

/** Rebuild the last second of motion in playback seconds. Overlapping
 * strokes share one transfer of weight, even on a chord or a fast roll. */
export class PlayingBody {
  private arrivals = new Map<number, number>();
  private held = 0;
  private energy = 0;
  private shoulder = 0;
  private head = 0;
  private trailing = 0;
  private release = 0;
  private left = 0;
  private right = 0;

  private readonly id: Instrument;
  readonly phrase: Phrasing;

  constructor(id: Instrument) {
    this.id = id;
    this.phrase = new Phrasing(id);
  }

  attack(age: number, pitch: number, time: number, strength: number, lead: number) {
    const id = this.id;
    if (id !== "drums" && age >= 0) this.arrivals.set(pitch, age);
    // A repeated note isn't always the one the player leans on. Vary the
    // commitment and lag per onset, never from the render or wall clock.
    const timing = time * 1.73 + pitch * .037;
    const emphasis = .64 + .36 * Math.abs(2 * (timing - Math.floor(timing)) - 1);
    // Soft snare taps fill the space between ride strokes. Keep them
    // in the wrist instead of repeating the backbeat with the chest.
    const snare = id === "drums" && (pitch === 38 || pitch === 40);
    const force = (.08 + .92 * strength) * (id === "drums" ? drumWeight(pitch) : 1)
      * (snare ? .26 + .74 * ease((strength - .35) / .36) : 1);
    const amount = force * emphasis;
    const lag = (id === "bass" ? .125 : id === "guitar" ? .085 : .103) + (1 - emphasis) * .11;
    const rise = ease((age + lead) / (lag + lead));
    const settle = id === "bass" ? .54 : .42;
    const push = amount * rise * (1 - ease((age - lag) / (settle - lag)));
    const nod = amount * ease((age - .045) / (lag + .03)) * (1 - ease((age - lag - .075) / .35));
    const reach = force * rise * (1 - ease((age - lag) / .56)) * direction(id, pitch);
    this.left = Math.max(this.left, -reach);
    this.right = Math.max(this.right, reach);
    this.energy = Math.max(this.energy, force * rise * (1 - ease((age - .26) / .7)));
    this.shoulder = Math.max(this.shoulder, push);
    this.head = Math.max(this.head, nod);
    // Hair and loose clothing carry on as the neck reverses. Sample the
    // same impulse 110 ms earlier so rewinds need no animation history.
    const trailing = amount * ease((age - .155) / (lag + .03)) * (1 - ease((age - lag - .185) / .35));
    this.trailing = Math.max(this.trailing, trailing);
    this.release = Math.max(this.release, amount * ease((age - .27) / .22) * (1 - ease((age - .49) / .42)));
  }

  // Fingers can hold immediately. Ease into the listening pose after
  // that same pitch lands, even if the other hand is still playing.
  hold(pitch: number, amount: number) {
    const age = this.arrivals.get(pitch) ?? 1;
    this.held = Math.max(this.held, amount * ease(age / .32));
  }

  pose(beat: number) {
    const id = this.id;
    const hip = weight(id, beat);
    const torso = weight(id, beat - .23);
    const gaze = weight(id, beat - .46);
    const breath = weight(id, beat * .43 + 7);
    const energy = this.energy;
    const sustain = this.held * (1 - energy);
    const presence = .2 + .8 * energy + .45 * sustain;
    const aim = this.right - this.left;
    const settle = this.release * (1 - this.shoulder);
    const push = this.shoulder - .56 * settle;
    const bow = this.head - .48 * settle;
    let lean = 0, shift = 0, sink = 0;
    if (id === "keys") {
      lean = .035 * torso * presence + .044 * aim + .021 * push;
    } else if (id === "drums") {
      lean = .04 * torso * presence + .052 * aim + .026 * push;
    } else {
      const bass = id === "bass";
      shift = (bass ? 17 : 21) * hip * presence;
      sink = (bass ? 17 : 13) * this.shoulder + (bass ? 7 : 4) * energy * (1 - hip * hip);
      lean = (bass ? .078 : .105) * torso * presence + (bass ? .046 : .068) * push - .03 * sustain;
    }
    lean += .012 * breath;
    const nod = (id === "drums" ? .24 : .19) * bow - .056 * sustain
      + (.07 * gaze - .11 * torso) * presence + .049 * breath + .047 * aim;
    const headY = 6.5 * this.head - 2.1 * settle - 1.9 * breath;
    // The seated player bends through the chest after a heavy stroke.
    // A quiet timekeeping hand barely moves the shoulders.
    const chest = id === "drums" ? clamp(15 * push - 1.8 * breath, -4, 11) : 0;
    // Leave the full ensemble cue for a section change. In between,
    // different players pick out different bar lines, mostly when active.
    const accent = .09 + .62 * presence * ease((gaze + 1) / 2);
    const lag = (this.head - this.trailing) * 1.7;
    // Carry a heavy reach through the ribcage and then let it settle.
    // String players open the picking shoulder as they change stance.
    const twist = (id === "drums" ? .64 : .39) * aim + .19 * torso * (.8 * energy + .45 * sustain)
      + (id === "guitar" ? -.32 : id === "bass" ? .24 : .08) * push;
    const phrase = this.phrase.pose(sustain);
    // Give the larger gesture room. Keep the slow weight transfer
    // underneath, but don't double the attack on every subdivision.
    const absorb = 1 - .45 * Math.min(1, Math.abs(phrase.twist) + phrase.sink / 16);
    return {
      lean: lean * absorb + phrase.lean,
      nod: nod * absorb + phrase.nod,
      headY: headY + phrase.height,
      chest: clamp(chest * absorb + phrase.chest, -6, 14),
      shift: shift * absorb + phrase.shift,
      sink: Math.min(31, sink * absorb + phrase.sink),
      accent, lag: lag + phrase.lag, twist: twist * absorb + phrase.twist,
      focus: phrase.focus, gaze: phrase.gaze, exhale: phrase.exhale,
    };
  }
}
