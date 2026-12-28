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
  const fingers = stencil(bass
    ? `M-5 14 L-5 4 L-8 -2 Q-7 -8 -3 -5
       L1 0 L0 -10 Q3 -14 8 -7 L12 1 L10 15 Q7 23 -5 19Z`
    : `M1 15 Q3 11 4 1 L4 -4 Q7 -8 11 -2
       L10 -8 Q14 -12 20 -4 L21 4 L17 17 Q9 21 1 15Z`);
  const grip = stencil(bass
    ? `M-21 32 Q-20 21 -10 16 L-4 13 Q3 20 10 14 L12 2 L8 -7
       L9 -14 Q13 -17 17 -8 Q18 -13 23 -9
       Q34 0 30 8 L26 19 L20 24 L5 37 Q-7 46 -21 34Z`
    : `M-20 31 Q-20 20 -11 16 L2 14 Q9 20 17 14 L21 3 L20 -4 L19 -9 Q21 -12 27 -8 L24 -13
       Q26 -17 34 -11 Q43 -1 39 7 L31 22 Q17 32 5 36 Q-8 46 -20 31Z`);
  const thumb = stencil(bass ? "M0 -14 Q2 -21 10 -19 Q16 -25 21 -16Z" : "M18 -10 Q21 -23 32 -12Z");
  const board = stencil(bass ? "M-10 -17 L40 -18 V4.5 L-10 5Z" : "M-3 -13 L42 -14 V8.5 L-3 9Z");
  return { bass, cut, grip, fingers, thumb, board };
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

export function playFretHand(ctx: Context, hand: FretHand, texture: CanvasPattern, amount: number, pressure: number) {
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
  ctx.translate(Math.cos(tilt) * sample, Math.sin(tilt) * sample - 1.45);
  ctx.fillStyle = texture;
  ctx.fillRect(335, 270, 125, 95);
  ctx.restore();

  // Roll the knuckles into the strings on attack, around the bracelet.
  ctx.save();
  ctx.translate(dx + 439, dy + 338);
  ctx.rotate((1 - pressure) * -0.075);
  ctx.translate(-439, -338);
  ctx.fillStyle = texture;
  ctx.fill(grip);
  // The two outer fingers can release while the index still anchors the grip.
  const knuckle = bass ? 452 : 460;
  ctx.translate(knuckle, 320);
  ctx.rotate((1 - pressure) * -0.19);
  ctx.translate(-knuckle, -320);
  ctx.fill(hand.fingers);
  ctx.restore();
}
