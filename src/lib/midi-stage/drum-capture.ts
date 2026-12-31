import { sampleMotion as sample } from "./motion-curve";

// Adapted from MMIP, University of Cyprus and CYENS – Centre of Excellence.
// https://mmip.cs.ucy.ac.cy/ · CC BY-NC-SA 4.0 · https://creativecommons.org/licenses/by-nc-sa/4.0/
// Drums_20-22-43__2024-09-03.fbx, left arm at 60 Hz, sampled every two frames.
// See docs/drum-motion.md for attribution, extraction and retargeting.
// Degrees relative to contact: elbow flexion, forearm elevation, hand elevation.
const accent = [
  [-31.9, 14.9, 6.6],
  [-19.2, 21.9, 12.0],
  [-6.2, 27.5, 19.8],
  [4.9, 30.0, 31.5],
  [11.4, 26.3, 44.6],
  [10.9, 16.9, 50.0],
  [4.8, 5.5, 40.7],
  [0.2, 0.7, 11.4],
  [0, 0, 0],
  [4.1, 2.8, 6.8],
  [7.8, 11.3, 14.9],
  [11.7, 20.2, 20.2],
  [14.4, 25.6, 23.7],
  [15.6, 27.9, 29.0],
] as const;

const taps = [
  [0, 0, 0],
  [3.8, 3.1, 16.9],
  [8.7, 8.9, 21.3],
  [11.7, 12.4, 34.4],
  [14.8, 15.8, 41.0],
  [17.3, 18.3, 47.2],
  [18.1, 17.7, 50.8],
  [14.8, 13.0, 53.9],
  [7.0, 5.2, 42.8],
  [0.4, 0.7, 22.3],
  [0, 0, 0],
] as const;

// The final three columns track the middle, ring and little fingers'
// opening angles at the middle knuckles, also relative to contact.
const backbeat = [
  [19.1, 39.0, 64.0, 0, -5.9, -14.0],
  [17.2, 33.0, 71.1, 0.4, -1.1, -2.2],
  [12.9, 22.9, 67.6, 1.8, 2.1, 0.9],
  [3.9, 8.2, 48.9, 0.2, -1.0, 1.4],
  [-0.7, 0.4, 9.8, -3.3, 3.8, 2.4],
  [0, 0, 0, 0, 0, 0],
  [2.4, 4.6, 23.0, -4.3, -11.6, -16.1],
  [5.3, 9.4, 26.1, -4.0, -11.3, -19.0],
  [10.0, 18.1, 39.0, -1.0, -8.5, -17.0],
  [16.6, 30.0, 46.9, -2.2, -8.3, -16.6],
  [20.5, 43.3, 53.1, -2.2, -6.8, -14.7],
] as const;

const reach = [
  [21.0, 31.5, 37.2, 2.4, 4.0, 0.5],
  [24.2, 30.9, 42.8, 4.3, 6.8, 2.1],
  [22.3, 25.0, 48.6, 2.0, 4.4, 0],
  [13.5, 14.8, 43.9, -2.9, 0.2, -1.7],
  [3.2, 5.4, 24.3, -6.1, -7.0, -9.6],
  [0, 0, 0, 0, 0, 0],
  [7.1, 5.9, 6.1, -2.7, -5.8, -4.5],
  [14.4, 13.3, 18.5, -4.4, -8.0, -8.0],
  [20.6, 19.1, 33.5, -0.6, -3.2, -0.3],
  [23.4, 21.2, 40.5, -0.1, -0.1, 4.2],
  [21.4, 19.6, 42.1, -0.2, -0.3, 3.6],
] as const;

const ghost = [
  [-0.3, -0.1, 40.2, 0.3, -0.5, 6.1],
  [-1.4, -0.3, 23.5, -2.9, -3.6, -0.9],
  [0, 0, 0, 0, 0, 0],
  [2.7, 2.2, 14.0, -2.3, -5.1, -8.8],
  [2.1, 1.0, 31.4, -1.0, -4.3, -7.8],
  [0, -0.5, 44.1, 0.8, -1.3, 5.5],
] as const;

const doubleBackbeat = [
  [0, 0, 0],
  [2.9, 4.8, 22.2],
  [6.3, 9.7, 24.4],
  [11.4, 18.6, 36.4],
  [18.5, 30.7, 43.4],
  [23.0, 44.2, 48.7],
  [20.6, 47.4, 51.6],
  [18.1, 42.6, 55.4],
  [15.6, 32.8, 61.0],
  [10.1, 18.6, 54.2],
  [0.1, 3.8, 30.5],
  [0, 0, 0],
] as const;

const doubleReach = [
  [0, 0, 0],
  [5.9, 4.6, 5.2],
  [11.9, 10.7, 16.7],
  [16.9, 15.1, 30.9],
  [18.5, 15.8, 36.9],
  [15.2, 12.9, 37.6],
  [7.1, 6.2, 24.1],
  [0, 0, 0],
] as const;

const radians = Math.PI / 180;

export function crashMotion(age: number) {
  // Frame 3594 is the low point of the outward reach.
  const frame = 8 + age * 30;
  return {
    fold: sample(accent, frame, 0) * radians,
    lift: sample(accent, frame, 1) * radians,
    pitch: sample(accent, frame, 2) * radians,
  };
}

export function tapMotion(t: number, surface: "cymbal" | "snare" | "tom") {
  // Normalize by each recovery's measured peaks. The time between
  // contacts follows the chart, retaining the offset between peaks.
  const clip = surface === "tom" ? doubleReach : surface === "snare" ? doubleBackbeat : taps;
  const frame = t * (clip.length - 1);
  const heights = surface === "tom" ? [18.5, 15.8, 37.6] : surface === "snare" ? [23, 47.4, 61] : [18.1, 18.3, 53.9];
  return {
    fold: sample(clip, frame, 0) / heights[0],
    lift: sample(clip, frame, 1) / heights[1],
    pitch: sample(clip, frame, 2) / heights[2],
  };
}

// A central stroke (1484), a farther reach (2582) and a short wrist
// tap (4619). Crossfade by velocity to keep a quiet tap in the hand.
function strokeAxis(age: number, power: number, tom: boolean, axis: number, peak = 1, softPeak = peak) {
  const weight = Math.min(1, Math.max(0, (power - .24) / .52));
  const light = sample(ghost, 2 + age * 30, axis) / softPeak;
  const strong = sample(tom ? reach : backbeat, 5 + age * 30, axis) / peak;
  return light + (strong - light) * weight;
}

export function skinMotion(age: number, power: number, tom: boolean) {
  return {
    fold: strokeAxis(age, power, tom, 0, tom ? 24.2 : 20.5, 20.5),
    lift: strokeAxis(age, power, tom, 1, tom ? 31.5 : 43.3, 43.3),
    pitch: strokeAxis(age, power, tom, 2, tom ? 48.6 : 71.1, 44.1),
  };
}

export function fingerMotion(age: number, power: number, tom: boolean) {
  return {
    middle: strokeAxis(age, power, tom, 3),
    ring: strokeAxis(age, power, tom, 4),
    little: strokeAxis(age, power, tom, 5),
  };
}
