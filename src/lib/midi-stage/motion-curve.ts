// Shape-preserving cubic interpolation. A turning point has zero slope,
// so a sampled low point cannot become a second hit between frames.
export function sampleMotion(clip: readonly (readonly number[])[], frame: number, axis: number) {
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
