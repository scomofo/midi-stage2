import { clamp } from "./engine";
import type { Instrument } from "./types";

export const phraseLead = .30;

function ease(t: number) {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}

// Ages are seconds of performance, including in a slow practice take.
// Only a known backing part can prepare before an attack.
function arc(age: number, start: number, peak: number, end: number) {
  return ease((age - start) / (peak - start)) * ease((end - age) / (end - peak));
}

type Onset = { age: number; low: number; high: number; strength: number };

/** The strongest overlapping impulse wins. This lets a roll carry one
 * motion across the kit and keeps a six-note chord from multiplying it. */
export class Phrasing {
  private previous?: Onset;
  private current?: Onset;
  private ride = 0;
  private rack = 0;
  private floor = 0;
  private crash = 0;
  private snare = 0;
  private lift = 0;
  private load = 0;
  private release = 0;
  private high = 0;
  private low = 0;
  private strike = 0;
  private anticipate = false;

  private readonly id: Instrument;
  constructor(id: Instrument) { this.id = id; }

  note(age: number, pitch: number, strength: number, backing: boolean) {
    if (age < (backing ? -phraseLead : 0) || age >= 1) return;
    this.anticipate = backing;
    if (this.id === "drums") {
      this.kit(age, pitch, strength);
      return;
    }
    // Score order and recorded strike order are both chronological.
    const group = this.current;
    if (group && Math.abs(group.age - age) < .001) {
      group.low = Math.min(group.low, pitch);
      group.high = Math.max(group.high, pitch);
      group.strength = Math.max(group.strength, strength);
    } else {
      if (group) this.chord(group);
      this.previous = group;
      this.current = { age, low: pitch, high: pitch, strength };
    }
  }

  private kit(age: number, pitch: number, strength: number) {
    const lead = this.anticipate ? -phraseLead : 0;
    const power = ease((strength - .32) / .58);
    if (pitch === 51 || pitch === 53 || pitch === 59) {
      // Sit out over the ride. Repeated taps keep the shoulder open.
      this.ride = Math.max(this.ride, ease(strength * 1.8) * arc(age, lead, .15, .88));
    } else if (pitch === 41 || pitch === 43) {
      this.floor = Math.max(this.floor, strength * arc(age, lead, .03, .49));
    } else if (pitch === 45 || pitch === 47 || pitch === 48 || pitch === 50) {
      this.rack = Math.max(this.rack, strength * arc(age, lead, .02, .38));
    } else if (pitch === 49 || pitch === 52 || pitch === 55 || pitch === 57) {
      this.crash = Math.max(this.crash, power * arc(age, 0, .18, .66));
      this.lift = Math.max(this.lift, power * arc(age, lead, this.anticipate ? -.08 : .04, .14));
      this.release = Math.max(this.release, power * arc(age, .18, .44, .98));
    } else if (pitch === 38 || pitch === 40) {
      // A ghost note barely moves the ribcage. Let a backbeat pull the
      // free shoulder inward before the chin catches up.
      this.snare = Math.max(this.snare, power * arc(age, lead * .64, .08, .42));
      this.load = Math.max(this.load, power * arc(age, .04, .21, .51));
      this.release = Math.max(this.release, .66 * power * arc(age, .21, .45, .82));
    }
  }

  private chord({ age, low, high, strength }: Onset) {
    const prior = this.previous;
    // Fade the interval before its first note leaves the history window.
    const connected = prior ? ease((1 - prior.age) / .23) * ease((.84 - (prior.age - age)) / .31) : 0;
    const change = prior ? ((high + low) - (prior.high + prior.low)) / 2 : 0;
    const span = high - low;
    const lead = this.anticipate ? -phraseLead : 0;
    const bass = this.id === "bass";
    const keys = this.id === "keys";
    // A wide chord brings Mira forward. Jules throws the neck up out of
    // a double stop. Sol settles low on a root after coming down the neck.
    const chord = ease(span / (keys ? 7 : 3));
    const leap = connected * ease(Math.abs(change) / (bass ? 8 : 5));
    const stress = ease((strength - .38) / .52);
    const weight = bass ? (change < 0 ? leap : 0) * .65 + .35 * stress
      : Math.max(chord, leap * .76);
    const amount = weight * strength;
    const reach = keys ? (low + high) / 2 - 60 : (bass ? -change : change) * connected;
    const travel = amount * arc(age, lead, bass ? .27 : .08, bass ? .96 : .67);
    this.high = Math.max(this.high, travel * clamp(reach / 6, 0, 1));
    this.low = Math.max(this.low, travel * clamp(-reach / 6, 0, 1));
    this.lift = Math.max(this.lift, amount * arc(age, lead, this.anticipate ? -.09 : .06, .14));
    this.strike = Math.max(this.strike, amount * arc(age, 0, bass ? .24 : .12, bass ? .75 : .44));
    this.load = Math.max(this.load, amount * arc(age, .04, bass ? .32 : .185, bass ? .84 : .56));
    this.release = Math.max(this.release, amount * arc(age, bass ? .34 : .16, bass ? .62 : .43, 1));
  }

  pose(held: number) {
    if (this.current) this.chord(this.current);
    const { ride, rack, floor, crash, snare, release, lift, load, high, low, strike } = this;
    let lean = 0, shift = 0, sink = 0, chest = 0, twist = 0, nod = 0, height = 0;
    let gaze = 0, focus = 0, exhale = 0, lag = 0;
    switch (this.id) {
      case "drums": {
        const reach = rack - floor;
        // The snare hand crosses under a steady ride. Recoil out of a
        // crash through the back first, then the neck, then the hair.
        lean = .065 * reach + .028 * ride - .048 * (snare + release) - .026 * lift;
        twist = .88 * reach + .54 * ride - .69 * snare + .33 * lift - .45 * release;
        chest = 6 * floor + 4 * snare + 7 * crash - 7 * lift - 4 * release;
        nod = .12 * floor + .14 * load + .13 * crash - .22 * lift - .22 * release - .07 * ride;
        height = 3.8 * load + 3 * floor - 3 * lift - 2 * release;
        gaze = .54 * ride + .8 * reach - .62 * snare;
        focus = .58 * ride + .72 * floor + .76 * lift;
        exhale = .82 * crash + .37 * release;
        lag = .54 * (snare - load) + .68 * (crash - release);
        break;
      }
      case "keys":
        lean = .04 * (high - low) - .042 * lift - .034 * release;
        twist = .59 * (high - low) + .34 * strike - .35 * release;
        height = 4.5 * load - 3 * lift;
        nod = .18 * load - .16 * lift - .21 * release - .08 * held;
        gaze = high - low;
        focus = .72 * lift + .55 * strike;
        exhale = .6 * release + .24 * held;
        lag = .45 * (strike - release);
        break;
      case "guitar":
        shift = 17 * strike - 14 * release - 9 * lift;
        sink = 10 * strike;
        lean = .108 * strike - .09 * lift - .14 * release;
        twist = -.74 * strike + .62 * release;
        nod = .24 * load - .31 * release - .17 * lift;
        height = 4 * load - 4 * release;
        gaze = .82 * (high - low) + .42 * lift;
        focus = .7 * lift + .38 * strike;
        exhale = .79 * release;
        lag = .86 * (strike - release);
        break;
      case "bass":
        shift = -21 * high + 12 * low + 8 * release;
        sink = 15 * strike;
        lean = -.088 * high + .047 * low + .07 * release;
        twist = .72 * high - .26 * release - .18 * low;
        nod = .21 * load - .18 * release;
        height = 4 * load - 2 * release;
        gaze = low - high;
        focus = .65 * high;
        exhale = .52 * release;
        break;
    }
    return { lean, shift, sink, chest, twist, nod, height, lag, gaze, focus, exhale };
  }
}
