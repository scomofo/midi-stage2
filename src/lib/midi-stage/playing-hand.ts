import { clamp } from "./engine";
import type { Instrument } from "./types";

// A hand spans several keys/frets. Aim the wrist at the centre of a chord,
// leaving the individual fingers room to press either side of it. MIDI
// pitches describe register, not physical strings. Prefer authored frets.
function position(id: Instrument, pitch: number, fret?: number) {
  if (id === "keys") return pitch <= 60 ? (pitch - 54) / 6 : (pitch - 66) / 6;
  if (id === "guitar" && fret !== undefined) return (fret - 5) / 5;
  return id === "bass" ? (pitch - 36) / 8 : (pitch - 55) / 12;
}

/** One frame, sampled in onset order. Interpolate from the previous grip
 * even when two notes are closer together than a full change of position. */
export class PlayingHand {
  private time = -Infinity;
  private from = 0;
  private aim = 0;
  private tones = 0;
  private progress = 0;
  private rest = 0;
  private held = 0;
  private weight = 0;

  attack(id: Instrument, pitch: number, time: number, progress: number, rest: number, fret?: number) {
    if (time < this.time) return;
    if (time > this.time) {
      this.from = this.travel();
      this.time = time;
      this.aim = this.tones = 0;
      this.progress = progress;
      this.rest = rest;
    }
    this.aim += position(id, pitch, fret);
    this.tones++;
  }

  hold(id: Instrument, pitch: number, weight: number, fret?: number) {
    this.held += clamp(position(id, pitch, fret), -1, 1) * weight;
    this.weight += weight;
  }

  travel() {
    const sustained = this.held / Math.max(1, this.weight);
    if (!this.tones) return sustained;
    const target = clamp(this.aim / this.tones, -1, 1);
    const grip = this.from + (target - this.from) * this.progress;
    return grip + (sustained - grip) * this.rest;
  }
}
