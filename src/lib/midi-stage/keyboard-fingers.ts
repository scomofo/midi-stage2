import type { PlayerLight } from "./performance-light";

type Context = CanvasRenderingContext2D;

// Coordinates are in the keyboard plane, seen from the front. Mira's
// anatomical right hand is on screen left. Each row is ordered by key.
// The thumb starts behind the index knuckle, closer to the wrist. Its
// free pad opens toward the other hand, away from the four curled fingers.
const hands = [
  { wrist: [317, 358], roots: [[326, 365], [333, 364], [340, 362.5], [347, 362], [340, 360]],
    keys: [326, 337, 348, 359, 370], widths: [.77, .91, .99, .94, 1],
    free: [[325.5, 375.8], [335, 379], [344.5, 380], [353.5, 378.8], [368, 371.5]] },
  { wrist: [431, 352], roots: [[444, 355], [443, 357], [450.5, 355.5], [458, 355.5], [465, 357]],
    keys: [436, 447, 458, 469, 480], widths: [1, .94, .99, .91, .77],
    free: [[424, 369.5], [442.5, 374], [450.5, 375], [460, 374], [469, 370.5]] },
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

let flesh: CanvasGradient | undefined, nail: CanvasGradient | undefined;
let thumbSkin: CanvasGradient | undefined, palmSkin: CanvasGradient | undefined;
let cuff: CanvasGradient | undefined, shade: CanvasGradient | undefined;

// The side of the thumb bears the weight. Keep its pad wide, with one
// visible joint and a small turn away from the index at the nail.
function thumb(ctx: Context, p: FingerPose, low: boolean, press: number) {
  const dx = p.tipX - p.rootX, dy = p.tipY - p.rootY;
  const span = Math.hypot(dx, dy);
  const joint = span * .59, lift = 1.8 + 1.25 * press;
  ctx.save();
  ctx.translate(p.rootX, p.rootY);
  ctx.scale(low ? 1 : -1, 1);
  ctx.rotate(Math.atan2(dy, low ? dx : -dx));
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.bezierCurveTo(0, -6.3, joint - 5, -5.3 - lift, joint, -4.2 - lift);
  ctx.bezierCurveTo(joint + 2.8, -4 - lift, span - 6, -5, span - 2, -3.4);
  ctx.bezierCurveTo(span + 2.4, -1.7, span - .55, 3.4, span - 4, 3.5);
  ctx.quadraticCurveTo(span - 7, 4, joint - 1, 3.4 - lift);
  ctx.bezierCurveTo(6, 3.6 - lift, -4, 8, -4, 0);
  ctx.closePath();
  ctx.fillStyle = thumbSkin ??= ramp(ctx, 0, -7, 0, 5, [
    [0, "#be7651"], [.23, "#f2b17d"], [.39, "#ed9f69"], [.65, "#c97649"], [1, "#763623"],
  ]);
  ctx.fill();
  ctx.strokeStyle = "#50231ba6";
  ctx.lineWidth = .52;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(joint - .6, -3.7 - lift);
  ctx.quadraticCurveTo(joint - 1.5, -1.5 - lift, joint + .1, -.6 - lift);
  ctx.strokeStyle = "#863b286e";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(span - 6.3, -2.2);
  ctx.quadraticCurveTo(span - 5.4, -5.4, span - 1.4, -2.65);
  ctx.lineTo(span - 1.2, -1.4);
  ctx.quadraticCurveTo(span - 4.6, -.3, span - 6.3, -2.2);
  ctx.fillStyle = "#ffddacb0";
  ctx.fill();
  ctx.restore();
}

// Join the sleeve to the four knuckles with one arch. The web shadows
// the thumb root, while the back of the hand stays in the key light.
function palm(ctx: Context, low: boolean, dx: number, dy: number, roll: number) {
  const [x, y] = hands[low ? 0 : 1].wrist;
  ctx.save();
  ctx.translate(x + dx, y + dy);
  ctx.rotate(roll);
  ctx.beginPath();
  ctx.moveTo(-4.7, 4.5);
  ctx.bezierCurveTo(-5, -1.4, 2.3, -9.8, 8.5, -7.8);
  ctx.bezierCurveTo(14, -5, 18, -5.4, 25, -4.5);
  ctx.bezierCurveTo(32, -4.3, low ? 36 : 41, 1, low ? 33 : 37, 6.5);
  ctx.quadraticCurveTo(20, 7, 12, 10);
  ctx.bezierCurveTo(6, 8, -3.5, 8.9, -4.7, 4.5);
  ctx.fillStyle = palmSkin ??= ramp(ctx, 12, 11, 14, -9, [
    [0, "#733520"], [.26, "#bd6940"], [.56, "#e79966"], [.77, "#ffbf88"], [1, "#b96542"],
  ]);
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = cuff ??= ramp(ctx, -2, 0, 7, 6, [[0, "#4c2018a1"], [.39, "#82391b49"], [1, "#b9623200"]]);
  ctx.fillRect(-6, -9, 25, 24);
  // The tendons fan toward the knuckles, with a soft valley between
  // them. This carries the light across the wrist into each finger.
  for (const [i, [rx, ry]] of hands[low ? 0 : 1].roots.entries()) {
    if (i === (low ? 4 : 0)) continue;
    const u = rx - x, v = ry - y;
    ctx.beginPath();
    ctx.moveTo(3.5, -2);
    ctx.quadraticCurveTo(u - 4, v - 4, u + 2.7, v - 1);
    ctx.quadraticCurveTo(u - 1.5, v + .6, 3.5, -2);
    ctx.fillStyle = "#ffe1b430";
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(u - 2, v - 1);
    ctx.quadraticCurveTo(u - 5, v - 2, u - 9, v - 3);
    ctx.quadraticCurveTo(u - 6, v - 1, u - 3, v + 3);
    ctx.fillStyle = "#84291829";
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(4, 3.5);
  ctx.quadraticCurveTo(14, 5.3, 15, 9);
  ctx.quadraticCurveTo(13, 6.1, 4, 3.5);
  ctx.fillStyle = "#71331c56";
  ctx.fill();
  ctx.restore();
}

// Angle the knuckle toward the target, then curl the last joint back
// toward the key. The shorter little finger sits lower in the arch.
function finger(ctx: Context, p: FingerPose, press: number, light?: PlayerLight) {
  const x = p.tipX - p.rootX, y = p.tipY - p.rootY, length = Math.hypot(x, y);
  const arc = 1.25 + Math.max(-2.5, Math.min(2.75, x * .24)) - .45 * press;
  const joint = length * .44;
  ctx.save();
  ctx.translate(p.rootX, p.rootY);
  ctx.rotate(Math.atan2(-x, y));
  ctx.scale(p.width, 1);
  ctx.beginPath();
  ctx.moveTo(-4.1, .2);
  ctx.bezierCurveTo(-4.15, joint * .5, arc - 3.5, joint - 2, arc - 3.5, joint);
  ctx.bezierCurveTo(arc - 3.5, joint + 2, -2.45, length - 4, -2.59, length - 2.6);
  ctx.bezierCurveTo(-2.8, length + .55, 2.16, length + .6, 2.72, length - 2);
  ctx.bezierCurveTo(3.45, length - 5, arc + 3.4, joint + 2, arc + 3.4, joint);
  ctx.bezierCurveTo(arc + 3.4, joint - 2, 4.4, 1.6, 3.95, 0);
  ctx.strokeStyle = "#5524168a";
  ctx.lineWidth = .54;
  ctx.stroke();
  ctx.bezierCurveTo(3, -4.5, -3.5, -4.2, -4.1, .2);
  ctx.fillStyle = flesh ??= ramp(ctx, -4.2, 2, 5.6, 1.2, [
    [0, "#974d30"], [.2, "#c87a51"], [.46, "#e49763"], [.71, "#f9b77f"], [.82, "#efac76"], [1, "#b6633d"],
  ]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.scale(1, length / 20);
  ctx.fillStyle = shade ??= ramp(ctx, 0, -3, 0, 20, [[0, "#faa57330"], [.38, "#ffd4a642"],
    [.55, "#ffca8600"], [.77, "#7b2f1c4d"], [1, "#76312115"]]);
  ctx.fillRect(-6, -7, 16, 28);
  ctx.restore();
  ctx.fillStyle = "#ffd59e4f";
  ctx.beginPath();
  ctx.ellipse(.35, -.9, 2.75, 1.55, -.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#85352054";
  ctx.beginPath();
  ctx.moveTo(arc - 2.8, joint + .45);
  ctx.quadraticCurveTo(arc - 1.4, joint + 1, arc + .65, joint + .15);
  ctx.stroke();
  ctx.translate(0, length - 2.9);
  ctx.rotate(Math.atan2(arc, length - joint));
  ctx.fillStyle = nail ??= ramp(ctx, -2, 0, 2, 0, [[0, "#aa573b9e"], [.42, "#f2a686bc"], [1, "#ffddb3ce"]]);
  ctx.beginPath();
  ctx.roundRect(-1.78, -1.62, 3.5, 3.6, 1.35);
  ctx.fill();
  if (light) {
    ctx.globalAlpha *= light.glint * .54;
    ctx.fillStyle = light.direction < 0 ? light.edge : light.fill;
    ctx.fillRect(.65, -.85, .9, 1.55);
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
  const inside = low ? 4 : 0;
  thumb(ctx, poses[inside], low, pressure?.[inside] ?? 0);
  palm(ctx, low, dx, dy, roll);
  for (let i = 4; i >= 0; --i) {
    if (i !== inside) finger(ctx, poses[i], pressure?.[i] ?? 0, light);
  }
}
