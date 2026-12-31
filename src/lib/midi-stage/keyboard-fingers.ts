import type { PlayerLight } from "./performance-light";

type Context = CanvasRenderingContext2D;

// Atlas landmarks. From the audience, the outer fingers on the far side
// lie behind the others. The roots follow the back of the hand; the pads
// have their own targets in the fixed, sloping keyboard frame.
const hands = [
  { wrist: [317, 358], roots: [[324, 364], [330, 365], [336, 364], [342, 363], [347, 364]],
    keys: [326, 337, 348, 359, 370], widths: [.79, .88, .94, .88, .91], lift: [7, 4, 4, 6, 8] },
  { wrist: [431, 352], roots: [[436, 357], [446, 357], [453, 356], [459, 356], [465, 356]],
    keys: [436, 447, 458, 469, 480], widths: [1.02, .92, .93, .8, .7], lift: [7, 5, 4, 6, 8] },
];
const slope = .049;

export function keyboardFinger(low: boolean, index: number, pressure: number, dx: number, dy: number, roll: number,
  neighbour = 0) {
  const hand = hands[low ? 0 : 1];
  const [wx, wy] = hand.wrist, [x, y] = hand.roots[index];
  const keyX = hand.keys[index], keyY = 384.1 - (keyX - 346) * slope;
  const c = Math.cos(roll), s = Math.sin(roll);
  const rootX = wx + dx + c * (x - wx) - s * (y - wy);
  const rootY = wy + dy + s * (x - wx) + c * (y - wy);
  const u = keyX - wx, v = keyY - hand.lift[index] - wy;
  // When the wrist rolls on an adjacent note, a sustained pad stays
  // motionless. A free finger follows the hand with a soft curl.
  const thumb = index === (low ? 4 : 0);
  // The thumb opens sideways. Neighbouring fingers curl clear of a
  // sounding key, but a finger carrying a held voice stays planted.
  const clear = (thumb ? .9 : 2.35) * neighbour;
  const curl = Math.max(-4, Math.min(4, .49 * dx - (index - 2) * (thumb ? .4 : 1.5)));
  const tipX = keyX + (1 - pressure) * (curl + (c - 1) * u - s * v);
  const tipY = keyY + (1 - pressure) * (dy + s * u + (c - 1) * v - hand.lift[index] - clear);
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

// The still portrait already includes both hands. Cache the cut-outs
// once so checking a key at soundcheck cannot change the instrument.
let resting: HTMLCanvasElement | undefined;

export function drawRestingKeys(ctx: Context) {
  if (!resting) {
    const strip = document.createElement("canvas");
    strip.width = 384 * 3;
    strip.height = 44 * 3;
    const ink = strip.getContext("2d");
    if (!ink) return;
    ink.scale(3, 3);
    ink.translate(-185, -355);
    const hands = new Path2D(
      "M313 363 Q315 353 326 350 Q340 357 352 358 L363 365 Q369 368 368 380 Q364 384 362 377 L357 371 L360 383 Q358 387 355 384 L348 372 L350 386 Q347 390 344 385 L336 372 L332 373 L333 384 Q330 387 327 384 L321 370Z " +
      "M427 354 Q427 343 439 343 L449 349 Q475 355 487 365 L485 367 L479 365 L481 375 Q479 378 474 376 L470 364 L465 362 L470 376 Q468 379 463 377 L458 365 Q449 362 440 367 L440 376 Q438 379 433 377 L431 362Z",
    );
    hands.rect(185, 355, 384, 44);
    ink.clip(hands, "evenodd");
    drawKeybed(ink);
    resting = strip;
  }
  ctx.drawImage(resting, 185, 355, 384, 44);
}

let tone: CanvasGradient | undefined, joint: CanvasGradient | undefined;

function skin(ctx: Context) {
  const gradient = ctx.createLinearGradient(-4, 0, 7, 1);
  gradient.addColorStop(0, "#7c321b");
  gradient.addColorStop(.34, "#e58c4d");
  gradient.addColorStop(.65, "#ffba84");
  gradient.addColorStop(.76, "#ffdab1");
  gradient.addColorStop(1, "#d17b43");
  return gradient;
}

function finger(ctx: Context, pose: ReturnType<typeof keyboardFinger>, press: number, light?: PlayerLight) {
  const { rootX, rootY, tipX, tipY, width } = pose;
  const x = tipX - rootX, y = tipY - rootY, length = Math.hypot(x, y);
  const arc = pose.thumb ? 2.4 - .7 * press + .13 * x : 3 - .9 * press + .23 * x;
  ctx.save();
  ctx.translate(rootX, rootY);
  ctx.rotate(Math.atan2(-x, y));
  ctx.scale(width, 1);
  // Taper from the knuckle through the distal joint. Keep the final arc
  // tangent to the key as the finger straightens under load.
  ctx.beginPath();
  ctx.moveTo(-4.15, .35);
  const pad = pose.thumb ? 3 : 2.5;
  ctx.bezierCurveTo(arc * .68 - 4, length * .3, arc - 3.9, length * .44, -pad, length - 2.4);
  ctx.bezierCurveTo(-pad, length + .1, pad - .3, length + .9, pad, length - 1.75);
  ctx.bezierCurveTo(arc + 3, length * .54, arc + 4.5, length * .38, 4.05, -.6);
  ctx.strokeStyle = "#4f1d1166";
  ctx.lineWidth = .56;
  ctx.stroke();
  ctx.quadraticCurveTo(.6, -5, -4.15, .35);
  ctx.fillStyle = tone ??= skin(ctx);
  ctx.fill();
  if (!joint) {
    joint = ctx.createLinearGradient(0, -3, 0, 10);
    joint.addColorStop(0, "#ffb47cfa");
    joint.addColorStop(.37, "#ffc28ccc");
    joint.addColorStop(.59, "#ffdfac38");
    joint.addColorStop(1, "#ffdaaf00");
  }
  ctx.fillStyle = joint;
  ctx.fill();
  ctx.fillStyle = "#ffd8b444";
  ctx.beginPath();
  ctx.ellipse(1.25, length - 3.3, 1.16, 1.75 - press * .45, .32, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#9445214d";
  ctx.lineWidth = .45;
  ctx.beginPath();
  ctx.moveTo(-2.5 + .51 * arc, .52 * length);
  ctx.quadraticCurveTo(-1 + .5 * arc, .54 * length, .37 + .5 * arc, .49 * length);
  ctx.stroke();
  if (light) {
    ctx.globalAlpha *= light.glint * .57;
    ctx.strokeStyle = light.direction < 0 ? light.edge : light.fill;
    ctx.lineWidth = .95;
    ctx.beginPath();
    ctx.moveTo(1, -2.3);
    ctx.quadraticCurveTo(4, -1, 3.6 + .44 * arc, length * .45);
    ctx.stroke();
  }
  ctx.restore();
}

export function playFingers(ctx: Context, low: boolean, pressure: readonly number[] | undefined,
  dx: number, dy: number, roll: number, light?: PlayerLight) {
  for (let i = 4; i >= 0; --i) {
    const press = pressure?.[i] ?? 0;
    const neighbour = Math.max(pressure?.[i - 1] ?? 0, pressure?.[i + 1] ?? 0);
    const pose = keyboardFinger(low, i, press, dx, dy, roll, neighbour);
    if (press > .875) {
      const depth = (press - .875) * 8;
      ctx.save();
      ctx.translate(pose.keyX, pose.keyY);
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
    finger(ctx, pose, press, light);
  }
}
