import { forearmLight } from "./performer-light";
import type { DrumPerformance } from "./drum-performance";
import type { PlayerLight } from "./performance-light";

type Context = CanvasRenderingContext2D;
type Arm = ReturnType<DrumPerformance["pose"]>[number];

// Cache the bevels and contours alongside the kit. Local +x runs along
// the arm, with the thumb on +y. The shaft has its own coordinate frame.
export function makeDrumGrip(ctx: Context) {
  function ramp(from: number, to: number, stops: [number, string][]) {
    const paint = ctx.createLinearGradient(0, from, 0, to);
    for (const [t, color] of stops) paint.addColorStop(t, color);
    return paint;
  }
  const skin: [number, string][] = [
    [0, "#703114"], [.12, "#ac562b"], [.28, "#dd8d53"], [.57, "#f7b579"],
    [.75, "#e5995f"], [.92, "#b45e32"], [1, "#763718"],
  ];
  const tendon = new Path2D("M-13 3Q-6 -4 9 -1Q28 3 37 1Q20 6 5 6Q-3 6 -13 3Z");
  const fold = new Path2D("M-12 10Q-11 13 -4 13Q2 13 7 15Q-6 15 -12 10Z");
  const crease = new Path2D("M-19 -10Q-14 -7 -16 -3L-16 1Q-17 -7 -19 -10ZM-13 7Q-9 12 -6 12Q-12 13 -13 7Z");
  const forearm = ctx.createRadialGradient(10, 2, 2, 14, 1, 20);
  forearm.addColorStop(0, "#ffc48966");
  forearm.addColorStop(.68, "#dd82531c");
  forearm.addColorStop(1, "#7c361f00");
  const elbow = ctx.createLinearGradient(-16, 0, 1, 0);
  elbow.addColorStop(0, "#8d4424ba");
  elbow.addColorStop(.6, "#ad583949");
  elbow.addColorStop(1, "#bb694100");
  const wood = ramp(-3.8, 3.8, [
    [0, "#8a4e1e"], [.19, "#e8ac69"], [.38, "#ffe3ab"], [.54, "#f5c584"],
    [.82, "#b87738"], [1, "#753b18"],
  ]);
  // A turned neck and an acorn bead. The outer end of the bead, not
  // the middle of its cap, is the contact point from the stroke solver.
  const stick = new Path2D("M-29 -3.7L40 -3.6Q70 -3.6 98 -1.65C104 -5 107 -2.7 107 0C107 2.7 104 5 98 1.65Q70 3.6 40 3.6L-29 3.7Q-33 0 -29 -3.7Z");
  const grain = new Path2D("M25 -1.3Q59 -2 96 -.8Q60 -.4 25 -1.3Z");
  const palm = ctx.createRadialGradient(-7, 8, 1, 0, 0, 23);
  palm.addColorStop(0, "#ffc182");
  palm.addColorStop(.42, "#d98047");
  palm.addColorStop(.65, "#8e4424cc");
  palm.addColorStop(.81, "#68230a58");
  palm.addColorStop(1, "#893b1700");
  const knuckle = new Path2D("M-6 -2Q-4 -5 2 -4.7L6 -5Q11 -5 12 -1L11 2Q10 4 7 4.5L2 4Q-2 5 -5 3Q-8 1 -6 -2Z");
  const ridge = new Path2D("M-5 -1Q-1 -4 2 -3L1 -1Q-1 -2 -5 -1ZM4 -3Q9 -4 10 -1Q8 0 4 -1Z");
  const creaseLine = new Path2D("M5 4Q2 2 3 -1Q4 2 6 4ZM2 4L1 1L3 4Z");
  const thumb = new Path2D("M-13 10Q-12 7 -8 6L-3 3Q4 -.4 6 4Q8 8 2 10Q-1 15 -7 15Q-12 14 -13 10Z");
  const web = new Path2D("M-11 6Q-1 1 1 2L-5 7Q-12 10 -12 14Q-15 11 -11 6Z");
  const nail = new Path2D("M-.3 4Q4 1.6 5 5Q5.5 8 1 9Q-1 8 -.3 4Z");
  const finger = ramp(-5, 4.6, [[0,"#89401c"],[.17,"#d4864d"],[.39,"#ffcb88"],
    [.66,"#e59a62"],[.86,"#a3582f"],[1,"#692912"]]);

  return {
    tendon, fold, crease, stick, grain, knuckle, ridge, creaseLine, thumb, nail, web, forearm, elbow,
    arm: ramp(-17, 18, skin), finger, pad: ramp(2, 15, skin), wood, palm,
  };
}

type Grip = ReturnType<typeof makeDrumGrip>;

function contour(ctx: Context, shape: Path2D, paint: CanvasGradient) {
  ctx.stroke(shape);
  ctx.fillStyle = paint;
  ctx.fill(shape);
}

export function paintDrumGrip(ctx: Context, g: Grip, a: Arm, hand: number, light?: PlayerLight) {
  const side = hand ? -1 : 1;
  const reach = Math.hypot(a.wx, a.wy);
  const line = Math.atan2(a.wy, a.wx);
  const bend = (a.palm - line) * side;
  // One silhouette from the rounded elbow to the heel of the thumb.
  // Build the outline in two frames, joining them at the moving wrist.
  ctx.save();
  ctx.rotate(line);
  ctx.scale(1, side);
  ctx.beginPath();
  ctx.moveTo(-1, -17);
  ctx.bezierCurveTo(11, -18, reach - 12, -11, reach - 4, -11);
  ctx.save();
  ctx.translate(reach, 0);
  ctx.rotate(bend);
  ctx.translate(19, 0);
  ctx.bezierCurveTo(-13, -11, -12, -16, 1, -16);
  ctx.bezierCurveTo(16, -13, 18, 8, 4, 16);
  ctx.bezierCurveTo(-6, 21, -12, 10, -19, 11);
  ctx.restore();
  ctx.bezierCurveTo(reach - 15, 11, 17, 19, -2, 17);
  ctx.bezierCurveTo(-22, 15, -25, -15, -1, -17);
  ctx.closePath();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = "#52200eae";
  ctx.stroke();
  ctx.fillStyle = g.arm;
  ctx.fill();
  ctx.fillStyle = g.elbow;
  ctx.fill();
  ctx.save();
  ctx.scale(reach / 25, .77);
  ctx.fillStyle = g.forearm;
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#ffe1b126";
  ctx.fill(g.tendon);
  ctx.fillStyle = "#61220e57";
  ctx.fill(g.fold);
  ctx.translate(reach, 0);
  ctx.rotate(bend);
  ctx.translate(19, 0);
  ctx.fillStyle = g.palm;
  ctx.fill();
  if (light) {
    ctx.save();
    ctx.clip();
    forearmLight(ctx, light, hand, -bend, reach);
    ctx.restore();
  }
  ctx.fillStyle = "#7330146a";
  ctx.fill(g.crease);
  ctx.lineWidth = 1.45;
  // The butt sits in the web of the palm, shadowed by the folded
  // fingers. Undo the wrist turn exactly before painting the shaft.
  ctx.save();
  ctx.rotate((a.angle - a.palm) * side);
  ctx.scale(a.length / 107, side);
  ctx.strokeStyle = "#512709";
  contour(ctx, g.stick, g.wood);
  ctx.fillStyle = "#fff5de";
  ctx.fill(g.grain);
  if (light) {
    ctx.globalAlpha *= light.glint * .58;
    ctx.fillStyle = hand ? light.fill : light.edge;
    ctx.fill(g.grain);
  }
  ctx.restore();

  // The index hooks over the shaft while the other three fingers open
  // in sequence. Stagger their knuckles and shorten the little finger.
  ctx.strokeStyle = "#4b1e0fbc";
  ctx.lineWidth = 1.75;
  for (let i = 3; i >= 0; i--) {
    const drag = i === 1 ? a.spring : i === 2 ? (a.spring + a.trail) * .5 : a.trail;
    const loose = i * (.28 * (1 - a.pinch) + 1.18 * drag);
    ctx.save();
    ctx.translate(3.1 + i * (2.5 - 1.23 * i) + loose, 10.8 - i * 7.6 - loose * .48);
    ctx.rotate(.29 - .15 * i - .095 * loose);
    ctx.scale(i === 3 ? .78 : 1.03, 1.07 - .07 * i);
    contour(ctx, g.knuckle, g.finger);
    if (light) {
      const alpha = ctx.globalAlpha;
      ctx.globalAlpha *= .5 * light.glint;
      ctx.fillStyle = hand ? light.fill : light.edge;
      ctx.fill(g.ridge);
      ctx.globalAlpha = alpha;
    }
    ctx.fillStyle = "#ffe4ba55";
    ctx.fill(g.ridge);
    ctx.fillStyle = "#76230c73";
    ctx.fill(g.creaseLine);
    ctx.restore();
  }
  ctx.translate(1.7 * a.pinch - a.spring, -1.3 * a.pinch + a.spring);
  ctx.rotate(.03 + .095 * a.spring);
  ctx.fillStyle = "#5a220e6b";
  ctx.fill(g.web);
  contour(ctx, g.thumb, g.pad);
  ctx.fillStyle = "#ffce9ba8";
  ctx.fill(g.nail);
  ctx.restore();
}
