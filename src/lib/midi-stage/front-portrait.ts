import type { Instrument } from "./types";

// Measured in front-views.webp. Register the eyes and jaw to the same
// neck pivot as the profile. Only head pixels travel with the cranium.
const portraits = {
  drums: {
    x: 941, y: 226, sx: .24, sy: .214,
    lip: [944, 376],
    mask: "M677 1H1215V360H1090L1055 349Q1047 358 1044 384Q1037 404 981 446Q954 464 907 449L846 400Q836 393 831 353L808 341H677Z",
  },
  keys: {
    x: 326, y: 242, sx: .237, sy: .226,
    lip: [330, 387],
    mask: "M22 4H602V484L401 481L381 465L408 452L405 422L401 408Q362 453 336 457Q306 462 278 435L248 406L251 448L276 458L255 478L22 491Z",
  },
  guitar: {
    x: 330, y: 840, sx: .247, sy: .222,
    lip: [333, 978],
    mask: "M12 628H611V1121L581 1100Q561 1148 531 1135L545 1115Q507 1154 493 1126L460 1109L449 1072L427 1109L424 1038L439 1006L436 988L386 1033Q341 1073 300 1045L228 991L229 1057Q272 1087 258 1134L237 1105L210 1146L164 1126L136 1145L105 1110L50 1122L20 1099Z",
  },
  bass: {
    x: 942, y: 828, sx: .234, sy: .222,
    lip: [949, 975],
    mask: "M710 629H1176V936L1062 947L1058 982Q1056 1005 1014 1028L974 1054Q953 1067 919 1056L855 1018Q824 1000 823 978L819 941L710 932Z",
  },
} as const;

export const faceSize = 172;
const registered = new Map<Instrument, Uint8ClampedArray>();

export function frontPixels(id: Instrument, image: HTMLImageElement) {
  const span = faceSize;
  const cached = registered.get(id);
  if (cached) return cached;
  const p = portraits[id];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = span;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  ctx.translate(span / 2, span / 2);
  ctx.scale(p.sx, p.sy);
  ctx.translate(-p.x, -p.y);
  ctx.clip(new Path2D(p.mask));
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, span, span).data;
  registered.set(id, data);
  return data;
}

// New frontal texture and old stage texture meet on the same cheek
// surface. At the profile the original lighting and silhouette take over.
export function frontWeight(angle: number) {
  const t = Math.min(1, Math.max(0, (Math.abs(angle) - .42) / .27));
  return 1 - t * t * (3 - 2 * t);
}

// Acknowledgements follow the two middle claps. The four players hold
// their heads differently and release their smiles at different times.
const responses = {
  drums: { tilt: -.093, dip: 3.8, peak: .34 },
  keys: { tilt: .062, dip: 2.1, peak: .57 },
  guitar: { tilt: -.113, dip: 2.7, peak: .26 },
  bass: { tilt: .078, dip: 4.2, peak: .49 },
};

function smooth(x: number) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

export function acknowledge(id: Instrument, time: number, beats: number[], strength: number) {
  if (!strength) return null;
  const { tilt, dip, peak } = responses[id];
  const t = (time - beats[1]) / Math.max(.01, beats[2] - beats[1]);
  const bow = smooth(t / peak) * smooth((1 - t) / (1 - peak));
  return {
    roll: strength * tilt * (1 - 1.6 * smooth(t)),
    drop: strength * dip * bow,
    smile: strength * smooth((t + .03) / .52) * smooth((1.05 - t) / .25),
  };
}

// Hold eye contact for this short response. The smile follows the bow.
export function paintResponse(ctx: CanvasRenderingContext2D, id: Instrument,
  { smile }: NonNullable<ReturnType<typeof acknowledge>>) {
  if (smile <= .01) return;
  const p = portraits[id];
  ctx.save();
  ctx.translate((p.lip[0] - p.x) * p.sx, (p.lip[1] - p.y) * p.sy);
  ctx.globalAlpha *= smile * .73;
  ctx.beginPath();
  ctx.moveTo(-10, -.7);
  ctx.quadraticCurveTo(0, .4 - smile, 10, -1.3);
  ctx.quadraticCurveTo(0, .7 + 3 * smile, -10, -.7);
  ctx.fillStyle = "#491d17";
  ctx.fill();
  ctx.restore();
}

type Slice = { near: number; ridge: number; far: number; width: number };
const interpolate = (a: number, b: number, t: number) => a + (b - a) * t;

// Vertical distance in registered pixels between each pair of eyelines.
// Carry the brow and lashes together, tapering to zero at crown and lips.
export const eyeDrop = { drums: 7, keys: 2, guitar: 2, bass: 4 };

function sample(data: Uint8ClampedArray, pixel: number, dx: number, dy: number) {
  const top = interpolate(data[pixel], data[pixel+4], dx);
  if (!dy) return top;
  const next = pixel + faceSize * 4;
  return interpolate(top, interpolate(data[next], data[next+4], dx), dy);
}

// A ring across the skull has five measured meridians. The ridge is
// carried by the sine of yaw, the contour by the silhouette of the
// two paintings. Resolve occlusion once before sampling either view.
export function projectSection(dst: Uint8ClampedArray, side: Uint8ClampedArray, face: Uint8ClampedArray,
  base: number, first: number, last: number, section: Slice, y: number, sin: number, yaw: number, mirror: boolean, drop = 0) {
  const span = faceSize;
  const radius = span / 2;
  let a = 0, b = span - 1;
  while (a < b && face[base+4*a+3] < 45) a++;
  while (b > a && face[base+4*b+3] < 45) b--;
  const front = frontWeight(yaw);
  const dy = drop * smooth(1 - Math.abs(y - 10) / 20);
  const fy = front === 0 ? 0 : -dy * (1 - front);
  const sy = front === 1 ? 0 : dy * front;
  const fRow = Math.floor(fy) * span * 4, sRow = Math.floor(sy) * span * 4;
  const fMix = fy - Math.floor(fy), sMix = sy - Math.floor(sy);
  const L = (mirror ? span - 1 - b : a) - radius;
  const R = (mirror ? span - a : b + 1) - radius;
  const l = first - radius, r = last + 1 - radius;
  if (a >= b || first >= last) {
    // Stray curls can extend beyond the other view.
    if (a >= b && first >= last) return;
    const source = first >= last ? face : side;
    const opacity = first >= last ? front : 1 - front;
    for (let i = 0; i < span; ++i) {
      const k = base + i * 4;
      const from = base + (first >= last && mirror ? span - 1 - i : i) * 4;
      if (source[from+3] === 0) continue;
      for (let j = 0; j < 3; j++) dst[k+j] = source[from+j];
      dst[k+3] = source[from+3] * opacity;
    }
    return;
  }
  const cap = Math.max(0, Math.min(1, (.5 - y) / 30));
  const width = section.width;
  // Give the ear and temple their own surface area, including where
  // a curl or the end of a jaw runs out before the measured cheek.
  const p = Math.max(L + (R-L)*.32, Math.min(R - (R-L)*.32, 0));
  const q = Math.max(l + (r-l)*.26, Math.min(r - (r-l)*.07, interpolate(section.ridge, (l+r)/2 + 8, cap)));
  const near = Math.max(l + (q-l)*.24, Math.min(l + (q-l)*.57, interpolate(section.near, l + (q-l)*.37, cap)));
  const far = Math.min(q + (r-q)*.79, Math.max(q + (r-q)*.34, section.far));
  const x0 = [L, Math.max(L+(p-L)*.29, p-width), p, Math.min(R-(R-p)*.28, p+width), R];
  const x1 = [l, near, q, far, r];
  // The side painting exposes the neck under the near ear. Keep
  // that cut out of the cheek until it has rotated past the jaw.
  const lower = Math.max(0, Math.min(1, (y - 15) / 22));
  const outline = interpolate(yaw, 1 - front, lower * lower * (3 - 2 * lower));
  const jaw = lower * front * sin * Math.min(24, section.ridge) * .67;
  const x = [
    interpolate(L, l, outline) + jaw,
    interpolate(x0[1], near, outline) + jaw,
    interpolate(p, q, sin * (1 - .24 * lower * front)),
    interpolate(x0[3], far, outline) + jaw,
    interpolate(R, r, outline) + jaw,
  ];
  for (let i = 1; i < 4; i++) x[i] = Math.max(x[i-1], Math.min(x[i], x[4]));
  const end = Math.min(span, Math.ceil(x[4]+radius-.5));
  let j = 0;
  for (let i = Math.max(0, Math.ceil(x[0]+radius-.5)); i < end; i++) {
    const u = i - radius + .5;
    while (j < 3 && u >= x[j+1]) j++;
    const t = (u - x[j]) / Math.max(.001, x[j+1] - x[j]);
    const fx = interpolate(x0[j], x0[j+1], t);
    const sx = interpolate(x1[j], x1[j+1], t);
    const f = Math.max(0, Math.min(span-1.001, radius - .5 + (mirror ? -fx : fx)));
    const s = Math.max(0, Math.min(span-1.001, radius - .5 + sx));
    const fi = base + Math.floor(f) * 4, si = base + Math.floor(s) * 4;
    const fa = interpolate(face[fi+3], face[fi+7], f%1) * front;
    const sa = interpolate(side[si+3], side[si+7], s%1) * (1 - front);
    const k = base + i * 4;
    if (fa + sa < 1) continue;
    // Keep the broad blend for the silhouette. The two paintings have
    // different eyelines and mouth shapes, so let one view supply those
    // details before the other cheek has completely rotated out of view.
    const coverage = fa / (fa + sa);
    const detail = smooth((coverage - .385) / .48);
    const weight = interpolate(coverage, detail, .97 - .5 * cap);
    dst[k+3] = fa + sa;
    const shade = 1 - .14 * sin * Math.max(-.45, Math.min(1, fx / width))
      - .24 * Math.max(cap, Math.min(1, Math.abs(fx) / width)) * (1 - front * .65);
    const useF = fy !== 0 && sample(face, fi+3+fRow, f%1, fMix) > 250;
    const useS = sy !== 0 && sample(side, si+3+sRow, s%1, sMix) > 250;
    for (let channel = 0; channel < 3; channel++) {
      const c = sample(face, fi+channel+(useF ? fRow : 0), f%1, useF ? fMix : 0);
      const d = sample(side, si+channel+(useS ? sRow : 0), s%1, useS ? sMix : 0);
      dst[k+channel] = interpolate(d, c * shade, weight);
    }
  }
}
