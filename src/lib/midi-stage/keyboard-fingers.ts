import type { PlayerLight } from "./performance-light";

type Context = CanvasRenderingContext2D;

// Coordinates are in the keyboard plane, seen from the front. Mira's
// anatomical right hand is on screen left. Each row is ordered by key.
// The thumb starts behind the index knuckle, closer to the wrist. Its
// free pad opens toward the other hand, away from the four curled fingers.
const hands = [
  { wrist: [317, 358], roots: [[326, 363.7], [333.5, 362.1], [341, 361.2], [348.5, 361.8], [342, 359]],
    keys: [326, 337, 348, 359, 370], widths: [.77, .91, .99, .94, 1],
    free: [[327.5, 375.5], [336, 378], [345, 379.1], [354.5, 377.8], [365.8, 374]] },
  { wrist: [431, 352], roots: [[445, 353], [443, 355.4], [450.5, 354.5], [458, 354.8], [465.5, 356.7]],
    keys: [436, 447, 458, 469, 480], widths: [1, .94, .99, .91, .77],
    free: [[426.7, 370.2], [442, 373.2], [451.2, 373.7], [462.1, 372.8], [471.2, 370.5]] },
];
const slope = .049;
const thumbDepth = 3.6;

export function keyboardFinger(low: boolean, index: number, pressure: number, dx: number, dy: number, roll: number,
  neighbour = 0) {
  const hand = hands[low ? 0 : 1];
  const [wx, wy] = hand.wrist, [x, y] = hand.roots[index];
  const thumb = index === (low ? 4 : 0);
  // The shorter thumb rests on its side, farther back on the same key.
  const keyX = hand.keys[index], keyY = 384.1 - (keyX - 346) * slope - (thumb ? thumbDepth : 0);
  const c = Math.cos(roll), s = Math.sin(roll);
  const rootX = wx + dx + c * (x - wx) - s * (y - wy);
  const rootY = wy + dy + s * (x - wx) + c * (y - wy);
  const [fx, fy] = hand.free[index];
  // The thumb opposes the palm on a shallow arc. An unloaded neighbour
  // flexes less on the thumb side, where a high lift would close the web.
  const arc = pressure * (1 - pressure);
  const u = fx - wx + arc * (thumb ? (low ? 2.5 : -2.5) : .9);
  const v = fy - wy - (thumb ? .85 : 2.35) * neighbour - arc * (thumb ? .65 : 1.3);
  // Free digits travel as a hand, including when lifted away from the
  // keyboard. A loaded pad remains locked to the original key.
  const tipX = keyX + (1 - pressure) * (wx + dx + c * u - s * v - keyX);
  const tipY = keyY + (1 - pressure) * (wy + dy + s * u + c * v - keyY);
  return { pressure, keyX, keyY, rootX, rootY, tipX, tipY, thumb, width: hand.widths[index] };
}

// Replace the two missing spans of the painted keyboard with one continuous
// row of keys. The same front edge locates both the inset keys and the hands.
let keybed: HTMLCanvasElement | undefined;

export function drawKeybed(ctx: Context) {
  if (!keybed) {
    const strip = document.createElement("canvas");
    strip.width = 363 * 3;
    strip.height = 17 * 3;
    const ink = strip.getContext("2d");
    if (!ink) return;
    ink.scale(3, 3);
    const ivory = ink.createLinearGradient(0, 0, 0, 17);
    ivory.addColorStop(0, "#402f2a");
    ivory.addColorStop(.16, "#c6a47b");
    ivory.addColorStop(.35, "#dfcfb9");
    ivory.addColorStop(.74, "#ffefda");
    ivory.addColorStop(.77, "#85715d");
    ivory.addColorStop(.89, "#523d2a");
    ivory.addColorStop(1, "#e2c9a5");
    ink.fillStyle = ivory;
    ink.fillRect(0, 0, 363, 17);
    ink.fillStyle = "#21181a";
    ink.fillRect(0, 0, 1.5, 15);
    ink.fillRect(361.5, 0, 1.5, 15);
    const ebony = ink.createLinearGradient(0, 1.5, 0, 13);
    ebony.addColorStop(0, "#19110e");
    ebony.addColorStop(.35, "#46342a");
    ebony.addColorStop(.44, "#6a5542");
    ebony.addColorStop(.54, "#241914");
    ebony.addColorStop(1, "#0c0b0a");
    for (let i = 1; i < 33; i++) {
      const x = i * 11;
      ink.fillStyle = "#5134229b";
      ink.fillRect(x, 2.5, .9, 12.5);
      if (i % 7 === 0 || i % 7 === 3) continue;
      ink.fillStyle = "#29160c87";
      ink.fillRect(x - 4.2, 3, 9.3, 9.5);
      ink.fillStyle = ebony;
      ink.beginPath();
      ink.roundRect(x - 3.8, 1.5, 7.6, 9.9, .7);
      ink.fill();
      ink.fillStyle = "#e8c79365";
      ink.fillRect(x - 3.5, 3.6, .7, 6);
      ink.fillRect(x - 3, 5.8, 6, .7);
    }
    keybed = strip;
  }
  ctx.save();
  ctx.translate(199.5, 384.1 - slope * (199.5 - 346));
  ctx.transform(1, -slope, .92, 1, 0, 0);
  ctx.drawImage(keybed, 0, -12.5, 363, 17);
  ctx.restore();
}

// Mask the illustrated palms before drawing the still portrait. Keep the
// cuff and the keyboard case. Quiet modes use the same five digits at rest.
let cuffs: Path2D | undefined;
let resting: HTMLCanvasElement | undefined;

export function clipRestingHands(ctx: Context) {
  if (!cuffs) {
    cuffs = new Path2D(
      "M312 363 Q315 352 326 350 Q342 354 354 357 L368 366 L371 386 L318 388 L315 371Z " +
      "M426 355 Q427 345 439 343 L450 346 Q468 350 491 363 L490 367 L486 369 L484 379 L431 381 L429 364Z",
    );
    cuffs.rect(0, 0, 768, 768);
  }
  ctx.clip(cuffs, "evenodd");
}

export function drawRestingKeys(ctx: Context) {
  if (!resting) {
    const strip = document.createElement("canvas");
    strip.width = 384 * 3;
    strip.height = 64 * 3;
    const ink = strip.getContext("2d");
    if (!ink) return;
    ink.scale(3, 3);
    ink.translate(-185, -336);
    // Continue the dark fabric behind the gaps in the near hand.
    const waist = ink.createLinearGradient(311, 0, 370, 0);
    waist.addColorStop(0, "#251c16");
    waist.addColorStop(.5, "#120f10");
    waist.addColorStop(1, "#302723");
    ink.fillStyle = waist;
    ink.fill(new Path2D("M312 362 L324 350 L353 356 L368 364 L371 375 H315Z"));
    drawKeybed(ink);
    playFingers(ink, false, undefined, 0, 0, 0);
    playFingers(ink, true, undefined, 0, 0, 0);
    resting = strip;
  }
  ctx.drawImage(resting, 185, 336, 384, 64);
}

type FingerPose = ReturnType<typeof keyboardFinger>;

// Local axes follow the palm. Positive Z is toward the audience. Pin the
// soft pad to the key first and solve the three links back to the hand.
// For the thumb the first link is the metacarpal, with two phalanges.
function joint(x: number, y: number, z: number, r: number) {
  return { x, y, z, r };
}

type Joint = ReturnType<typeof joint>;

export function keyJoints(low: boolean, pose: FingerPose, dx: number, dy: number, roll: number) {
  const [wx, wy] = hands[low ? 0 : 1].wrist;
  const c = Math.cos(roll), s = Math.sin(roll);
  const point = (x: number, y: number, z: number, r: number) => {
    const u = x - wx - dx, v = y - wy - dy;
    return joint(c * u + s * v, c * v - s * u, z, r);
  };
  const { width: w, thumb, pressure } = pose;
  const pad = (thumb ? 2.91 : 2.2) * w;
  const root = point(pose.rootX, pose.rootY, thumb ? -2.25 : .25, (thumb ? 4.15 : 3.88) * w);
  const end = point(pose.tipX, pose.tipY - pad, root.z + (thumb ? 4.2 : 1.45 + .9 * pressure), pad);
  const x = end.x - root.x, y = end.y - root.y, z = end.z - root.z;
  const gap = Math.hypot(x, y, z);
  const length = thumb ? (low ? 31.5 : 27.5) : Math.max(20.75, 24.1 * w);
  const a = length * .46, b = length * .31, d = length - a - b;
  // The last knuckle opens as the key descends. Collapse the last two
  // bones into one reach, solve the first hinge, then open the second.
  const curl = (thumb ? .42 : .56) * (1 - pressure * .62);
  const distal = Math.sqrt(b * b + d * d + 2 * b * d * Math.cos(curl));
  // An outlying chord can extend the hand past its relaxed reach.
  // Let the metacarpal fan toward the key rather than stretch the nail.
  const reach = Math.min(gap, a + distal);
  const ux = x / gap, uy = y / gap, uz = z / gap;
  root.x += (gap - reach) * ux;
  root.y += (gap - reach) * uy;
  root.z += (gap - reach) * uz;
  const along = (reach * reach + a * a - distal * distal) / (2 * reach);
  const arch = Math.sqrt(Math.max(0, a * a - along * along));
  // The knuckles lead slightly toward the audience. Oppose the thumb
  // across the palm, below that finger, without copying its curl.
  const lean = thumb ? (low ? -.24 : -.50) : (low ? .385 : .32) - .08 * pressure;
  const dot = ux * lean + uz;
  const norm = Math.sqrt(Math.max(.001, 1 + lean * lean - dot * dot));
  const vx = (lean - dot * ux) / norm, vy = -dot * uy / norm, vz = (1 - dot * uz) / norm;
  const p = joint(root.x + along * ux + arch * vx, root.y + along * uy + arch * vy,
    root.z + along * uz + arch * vz, (thumb ? 3.25 : 2.99) * w);
  const u = (distal * distal + b * b - d * d) / (2 * distal);
  const v = Math.sqrt(Math.max(0, b * b - u * u));
  const alongLast = ((reach - along) * u + arch * v) / distal;
  const archLast = ((reach - along) * v - arch * u) / distal;
  const q = joint(p.x + alongLast * ux + archLast * vx, p.y + alongLast * uy + archLast * vy,
    p.z + alongLast * uz + archLast * vz, (thumb ? 2.88 : 2.56) * w);
  return { root, p, q, end };
}

// One small depth tile for both hands. Screen-space bones are filled
// analytically. Adjacent stations merge before lighting, so the fingers
// can round over the keys without individual rings around each joint.
const density = 2, stride = 144, rows = 98;
const depth = new Float32Array(stride * rows);
const coverage = new Float32Array(stride * rows);
const filtered = new Float32Array(stride * rows);
let brush: CanvasRenderingContext2D | undefined, pixels: ImageData | undefined;

function bridge(a: Joint, b: Joint, blend: number) {
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, dr = b.r - a.r;
  const r = Math.max(a.r, b.r) + .5;
  const left = Math.max(1, Math.floor((Math.min(a.x, b.x) + 12 - r) * density));
  const right = Math.min(stride - 1, Math.ceil((Math.max(a.x, b.x) + 12 + r) * density));
  const top = Math.max(1, Math.floor((Math.min(a.y, b.y) + 16 - r) * density));
  const bottom = Math.min(rows - 1, Math.ceil((Math.max(a.y, b.y) + 16 + r) * density));
  const aa = x * x + y * y - dr * dr;
  const clamp = (t: number) => Math.min(1, Math.max(0, t));
  for (let j = top; j < bottom; j++) {
    const v = (j + .5) / density - 16 - a.y;
    for (let i = left; i < right; i++) {
      const u = (i + .5) / density - 12 - a.x;
      const bb = u * x + v * y + a.r * dr;
      const cc = a.r * a.r - u * u - v * v;
      // For parameter t the forward intersection is
      // a.z + t*z + sqrt(cc + 2*bb*t - aa*t*t). Maximise on [0, 1].
      const mid = aa > 0 ? clamp(bb / aa) : +(2 * bb > aa);
      const h = cc + mid * (2 * bb - mid * aa);
      const alpha = .5 + h * density / (2 * (a.r + dr * mid));
      if (alpha <= 0) continue;
      const at = aa > .001 ? clamp((bb + z * Math.sqrt(Math.max(0,
        (bb * bb + aa * cc) / (aa + z * z)))) / aa) : mid;
      const d = a.z + at * z + Math.sqrt(Math.max(0, cc + at * (2 * bb - at * aa))) - Math.max(0, 1.75 - alpha) * 1.5;
      const k = j * stride + i, old = depth[k];
      const overlap = Math.max(0, blend - Math.abs(d - old));
      depth[k] = Math.max(old, d) + overlap * overlap / (4 * blend);
      coverage[k] = Math.max(coverage[k], alpha);
    }
  }
}

// Soften the gradient used for normals without blurring the silhouette
// or averaging in the empty pixels between free digits.
function smoothDepth(src: Float32Array, dst: Float32Array, step: number) {
  const margin = step * 2;
  for (let i = margin; i < src.length - margin; i++) {
    const c = src[i], floor = c - 1;
    dst[i] = c < -30 ? c : .4 * c
      + .2 * (Math.max(floor, src[i - step]) + Math.max(floor, src[i + step]))
      + .1 * (Math.max(floor, src[i - margin]) + Math.max(floor, src[i + margin]));
  }
}

function illuminate(pixels: ImageData, light?: PlayerLight) {
  const rgba = pixels.data;
  const flash = light?.glint ?? .32;
  const side = -.445 + .16 * (light?.direction ?? 0);
  for (let k = stride; k < depth.length - stride; ++k) {
    const z = depth[k];
    if (z < -30) { rgba[k * 4 + 3] = 0; continue; }
    const x = Math.min(3, Math.max(-3, (depth[k - 1] - depth[k + 1]) * density * .326));
    const y = Math.min(3, Math.max(-3, (depth[k - stride] - depth[k + stride]) * density * .326));
    const nz = 1 / Math.sqrt(x * x + y * y + 1);
    const diffuse = Math.max(0, Math.min(1, ((.445 + side * x - .775 * y) * nz + .44) * .735));
    const grade = diffuse * diffuse * (3 - 2 * diffuse);
    const shine = Math.max(0, (.86 - x * .24 - y * .45) * nz);
    const fourth = shine * shine * shine * shine;
    const spec = fourth * fourth * fourth * fourth;
    const rim = Math.max(0, (.56 * x - .61 * y - .55) * nz);
    const bounce = (1 - y * nz) * .5;
    const lightness = (flash + .67) * spec * 22 + rim * rim * rim * 49 + flash * 11;
    const above = Math.floor(k / stride) / density - 16;
    const xdist = (k % stride) / density - 12;
    const cuff = Math.min(1, Math.max(.60, .665 + xdist * .032 + above * .02));
    const shade = (.67 + .33 * Math.min(1, nz * 2)) * cuff;
    rgba[k * 4] = (150 + 81 * grade + 23 * bounce + lightness) * shade;
    rgba[k * 4 + 1] = (74 + 75 * grade + 13 * bounce + lightness) * shade;
    rgba[k * 4 + 2] = (48 + 42 * grade + 8 * bounce + lightness) * shade;
    rgba[k * 4 + 3] = coverage[k] * 255;
  }
}

function palm(last: number) {
  // Cross sections of the wrist and metacarpus. The fingers round out
  // from this shared convex surface instead of separate knuckle spheres.
  for (let i = 0; i < stride; i++) {
    const x = (i + .5) / density - 12;
    if (x < -3.6 || x > last + 6) continue;
    const taper = Math.min(1, Math.max(0, (x - 5) / (last - 4)));
    const y0 = .3 - 1.1 * taper + 4.6 * taper * taper;
    const z0 = 4.2 + 4.02 * taper - 3 * taper * taper;
    const close = Math.max((3 - x) / 6.6, (x - last) / 6, 0);
    const width = 8.88 - 1.82 * taper - 2.35 * taper * taper;
    const height = 5.5 + 1.35 * taper;
    for (let j = Math.floor(5 * density); j < Math.ceil(28 * density); j++) {
      const y = ((j + .5) / density - 16 - y0) / width;
      const cap = 1 - close * close - y * y;
      if (cap < -.1) continue;
      const k = j * stride + i;
      depth[k] = z0 + height * Math.sqrt(Math.max(0, cap));
      coverage[k] = Math.min(1, .5 + cap * 3 * density);
    }
  }
}

function paintHand(ctx: Context, low: boolean, poses: FingerPose[], dx: number, dy: number, roll: number, light?: PlayerLight) {
  if (!brush || !pixels) {
    const tile = document.createElement("canvas");
    tile.width = stride; tile.height = rows;
    brush = tile.getContext("2d") ?? undefined;
    if (!brush) throw new Error("A 2D canvas is required for the keyboard");
    pixels = brush.createImageData(stride, rows);
  }
  const [wx, wy] = hands[low ? 0 : 1].wrist;
  depth.fill(-100); coverage.fill(0);
  const fingers = poses.map(p => keyJoints(low, p, dx, dy, roll));
  const start = low ? 0 : 1;
  const thumb = fingers[low ? 4 : 0];
  palm(hands[low ? 0 : 1].roots[start + 3][0] - wx - .55);
  for (let i = start; i < start + 4; i++) {
    const { p, root } = fingers[i];
    bridge(joint(root.x - 7.3, root.y - 1.25, 7.2, 4.12), joint(p.x, p.y, p.z - .62, p.r + .1), 4.8);
  }
  bridge(thumb.root, thumb.p, 2.8);
  for (const { p, q, end } of fingers) {
    bridge(p, q, 2.7);
    bridge(q, end, 2.7);
  }
  smoothDepth(depth, filtered, 1);
  smoothDepth(filtered, depth, stride);
  illuminate(pixels, light);
  brush.putImageData(pixels, 0, 0);
  ctx.save();
  ctx.translate(wx + dx, wy + dy);
  ctx.rotate(roll);
  ctx.drawImage(brush.canvas, -12, -16, stride / density, rows / density);
  ctx.fillStyle = "#ffeece12";
  for (let i = start; i < start + 4; i++) {
    const { p, root } = fingers[i];
    ctx.beginPath();
    ctx.moveTo(root.x - 3.6, root.y - 2.9);
    ctx.quadraticCurveTo(p.x - 2.8, p.y - 5.1, p.x - .8, p.y - .33);
    ctx.quadraticCurveTo(p.x - 4.3, p.y - 3.4, root.x - 3.6, root.y - 2.9);
    ctx.fill();
  }
  ctx.fillStyle = "#ffc8b04a";
  for (const { q, end } of fingers) {
    const x = end.x - q.x, y = end.y - q.y;
    ctx.beginPath();
    ctx.ellipse(end.x - x * .22 - .38, end.y - y * .24, end.r * .61, end.r * .82, Math.atan2(-x, y), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#ffd0ac49";
  for (const { q, end } of fingers) {
    const x = end.x - q.x, y = end.y - q.y;
    ctx.beginPath();
    ctx.ellipse(end.x - x * .23 - .7, end.y - y * .25, end.r * .21, end.r * .45, Math.atan2(-x, y), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function playFingers(ctx: Context, low: boolean, pressure: readonly number[] | undefined,
  dx: number, dy: number, roll: number, light?: PlayerLight) {
  const poses: FingerPose[] = [];
  for (let i = 0; i < 5; i++) {
    const press = pressure?.[i] ?? 0;
    const neighbour = Math.max(pressure?.[i - 1] ?? 0, pressure?.[i + 1] ?? 0);
    const pose = keyboardFinger(low, i, press, dx, dy, roll, neighbour);
    if (press > .875) {
      const depth = (press - .875) * 8;
      ctx.save();
      ctx.translate(pose.keyX, pose.keyY + (pose.thumb ? thumbDepth : 0));
      ctx.transform(1, -slope, .92, 1, 0, 0);
      ctx.globalAlpha *= depth;
      ctx.fillStyle = "#21100a8f";
      ctx.fillRect(-5.4, -5.4, 10.8, 7.5);
      ctx.fillStyle = "#f9aa5fc7";
      ctx.fillRect(-5, -3.4 + depth, 10, 3.7);
      ctx.fillStyle = "#ffdf96";
      ctx.fillRect(-5, .2 + depth, 10, 1.1);
      ctx.restore();
    }
    poses.push(pose);
  }
  // A narrow contact shadow stays on the keybed when the hand lifts.
  ctx.save();
  ctx.fillStyle = "#2a150f60";
  for (const pose of poses) {
    const near = 1 - Math.max(0, pose.keyY - pose.tipY) / 18;
    if (near <= 0) continue;
    ctx.beginPath();
    ctx.ellipse(pose.tipX - 1, pose.keyY - 1, (pose.thumb ? 6 : 4) * near, 1.3 * near, -.05, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  paintHand(ctx, low, poses, dx, dy, roll, light);
}
