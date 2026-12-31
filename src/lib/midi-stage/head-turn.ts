import { portraitLight, profileLight } from "./portrait-light";
import type { PlayerLight } from "./performance-light";
import type { Instrument } from "./types";
import { frontViews } from "./performer-assets";
import { eyeDrop, faceSize, frontPixels, projectSection } from "./front-portrait";

// Artist-space sections perpendicular to each head's inclined axis.
// Each measures the near temple, nose ridge and far cheek in the source
// and the half-width of that part of the skull when seen head on.
type Section = readonly [y: number, near: number, ridge: number, far: number, width: number];
type Head = {
  x: number; y: number; pivot: number; roll: number; yaw: number;
  depth: number; breadth: number; sections: Section[];
};

const heads: Record<Instrument, Head> = {
  keys: {
    x: 365, y: 179, pivot: 354, roll: .41, yaw: .87, depth: 47, breadth: 47,
    sections: [[-53,-35,0,36,35],[-21,-12,20,46,30],[1,4,31,42,27],
      [12,6,32,42,27],[21,7,37,42,27],[26,9,34,39,25],[34,13,32,39,22],
      [42,21,30,36,16],[48,24,29,34,12],[55,9,15,27,12],[74,-24,0,20,22]],
  },
  drums: {
    x: 407, y: 220, pivot: 389, roll: .398, yaw: 1.13, depth: 50, breadth: 48,
    sections: [[-54,-44,0,44,44],[-21,-25,14,47,40],[4,-9,33,42,34],
      [14,-5,34,39,32],[22,-4,39,43,31],[26,-4,39,44,30],[29,-3,36,39,29],
      [37,0,34,39,26],[45,7,31,38,20],[51,17,29,36,12],[62,21,30,36,10]],
  },
  guitar: {
    x: 333, y: 163, pivot: 327, roll: .36, yaw: .84, depth: 61, breadth: 62,
    sections: [[-60,-36,0,44,36],[-25,-22,22,53,36],[-6,-15,29,41,35],
      [8,-11,28,40,33],[18,-8,33,38,30],[22,-7,30,37,29],[29,-5,27,34,26],
      [39,4,24,32,20],[43,10,22,27,16],[53,0,11,23,14],[77,-32,0,35,32]],
  },
  bass: {
    x: 329, y: 149, pivot: 312, roll: .26, yaw: 1.04, depth: 43, breadth: 41,
    sections: [[-48,-32,-6,32,32],[-36,-26,-4,30,31],[-25,-23,8,31,32],[-12,-18,23,34,33],[-3,-14,27,35,32],
      [10,-13,27,32,30],[20,-12,31,34,29],[23,-11,31,34,28],[27,-10,28,33,27],
      [36,-7,25,31,25],[45,0,21,30,20],[51,9,19,28,13],[60,12,19,26,10]],
  },
};

export function headOrientation(id: Instrument, turn: number) {
  const model = heads[id];
  const side = 1 + 2 * Math.min(0, Math.max(-1, turn));
  const angle = side * model.yaw;
  const facing = Math.sin(angle) / Math.sin(model.yaw);
  return {
    facing,
    x: model.pivot + (model.x - model.pivot) * facing + 4 * Math.max(0, turn),
    y: model.y - 1.8 * (1 - facing * facing),
    roll: model.roll * facing - .105 * Math.max(0, turn),
  };
}

const radius = faceSize / 2;
const span = faceSize;
const steps = 16;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// Resolve a horizontal section of the head surface. At the painted angle
// each landmark projects back to its measured position. As it turns, the
// hidden cheek and ear come into view on the other side of the ridge.
function sectionAt(rows: Section[], y: number) {
  let i = 1;
  while (i < rows.length - 1 && rows[i][0] < y) i++;
  const a = rows[i - 1], b = rows[i];
  const u = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])));
  return { near: mix(a[1], b[1], u), ridge: mix(a[2], b[2], u), far: mix(a[3], b[3], u), width: mix(a[4], b[4], u) };
}

// Carry the painted eyelids and pupils with the sockets. Inverting the
// same cheek curve used below keeps the lashes on the brow during a nod.
export function turnedEyes(id: Instrument, turn: number, eye: readonly number[]) {
  const model = heads[id];
  const angle = model.yaw * Math.round(Math.abs(1 + 2 * turn) * steps) / steps;
  const sin = Math.sin(angle) / Math.sin(model.yaw);
  const cos = Math.cos(angle) - sin * Math.cos(model.yaw);
  const dx = eye[0] - model.x, dy = eye[1] - model.y;
  const x = dx * Math.cos(model.roll) + dy * Math.sin(model.roll);
  const y = dy * Math.cos(model.roll) - dx * Math.sin(model.roll);
  const { near, ridge, far, width } = sectionAt(model.sections, y);
  const left = near * sin - width * cos;
  const right = mix(width, far, sin);
  const center = ridge * sin;
  const spread = .36 * (1 - sin);
  const b = 1 - spread;
  function arc(point: number) {
    const d = (ridge - point) / (ridge - near);
    return 2 * d / (b + Math.sqrt(b*b + 4 * spread * d));
  }
  const start = arc(x), end = arc(x + eye[2]);
  const tilt = eye[3] - model.roll;
  const eyes: [number, number, number, number][] = [
    [mix(center, left, start), y, (center - left) * (start - end), tilt],
  ];
  if (sin < .65) eyes.push([mix(center, right, end), y + tilt * eye[2], (right - center) * (start - end), -tilt]);
  return eyes;
}

function surface() {
  const c = document.createElement("canvas");
  c.width = c.height = span;
  return c;
}

function capture(model: Head, cut: Path2D, texture: CanvasPattern) {
  const ctx = surface().getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  ctx.translate(radius, radius);
  ctx.rotate(-model.roll);
  ctx.translate(-model.x, -model.y);
  ctx.fillStyle = texture;
  ctx.fill(cut);
  return { source: ctx.getImageData(0, 0, span, span).data, views: new Map<number, HTMLCanvasElement>() };
}

type Rig = NonNullable<ReturnType<typeof capture>>;
const cache = new WeakMap<CanvasPattern, Rig | null>();

function project(id: Instrument, model: Head, rig: Rig, index: number, mirror: boolean) {
  const front = frontViews();
  // Separate keys for the original fallback and both signed views.
  // Never reflect the painted hair part or exchange the two eyebrows.
  const key = front ? steps + 1 + (mirror ? steps : 0) + index : index;
  const previous = rig.views.get(key);
  if (previous) return previous;
  const face = front ? frontPixels(id, front) : undefined;
  const image = surface();
  const ctx = image.getContext("2d");
  if (!ctx) return;
  const frame = ctx.createImageData(span, span);
  const src = rig.source, dst = frame.data;
  const yaw = model.yaw * index / steps;
  const sin = Math.sin(yaw) / Math.sin(model.yaw);
  const cos = Math.cos(yaw) - sin * Math.cos(model.yaw);
  for (let row = 0; row < span; ++row) {
    const y = row + .5 - radius;
    const { near, ridge, far, width } = sectionAt(model.sections, y);
    const base = row * span * 4;
    let first = 0, last = span - 1;
    while (first < last && src[base+4*first+3] < 45) first++;
    while (first < last && src[base+4*last+3] < 45) last--;
    if (face) {
      projectSection(dst, src, face, base, first, last, { near, ridge, far, width },
        y, sin, index / steps, mirror, eyeDrop[id]);
      continue;
    }
    if (first >= last) continue;
    const l = first - radius, r = last + 1 - radius;
    const cap = Math.min(1, Math.max(0, (-y - 5) / (model === heads.bass ? 14 : 24)));
    const spread = (1 - sin) * .36;
    const crownCenter = (l + r) * .5;
    const left = mix(near * sin - width * cos, l - crownCenter * (1 - sin), cap);
    const center = sin * mix(ridge, (l+r)/2, cap);
    const right = mix(mix(width, far, sin), r - crownCenter * (1 - sin), cap);
    const outer = Math.max(1, (model.depth + near) / Math.max(6, mix(model.breadth, model.depth, sin) + left));
    const contour = crownCenter * (1 - sin);
    const back = mix(left - Math.max(0, (near - l) / outer), l - contour, cap);
    const rim = mix(mix(right + Math.max(.5, (near - l) / outer), r, Math.min(1, sin * 1.5)), r - contour, cap);
    const axis = mix(ridge, (l+r)/2, cap);
    const edge = mix(near, l, cap);
    const opposite = mix(far, r, cap);
    const limit = span - 1.001;
    for (let col = 0; col < span; ++col) {
      const x = col + .5 - radius;
      if (x < back) continue;
      const side = x > center;
      if (side && x >= rim) break;
      const margin = side ? right : left;
      const u = (x - center) / (margin - center);
      const outside = u > 1;
      const local = (x - right) / Math.max(.5, rim - right);
      const sourceX = outside ? mix(edge, l, side ? local : (left - x) / Math.max(.5, left - back))
        : mix(axis, edge, u * (1 - (1 - u) * spread * (1 - cap)));
      const farX = outside ? mix(opposite, r, local) : mix(axis, opposite, u);
      const v = Math.max(0, Math.min(limit, radius + sourceX - .5));
      const w = Math.max(0, Math.min(limit, radius + farX - .5));
      const a = base + 4 * Math.floor(v), b = base + 4 * Math.floor(w);
      const shade = side ? 1 - .12 * (1 - sin) * Math.min(1, u) : 1;
      const reveal = !side ? 0 : Math.min(1, Math.max(0, (sin - .6 + .13 * Math.min(1, u)) * 5));
      const out = base + col * 4;
      const alphaA = mix(src[a+3], src[a+7], v % 1);
      const alphaB = mix(src[b+3], src[b+7], w % 1);
      const opacity = mix(alphaA, alphaB, reveal);
      if (opacity < 1) continue;
      const weight = reveal * alphaB / opacity;
      dst[out+3] = opacity;
      for (let j = 0; j < 3; ++j) {
        const primary = mix(src[a+j], src[a+4+j], v % 1);
        const secondary = mix(src[b+j], src[b+4+j], w % 1);
        dst[out+j] = mix(primary, secondary, weight) * shade;
      }
    }
  }
  ctx.putImageData(frame, 0, 0);
  rig.views.set(key, image);
  return image;
}

/** Position a turned head about the neck, including reflected local
 * coordinates for the live eyes, mouth and individual hair locks. */
export function orientHead(ctx: CanvasRenderingContext2D, id: Instrument, cut: Path2D, texture: CanvasPattern, turn: number, light?: PlayerLight) {
  const model = heads[id];
  const { facing, roll, x, y } = headOrientation(id, turn);
  const index = Math.round(Math.min(1, Math.abs(1 + 2 * turn)) * steps);
  ctx.translate(x, y);
  ctx.rotate(roll);
  if (facing < 0) ctx.scale(-1, 1);
  if (index < steps) {
    if (!cache.has(texture)) cache.set(texture, capture(model, cut, texture) ?? null);
    const rig = cache.get(texture);
    const pose = rig && project(id, model, rig, index, facing < 0);
    if (pose) {
      ctx.drawImage(pose, -radius, -radius);
      if (light) portraitLight(ctx, id, pose, light, facing < 0);
      return true;
    }
  }
  ctx.rotate(-model.roll);
  ctx.translate(-model.x, -model.y);
  return false;
}

export function lightProfile(ctx: CanvasRenderingContext2D, id: Instrument, cut: Path2D,
  texture: CanvasPattern, light: PlayerLight, mirror: boolean) {
  const { x, y } = heads[id];
  profileLight(ctx, id, cut, texture, x, y, light, mirror);
}
