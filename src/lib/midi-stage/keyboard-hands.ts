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
    "M264 332 Q278 316 292 329 Q308 341 326 351 Q321 364 318 368 Q292 362 267 349 Q260 343 264 332Z");
  const right = arm(396, 264, 405, 337, 431, 352,
    "M396 247 Q412 252 411 274 Q413 300 420 329 Q417 351 404 351 Q392 351 390 316 L390 310 Q397 297 392 283Z",
    "M392 336 Q405 316 421 328 L439 346 Q431 350 432 360 Q398 357 394 348Z");
  const cuts = [
    new Path2D("M272 257 Q277 232 295 238 Q311 252 302 286 L298 330 Q302 339 329 348 Q341 355 354 357 L368 366 L371 385 L318 388 L313 371 Q289 364 263 348 Q256 341 263 312Z"),
    new Path2D("M391 246 Q412 248 412 274 Q414 299 424 326 L441 340 Q468 350 491 363 L490 367 L486 369 L484 379 L431 381 L429 364 Q390 356 389 341 L384 314 Q398 298 392 283Z"),
  ];
  const shirt = new Path2D("M302 274 Q298 288 300 335 L296 356 L290 378 L374 377 V270Z");
  const capL = new Path2D("M273 232 H309 V284 Q288 268 273 254Z");
  const capR = new Path2D("M387 240 H405 Q398 258 393 278 L387 280Z");
  const hem = new Path2D("M295 348 Q317 357 351 356 Q365 362 371 370 V377 H289 Q294 357 295 348Z");
  const waistband = new Path2D("M0 220 H500 V367 L258 380 H0Z");
  return { left, right, cuts, shirt, capL, capR, hem, waistband };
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
  const room = .34 + .66 * flourish;
  const rise = room * pose.rise - 2.12 * contact;
  const lift = room * pose.lift - .05 * contact;
  const travelX = pose.travelX * (.34 + .38 * flourish - .2 * contact);
  return { rise, lift, travelX };
}

// Solve the elbow in the keyboard's frame. She can lean into a phrase
// while her fingertips stay planted. The elbow always bends outwards.
function reach(ctx: Context, a: Hands["left"], lean: number, travel: number, press: number,
  flourish: number, feature: number, rebound: number, wrist?: KeyWrist, pressure?: readonly number[], turn?: TorsoTurn, light?: PlayerLight) {
  const { rise, lift, travelX } = playingWrist(travel, press, flourish, feature, rebound, wrist, pressure);
  const low = a.sx < 346;
  const shift = turn ? jointOffset(turn, a.sx, a.sy) : { x: 0, y: 0 };
  const px = a.sx + shift.x - 346, py = a.sy + shift.y - 375;
  const sx = 346 + px * Math.cos(lean) - py * Math.sin(lean);
  const sy = 375 + px * Math.sin(lean) + py * Math.cos(lean);
  // Intersect the sloping keyboard with the arm's reach circle. Leave a
  // little bend at full extension instead of lifting a finger off its key.
  const slope = .049;
  const x0 = a.wx - sx;
  const y0 = a.wy - sy - rise;
  const sq = 1 + slope * slope;
  const b = x0 - slope * y0;
  const c = x0 * x0 + y0 * y0 - (a.humerus + a.radius - 0.6) ** 2;
  const limit = (Math.sqrt(Math.max(0, b * b - sq * c)) - b) / sq;
  // Centre each wrist behind its four long fingers. Leave the thumb
  // room on the inside, especially where the high arm is foreshortened.
  const dx = Math.min(limit, (low ? 2 : 8) + travelX);
  const x = x0 + dx, y = y0 - slope * dx;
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
  playFingers(ctx, low, pressure, dx, -rise - slope * dx, -lift, light);
}

export function playKeyboardHands(ctx: Context, hands: Hands, texture: CanvasPattern, motion: BandMotion, turn?: TorsoTurn, light?: PlayerLight) {
  const { travelL, travelR, left, right, lean, move, feature } = motion;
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
  ctx.fillStyle = "#1f1916";
  ctx.fillRect(288, 278, 87, 100);
  // Extend the folds and belt underneath the moving sleeve.
  ctx.save();
  ctx.fillStyle = texture;
  ctx.translate(-39, 1.5);
  ctx.fillRect(333, 285, 28, 55);
  ctx.restore();
  ctx.restore();
  // Continue the trouser folds across the entire revealed area. Using
  // only the forearm stencil would leave its hard edge on the cloth.
  ctx.save();
  ctx.clip(hands.hem);
  ctx.save();
  ctx.translate(1535, 3);
  ctx.scale(-3.16, 1);
  ctx.fillRect(368, 340, 28, 36);
  ctx.restore();
  ctx.fillStyle = "#180f0b5e";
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
  reach(ctx, hands.right, lean, travelR, right, move?.right ?? 0, feature, motion.reboundR, motion.wrists?.right, motion.keysR, turn, light);
  reach(ctx, hands.left, lean, travelL, left, move?.left ?? 0, feature, motion.reboundL, motion.wrists?.left, motion.keysL, turn, light);
  ctx.restore();
}
