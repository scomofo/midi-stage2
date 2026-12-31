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

type Clip = readonly (readonly [number, number, number])[];

// Shape-preserving cubic interpolation. A turning point has zero slope,
// so a sampled low point cannot become a second hit between frames.
function sample(clip: Clip, frame: number, axis: 0 | 1 | 2) {
  const end = clip.length - 1;
  if (frame <= 0) return clip[0][axis];
  if (frame >= end) return clip[end][axis];
  const i = Math.floor(frame), t = frame - i;
  const a = clip[i][axis], b = clip[i + 1][axis];
  const slope = (l: number, r: number) => l * r > 0 ? 2 * l * r / (l + r) : 0;
  const from = i ? slope(a - clip[i - 1][axis], b - a) : 0;
  const to = i + 1 < end ? slope(b - a, clip[i + 2][axis] - b) : 0;
  return a + (b - a) * t * t * (3 - 2 * t) + t * (1 - t) * ((1 - t) * from - t * to);
}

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

export function tapMotion(t: number) {
  // Scale the complete recovery to the gap between chart events.
  const frame = t * (taps.length - 1);
  return {
    fold: sample(taps, frame, 0) / 18.1,
    lift: sample(taps, frame, 1) / 18.3,
    pitch: sample(taps, frame, 2) / 53.9,
  };
}
