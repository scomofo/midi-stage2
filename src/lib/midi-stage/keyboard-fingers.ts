import type { PlayerLight } from "./performance-light";

type Context = CanvasRenderingContext2D;

// In the stage view Mira's right hand is on screen left. Lay out each
// register along the ivory fronts, from screen left to screen right.
// Wrist-local knuckles follow the arch of the metacarpals. The thumb
// originates lower in depth and reaches the key on its side.
const hands = [
  { wrist: [317, 358], offset: 14, neutral: .7, thumbDepth: 1.16,
    drift: [.63, .76, .87, .64, .23], release: [.94, 1.33, 1.5, 1.1, .46],
    knuckleX: [5.37, 10.87, 16.85, 22.04], knuckleY: [11.13, 9.97, 8.22, 7.1], bend: [.17, .09, .57, 1.42],
    gather: [7.76, 4.74, .81, -1.71, -4.11], incline: [.14, .26, .31, .32, 0],
    roots: [[4.8,10.8],[10.42,8.1],[16.75,6.5],[22.15,6.9],[13,5]],
    heights: [5.84,3.26,2.61,4.33,4.78], widths: [.74, .88, .97, .92, 1] },
  { wrist: [431, 352], offset: 28, neutral: 4, thumbDepth: 1,
    drift: [.2, .63, .88, .62, .31], release: [.48, 1.15, 1.46, 1.31, .88],
    knuckleX: [10.2, 16.34, 22.41, 26.83], knuckleY: [10.03, 8.05, 6.55, 5.4], bend: [.75, 1.04, .82, .21],
    gather: [5.54, 3.09, -.17, -3.09, -6.22], incline: [0, .30, .31, .28, .19],
    roots: [[11.67,5.1],[9.7,7.4],[15.7,6.4],[21.16,6.15],[26.17,6.1]],
    heights: [4.54,3.05,2.61,4.26,5.96], widths: [1,.93,.97,.87,.75] },
];
const slope = .049;
// Keep the key centres, key faces and contact shadows in one scale.
// The note-to-finger assignment still comes from KeyboardArticulation.
const whiteKeys = 43;
const keySize = 363 / whiteKeys;

const keyFront = (x: number) => 383.6 - (x - 346) * slope;

export function keyboardFinger(low: boolean, index: number, pressure: number, dx: number, dy: number, roll: number,
  neighbour = 0) {
  const hand = hands[low ? 0 : 1];
  const { thumbDepth } = hand;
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
  const curl = (thumb ? .28 : 1.16 * hand.widths[index]) * neighbour;
  const arc = pressure * (1 - pressure);
  // Give the index a little space as it plays beside the resting thumb.
  const web = thumb ? (low ? 1.73 : -1.16) * neighbour : (index - 2) * .48 * neighbour;
  const u = keyX - wx - hand.neutral + hand.gather[index] + web + arc * (thumb ? (low ? 1 : -1) : 1.15);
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
      "M314 363 C312 357 316 352 321 351 Q328 350 332 353 L341 356 H354 Q364 360 370 371 L371 386 L318 388 L315 369Z " +
      "M428.5 357.5 C425 351 430 345 434 344 Q436 342.6 433.5 338 L446 338 L450 346 Q468 350 491 363 L490 367 L486 369 L484 379 L431 381 L421 364 C425 361 429 361 428.5 357.5Z",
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
    // Carry the belt's trim and a trouser fold through the original hand.
    const waist = ink.createLinearGradient(312, 360, 371, 353);
    waist.addColorStop(0, "#160f0c");
    waist.addColorStop(.54, "#302821");
    waist.addColorStop(.68, "#241d18");
    waist.addColorStop(.81, "#57483d");
    waist.addColorStop(.91, "#39322a");
    waist.addColorStop(1, "#3e3831");
    ink.fillStyle = waist;
    ink.fill(new Path2D("M313 364 Q313 352 320 350.4 Q328 349 332 352.5 L342 355.5 H355 Q367 361 372 373 V376 H314Z"));
    const shadow = ink.createLinearGradient(334, 350.5, 334, 360);
    shadow.addColorStop(0, "#251f19");
    shadow.addColorStop(.3, "#3e362d");
    shadow.addColorStop(.42, "#2d2720");
    shadow.addColorStop(.55, "#0f0b09");
    shadow.addColorStop(1, "#130e0b00");
    ink.fillStyle = shadow;
    ink.fill(new Path2D("M320 350.5 Q328 349 332 352.5 L342 355 H355 Q361 356 361 358 L360 360 H320Z"));
    drawKeybed(ink);
    playFingers(ink, false, undefined, 0, 0, 0);
    playFingers(ink, true, undefined, 0, 0, 0);
    resting = strip;
  }
  ctx.drawImage(resting, 185, 336, 384, 64);
}

type FingerPose = ReturnType<typeof keyboardFinger>;
const padRadius = (pose: FingerPose) => (pose.thumb ? 2.12 : 1.82) * pose.width;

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
  const pad = padRadius(pose);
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

// Paint the hand in the same broad planes as her portrait. The light travels
// from the forearm across the knuckles. It breaks below the web of the hand.
function paintHand(ctx: Context, low: boolean, poses: FingerPose[], dx: number, dy: number, roll: number, light?: PlayerLight) {
  const hand = hands[low ? 0 : 1];
  const [wx, wy] = hand.wrist;
  const bones = poses.map(p => keyJoints(low, p, dx, dy, roll));
  const thumb = low ? 4 : 0;
  const start = low ? 0 : 1;
  const digits = bones.slice(start, start + 4).map(({ p, q, end }, i) => {
    const press = poses[i + start].pressure;
    const x = .28 * p.x + .10 * q.x + .12 * end.x + .5 * hand.knuckleX[i];
    const y = .24 * p.y + .76 * hand.knuckleY[i] + .66 * press;
    const r = end.r * (i === (low ? 0 : 3) ? 1.1 : .97);
    // Fold the last two joints back toward the palm while the pad stays on the key.
    const bend = hand.bend[i] * (1 - .32 * press);
    const mx = .28 * q.x + .19 * x + .53 * end.x + bend;
    const my = .47 * y + .53 * end.y;
    return { x, y, r, base: r * 1.73, mx, my, u: end.x, v: end.y };
  });
  ctx.save();
  ctx.translate(wx + dx, wy + dy);
  ctx.rotate(roll);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const fill = (p: Path2D, color: string | CanvasGradient) => {
    ctx.fillStyle = color;
    ctx.fill(p);
  };
  const edge = (p: Path2D, color: string | CanvasGradient, width: number) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke(p);
  };
  const gradient = (g: CanvasGradient, stops: [number, string][]) => {
    for (const [t, color] of stops) g.addColorStop(t, color);
    return g;
  };
  const wash = (x: number, y: number, u: number, v: number, ...stops: [number, string][]) =>
    gradient(ctx.createLinearGradient(x, y, u, v), stops);
  const warm = light?.glint ?? .35;
  // The side of the thumb is visible underneath the index knuckle.
  const { x: tx, y: ty } = bones[thumb].end;
  const shade = new Path2D();
  if (low) {
    shade.moveTo(11, 3);
    shade.bezierCurveTo(22, 3, tx - 4.4, ty - 6.32, tx + 1.09, ty - 1.74);
    shade.bezierCurveTo(tx + 3.3, ty - .8, tx + 1.85, ty + 2.16, tx - .27, ty + 2.12);
    shade.bezierCurveTo(tx - 4.76, ty + 1.15, tx - 7.92, ty - 5.18, 17, 13);
    shade.lineTo(7, 8);
  } else {
    shade.moveTo(0, 4.2);
    shade.bezierCurveTo(5.06, 11.05, tx + 1.44, ty - 4.89, tx - 1.32, ty - 1.29);
    shade.bezierCurveTo(tx - 3.2, ty + .1, tx - 1.85, ty + 2.12, tx - .05, ty + 2.12);
    shade.bezierCurveTo(tx + 3.08, ty + 1.99, tx + 3.68, ty - 3.13, 11.94, 14.52);
    shade.lineTo(13, 6);
  }
  shade.closePath();
  edge(shade, "#321914b3", .68);
  fill(shade, wash(tx, ty - 10, tx + 1, ty + 2.12, [0, "#8b4a2f"], [.62, "#c07b54"], [.86, "#cd8965"], [1, "#6b4134"]));
  ctx.save();
  ctx.clip(shade);
  const side = new Path2D();
  side.moveTo(low ? 16 : 4.03, 7.25);
  side.quadraticCurveTo(tx + 1.67, ty - 5.1, tx - 1.02, ty + .86);
  side.quadraticCurveTo(tx - .47, ty - 2, low ? 16 : 4.03, 7.25);
  fill(side, "#ffba7845");
  const heel = gradient(ctx.createRadialGradient(tx - .8, ty - .6, .1, tx - .8, ty - .6, 2.45), [[0, "#ffddad50"], [1, "#ffba7800"]]);
  fill(shade, heel);
  ctx.restore();

  const l = digits[0], h = digits[3];
  const palm = new Path2D();
  palm.moveTo(-2.95, 5.72);
  palm.bezierCurveTo(-4.36, 1.62, -1.39, -5.34, 3.9, -7.34);
  palm.bezierCurveTo(10.28, -4.9, 14.4, -3.05, 19.45, -2.05);
  palm.bezierCurveTo(23.2, -1.32, h.x + h.base - .4, h.y - 2.1, h.x + h.base, h.y + .71);
  palm.lineTo(h.x, h.y + 2.4);
  palm.quadraticCurveTo(17.35, low ? 14.02 : 13.14, l.x - .54, l.y + 2.59);
  palm.bezierCurveTo(l.x - 5.47, l.y + 2.55, low ? -1.5 : 1.83, low ? 7.2 : 9.02, -2.95, 5.72);
  palm.closePath();
  // Fill one unbroken contour before shading the fingers from far to near.
  const whole = new Path2D(palm);
  const paths = digits.map(({ x, y, r, base: b, mx, my, u, v }) => {
    const p = new Path2D();
    p.moveTo(x - b, y - 1.65);
    p.quadraticCurveTo(x, y - 5.5, x + b - .3, y - 1.2);
    p.bezierCurveTo(x + b + .55, y + .72, mx + r * 1.27, my - 1.48, mx + r * 1.27, my);
    p.bezierCurveTo(mx + r * 1.28, my + 1.24, u + r + .04, v - .87, u + r, v + .13);
    p.bezierCurveTo(u + r - .04, v + r + .53, u - r + .14, v + r + .53, u - r, v + .18);
    p.quadraticCurveTo(mx - r * 1.19, my + 1.26, mx - r * 1.26, my + .39);
    p.bezierCurveTo(mx - r * 1.37, my - .48, x - b, y + 1.92, x - b, y - 1.65);
    p.closePath();
    whole.addPath(p);
    return p;
  });
  ctx.save();
  ctx.clip(whole);
  fill(whole, wash(11, 13, 17, -4, [0, "#935234"], [.26, "#c07d58"], [.54, "#e19a70"], [.78, "#f7ba8b"], [1, "#cd8a67"]));
  const lid = gradient(ctx.createRadialGradient(14.9, 4.6, 1, 14.9, 4.6, 12.6), [[0, "#ffd6a13d"], [.55, "#ffbd7413"], [1, "#ffdab300"]]);
  fill(palm, lid);
  fill(whole, wash(-2, 0, 12, 3, [0, "#43231c77"], [.47, "#7535132c"], [1, "#5d2f1800"]));
  for (const i of [3, 2, 1, 0]) {
    const { x, y, r, base: b, mx, my, u, v } = digits[i];
    const p = paths[i];
    ctx.save();
    ctx.clip(p);
    const down = wash(x, y - 2, x - .25, v + r, [0, "#84463700"], [.26, "#ffd09756"], [.47, "#e7a47cfa"], [.69, "#cd865e"], [.86, "#d9936b"], [1, "#925338"]);
    fill(p, down);
    const pen = new Path2D();
    pen.moveTo(x - .75, y - 1.9);
    pen.bezierCurveTo(x + 1.11, y + .2, mx + 1.36, my - .55, mx + .76, my + .88);
    pen.lineTo(u + .11, v + r);
    pen.lineTo(u + 5, v + r + 1);
    pen.lineTo(mx + 6, my - 1);
    pen.lineTo(x + 4, y);
    fill(pen, wash(x, y - 3, x, v + 1, [0, "#622b2300"], [.42, "#55241730"], [1, "#64352626"]));
    edge(p, wash(x, y - 1, x, v + r, [0, "#401d0f00"], [.45, "#63250f78"], [1, "#381e0d90"]), .98);
    const ridge = new Path2D();
    ridge.moveTo(x - b * .6, y - .35);
    ridge.quadraticCurveTo(x + .52, y - .16, mx + .61, my - .29);
    ridge.quadraticCurveTo(x - .9, y + 2.16, x - b * .6, y - .35);
    fill(ridge, "#ffe1a630");
    // A broad plane of warm light underneath the knuckle.
    const pad = gradient(ctx.createRadialGradient(x - .2, y + .41, 0, x - .2, y + .41, 4.5), [[0, "#ffe6bd93"], [.5, "#ffc78f3a"], [1, "#ffc49300"]]);
    fill(p, pad);
    const downstroke = new Path2D();
    downstroke.moveTo(mx - r * .82, my - .59);
    downstroke.quadraticCurveTo(mx + .18, my - .26, u - .18, v + .91);
    downstroke.quadraticCurveTo(u - r * 1.16, v + .06, mx - r * .82, my - .59);
    fill(downstroke, "#fff3bc32");
    ctx.restore();
  }
  for (let i = 0; i < 3; i++) {
    const d = digits[i], n = digits[i + 1], x = d.x * .5 + n.x * .5, y = d.y * .5 + n.y * .5;
    const fold = new Path2D();
    fold.moveTo(x - 4, y - 5.95);
    fold.quadraticCurveTo(x - 2.38, y - 3.67, x + 1.07, y + 1.8);
    fold.quadraticCurveTo(x - 4, y - 2.8, x - 4, y - 5.95);
    fill(fold, "#9c492521");
  }
  const accents = gradient(ctx.createRadialGradient(14, 5, .44, 14, 5, 11), [[0, "#ffd5ad4c"], [1, "#f9bb8100"]]);
  fill(whole, accents);
  const cloth = wash(-1.4, .82, 3.9, 3.12, [0, "#2e141665"], [.62, "#48201614"], [1, "#5d2b1400"]);
  fill(whole, cloth);
  const depth = wash(15, 9, 13.1, 17, [0, "#60271300"], [.73, "#6c321a18"], [1, "#6c321a04"]);
  fill(whole, depth);
  const shadow = wash(17, 3, 7, 19, [0, "#522f2100"], [.68, "#572e2117"], [1, "#5028182a"]);
  fill(whole, shadow);
  ctx.restore();
  const corner = new Path2D();
  corner.moveTo(-2.95, 5.72);
  corner.bezierCurveTo(-4.36, 1.62, -1.39, -5.34, 3.9, -7.34);
  edge(corner, "#2b150d94", .96);
  const rim = new Path2D();
  rim.moveTo(4.22, -7.1);
  rim.bezierCurveTo(10.11, -4.6, 14.6, -2.75, 19.45, -1.85);
  rim.bezierCurveTo(23.2, -1, h.x + h.base - .58, h.y - 2.23, h.x + h.base - .27, h.y + .56);
  edge(rim, low ? "#ffdbaf59":"#cccdff77", .45 + warm * .2);
  ctx.restore();
}

const thumbReach = [.86, 1.46, 1.83, 1.33, 0];

export function playingFingers(low: boolean, pressure: readonly number[] | undefined, dx: number, dy: number,
  roll: number, rebound: number, prepare?: readonly number[]) {
  const hand = hands[low ? 0 : 1];
  const poses: FingerPose[] = [];
  for (let i = 0; i < 5; i++) {
    const press = pressure?.[i] ?? 0;
    const neighbour = Math.max(pressure?.[i - 1] ?? 0, pressure?.[i + 1] ?? 0);
    const pose = keyboardFinger(low, i, press, dx, dy, roll, neighbour);
    // Drift over the next key ahead of the stroke. Contact has priority
    // over both preparation and the movement of a lifting wrist.
    const ready = prepare?.[i] ?? 0;
    const near = Math.max(prepare?.[i - 1] ?? 0, prepare?.[i + 1] ?? 0);
    if (low) pose.tipX += (1 - press) * (prepare?.[4] ?? 0) * thumbReach[i];
    const approach = .72 * ready + .14 * near * (1 - ready);
    pose.tipX += (pose.keyX - pose.tipX) * approach;
    pose.tipY += (pose.keyY - pose.tipY) * (.18 * ready - .03 * near);
    const hang = (1 - press) * rebound;
    pose.tipX -= hang * hand.drift[i];
    pose.tipY += Math.min(pose.keyY - pose.tipY - .6 * (1 - press), hang * hand.release[i]);
    poses.push(pose);
  }

  // A dense chord can bring two free pads together during the release.
  // Keep their height and let the less loaded finger make room first.
  for (let i = 1; i < poses.length; i++) {
    const a = poses[i - 1], b = poses[i];
    const space = padRadius(a) + padRadius(b) + .08;
    const gap = Math.sqrt(Math.max(0, space * space - (b.tipY - a.tipY) ** 2));
    const adjust = gap - (b.tipX - a.tipX);
    const free = (1 - a.pressure) + (1 - b.pressure);
    if (adjust > 0 && free > 0) {
      a.tipX -= adjust * (1 - a.pressure) / free;
      b.tipX += adjust * (1 - b.pressure) / free;
    }
  }
  return poses;
}

export function playFingers(ctx: Context, low: boolean, pressure: readonly number[] | undefined,
  dx: number, dy: number, roll: number, light?: PlayerLight, rebound = 0, prepare?: readonly number[]) {
  const { thumbDepth } = hands[low ? 0 : 1];
  const poses = playingFingers(low, pressure, dx, dy, roll, rebound, prepare);
  for (const pose of poses) {
    const press = pose.pressure;
    if (press > .875) {
      const depth = (press - .875) * 8;
      ctx.save();
      ctx.translate(pose.keyX + (pose.thumb ? .92 * thumbDepth : 0), pose.keyY + (pose.thumb ? thumbDepth : 0));
      ctx.transform(1, -slope, .92, 1, 0, 0);
      ctx.globalAlpha *= depth;
      ctx.fillStyle = "#21100a8f";
      ctx.fillRect(-4.17, -4.6, 8.34, 6.9);
      ctx.fillStyle = "#f9aa5fc7";
      ctx.fillRect(-3.93, -3.73 + depth * .48, 7.86, 4.63);
      ctx.fillStyle = "#ffdf96";
      ctx.fillRect(-3.93, .2 + depth, 7.86, 1.1);
      ctx.restore();
    }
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
