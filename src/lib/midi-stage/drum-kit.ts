import { brass, tomRim } from "./performer-light";
import type { PlayerLight } from "./performance-light";
import type { BandMotion } from "./band-motion";
import { DrumPerformance, drumPivots } from "./drum-performance";
import { jointOffset, type TorsoTurn } from "./torso-turn";

type Context = CanvasRenderingContext2D;

// Cut each plate free of its stand. The rack tom overlaps the moving
// elbow, so paint its top rim on the fixed layer along with the brass.
export function makeDrumKit(ctx: Context, shell?: CanvasPattern | null) {
  const hat = new Path2D("M113 304H226L236 327Q277 342 295 359L304 366V385H210L200 365L190 357H113Z");
  const crash = new Path2D("M531 331L597 309V280H621V307H700V349H626L610 343L592 348H531Z");
  const tom = new Path2D("M442 382Q485 361 533 367V392H442Z");
  // When the lit shoulder lifts, expose the complete rolled hoop.
  // The original fixed shell artwork continues beneath the elbow cut.
  const hoop = new Path2D("M437 398Q445 382 481 375L497 370Q532 361 569 372V406H448V418H437Z");
  const baseCut = new Path2D(hat);
  baseCut.addPath(crash);
  baseCut.addPath(tom);
  baseCut.addPath(new Path2D("M226 296H266V336L236 326Z"));
  baseCut.rect(479, 348, 23, 18);
  baseCut.rect(0, 0, 768, 768);

  // Preserve the atlas knuckles and thumbs. Follow the actual edges of
  // the curled fingers, excluding the two ends of each printed stick.
  const cuffs = new Path2D("M245 305L264 298L269 333Q254 333 238 326L240 315Z M475 298H528V327Q513 361 492 364Q471 359 475 338Z");
  const fingers = new Path2D(
    "M224 251H243Q252 260 255 269Q257 259 264 254H273V294Q262 310 250 305L246 299Q239 296 224 295Z " +
    "M500 250H515Q520 255 522 267Q528 259 538 253H552V291Q541 296 532 295Q527 296 527 303Q518 310 501 296Z");
  function skin(x: number, y: number, r: number) {
    const tone = ctx.createRadialGradient(x, y, 0, x, y, r);
    tone.addColorStop(0, "#e9a76e");
    tone.addColorStop(0.69, "#bd6e3c");
    tone.addColorStop(0.91, "#8f4520");
    tone.addColorStop(1, "#602c0d");
    return tone;
  }
  const joints = [
    {
      seam: 333,
      armpit: 305,
      yoke: new Path2D("M299 281Q304 261 333 249L330 283L310 338Q295 317 299 281Z"),
      wrist: new Path2D("M239 295Q242 282 254 288Q264 298 263 310Q252 323 241 313Z"),
      sleeve: new Path2D("M264 313L280 291L304 265Q315 266 316 300Q319 317 314 334L289 353L283 347Q276 330 264 326Z"),
      upper: new Path2D("M241 324Q250 308 271 317Q287 325 286 343Q281 357 255 351Q237 345 241 324Z"),
      palm: new Path2D("M232 287Q232 268 244 266L259 269Q269 277 260 300Q247 311 235 303Q229 298 232 287Z"),
      shade: skin(251, 283, 35),
      heel: skin(242, 292, 18),
      elbow: new Path2D("M240 334Q236 316 254 314Q272 314 274 334Q270 355 250 349Q242 347 240 334Z"),
      shadow: skin(262, 326, 27),
    },
    {
      seam: 429,
      armpit: 448,
      yoke: new Path2D("M429 269L439 259L454 265Q466 294 444 338L435 311Z"),
      wrist: new Path2D("M509 303Q507 283 526 283Q542 293 532 305L525 315Q514 317 509 303Z"),
      sleeve: new Path2D("M443 261Q461 264 478 298L494 320Q483 324 471 338Q462 354 451 344Q442 333 443 317Z"),
      upper: new Path2D("M455 336L477 317Q496 315 504 332Q512 351 496 362Q484 367 459 344Z"),
      palm: new Path2D("M511 282L514 269Q519 266 529 266Q541 266 544 289Q540 303 529 304L518 302Z"),
      shade: skin(524, 284, 27),
      heel: skin(533, 293, 18),
      elbow: new Path2D("M466 339Q477 312 495 323Q509 330 506 350Q503 363 490 364Q480 362 466 345Z"),
      shadow: skin(484, 341, 28),
    },
  ];
  // Use the same cut on the static base and the moving torso. This also
  // removes the original bicep between the left cuff and the cymbal.
  const noSleeves = new Path2D("M224 242H319L306 282L305 340L292 362H224Z M441 242H515V367L447 357L448 285Z");
  noSleeves.rect(0, 0, 768, 768);
  const shaft = new Path2D("M-26 0H107");
  const bevel = new Path2D("M-25 -1H106");
  return { hat, crash, tom, hoop, shell, baseCut, noSleeves, cuffs, fingers, joints, shaft, bevel };
}

type Kit = ReturnType<typeof makeDrumKit>;
const preview = new DrumPerformance();

function pivot(ctx: Context, x: number, y: number, angle: number) {
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.translate(-x, -y);
}

type Arm = ReturnType<DrumPerformance["pose"]>[number];

function shoulder(ctx: Context, kit: Kit, texture: CanvasPattern, hand: number, pose: Arm, turn?: TorsoTurn) {
  const { sx, sy } = drumPivots[hand];
  const { shoulderX, shoulderY } = pose;
  const joint = kit.joints[hand];

  // Keep the collar and underarm seated. The fabric between them
  // follows the shoulder seam, with the original creases and shadows.
  ctx.save();
  const slope = (joint.seam - joint.armpit) / (340 - 268);
  const shift = turn ? jointOffset(turn, sx, sy) : { x: 0, y: 0 };
  if (turn) ctx.transform(...(hand ? turn.right : turn.left).shoulder);
  const u = (shoulderX - shift.x) / (sx - joint.seam), v = (shoulderY - shift.y) / (sx - joint.seam);
  const start = joint.seam + 268 * slope;
  ctx.transform(1 + u, v, slope * u, 1 + slope * v, -start * u, -start * v);
  ctx.fillStyle = texture;
  ctx.fill(joint.yoke);
  ctx.restore();

  // Follow the shoulder-to-elbow line. The shirt turns with the bicep,
  // separately from the forearm and wrist.
  ctx.save();
  ctx.translate(shoulderX, shoulderY);
  pivot(ctx, sx, sy, pose.roll);
  ctx.fillStyle = joint.shadow;
  ctx.fill(joint.upper);
  ctx.fill(joint.elbow);
  ctx.fillStyle = texture;
  ctx.fill(joint.sleeve);
  ctx.restore();
}

function arm(ctx: Context, kit: Kit, texture: CanvasPattern, path: Path2D, hand: number, pose: Arm) {
  const { ex, ey, gx, gy } = drumPivots[hand];
  const joint = kit.joints[hand];
  ctx.save();
  ctx.translate(pose.x, pose.y);
  pivot(ctx, ex, ey, pose.bend);
  // Roll the grip independently of the forearm. The wrist overlaps the
  // cuff so the heel of the hand stays attached at both ends of the arc.
  ctx.fillStyle = joint.shade;
  ctx.fill(joint.wrist);
  ctx.save();
  ctx.clip(kit.cuffs);
  ctx.fillStyle = texture;
  ctx.fill(path);
  ctx.restore();
  const flex = 0.39 * Math.sin(pose.angle - pose.bend + (hand ? 1.76 : 1.24));
  pivot(ctx, gx, gy, flex);
  // The stick may expose the heel of the palm between thumb and fingers.
  ctx.fillStyle = joint.heel;
  ctx.fill(joint.palm);
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(pose.angle - pose.bend - flex);
  ctx.scale(pose.length / 107, 1);
  ctx.lineCap = "round";
  ctx.strokeStyle = "#542d12";
  ctx.lineWidth = 10;
  ctx.stroke(kit.shaft);
  ctx.strokeStyle = "#e6a55d";
  ctx.lineWidth = 6;
  ctx.stroke(kit.shaft);
  ctx.strokeStyle = "#ffe1a0";
  ctx.lineWidth = 2;
  ctx.stroke(kit.bevel);
  ctx.restore();
  ctx.clip(kit.fingers);
  ctx.fillStyle = texture;
  ctx.fill(path);
  ctx.restore();
}

export function playDrumShoulders(ctx: Context, kit: Kit, texture: CanvasPattern, motion: BandMotion, turn?: TorsoTurn) {
  const poses = motion.drumPose ?? preview.pose(motion.lean, 0, motion.move?.cross, motion.chest, motion.twist);
  shoulder(ctx, kit, texture, 0, poses[0], turn);
  shoulder(ctx, kit, texture, 1, poses[1], turn);
}

export function playDrums(ctx: Context, kit: Kit, texture: CanvasPattern, arms: Path2D[], motion: BandMotion) {
  const poses = motion.drumPose ?? preview.pose(motion.lean, 0, motion.move?.cross, motion.chest, motion.twist);
  arm(ctx, kit, texture, arms[0], 0, poses[0]);
  arm(ctx, kit, texture, arms[1], 1, poses[1]);
}

export function playCymbals(ctx: Context, kit: Kit, texture: CanvasPattern, motion: BandMotion, light?: PlayerLight) {
  ctx.save();
  // The felt underneath the plate stays seated on the fixed stand.
  ctx.fillStyle = "#532e0e";
  ctx.beginPath();
  ctx.arc(198, 364, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(600, 339, 21, 10);
  ctx.fillStyle = light && kit.shell ? kit.shell : texture;
  ctx.fill(light ? kit.hoop : kit.tom);
  if (light) tomRim(ctx, light);
  ctx.fillStyle = texture;
  ctx.save();
  pivot(ctx, 207, 338, -0.13 * motion.ringL);
  ctx.fill(kit.hat);
  if (light) brass(ctx, light, motion.ringL, false);
  ctx.restore();
  pivot(ctx, 611, 332, 0.19 * motion.ringR);
  ctx.fill(kit.crash);
  if (light) brass(ctx, light, motion.ringR, true);
  ctx.restore();
}
