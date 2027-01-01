import type { PlayerLight } from "./performance-light";

type Context = CanvasRenderingContext2D;

// In the stage view Mira's right hand is on screen left. Lay out each
// register along the ivory fronts, from screen left to screen right.
// Wrist-local knuckles follow the arch of the metacarpals. The thumb
// originates lower in depth and reaches the key on its side.
const hands = [
  { wrist: [317, 358], offset: 14, neutral: .7,
    gather: [5.27, 2.13, -.45, -2.0, -2.95], incline: [.14, .26, .31, .32, 0],
    roots: [[2.1,10.1],[7.32,8.6],[12.9,7.2],[18.45,7.9],[11,5]],
    heights: [5.75,3.82,2.51,3.8,4.34], widths: [.74, .88, .97, .92, 1] },
  { wrist: [431, 352], offset: 27, neutral: 4,
    gather: [4.78, 2.4, .83, -1.55, -4.13], incline: [0, .30, .31, .28, .19],
    roots: [[4.5,5.1],[3.5,7.4],[9.7,7.1],[15.8,8.55],[21.25,9.97]],
    heights: [4.05,3.28,2.7,3.97,5.84], widths: [1,.93,.97,.87,.75] },
];
const slope = .049;
// Keep the key centres, key faces and contact shadows in one scale.
// The note-to-finger assignment still comes from KeyboardArticulation.
const whiteKeys = 43;
const keySize = 363 / whiteKeys;
const thumbDepth = 1.25;
const keyFront = (x: number) => 383.6 - (x - 346) * slope;

export function keyboardFinger(low: boolean, index: number, pressure: number, dx: number, dy: number, roll: number,
  neighbour = 0) {
  const hand = hands[low ? 0 : 1];
  const [wx, wy] = hand.wrist, [x, y] = hand.roots[index];
  const thumb = index === (low ? 4 : 0);
  const centre = 199.5 + (hand.offset + index + .5) * keySize;
  const keyX = centre - (thumb ? .92 * thumbDepth : 0);
  const keyY = keyFront(centre) - (thumb ? thumbDepth : 0);
  const c = Math.cos(roll), s = Math.sin(roll);
  const rootX = wx + dx + c * x - s * y;
  const rootY = wy + dy + s * x + c * y;
  // Collect the fingers over the next chord. A free pad can approach
  // the key face on a steep roll, but only pressure can close the gap.
  const curl = (thumb ? .53 : 1.45) * neighbour;
  const arc = pressure * (1 - pressure);
  // Give the index a little space as it plays beside the resting thumb.
  const web = thumb ? (low ? .7 : -.4) * neighbour : 0;
  const u = keyX - wx - hand.neutral + hand.gather[index] + web + arc * (thumb ? (low ? 1 : -1) : 1.55);
  const v = keyY - wy - hand.heights[index] - curl - arc * .7;
  const tipX = keyX + (1 - pressure) * (wx + dx + c * u - s * v - keyX);
  const tipY = keyY + (1 - pressure) * Math.min(-.8, wy + dy + s * u + c * v - keyY);
  return { pressure, keyX, keyY, rootX, rootY, tipX, tipY, thumb, width: hand.widths[index], index };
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
    for (let i = 1; i < whiteKeys; i++) {
      const x = i * keySize;
      ink.fillStyle = "#5134229b";
      ink.fillRect(x, 2.5, .9, 12.5);
      if (i % 7 === 0 || i % 7 === 3) continue;
      ink.fillStyle = "#29160c87";
      ink.fillRect(x - 3.08, 3, 6.4, 8);
      ink.fillStyle = ebony;
      ink.beginPath();
      ink.roundRect(x - 2.67, 1.5, 5.34, 8.8, .7);
      ink.fill();
      ink.fillStyle = "#e8c79365";
      ink.fillRect(x - 2.4, 3.6, .7, 6);
      ink.fillRect(x - 2, 5.8, 4, .7);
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
      "M426 355 Q426 343 439 341 L450 346 Q468 350 491 363 L490 367 L486 369 L484 379 L431 381 L429 364Z",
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
  const pad = (thumb ? 2.12 : 1.82) * w;
  const root = point(pose.rootX, pose.rootY, thumb ? -8 : .25, (thumb ? 3.94 : 3.28) * w);
  const end = point(pose.tipX, pose.tipY - pad, root.z + (thumb ? 10.1 : 11.42 - .78 * pressure), pad);
  const x = end.x - root.x, y = end.y - root.y, z = end.z - root.z;
  const gap = Math.hypot(x, y, z);
  const length = thumb ? (low ? 35.4 : 28.0) : 26.25 * w;
  const a = length * .46, b = length * .31, d = length - a - b;
  // The last knuckle opens as the key descends. Collapse the last two
  // bones into one reach, solve the first hinge, then open the second.
  const curl = (thumb ? .46 : .57) * (1 - pressure * .62);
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
  const lean = thumb ? (low ? -.46 : -.053) : hands[low ? 0 : 1].incline[pose.index] + .06 * pressure;
  const dot = ux * lean + uz;
  const norm = Math.sqrt(Math.max(.001, 1 + lean * lean - dot * dot));
  const vx = (lean - dot * ux) / norm, vy = -dot * uy / norm, vz = (1 - dot * uz) / norm;
  const p = joint(root.x + along * ux + arch * vx, root.y + along * uy + arch * vy,
    root.z + along * uz + arch * vz, (thumb ? 2.78 : 2.51) * w);
  const u = (distal * distal + b * b - d * d) / (2 * distal);
  const v = Math.sqrt(Math.max(0, b * b - u * u));
  const alongLast = ((reach - along) * u + arch * v) / distal;
  const archLast = ((reach - along) * v - arch * u) / distal;
  const q = joint(p.x + alongLast * ux + archLast * vx, p.y + alongLast * uy + archLast * vy,
    p.z + alongLast * uz + archLast * vz, (thumb ? 2.42 : 2.03) * w);
  return { root, p, q, end };
}

// One small depth tile for both hands. Screen-space bones are filled
// analytically. Adjacent stations merge before lighting, so the fingers
// can round over the keys without individual rings around each joint.
const density = 3, stride = 192, rows = 156;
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
    const cuff = Math.min(1, Math.max(.54, .61 + (xdist + above * .56) * .032));
    const sky = Math.min(1, Math.max(.64, .95 - (above-10) * .067));
    // Cast a short shadow where the neighbouring finger faces the light.
    const sideShade = Math.max(0, depth[k - 6] - z - 2.15);
    const topShade = Math.max(0, depth[k - 6 * stride] - z - 2.37);
    const rimAO = Math.max(.66, 1 - .047 * (sideShade + topShade));
    const ao = (.38 + .62 * sky) * rimAO;
    const shade = (.65 + .35 * Math.min(1, nz * 2)) * cuff * ao;
    rgba[k * 4] = (121 + 97 * grade + 22 * bounce + lightness) * shade;
    rgba[k * 4 + 1] = (55 + 87 * grade + 15 * bounce + lightness) * shade;
    rgba[k * 4 + 2] = (38 + 60 * grade + 10 * bounce + lightness) * shade;
    rgba[k * 4 + 3] = coverage[k] * 255;
  }
}

// Use the last bone for the nail bed. Flatten the base and curve the
// free edge. The thumbnail turns out to the side, away from the light.
function nails(data: ImageData, fingers: ReturnType<typeof keyJoints>[], low: boolean) {
  const rgba = data.data;
  for (let i=0; i<5; ++i) {
    const { end, q } = fingers[i];
    const thumb = i === (low ? 4 : 0);
    const tx = end.x - q.x, ty = end.y - q.y;
    const d = Math.max(1, Math.hypot(tx, ty));
    const c = ty / d, s = tx / d;
    const w = end.r * (thumb ? .44 : .67), h = Math.min(2.05, end.r*1.07, d*.4);
    const tilt = thumb ? (low ? 1 : -1) * .65 : (low ? 2-i : 2.5-i) * .065;
    const x = end.x - s * h * .58 + tilt * end.r * c;
    const y = end.y - c * h * .58 - tilt * end.r * s;
    const ox = Math.floor((x+12)*density), oy = Math.floor((y+16)*density);
    for (let j=oy-10; j<=oy+10; ++j) for (let k=ox-10; k<=ox+10; ++k) {
      if (k < 0 || k >= stride || j < 0 || j >= rows) continue;
      const offset = j * stride + k;
      if (coverage[offset] < .95 || depth[offset] > Math.max(end.z,q.z) + end.r + .6) continue;
      const u = (k+.5)/density - 12 - x, v = (j+.5)/density - 16 - y;
      const a = (c*u - s*v)/w, b = (s*u + c*v)/h;
      const edge = (1+.08*b)*a*a + b*b*(.52+.48*b*b);
      if (edge > 1.21) continue;
      const alpha = Math.min(.8, (1.21-edge)*1.6);
      const glint = Math.max(0, 1-((a+.34)**2*10+(b+.25)**2*1.85));
      const light = (1-edge)*1.15 + glint*glint*2.35;
      const p = offset*4;
      rgba[p] += alpha * (135+37*light-rgba[p]);
      rgba[p+1] += alpha * (64+29*light-rgba[p+1]);
      rgba[p+2] += alpha * (49+25*light-rgba[p+2]);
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
  // Fan the back of the hand from the cuff to the four knuckles.
  // Let the index cover the web in front of the opposed thumb.
  const start = low ? 0 : 1;
  const thumb = fingers[low ? 4 : 0];
  const cuff = joint(2.45,.35,-12,7.82);
  const arch = joint(low ? 9.8 : 9,2.18,-7.5,6.68);
  bridge(cuff,arch,4.8);
  for (let i = start; i < start+4; i++) {
    const { root, p, q, end } = fingers[i], x = root.x;
    const mid = joint(.52*x + 3,.46*root.y - .58,-6.4,5.02);
    const mcp = joint(root.x,root.y-.7,.1,root.r+1.15);
    bridge(cuff,mid,3);
    bridge(mid,mcp,6.3);
    bridge(mcp,p,5.6);
    bridge(p,q,1.87);
    bridge(q,end,1.28);
  }
  const pad = joint(thumb.p.x, thumb.p.y, thumb.p.z - .55, low ? 3.75 : 4.05);
  const web = fingers[low ? 3 : 1].root;
  bridge(pad, joint(web.x,web.y-.78,web.z,3.3), 3);
  bridge(cuff, pad, 3.1);
  bridge(thumb.root,pad,3);
  bridge(thumb.p,thumb.q,2);
  bridge(thumb.q,thumb.end,1.7);
  smoothDepth(depth, filtered, 1);
  smoothDepth(filtered, depth, stride);
  smoothDepth(depth, filtered, stride);
  smoothDepth(filtered, depth, 1);
  illuminate(pixels, light);
  nails(pixels, fingers, low);
  brush.putImageData(pixels, 0, 0);
  ctx.save();
  ctx.translate(wx + dx, wy + dy);
  ctx.rotate(roll);
  ctx.drawImage(brush.canvas, -12, -16, stride / density, rows / density);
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
      ctx.translate(pose.keyX + (pose.thumb ? .92 * thumbDepth : 0), pose.keyY + (pose.thumb ? thumbDepth : 0));
      ctx.transform(1, -slope, .92, 1, 0, 0);
      ctx.globalAlpha *= depth;
      ctx.fillStyle = "#21100a8f";
      ctx.fillRect(-4.17, -4.6, 8.34, 6.9);
      ctx.fillStyle = "#f9aa5fc7";
      ctx.fillRect(-3.93, -3.25 + depth, 7.86, 3.6);
      ctx.fillStyle = "#ffdf96";
      ctx.fillRect(-3.93, .2 + depth, 7.86, 1.1);
      ctx.restore();
    }
    poses.push(pose);
  }
  // Keep the shadow on the ivory as the finger lifts.
  for (const pose of poses) {
    const air = Math.max(0, pose.keyY - pose.tipY);
    if (air > 10) continue;
    ctx.save();
    ctx.translate(pose.tipX - .5 + air * .24, pose.keyY - .7);
    ctx.scale(1,.42);
    ctx.globalAlpha *= .63 * (1 - air/10);
    const shadow = ctx.createRadialGradient(0,0,0,0,0,4.4 + air*.35);
    shadow.addColorStop(0,"#281207");
    shadow.addColorStop(1,"#28120700");
    ctx.fillStyle=shadow;
    ctx.fillRect(-9,-9,18,18);
    ctx.restore();
  }
  paintHand(ctx, low, poses, dx, dy, roll, light);
}
