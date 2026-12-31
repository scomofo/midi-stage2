import type { StrumDirection } from "./strum-guide";

function ease(t: number) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

// Index from the lowest string at the top edge of the painted neck.
// Preserve authored string numbers even with a non-standard tuning.
// For plain MIDI, use register as a visual cue, never a scoring input.
function course(bass: boolean, pitch: number, string?: number) {
  const last = bass ? 3 : 5;
  if (string !== undefined && string > 0 && string <= last + 1) return last + 1 - string;
  if (!bass && pitch >= 64) return 5;
  if (!bass && pitch >= 59) return 4;
  return Math.max(0, Math.min(last, Math.floor((pitch - (bass ? 28 : 40)) / 5)));
}

/** A frame of the two hands. Sample the strike and its release in playback
 * seconds, including the house band's approach. No integration across seeks. */
export class StringPerformance {
  readonly bass: boolean;
  // Pinky to index, in screen order. The plucking pair is index, middle.
  readonly pressure = [0, 0, 0, 0];
  readonly depth = [0, 0, 0, 0];
  readonly pluck = [0, 0];
  readonly curl = [0, 0];
  readonly reach = [0, 0];
  sweep = 0;
  private centre = 0;
  private weight = 0;
  private previous = 0;
  private age = Infinity;

  constructor(id: "guitar" | "bass") {
    this.bass = id === "bass";
  }

  note(age: number, pitch: number, count: number, force: number, fret?: number, string?: number,
    direction?: StrumDirection) {
    const prepare = ease(1 + age / .105);
    const press = ease((age + .105) / .09) * (1 - ease((age - .055) / .19));
    this.hold(pitch, press, fret, string);
    const row = course(this.bass, pitch, string);
    const through = ease(age / .063) * (1 - ease((age - .063) / .17));
    if (this.bass) {
      const i = count % 2 === 1 ? 0 : 1;
      const contact = prepare * (1 - ease(age / .092));
      // Touch the selected string, rake toward the palm and relax.
      this.reach[i] += (row / 3 - this.reach[i]) * contact;
      this.pluck[i] = Math.max(this.pluck[i], contact);
      this.curl[i] = Math.max(this.curl[i] * (1 - prepare), through * force);
    } else {
      // One sweep per chord. Blend into a new stroke from the outgoing
      // one, so rapid alternations never swap direction at a velocity tie.
      if (this.age !== age) {
        this.previous = this.sweep;
        this.age = age;
        this.centre *= 1 - prepare;
        this.weight *= 1 - prepare;
      }
      const lead = age < 0 ? Math.sin(Math.PI * prepare) : 0;
      this.sweep = this.previous * (1 - Math.max(lead, prepare)) +
        (direction === "up" ? -1 : 1) * (through - lead * .88) * force;
      const contact = prepare * (1 - ease(age / .085));
      this.centre += (row / 5 - .5) * contact;
      this.weight += contact;
    }
  }

  get pickOffset() {
    return this.centre / Math.max(1, this.weight);
  }

  hold(pitch: number, amount: number, fret?: number, string?: number) {
    if (fret === 0 || amount <= 0) return;
    const row = course(this.bass, pitch, string);
    // Approximate a four-fret box. Adjacent strings fretted together
    // can share a barre. An authored open string needs no pressure.
    const index = 3 - (fret === undefined ? Math.round(pitch) : fret - 1) % 4;
    const pressure = this.pressure[index];
    const combined = Math.max(pressure, amount);
    const fraction = row / (this.bass ? 3 : 5);
    this.depth[index] = this.depth[index] * (combined - amount) / (pressure || 1) + fraction * amount;
    this.pressure[index] = combined;
  }
}
