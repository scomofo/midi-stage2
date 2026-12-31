import type { StringPerformance } from "./string-performance";

type Context = CanvasRenderingContext2D;

// Local x runs from bridge to nut. The path stencils are measured on the
// existing two 768-unit atlas cells with their fretboards horizontal.
const tilt = -0.4;
export function makeFretHand(id: "guitar" | "bass") {
  const bass = id === "bass";
  const frame = new DOMMatrix().translate(440, 310).rotate(tilt * 180 / Math.PI);
  function stencil(d: string) {
    const path = new Path2D();
    path.addPath(new Path2D(d), frame);
    return path;
  }

  const cut = stencil(bass
    ? "M-38 6 L-8 5 V-24 H39 V45 H-30 Q-28 34 -31 30 H-38Z"
    : "M-40 10 L-2 9 V-24 H41 V45 H-25 V33 L-40 28Z");
  // The atlas includes the bend of each finger. Split at the knuckles,
  // retaining a small overlap with the back of the hand under each joint.
  function finger(x: number, y: number, tip: number, d: string) {
    return { x, y, tip, ink: stencil(d) };
  }
  const fingers = bass ? [
    finger(-1, 19, -3, "M-5 18L-5 5Q-10 -5 -5 -5Q0 -6 2 7L3 18Q0 24 -5 18Z"),
    finger(7, 19, -9, "M2 18L4 6Q-3 -12 2 -12Q7 -14 12 3L11 18Q7 24 2 18Z"),
    finger(16, 19, -12, "M11 18L13 4Q7 -10 10 -14Q16 -16 21 2L20 19Q17 24 11 18Z"),
    finger(22, 19, -8, "M18 20L22 4Q14 -10 18 -10Q23 -13 30 3Q31 7 25 19Q21 24 18 20Z"),
  ] : [
    finger(7, 18, -3, "M2 16Q5 11 3 0Q3 -7 8 -4Q12 -1 11 7L10 19Q4 23 2 16Z"),
    finger(14, 19, -7, "M10 17L12 5Q7 -9 12 -9Q18 -10 20 4L18 19Q15 24 10 17Z"),
    finger(22, 19, -7, "M17 18L21 5Q16 -9 21 -9Q26 -9 30 3L26 19Q22 24 17 18Z"),
    finger(29, 18, -11, "M24 18L30 4Q24 -7 24 -12Q28 -17 34 -10Q42 1 38 9L31 21Q25 24 24 18Z"),
  ];
  const grip = stencil(bass
    ? "M-21 32Q-20 21 -10 16L-4 13Q10 18 24 15Q26 20 19 25L5 37Q-7 46 -21 34Z"
    : "M-20 31Q-20 20 -11 16L2 14Q9 17 30 14Q34 19 27 23Q17 32 5 36Q-8 46 -20 31Z");
  const thumb = stencil(bass ? "M0 -14 Q2 -21 10 -19 Q16 -25 21 -16Z" : "M18 -10 Q21 -23 32 -12Z");
  const board = stencil(bass ? "M-10 -17 L40 -18 V4.5 L-10 5Z" : "M-3 -13 L42 -14 V8.5 L-3 9Z");
  const wire = new Path2D();
  for (let row = 0; row < (bass ? 4 : 6); row++) {
    const u = row / (bass ? 3 : 5);
    wire.moveTo(bass ? -140 : -107, (bass ? -13 : -7) + 19 * u);
    wire.lineTo(bass ? 104 : 75, (bass ? -15 : -12) + 17 * u);
  }
  return { bass, cut, grip, fingers, thumb, board, wire };
}

type FretHand = ReturnType<typeof makeFretHand>;

let skinTone: CanvasGradient | undefined, cuffShade: CanvasGradient | undefined;

function armGradient(ctx: Context) {
  const skin = ctx.createLinearGradient(0, -12, 0, 12);
  skin.addColorStop(0, "#e7945a");
  skin.addColorStop(0.31, "#ffcb92");
  skin.addColorStop(0.8, "#c86c36");
  skin.addColorStop(1, "#8a3d1a");
  return skin;
}

export function playFretHand(ctx: Context, hand: FretHand, texture: CanvasPattern, amount: number, strings?: StringPerformance) {
  const { bass, grip, thumb } = hand;
  // The nut gives the wrist more clearance than the cuff at high notes.
  const travel = amount * (3.5 * amount - 25.5);
  const dx = Math.cos(tilt) * travel, dy = Math.sin(tilt) * travel;
  ctx.save();
  ctx.translate(dx, dy);
  ctx.fillStyle = texture;
  ctx.fill(thumb);
  ctx.restore();

  // Project the forearm between the fixed sleeve and sliding wrist. The
  // elbow stays inside the cuff even when the arm points toward the viewer.
  ctx.save();
  ctx.translate(440, 310);
  ctx.rotate(tilt);
  const x = bass ? -36 : -45, y = bass ? 19 : 17;
  const wrist = travel - 11;
  const reach = Math.hypot(wrist - x, 25 - y);
  ctx.beginPath();
  ctx.rect(-70, bass ? 6 : 10, 120, 45);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(25 - y, wrist - x));
  skinTone ??= armGradient(ctx);
  ctx.fillStyle = skinTone;
  ctx.strokeStyle = "#4e2414";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.quadraticCurveTo(reach * 0.48, -13.5, reach + 2, -8);
  ctx.lineTo(reach + 2, 8);
  ctx.quadraticCurveTo(reach * 0.6, 10.5, 0, 12);
  ctx.arc(0, 0, 12, Math.PI / 2, Math.PI * 1.5);
  ctx.fill();
  ctx.stroke();
  if (!cuffShade) {
    cuffShade = ctx.createLinearGradient(-12, 0, 14, 0);
    cuffShade.addColorStop(0, "#461909c0");
    cuffShade.addColorStop(1, "#65301700");
  }
  ctx.fillStyle = cuffShade;
  ctx.fill();
  ctx.restore();

  // Continue the inlaid frets and strings from the exposed span nearer
  // the body. Their position stays fixed as the hand slides away.
  ctx.save();
  ctx.clip(hand.board);
  const sample = bass ? 48 : 47;
  ctx.translate(Math.cos(tilt) * sample, Math.sin(tilt) * sample - .6);
  ctx.fillStyle = texture;
  ctx.fillRect(335, 270, 125, 95);
  ctx.restore();

  // The palm rolls around the bracelet. Compensate at each knuckle so
  // the pad stays on the chosen string, even as the other fingers lift.
  ctx.save();
  ctx.translate(440 + dx, 310 + dy);
  ctx.rotate(tilt);
  ctx.save();
  ctx.translate(-travel, 0);
  ctx.strokeStyle = "#ffefd249";
  ctx.lineWidth = bass ? .86 : .53;
  ctx.stroke(hand.wire);
  ctx.restore();
  const roll = strings ? .08 - .12 * Math.max(...strings.pressure)
    + .195 * Math.max(...strings.depth) - .11 * strings.roll : .08;
  ctx.translate(-11, 25);
  ctx.rotate(roll);
  ctx.translate(11, -25);
  ctx.fillStyle = texture;
  ctx.save();
  ctx.rotate(-tilt);
  ctx.translate(-440, -310);
  ctx.fill(grip);
  ctx.restore();
  const c = Math.cos(roll), s = Math.sin(roll);
  for (let i = 0; i < 4; i++) {
    const { x, y, tip, ink } = hand.fingers[i];
    const press = strings?.pressure[i] ?? 0;
    const depth = strings?.depth[i] ?? 0;
    const knuckleY = 25 + s * (x + 11) + c * (y - 25);
    const spread = (i - 1.5) * (1 - press) * 1.3;
    // As a finger curls toward the viewer, the projected length shortens.
    const length = (y - tip - 4) * (1 - press) + (knuckleY + (bass ? 14 : 10)) * press - 17 * depth;
    const projected = Math.max(.4, Math.min(1.36, (length + spread * s) / ((y - tip) * c)));
    ctx.save();
    ctx.translate(x, y);
    ctx.transform(1, 0, spread / (tip - y), projected, 0, 0);
    ctx.translate(-x, -y);
    ctx.rotate(-tilt);
    ctx.translate(-440, -310);
    ctx.fill(ink);
    ctx.restore();
  }
  ctx.restore();
}
