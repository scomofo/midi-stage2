import { sampleMotion } from "./motion-curve";

// Adapted from MMIP (Multi-Modal Instrument Performances), University of Cyprus
// and CYENS – Centre of Excellence. CC BY-NC-SA 4.0 for this adapted motion.
// https://mmip.cs.ucy.ac.cy/Server/data/Guitar_12_07_24_15_21_47/Rokoko.fbx
// https://creativecommons.org/licenses/by-nc-sa/4.0/
//
// Sample every second frame at 60 Hz with FBX offset 0. Angles below are
// degrees in world space (Z up). Forearm = elbow to wrist. Hand = wrist
// to midpoint of thumb distal and index medial joints. Finger flexion =
// angle between the proximal-to-medial and medial-to-distal segments.
// Both parts use this guitar performance. The bass adapts the two right
// finger curves to alternating plucks. No bass recording is implied.
// 2985–3013 · right forearm and hand elevation, broad stroke
const strum = [
  [-34.74, 12.09],
  [-33.53, 12.92],
  [-32.81, 14.45],
  [-32.42, 15.79],
  [-32.28, 16.67],
  [-32.19, 17.46],
  [-32.10, 18.48],
  [-32.15, 19.73],
  [-32.31, 20.97],
  [-32.47, 22.42],
  [-32.69, 23.25],
  [-33.07, 21.71],
  [-33.22, 19.39],
  [-33.42, 17.31],
  [-33.46, 16.56],
] as const;

// 1454–1472 · right forearm and hand elevation, compact stroke
const pick = [
  [-33.82, 17.85],
  [-33.68, 18.48],
  [-33.59, 19.54],
  [-33.49, 20.92],
  [-33.33, 22.35],
  [-33.34, 23.07],
  [-33.47, 21.98],
  [-33.50, 20.04],
  [-33.64, 18.24],
  [-33.64, 17.64],
] as const;

// 1455–1471 · right index and middle flexion
const pluck = [
  [68.90, 58.44],
  [68.57, 61.37],
  [70.67, 65.76],
  [73.85, 68.81],
  [75.57, 71.64],
  [76.20, 73.17],
  [72.94, 70.30],
  [70.65, 65.44],
  [70.42, 62.70],
] as const;

// 780–800 · left index flexion and hand elevation
const index = [
  [73.41, 77.74],
  [75.99, 78.60],
  [78.46, 79.70],
  [82.70, 81.18],
  [88.95, 82.65],
  [96.90, 83.41],
  [101.80, 82.81],
  [94.44, 79.70],
  [85.16, 75.51],
  [80.28, 73.33],
  [78.49, 71.84],
] as const;

// 1732–1756 · left ring and middle flexion
const ring = [
  [35.89, 45.64],
  [42.07, 48.89],
  [48.87, 51.84],
  [49.79, 52.79],
  [53.04, 53.88],
  [62.12, 54.97],
  [66.55, 59.35],
  [64.46, 61.81],
  [58.57, 60.50],
  [55.80, 58.09],
  [56.26, 51.91],
  [50.57, 47.89],
  [33.73, 50.23],
] as const;

// Anchor each end separately so the underlying shift of playing position
// never drags the hand off a new string. The atlas sets the range of travel.
function motion(clip: readonly (readonly number[])[], axis: number, peak: number, frame: number) {
  const end = clip.length - 1;
  if (frame <= 0 || frame >= end) return 0;
  const base = clip[frame < peak ? 0 : end][axis];
  return Math.max(0, (sampleMotion(clip, frame, axis) - base) / (clip[peak][axis] - base));
}

// A prepared stroke loads in the opposite direction. Keep the recorded
// timing between arm and hand within each half of the gesture.
export function strokeMotion(age: number, chord: boolean) {
  const clip = chord ? strum : pick;
  const peak = chord ? 10 : 5;
  const end = clip.length - 1;
  // Ease into the amplified forearm arc before letting the wrist catch up.
  const phase = (t: number) => t * (.35 + .65 * t);
  const frame = age < 0 ? phase(1 + age / .105) * end :
    age < .063 ? phase(age / .063) * peak : peak + (end - peak) * (age - .063) / .17;
  return {
    arm: motion(clip, 0, chord ? 6 : 4, frame),
    wrist: motion(clip, 1, peak, frame),
  };
}

export function pluckMotion(age: number, finger: number) {
  return motion(pluck, finger, 5, age <= .063 ? age / .063 * 5 : 5 + (age - .063) / .17 * 3);
}

export function fretMotion(age: number, finger: number) {
  const release = Math.max(0, (age - .063) / .182);
  const touch = Math.min(1, (age + .105) / .09);
  const frame = (peak: number, end: number) => touch * peak + release * (end - peak);
  // The little finger shares the adjacent ring finger’s motion.
  const pressure = finger === 3 ? motion(index, 0, 6, frame(6, 10)) :
    finger === 2 ? motion(ring, 1, 7, frame(7, 12)) : motion(ring, 0, 6, frame(6, 12));
  return { pressure, wrist: motion(index, 1, 5, frame(6, 10)) };
}
