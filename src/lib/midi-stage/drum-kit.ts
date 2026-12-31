import { makePedals, lowerHat } from "./drum-pedals";
import { makeDrumGrip, paintDrumGrip } from "./drum-grip";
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
      sleeve: new Path2D("M264 313L280 291L304 265Q315 266 316 300Q319 317 314 334L289 353L283 347Q276 330 264 326Z"),
      upper: new Path2D("M241 324Q250 308 271 317Q287 325 286 343Q281 357 255 351Q237 345 241 324Z"),
      shadow: skin(262, 326, 27),
    },
    {
      seam: 429,
      armpit: 448,
      yoke: new Path2D("M429 269L439 259L454 265Q466 294 444 338L435 311Z"),
      sleeve: new Path2D("M443 261Q461 264 478 298L494 320Q483 324 471 338Q462 354 451 344Q442 333 443 317Z"),
      upper: new Path2D("M455 336L477 317Q496 315 504 332Q512 351 496 362Q484 367 459 344Z"),
      shadow: skin(484, 341, 28),
    },
  ];
  // Use the same cut on the static base and the moving torso. This also
  // removes the original bicep between the left cuff and the cymbal.
  const noSleeves = new Path2D("M224 242H319L306 282L305 340L292 362H224Z M441 242H515V367L447 357L448 285Z");
  noSleeves.rect(0, 0, 768, 768);
  return { hat, crash, tom, hoop, shell, baseCut, noSleeves, joints, grip: makeDrumGrip(ctx), pedals: makePedals(ctx) };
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
  ctx.fillStyle = texture;
  ctx.fill(joint.sleeve);
  ctx.restore();
}

export function playDrumShoulders(ctx: Context, kit: Kit, texture: CanvasPattern, motion: BandMotion, turn?: TorsoTurn) {
  const poses = motion.drumPose ?? preview.pose(motion.lean, 0, motion.move?.cross, motion.chest, motion.twist);
  shoulder(ctx, kit, texture, 0, poses[0], turn);
  shoulder(ctx, kit, texture, 1, poses[1], turn);
}

export function playDrums(ctx: Context, kit: Kit, motion: BandMotion, light?: PlayerLight) {
  const poses = motion.drumPose ?? preview.pose(motion.lean, 0, motion.move?.cross, motion.chest, motion.twist);
  for (let hand = 0; hand < 2; hand++) {
    const pose = poses[hand];
    const { ex, ey } = drumPivots[hand];
    ctx.save();
    ctx.translate(ex + pose.x, ey + pose.y);
    paintDrumGrip(ctx, kit.grip, pose, hand, light);
    ctx.restore();
  }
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
  const opening = motion.footwork?.hat ?? 0;
  const recoil = -.11 * motion.ringL;
  // The two plates rock together when clamped. Opening the hat frees
  // the struck plate to move independently of the lower one.
  pivot(ctx, 207, 338, recoil * (1 - opening));
  lowerHat(ctx, kit.pedals, opening);
  pivot(ctx, 207, 338, recoil * opening);
  ctx.fill(kit.hat);
  if (light) brass(ctx, light, motion.ringL, false);
  ctx.restore();
  pivot(ctx, 611, 332, .07 * motion.ringR);
  ctx.fill(kit.crash);
  if (light) brass(ctx, light, Math.tanh(motion.ringR), true);
  ctx.restore();
}
