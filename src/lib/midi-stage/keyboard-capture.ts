import { sampleMotion } from "./motion-curve";

// Motion adapted from MMIP, University of Cyprus and CYENS – Centre of Excellence.
// https://mmip.cs.ucy.ac.cy/ · CC BY-NC-SA 4.0 · https://creativecommons.org/licenses/by-nc-sa/4.0/
// Piano_21_08_24_15_15_55/Rokoko.fbx, 60 Hz. Every other frame in 5499–5523
// (left) and 5394–5418 (right). Smooth each channel with [1, 2, 1]/4,
// then subtract its value at the index finger's low point (row 3).
// Columns: Finger2Distal and Hand height above Hips (mm), elevation of
// Hand → Finger3Proximal (degrees), Arm height above Hips (mm).
const left = [
  [36.1, 14.5, 12.0, 3.9],
  [25.9, 10.9, 8.6, 3.3],
  [9.3, 3.9, 3.4, 1.3],
  [0, 0, 0, 0],
  [2.5, -0.7, -0.1, -0.2],
  [5.2, -0.1, -0.4, 0.5],
  [8.0, 1.9, -1.0, 1.8],
  [10.8, 4.0, -0.9, 3.7],
  [13.3, 5.5, -0.4, 5.4],
  [16.4, 6.1, 0.9, 6.8],
  [19.0, 6.4, 2.0, 7.9],
  [21.4, 7.5, 2.4, 9.1],
  [23.4, 8.8, 2.8, 10.2],
] as const;
const right = [
  [14.3, 7.4, 2.8, 4.2],
  [11.4, 5.6, 2.5, 3.6],
  [3.9, 1.4, 1.6, 1.4],
  [0, 0, 0, 0],
  [2.5, 2.7, -2.0, 0.4],
  [8.1, 7.5, -3.1, 1.2],
  [15.7, 12.4, -2.3, 1.3],
  [16.3, 12.1, -1.2, 0.8],
  [13.0, 9.2, -1.2, -0.8],
  [8.8, 6.8, -2.8, -2.2],
  [4.5, 4.1, -4.3, -3.0],
  [3.5, 1.2, -3.3, -3.8],
  [3.7, -0.3, -2.4, -4.1],
] as const;

function ease(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

// Treat the index descent as a timing reference for each finger. Retain
// the first release only. The right hand starts another movement at row 7.
export function keyPressure(low: boolean, age: number, reach: number) {
  const clip = low ? left : right;
  const end = low ? 12 : 7;
  const frame = age < 0 ? 3 + 3 * age / (.08 + .01 * reach)
    : 3 + (end - 3) * ease((age - .045 - .01 * reach) / .12);
  if (frame <= 0 || frame >= end) return 0;
  const captured = 1 - sampleMotion(clip, frame, 0) / clip[age < 0 ? 0 : end][0];
  // The high-hand sample releases most of its travel in one frame.
  // Keep its attack and settle over the same eased release interval.
  return age < 0 ? captured : .25 * captured + .75 * (1 - (frame - 3) / (end - 3));
}

export type KeyWrist = { height: number; pitch: number; shoulder: number };

// A single articulated wrist carries the entire chord. Blend overlapping
// reaches and fade both ends of the sample into the resting pose.
export class WristMotion {
  private attacks = new Map<number, number>();

  note(age: number, force: number) {
    const weight = force * ease((age + .1) / .055) * ease((.34 - age) / .15);
    if (weight > (this.attacks.get(age) ?? 0)) this.attacks.set(age, weight);
  }

  pose(low: boolean): KeyWrist {
    const clip = low ? left : right;
    let sum = 0, peak = 0, height = 0, pitch = 0, shoulder = 0;
    for (const [age, weight] of this.attacks) {
      const frame = 3 + 30 * age;
      sum += weight;
      peak = Math.max(peak, weight);
      height += weight * sampleMotion(clip, frame, 1);
      pitch += weight * sampleMotion(clip, frame, 2);
      shoulder += weight * sampleMotion(clip, frame, 3);
    }
    const scale = sum ? peak / sum : 0;
    return { height: height * scale, pitch: pitch * scale, shoulder: shoulder * scale };
  }
}
