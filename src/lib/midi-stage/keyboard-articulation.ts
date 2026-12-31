import { keyPressure, WristMotion } from "./keyboard-capture";

// Pressures run from the lowest key to the highest on each hand. Use the
// same register split as PlayingHand. Fold remote octaves into the visible
// span so an imported bass line does not play entirely with one finger.
function digit(pitch: number) {
  const relative = pitch - (pitch <= 60 ? 54 : 66);
  const step = Math.abs(relative) <= 6 ? relative : (relative % 12 + 18) % 12 - 6;
  return Math.round(2 + step / 3);
}

function fingers(notes: Map<number, number>) {
  const pressure = [0, 0, 0, 0, 0];
  // Assign held or fully struck notes first. On a close chord, let the
  // neighbouring finger take over instead of losing a second voice.
  const pitches = Array.from(notes.keys()).sort((a, b) => notes.get(b)! - notes.get(a)! || a - b);
  for (let i = 0; i < Math.min(5, pitches.length); i++) {
    const pitch = pitches[i], target = digit(pitch);
    let index = target;
    for (let gap = 1; pressure[index]; gap++) {
      if (target + gap < 5 && !pressure[target + gap]) index = target + gap;
      else if (target >= gap && !pressure[target - gap]) index = target - gap;
    }
    pressure[index] = notes.get(pitch)!;
  }
  return pressure;
}

// Rebuild the pose from song time so rewinds never inherit a previous grip.
export class KeyboardArticulation {
  private low = new Map<number, number>();
  private high = new Map<number, number>();
  private lowWrist = new WristMotion();
  private highWrist = new WristMotion();
  get left() { return fingers(this.low); }
  get right() { return fingers(this.high); }
  get wrists() { return { left: this.lowWrist.pose(true), right: this.highWrist.pose(false) }; }

  note(age: number, pitch: number, force: number) {
    // Clear a key a little ahead of the wrist on short notes. Even a soft
    // scored note seats the fingertip, while the arm still reflects force.
    const reach = Math.abs(digit(pitch) - 2);
    const low = pitch <= 60;
    (low ? this.lowWrist : this.highWrist).note(age, force);
    this.hold(pitch, keyPressure(low, age, reach) * Math.min(1, force / .76));
  }

  hold(pitch: number, amount: number) {
    if (amount <= 0) return;
    const notes = pitch <= 60 ? this.low : this.high;
    notes.set(pitch, Math.max(notes.get(pitch) ?? 0, amount));
  }
}
