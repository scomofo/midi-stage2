import { drawKeybed, playFingers } from "./keyboard-fingers";
import type { KeyWrist } from "./keyboard-capture";
import { keyLight } from "./performer-light";
import type { PlayerLight } from "./performance-light";
import type { BandMotion } from "./band-motion";
import { jointOffset, type TorsoTurn } from "./torso-turn";

type Context = CanvasRenderingContext2D;

// The elbow patch is shared by the two rigid links. Cut the whole arm out
// as one contour so overlapping patches don't open holes in an even-odd mask.
function arm(sx: number, sy: number, ex: number, ey: number, wx: number, wy: number,
  upper: string, lower: string) {
  return {
    sx, sy, ex, ey, wx, wy,
    upper: new Path2D(upper), lower: new Path2D(lower),
    humerus: Math.hypot(ex - sx, ey - sy), radius: Math.hypot(wx - ex, wy - ey),
    shoulder: Math.atan2(ey - sy, ex - sx), elbow: Math.atan2(wy - ey, wx - ex),
  };
}

export function makeKeyboardHands() {
  const left = arm(289, 255, 278, 335, 317, 358,
    "M273 257 Q277 233 295 239 Q309 250 302 284 L293 328 Q286 351 274 349 Q258 346 264 316Z",
    "M264 332 Q278 316 292 329 Q306 340 322 350 Q319 362 317 368 Q292 362 267 349 Q260 343 264 332Z");
  const right = arm(396, 264, 405, 337, 431, 352,
    "M396 247 Q412 252 411 274 Q413 300 420 329 Q417 351 404 351 Q392 351 390 316 L390 310 Q397 297 392 283Z",
    "M392 336 Q405 316 421 328 L435 344 Q428 351 430 360 Q398 357 394 348Z");
  const cuts = [
    new Path2D("M272 257 Q277 232 295 238 Q311 252 302 286 L298 330 Q302 339 329 348 Q341 355 354 357 L368 366 L371 385 L318 388 L313 371 Q289 364 263 348 Q256 341 263 312Z"),
    new Path2D("M391 246 Q412 248 412 274 Q414 299 424 326 L441 340 Q468 350 491 363 L490 367 L486 369 L484 379 L431 381 L429 364 Q390 356 389 341 L384 314 Q398 298 392 283Z"),
  ];
  const shirt = new Path2D("M302 274 Q299 291 301 333 L299 351 L374 352 V270Z");
  const capL = new Path2D("M273 232 H309 V284 Q288 268 273 254Z");
  const capR = new Path2D("M387 240 H405 Q398 258 393 278 L387 280Z");
  const hem = new Path2D("M301 340 Q316 344 337 344 L350 343 Q352 352 355 355 Q367 359 373 366 L375 378 H288 Q291 355 301 340Z");
  const belt = new Path2D("M295 341 Q323 347 353 343 L356 354 Q322 358 295 354Z");
  const loop = new Path2D("M331 344 Q333 348 333 356 L337 356 L338 344Z");
  const waistband = new Path2D("M0 220 H500 V367 L258 380 H0Z");
  return { left, right, cuts, shirt, capL, capR, hem, belt, loop, waistband };
}

type Hands = ReturnType<typeof makeKeyboardHands>;

function pivot(ctx: Context, x: number, y: number, angle: number) {
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.translate(-x, -y);
}

// Convert the capture's millimetres and palm angle into the atlas frame.
// Leave room for a rolling wrist above a sustained key. A flourish takes
// over from the recorded stroke as the hands leave the keyboard.
export function keyWristPose(travel: number, press: number, flourish: number, feature: number,
  rebound: number, wrist?: KeyWrist) {
  const raised = 1 - Math.min(1, press * 1.25);
  const loose = (.18 + .82 * raised) * (1 - flourish);
  const release = rebound * (1 - flourish);
  const rise = 1.4 + raised * (3 + flourish * 8 + release * 2.2) + loose * .68 * (wrist?.height ?? 0);
  const lift = raised * (.055 + feature * .035 + .77 * flourish + release * .06)
    - .038 * travel + loose * .012 * (wrist?.pitch ?? 0);
  return { rise, lift, travelX: travel * (6 + 6 * raised) };
}

// Arm weight changes over a longer interval than a key release. Blend
// these once per hand, independent of the number of notes in the chord.
export function playingWrist(travel: number, press: number, flourish: number, feature: number,
  rebound: number, wrist?: KeyWrist, pressure?: readonly number[]) {
  const peak = pressure ? Math.max(0, ...pressure) : 0;
  const contact = .78 * Math.min(1, 1.25 * press) + .22 * peak;
  const pose = keyWristPose(travel, contact, flourish, feature, rebound, wrist);
  const room = .23 + .77 * flourish;
  const rise = room * pose.rise - 1.40 * contact;
  const lift = room * pose.lift - .029 * contact;
  const travelX = pose.travelX * (.19 + .53 * flourish - .06 * contact);
  return { rise, lift, travelX };
}

// Solve the elbow in the keyboard's frame. She can lean into a phrase
// while her fingertips stay planted. The elbow always bends outwards.
function reach(ctx: Context, a: Hands["left"], lean: number, travel: number, press: number,
  flourish: number, feature: number, rebound: number, wrist?: KeyWrist, pressure?: readonly number[],
  turn?: TorsoTurn, light?: PlayerLight, prepare?: readonly number[]) {
  const { rise: request, lift, travelX } = playingWrist(travel, press, flourish, feature, rebound, wrist, pressure);
  const low = a.sx < 346;
  const shift = turn ? jointOffset(turn, a.sx, a.sy) : { x: 0, y: 0 };
  const px = a.sx + shift.x - 346, py = a.sy + shift.y - 375;
  const sx = 346 + px * Math.cos(lean) - py * Math.sin(lean);
  const sy = 375 + px * Math.sin(lean) + py * Math.cos(lean);
  // Preserve the horizontal position above the chord. Over the last
  // four units of reach ease the wrist height to the arm's limit, so
  // the forearm never snaps sideways during a release.
  const slope = .049;
  const x0 = a.wx - sx;
  const shiftOverKey = prepare ? (prepare[4] - prepare[0]) * (low ? .96 : 1.63)
    + (prepare[3] - prepare[1]) * .68 : 0;
  const dx = (low ? .7 : 4) + travelX + shiftOverKey;
  const x = x0 + dx;
  const requestedY = a.wy - sy - slope * dx - request;
  const span = a.humerus + a.radius - .6;
  const limitY = Math.sqrt(Math.max(0, span * span - x * x));
  const y = requestedY > limitY - 4
    ? limitY - 4 + 4 * Math.tanh((requestedY - limitY + 4) / 4)
    : requestedY;
  const rise = a.wy - sy - slope * dx - y;
  const bend = (x * x + y * y - a.humerus ** 2 - a.radius ** 2) / (2 * a.humerus * a.radius);
  const elbow = -Math.acos(Math.min(1, Math.max(-1, bend)));
  const shoulder = Math.atan2(y, x)
    - Math.atan2(a.radius * Math.sin(elbow), a.humerus + a.radius * Math.cos(elbow));
  ctx.save();
  ctx.translate(sx - a.sx, sy - a.sy);
  pivot(ctx, a.sx, a.sy, shoulder - a.shoulder);
  ctx.fill(a.upper);
  pivot(ctx, a.ex, a.ey, elbow - (a.elbow - a.shoulder));
  ctx.fill(a.lower);
  ctx.restore();
  // The palm and thumb share the wrist transform. End the original
  // texture at the cuff so no painted knuckle peeks through a rolled hand.
  playFingers(ctx, low, pressure, dx, -rise - slope * dx, -lift, light, rebound, prepare);
}

export function playKeyboardHands(ctx: Context, hands: Hands, texture: CanvasPattern, motion: BandMotion, turn?: TorsoTurn, light?: PlayerLight) {
  const { travelL, travelR, left, right, lean, move, feature, keyPreparation } = motion;
  ctx.save();
  ctx.fillStyle = texture;
  ctx.save();
  pivot(ctx, 346, 375, -lean);
  ctx.clip(hands.waistband);
  ctx.fillStyle = "#211c18";
  ctx.fillRect(304, 367, 66, 11);
  pivot(ctx, 346, 375, lean);
  // The shoulder turns above the belt. Keep the fabric beneath the
  // forearm in the waist frame even when she twists toward the bass.
  ctx.save();
  if (turn) ctx.transform(...turn.left.shoulder);
  ctx.fillStyle = texture;
  ctx.clip(hands.cuts[0]);
  ctx.fill(hands.capL);
  ctx.restore();
  ctx.clip(hands.cuts[0]);
  ctx.clip(hands.shirt);
  const side = ctx.createLinearGradient(300, 336, 315, 336);
  side.addColorStop(0, "#523821");
  side.addColorStop(.32, "#2e2119");
  side.addColorStop(.78, "#171311");
  side.addColorStop(1, "#181311");
  ctx.fillStyle = side;
  ctx.fillRect(288, 278, 87, 100);
  // Extend the folds and belt underneath the moving sleeve.
  ctx.save();
  ctx.fillStyle = texture;
  ctx.translate(-39, 1.5);
  ctx.fillRect(333, 285, 28, 45);
  ctx.restore();
  ctx.restore();
  // Keep the belt continuous across the old sleeve position. Borrow
  // trouser folds from beyond the buckle and mirror the unbroken
  // strip of leather behind the loop, letting the seam follow the belt.
  ctx.save();
  ctx.clip(hands.hem);
  ctx.save();
  ctx.translate(1475, -131);
  ctx.scale(-3, 1.37);
  ctx.fillRect(366, 346, 30, 35);
  ctx.restore();
  ctx.save();
  ctx.fillStyle = "#171312";
  ctx.fillRect(296, 332, 56, 13);
  ctx.restore();
  ctx.save();
  ctx.clip(hands.belt);
  ctx.save();
  ctx.translate(1531, -68.4);
  ctx.scale(-3.5, 1.2);
  ctx.fillRect(340, 334, 14, 22);
  ctx.restore();
  ctx.save();
  ctx.translate(0, -86);
  ctx.scale(1, 1.25);
  ctx.fillRect(335, 342, 19, 12);
  ctx.restore();
  ctx.clip(hands.loop);
  ctx.translate(0, -322.8);
  ctx.scale(1, 1.94);
  ctx.fillRect(331, 342, 9, 10);
  ctx.restore();
  ctx.save();
  ctx.translate(332, 355);
  ctx.scale(6, 1);
  const welt = ctx.createRadialGradient(0, 0, 0, 0, 0, 5.5);
  welt.addColorStop(0, "#0c0805dc");
  welt.addColorStop(.5, "#0c0805b0");
  welt.addColorStop(1, "#0c080500");
  ctx.fillStyle = welt;
  ctx.fillRect(-6, -6, 12, 12);
  ctx.restore();
  ctx.save();
  ctx.translate(357, 363);
  ctx.rotate(-.18);
  ctx.scale(1, 3.5);
  const crease = ctx.createRadialGradient(0, 0, 0, 0, 0, 5);
  crease.addColorStop(0, "#0e0a0b7a");
  crease.addColorStop(.5, "#0e0a0b4d");
  crease.addColorStop(1, "#0e0a0b00");
  ctx.fillStyle = crease;
  ctx.fillRect(-5, -5, 10, 10);
  ctx.restore();
  const shade = ctx.createLinearGradient(297, 355, 362, 355);
  shade.addColorStop(0, "#3825178b");
  shade.addColorStop(.33, "#100b0aae");
  shade.addColorStop(.66, "#150d0c42");
  shade.addColorStop(1, "#150d0c00");
  ctx.fillStyle = shade;
  ctx.fill(hands.hem);
  ctx.restore();
  ctx.save();
  if (turn) ctx.transform(...turn.right.shoulder);
  ctx.clip(hands.cuts[1]);
  ctx.fill(hands.capR);
  ctx.restore();

  // Keep the keybed stationary as the player leans into a phrase.
  pivot(ctx, 346, 375, -lean);
  drawKeybed(ctx);
  if (light) keyLight(ctx, light, motion);
  reach(ctx, hands.right, lean, travelR, right, move?.right ?? 0, feature, motion.reboundR,
    motion.wrists?.right, motion.keysR, turn, light, keyPreparation?.right);
  reach(ctx, hands.left, lean, travelL, left, move?.left ?? 0, feature, motion.reboundL,
    motion.wrists?.left, motion.keysL, turn, light, keyPreparation?.left);
  ctx.restore();
}
