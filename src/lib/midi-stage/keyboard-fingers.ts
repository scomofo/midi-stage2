import type { PlayerLight } from "./performance-light";

type Context = CanvasRenderingContext2D;

// Coordinates are in the keyboard plane, seen from the front. Mira's
// anatomical right hand is on screen left. Each row is ordered by key.
// The thumb starts behind the index knuckle, closer to the wrist. Its
// free pad opens toward the other hand, away from the four curled fingers.
const hands = [
  { wrist: [317, 358], roots: [[326, 365], [333.5, 364], [341, 363], [348.5, 363], [342, 361]],
    keys: [326, 337, 348, 359, 370], widths: [.77, .91, .99, .94, 1],
    free: [[327.5, 375.5], [336, 378], [345, 379.1], [354.5, 377.8], [365.8, 374]] },
  { wrist: [431, 352], roots: [[445, 355], [443, 357], [450.5, 356], [458, 356], [465.5, 358]],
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
  const u = fx - wx, v = fy - wy - (thumb ? .85 : 2.35) * neighbour;
  // Free digits travel as a hand, including when lifted away from the
  // keyboard. A loaded pad remains locked to the original key.
  const tipX = keyX + (1 - pressure) * (wx + dx + c * u - s * v - keyX);
  const tipY = keyY + (1 - pressure) * (wy + dy + s * u + c * v - keyY);
  return { keyX, keyY, rootX, rootY, tipX, tipY, thumb, width: hand.widths[index] };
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

function ramp(ctx: Context, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const paint = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [at, color] of stops) paint.addColorStop(at, color);
  return paint;
}

// The hand is painted in the wrist frame. Contact points come back into
// that frame so the spaces between fingers turn with the hand.
function localPad(p: FingerPose, wx: number, wy: number, c: number, s: number) {
  const u = p.tipX - wx, v = p.tipY - wy;
  const a = p.rootX - wx, b = p.rootY - wy;
  const tx = c * u + s * v, ty = c * v - s * u;
  const x = c * a + s * b, y = c * b - s * a;
  return { x, y, tx, ty, w: p.width, mid: x * .43 + tx * .57 + .95, bend: y + .44 * (ty - y) };
}

type Pad = ReturnType<typeof localPad>;
let skin: CanvasGradient | undefined, cuff: CanvasGradient | undefined;
let nearThumb: CanvasGradient | undefined, farThumb: CanvasGradient | undefined;
let edge: CanvasGradient | undefined;

// The thumb lies on its side, behind the index. Its base disappears under
// the web on the far hand, but carries the silhouette on the near hand.
function thumb(ctx: Context, { x, y, tx, ty }: Pad, low: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(low ? 1 : -1, 1);
  const u = (tx - x) * (low ? 1 : -1), v = ty - y;
  ctx.beginPath();
  ctx.moveTo(low ? -7 : 0, low ? -6 : -2);
  if (low) ctx.bezierCurveTo(u * .5, -4, u * .69, v * .58 - 4, u - 1, v - 4.3);
  else {
    ctx.lineTo(12.2, -1);
    ctx.bezierCurveTo(11.9, 7.2, u * .78, v * .59 - .9, u - .65, v - 4);
  }
  ctx.bezierCurveTo(u + 2.6, v - 1.2, u - .6, v + .4, u - 3.4, v - .4);
  ctx.bezierCurveTo(u - 8, v - 2.1, u * .53, v * .56 + 2.1, 1, 6);
  ctx.lineTo(low ? -7 : -3, 3);
  ctx.closePath();
  ctx.fillStyle = low
    ? nearThumb ??= ramp(ctx, 2, -6, -3, 14, [[0, "#e89760"], [.29, "#ffc182"], [.63, "#da8050"], [1, "#9f4c31"]])
    : farThumb ??= ramp(ctx, -1, 5, 6, 18, [[0, "#a04d2d"], [.26, "#e5945c"], [.54, "#f8b57d"], [.7, "#dc8656"], [1, "#bc693c"]]);
  ctx.fill();
  ctx.fillStyle = low ? "#ffe4ba69" : "#ffd69d47";
  ctx.beginPath();
  ctx.moveTo(u - 6, v - 5.3);
  ctx.quadraticCurveTo(u - 2.9, v - 6, u - 1, v - 2.5);
  ctx.quadraticCurveTo(u - 4.8, v - 2.1, u - 6, v - 5.3);
  ctx.fill();
  ctx.restore();
}

// One outline from the sleeve to the four fingertips and back. Only
// the gaps below the web interrupt the light across the knuckles.
function shadeHand(ctx: Context, low: boolean, poses: FingerPose[], dx: number, dy: number, roll: number, light?: PlayerLight) {
  const [wx, wy] = hands[low ? 0 : 1].wrist;
  const c = Math.cos(roll), s = Math.sin(roll);
  const fingers = poses.map(p => localPad(p, wx + dx, wy + dy, c, s));
  const start = low ? 0 : 1;
  const outer = fingers[start + 3];
  ctx.save();
  ctx.translate(wx + dx, wy + dy);
  ctx.rotate(roll);
  thumb(ctx, fingers[low ? 4 : 0], low);
  ctx.beginPath();
  ctx.moveTo(-4.6, 4.5);
  ctx.bezierCurveTo(-4, -1, 2.3, -8.5, 8, -7.5);
  ctx.bezierCurveTo(16, -3.4, outer.x - .5, -3.7, outer.x + 2, outer.y - 2);
  for (let i = start + 3; i >= start; --i) {
    const { x, y, tx, ty, mid, bend, w } = fingers[i];
    ctx.bezierCurveTo(x + 3.35 * w, y + .8, mid + 3.05 * w, bend - 2.6, mid + 2.92 * w, bend);
    ctx.bezierCurveTo(mid + 2.75 * w, bend + 2, tx + 2.08 * w, ty - 3, tx + 2.03 * w, ty - 1.6);
    ctx.bezierCurveTo(tx + 1.58 * w, ty + .68, tx - 1.83 * w, ty + .6, tx - 2.08 * w, ty - 1.5);
    ctx.bezierCurveTo(tx - 2.28 * w, ty - 4, mid - 2.62 * w, bend + 2.6, mid - 2.75 * w, bend + .4);
    if (i > start) {
      const next = fingers[i - 1];
      ctx.bezierCurveTo(mid - 3.1 * w, bend - 1, x - 2.5, y + 3.1, x - 3.65, y + 3.3);
      ctx.quadraticCurveTo(next.x + 3.2, next.y + 3.2, next.x + 2.47, next.y + 1.5);
    } else {
      ctx.bezierCurveTo(mid - 3, bend - 2.5, x - 4, y + 3.5, x - 6, y + 3);
    }
  }
  if (low) ctx.quadraticCurveTo(-3, 8, -4.6, 4.5);
  else ctx.bezierCurveTo(.6, 10.6, -1, 8.5, -4.6, 4.5);
  ctx.closePath();
  ctx.fillStyle = skin ??= ramp(ctx, 12, -8, 10, 24, [
    [0, "#924021"], [.2, "#e69a5f"], [.36, "#ffbe83"], [.55, "#ed975c"], [.84, "#dd8050"], [1, "#ae583a"],
  ]);
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = cuff ??= ramp(ctx, -1, 0, 14, -4, [[0, "#5e2418ba"], [.51, "#9142204d"], [1, "#a5472000"]]);
  ctx.fillRect(-6, -9, 25, 27);
  // Let the light fall off along the underside of each finger, with
  // no rings or outlines across the joints.
  edge ??= ramp(ctx, 0, 1, 0, 19, [[0, "#873c1d00"], [.4, "#81351b45"], [1, "#672a198e"]]);
  for (let i = start; i <= start + 3; ++i) {
    const { x, y, tx, ty, mid, bend, w } = fingers[i];
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 3);
    ctx.quadraticCurveTo(mid - .6, bend - 1.9, mid - 1.68 * w, bend + .85);
    ctx.lineTo(tx - .7 * w, ty);
    ctx.lineTo(tx - 2.6 * w, ty);
    ctx.lineTo(mid - 3.6 * w, bend);
    ctx.fillStyle = edge;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 6, y - 6);
    ctx.quadraticCurveTo(x + 3.1, y - 1.7, mid + .5, bend + .9);
    ctx.quadraticCurveTo(mid + .15, bend - 3, x - 6, y - 6);
    ctx.fillStyle = light && light.glint > .55 ? "#ffe5ba45" : "#ffe5ba2b";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(tx + .1, ty - 2.35, 1.3 * w, 1.68 * w, Math.atan2(mid - tx, ty - bend), 0, Math.PI * 2);
    ctx.fillStyle = "#ffccb858";
    ctx.fill();
  }
  ctx.restore();
}

// Match the softness of the painted sleeves. Reuse a small tile with
// headroom for a lifted wrist and space for the fingertips below.
let brush: CanvasRenderingContext2D | undefined;

function paintHand(ctx: Context, low: boolean, poses: FingerPose[], dx: number, dy: number, roll: number, light?: PlayerLight) {
  if (!brush) {
    const tile = document.createElement("canvas");
    tile.width = 176;
    tile.height = 202;
    brush = tile.getContext("2d") ?? undefined;
  }
  if (!brush) return shadeHand(ctx, low, poses, dx, dy, roll, light);
  const [wx, wy] = hands[low ? 0 : 1].wrist;
  const x = wx + dx - 21, y = wy + dy - 60;
  brush.setTransform(2, 0, 0, 2, 0, 0);
  brush.clearRect(0, 0, 88, 101);
  brush.translate(-x, -y);
  shadeHand(brush, low, poses, dx, dy, roll, light);
  ctx.drawImage(brush.canvas, x, y, 88, 101);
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
