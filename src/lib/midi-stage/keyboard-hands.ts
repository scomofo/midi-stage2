import { keyLight } from "./performer-light";
import type { PlayerLight } from "./performance-light";
import type { BandMotion } from "./band-motion";
import { jointOffset, type TorsoTurn } from "./torso-turn";

type Context = CanvasRenderingContext2D;

// The elbow patch is shared by the two rigid links. Cut the whole arm out
// as one contour so overlapping patches don't open holes in an even-odd mask.
function arm(sx: number, sy: number, ex: number, ey: number, wx: number, wy: number,
  upper: string, lower: string, fingers: string) {
  return {
    sx, sy, ex, ey, wx, wy,
    upper: new Path2D(upper), lower: new Path2D(lower), fingers: new Path2D(fingers),
    humerus: Math.hypot(ex - sx, ey - sy), radius: Math.hypot(wx - ex, wy - ey),
    shoulder: Math.atan2(ey - sy, ex - sx), elbow: Math.atan2(wy - ey, wx - ex),
  };
}

export function makeKeyboardHands() {
  const left = arm(289, 255, 278, 335, 317, 358,
    "M273 257 Q277 233 295 239 Q309 250 302 284 L293 328 Q286 351 274 349 Q258 346 264 316Z",
    "M264 332 Q278 316 292 329 Q309 342 325 350 Q319 365 319 368 Q292 362 267 349 Q260 343 264 332Z",
    "M313 363 Q315 353 326 350 Q340 357 352 358 L363 365 Q369 368 368 380 Q364 384 362 377 L357 371 L360 383 Q358 387 355 384 L348 372 L350 386 Q347 390 344 385 L336 372 L332 373 L333 384 Q330 387 327 384 L321 370Z");
  const right = arm(396, 264, 405, 337, 431, 352,
    "M396 247 Q412 252 411 274 Q413 300 420 329 Q417 351 404 351 Q392 351 390 316 L390 310 Q397 297 392 283Z",
    "M392 336 Q405 316 421 328 L439 345 Q431 350 431 360 Q398 357 394 348Z",
    "M427 354 Q427 343 439 343 L449 349 Q475 355 487 365 L485 367 L479 365 L481 375 Q479 378 474 376 L470 364 L465 362 L470 376 Q468 379 463 377 L458 365 Q449 362 440 367 L440 376 Q438 379 433 377 L431 362Z");
  const cuts = [
    new Path2D("M272 257 Q277 232 295 238 Q311 252 302 286 L298 330 Q302 339 329 348 Q341 355 354 357 L368 366 L371 391 H318 L313 371 Q289 364 263 348 Q256 341 263 312Z"),
    new Path2D("M391 246 Q412 248 412 274 Q414 299 424 326 L441 340 Q468 350 491 363 L490 367 L486 369 L484 381 H431 L429 364 Q390 356 389 341 L384 314 Q398 298 392 283Z"),
  ];
  const shirt = new Path2D("M302 274 Q298 288 300 335 L296 356 L290 378 L374 377 V270Z");
  const capL = new Path2D("M273 232 H309 V284 Q288 268 273 254Z");
  const capR = new Path2D("M387 240 H405 Q398 258 393 278 L387 280Z");
  const keybed = new Path2D("M369 375 L429 371.5 L429 390 H369Z");
  const waistband = new Path2D("M0 220 H500 V367 L258 380 H0Z");
  return { left, right, cuts, shirt, capL, capR, keybed, waistband };
}

type Hands = ReturnType<typeof makeKeyboardHands>;

function pivot(ctx: Context, x: number, y: number, angle: number) {
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.translate(-x, -y);
}

// Solve the elbow in the keyboard's frame. She can lean into a phrase
// while her fingertips stay planted. The elbow always bends outwards.
function reach(ctx: Context, a: Hands["left"], lean: number, travel: number, press: number,
  flourish: number, feature: number, rebound: number, turn?: TorsoTurn) {
  const raised = 1 - Math.min(1, press * 1.25);
  const low = a.sx < 346;
  const shift = turn ? jointOffset(turn, a.sx, a.sy) : { x: 0, y: 0 };
  const px = a.sx + shift.x - 346, py = a.sy + shift.y - 375;
  const sx = 346 + px * Math.cos(lean) - py * Math.sin(lean);
  const sy = 375 + px * Math.sin(lean) + py * Math.cos(lean);
  // Intersect the sloping keyboard with the arm's reach circle. Leave a
  // little bend at full extension instead of lifting a finger off its key.
  const slope = 0.056;
  const x0 = a.wx - sx;
  const release = rebound * (1 - flourish);
  const y0 = a.wy - sy - raised * (5 + flourish * 8 + release * 12);
  const sq = 1 + slope * slope;
  const b = x0 - slope * y0;
  const c = x0 * x0 + y0 * y0 - (a.humerus + a.radius - 0.6) ** 2;
  const limit = (Math.sqrt(Math.max(0, b * b - sq * c)) - b) / sq;
  const dx = Math.min(limit, travel * (low ? 25 : 18));
  const x = x0 + dx, y = y0 - slope * dx;
  const bend = (x * x + y * y - a.humerus ** 2 - a.radius ** 2) / (2 * a.humerus * a.radius);
  const elbow = -Math.acos(Math.min(1, Math.max(-1, bend)));
  const shoulder = Math.atan2(y, x)
    - Math.atan2(a.radius * Math.sin(elbow), a.humerus + a.radius * Math.cos(elbow));
  if (press > 0) {
    // Follow the perspective of the front lip. Its shadow deepens as the
    // key goes down, and a short amber reflection catches the bevel.
    ctx.save();
    ctx.translate((low ? 346 : 466) + dx, (low ? 385.5 : 378) - dx * slope);
    ctx.rotate(-slope);
    ctx.globalAlpha *= press;
    ctx.fillStyle = "#271817";
    ctx.fillRect(-6, -4, 12, 6);
    ctx.fillStyle = "#ffad3e";
    ctx.fillRect(-5, -4 + press, 10, 5);
    ctx.fillStyle = "#fff8bc";
    ctx.fillRect(-5, press, 10, 1.5);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(sx - a.sx, sy - a.sy);
  pivot(ctx, a.sx, a.sy, shoulder - a.shoulder);
  ctx.fill(a.upper);
  pivot(ctx, a.ex, a.ey, elbow - (a.elbow - a.shoulder));
  ctx.fill(a.lower);
  const lift = raised * (0.14 + feature * 0.035 + 0.77 * flourish + release * 0.16);
  pivot(ctx, a.wx, a.wy, a.elbow - shoulder - elbow - lift);
  ctx.fill(a.fingers);
  ctx.restore();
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
  ctx.fillStyle = texture;
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(-74 + i * 19, 3 + i);
    ctx.fillRect(370, 336, 19.5, 34);
    ctx.restore();
  }
  ctx.fillStyle = "#180f0b75";
  ctx.fillRect(290, 337, 85, 42);
  ctx.restore();
  ctx.save();
  if (turn) ctx.transform(...turn.right.shoulder);
  ctx.clip(hands.cuts[1]);
  ctx.fill(hands.capR);
  ctx.restore();

  // The keyboard and stand use the fixed base. Recover the keys under
  // her resting hands from an adjacent run with the same perspective.
  pivot(ctx, 346, 375, -lean);
  ctx.save();
  ctx.translate(-56, 3.14);
  ctx.fill(hands.keybed);
  ctx.restore();
  ctx.save();
  ctx.translate(58, -3.43);
  ctx.fill(hands.keybed);
  ctx.restore();

  if (light) keyLight(ctx, light, motion);
  reach(ctx, hands.right, lean, travelR, right, move?.right ?? 0, feature, motion.reboundR, turn);
  reach(ctx, hands.left, lean, travelL, left, move?.left ?? 0, feature, motion.reboundL, turn);
  ctx.restore();
}
