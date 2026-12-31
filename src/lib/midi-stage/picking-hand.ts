import type { BandMotion } from "./band-motion";

type Context = CanvasRenderingContext2D;

// Landmarks in the same horizontal frame as the pickups in tour-band.
const angle = -.38;
export function makePickingHand(bass: boolean) {
  const x = bass ? 230 : 278, y = bass ? 370 : 368;
  const frame = new DOMMatrix().translate(x, y).rotate(angle * 180 / Math.PI);
  function stencil(d: string) {
    const path = new Path2D();
    path.addPath(new Path2D(d), frame);
    return path;
  }
  const forearm = stencil(bass
    ? "M-90 -130H80V-45L4 -42Q4 -29 -10 -30Q-18 -31 -20 -37H-90Z"
    : "M-90 -130H80V-34L-6 -34Q-1 -28 -12 -21Q-20 -15 -25 -18H-90Z");
  const palm = stencil(bass
    ? "M-19 -38Q-8 -49 4 -41Q9 -26 14 -18Q16 -7 13 -2Q5 -4 3 -1L-5 -1L-7 14Q-8 23 -15 16Q-25 13 -22 -12Z"
    : "M-25 -22Q-20 -36 -8 -31Q-1 -24 13 -15Q20 -7 22 3Q29 11 18 19Q0 32 -14 18Q-21 6 -20 -11Z");
  const fingers = bass ? [
    stencil("M3 -10Q8 -15 13 -9L13 10Q13 18 6 18Q2 17 3 10Z"),
    stencil("M-6 -10Q-2 -14 3 -10L3 13Q3 23 -3 20Q-8 18 -6 9Z"),
  ] : [
    stencil("M7 -12Q12 -18 17 -11L26 2Q28 11 21 9Q15 7 10 -3Z"),
  ];
  return { x, y, bass, forearm, palm, fingers };
}

type PickingHand = ReturnType<typeof makePickingHand>;

function paint(ctx: Context, shape: Path2D, hand: PickingHand) {
  ctx.save();
  ctx.rotate(-angle);
  ctx.translate(-hand.x, -hand.y);
  ctx.fill(shape);
  ctx.restore();
}

// Intersect a fingertip’s extension with the moving string line in the
// hand frame. The bridge has a one-unit drop over 110 units of width.
// Counter-rotate the contact line around the elbow and then the bracelet.
const bassElbowX = -38 * Math.cos(angle) - 44 * Math.sin(angle);
const bassElbowY = 38 * Math.sin(angle) - 44 * Math.cos(angle);
const bassSlope = Math.atan(1 / 110);
export function bassReach(x: number, course: number, rotation: number, wrist: number) {
  const a = rotation + bassSlope;
  const height = (11 + course * 24 - (38 + bassElbowX) / 110 - bassElbowY) * Math.cos(bassSlope);
  const pivot = (-8 - bassElbowX) * Math.sin(a) + (-36 - bassElbowY) * Math.cos(a);
  return (height - pivot - (x + 8) * Math.sin(a + wrist)) / Math.cos(a + wrist) - 36;
}

function pluck(ctx: Context, hand: PickingHand, motion: BandMotion, rotation: number, wrist: number) {
  const fingers = motion.strings;
  for (let i = 0; i < 2; i++) {
    const x = i ? -2 : 8;
    const rest = i ? 20 : 18;
    const contact = fingers?.pluck[i] ?? 0;
    const pull = fingers?.curl[i] ?? 0;
    // Extend from the knuckle. The working finger rolls into the palm
    // after plucking, while the other stays free for the next attack.
    const target = bassReach(x, 0, rotation, wrist);
    const span = 24 * Math.cos(bassSlope) / Math.cos(rotation + wrist + bassSlope);
    const length = rest + 8 + (target - rest) * contact + span * (fingers?.reach[i] ?? 0) - 11 * pull;
    ctx.save();
    ctx.translate(x, -8);
    ctx.rotate((i ? .084 : -.08) * (1 - contact) + pull * .11);
    ctx.scale(1, length / (rest + 8));
    ctx.translate(-x, 8);
    paint(ctx, hand.fingers[i], hand);
    ctx.restore();
  }
}

function pick(ctx: Context, hand: PickingHand, swing: number) {
  ctx.save();
  ctx.translate(20, 5);
  ctx.rotate(-.18 * swing);
  ctx.fillStyle = "#52dfcb";
  ctx.strokeStyle = "#1c2826";
  ctx.lineWidth = .95;
  ctx.beginPath();
  ctx.moveTo(-1, 3);
  ctx.quadraticCurveTo(1, -7, 8, -3);
  ctx.quadraticCurveTo(13, 1, 12, 7);
  ctx.quadraticCurveTo(5, 8, -1, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#d0fff3";
  ctx.beginPath();
  ctx.ellipse(8, .6, .8, 2.1, -.7, 0, 2 * Math.PI);
  ctx.fill();
  ctx.restore();
  paint(ctx, hand.fingers[0], hand);
}

// Solve in the bridge frame for the tip at (32, 12), rotated around
// the bracelet at (-13, -26), then the elbow at atlas (218, 314).
// The strings fall one unit over the 108-unit span of the pickup.
const elbowX = -60 * Math.cos(angle) - 54 * Math.sin(angle);
const elbowY = 60 * Math.sin(angle) - 54 * Math.cos(angle);
const slope = Math.atan(1 / 108);
export function guitarReach(offset: number) {
  const wrist = .14 * offset;
  const x = -13 + 45 * Math.cos(wrist) - 38 * Math.sin(wrist) - elbowX;
  const y = -26 + 45 * Math.sin(wrist) + 38 * Math.cos(wrist) - elbowY;
  const height = 12 + 24 * offset - .375 - (53 + elbowX) / 108 - elbowY;
  const arm = Math.asin(height * Math.cos(slope) / Math.hypot(x, y)) - Math.atan2(y, x) - slope;
  return { arm, wrist };
}

export function playPickingHand(ctx: Context, hand: PickingHand, texture: CanvasPattern, arm: Path2D,
  motion: BandMotion, windmill = 0) {
  const { bass, x, y } = hand;
  const swing = motion.strings?.sweep ?? motion.swing;
  const reach = bass ? undefined : guitarReach(motion.strings?.pickOffset ?? 0);
  const travel = motion.strings?.arm ?? motion.swing;
  const wrist = reach ? .19 * swing + reach.wrist : -.17 * swing;
  const rotation = windmill + (reach ? (.255 + motion.feature * .072) * travel + reach.arm : .092 * travel);
  const ex = bass ? 192 : 218, ey = bass ? 326 : 314;
  ctx.save();
  ctx.translate(ex, ey);
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, 2 * Math.PI);
  ctx.fillStyle = "#281d17";
  ctx.fill();
  ctx.rotate(rotation);
  ctx.translate(-ex, -ey);
  ctx.fillStyle = texture;
  ctx.save();
  ctx.clip(hand.forearm);
  ctx.fill(arm);
  ctx.restore();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const wx = bass ? -8 : -13, wy = bass ? -36 : -26;
  ctx.translate(wx, wy);
  ctx.rotate(wrist);
  ctx.translate(-wx, -wy);
  ctx.save();
  ctx.fillStyle = "#240f262e";
  ctx.translate(-1, 2);
  paint(ctx, hand.palm, hand);
  ctx.restore();
  paint(ctx, hand.palm, hand);
  if (bass) pluck(ctx, hand, motion, rotation, wrist);
  else pick(ctx, hand, swing);
  ctx.restore();
}
