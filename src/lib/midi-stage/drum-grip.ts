import { forearmLight } from "./performer-light";
import type { DrumPerformance } from "./drum-performance";
import type { PlayerLight } from "./performance-light";

type Context = CanvasRenderingContext2D;
type Arm = ReturnType<DrumPerformance["pose"]>[number];

// Cache the bevels and contours alongside the kit. Local +x runs along
// the arm, with mirrored wrists. Only the wood turns with the shaft.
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
  const stick = new Path2D("M2 -3.45L40 -3.35Q70 -3.35 98 -1.65C104 -5 107 -2.7 107 0C107 2.7 104 5 98 1.65Q70 3.35 40 3.35L2 3.45Z");
  const butt = new Path2D("M-30 -3.55L0 -3.45V3.45L-30 3.55C-34 3.5 -34 -3.5 -30 -3.55Z");
  const grain = new Path2D("M21 -1.3Q59 -2 96 -.8Q60 -.4 21 -1.3Z");
  const contact = ctx.createLinearGradient(6, 0, 22, 0);
  contact.addColorStop(0, "#3d1404ed");
  contact.addColorStop(.46, "#511e07a8");
  contact.addColorStop(1, "#581c0900");
  // The palm is seen from the back. From the cuff it widens toward the
  // metacarpals, then narrows where the curved index meets the thumb.
  const palm = ctx.createRadialGradient(-5, -4, 1, -2, -1, 21);
  palm.addColorStop(0, "#ffbd79");
  palm.addColorStop(.48, "#ef9d62");
  palm.addColorStop(.76, "#b35d3370");
  palm.addColorStop(1, "#84301600");
  const creaseArm = new Path2D("M-20 -9Q-16 -5 -17 -1Q-17 -7 -20 -9ZM-18 5Q-15 9 -10 10Q-16 10 -18 5Z");
  const sheen = new Path2D("M-16 -8Q-9 -9 -4 -10Q-7 -8 -16 -8ZM-9 -1Q-5 -4 1 -2Q-5 -3 -9 -1Z");
  const knuckle = new Path2D("M-11 -5Q-7 -10 -2 -12Q1 -15 6 -13L13 -8C17 -6 17 -1 16 1Q15 4 10 4Q8 4 7 1L4 -1Q-4 -3 -11 -5Z");
  const knuckleEdge = new Path2D("M-9 -8Q-7 -10 -2 -12Q1 -15 6 -13L13 -8C17 -6 17 -1 16 1Q15 4 10 4Q8 4 7 1");
  const joint = new Path2D("M-5 -5Q1 -5 7 -3Q12 -2 13 1Q9 -2 5 -2Q0 -4 -5 -5ZM9 -11Q11 -9 10 -6Q10 -8 8 -10ZM11 -9Q13 -8 12 -6Q11 -8 11 -9ZM3 -12Q2 -9 -1 -10Q2 -10 3 -12Z");
  const ridge = new Path2D("M-7 -8Q-2 -12 2 -13Q6 -13 9 -9Q5 -12 1 -10L-7 -8Z");
  const finger = ramp(-13, 6, [
    [0, "#a24d24"], [.1, "#ffc183"], [.29, "#f9ad69"], [.5, "#e08e50"],
    [.76, "#bc6432"], [1, "#6d2e13"],
  ]);
  const curl = new Path2D("M-9 -6Q-2 -6 3 -5Q11 -5 10 1Q10 4 5 5Q1 6 -2 3Q-3 0 -9 -1Z");
  const curlEdge = new Path2D("M-7 -5Q-3 -6 3 -5Q11 -5 10 1Q10 4 5 5Q1 6 -2 3");
  const folds = new Path2D("M8 -2Q10 1 9 2Q9 0 7 -1ZM3 -3Q6 -3 7 -1Q6 -2 3 -3Z");
  const curled = ramp(-5, 6, [
    [0, "#793517"], [.28, "#e59454"], [.46, "#f7ab69"],
    [.67, "#cf7840"], [1, "#783214"],
  ]);
  const pinch = new Path2D("M11 -1Q14 -1 15 -4L26 -10V10L15 4Q14 1 11 1Z");
  const web = new Path2D("M-4 2Q4 -1 10 -2Q16 -3 16 1Q15 5 9 7Q3 9 -4 2Z");
  const thumb = new Path2D("M-12 3Q-8 -1 0 -3C4 -3 9 -5 13 -4C18 -3 17 2 14 4Q10 5 6 5Q1 5 -2 7Q-8 8 -12 3Z");
  const thumbLine = new Path2D("M-10 1Q-7 -2 0 -3C4 -3 9 -5 13 -4C18 -3 17 2 14 4Q10 5 6 5Q1 5 -2 7Q-7 8 -10 6");
  const nail = new Path2D("M11 -3Q15 -3 15 0Q14 1 11 1L8 0Q9 -2 11 -3Z");
  const foldThumb = new Path2D("M1 -2Q4 -2 5 1Q3 -1 1 -2ZM4 -3Q6 -3 6 0Q5 -2 4 -3ZM-6 4Q-2 3 0 1Q-1 4 -6 4Z");
  const pad = ramp(-6, 7, [
    [0, "#b15b2b"], [.18, "#ef974f"], [.37, "#ffc27c"],
    [.56, "#f4a463"], [.8, "#d57541"], [1, "#9a4420"],
  ]);
  const heel = ctx.createRadialGradient(-12, 1, 1, -11, 1, 14);
  heel.addColorStop(0, "#f1aa69");
  heel.addColorStop(.58, "#e59152f0");
  heel.addColorStop(1, "#e5915200");
  const edge = ctx.createLinearGradient(-8, 0, 11, 0);
  edge.addColorStop(0, "#6b260900");
  edge.addColorStop(.42, "#6b2609b8");
  edge.addColorStop(1, "#52200eeb");
  return {
    tendon, fold, creaseArm, stick, butt, grain, contact, forearm, elbow, knuckle, ridge, knuckleEdge, joint,
    pinch, sheen, curl, curlEdge, folds, curled, web, thumb, thumbLine, nail, foldThumb, pad, edge, heel,
    arm: ramp(-17, 18, skin), finger, wood, palm,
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
  // Behind the heel of the hand, the butt can pass out of sight
  // altogether. Never lay a stripe of wood over the wrist.
  ctx.save();
  ctx.translate(a.dx, a.dy);
  ctx.rotate(a.angle);
  ctx.scale(a.length / 107, .81);
  ctx.strokeStyle = "#512709";
  ctx.lineWidth = 1.4;
  contour(ctx, g.butt, g.wood);
  contour(ctx, g.stick, g.wood);
  ctx.fillStyle = g.contact;
  ctx.fill(g.stick);
  ctx.fillStyle = "#fff5de";
  ctx.fill(g.grain);
  if (light) {
    ctx.globalAlpha *= light.glint * .58;
    ctx.fillStyle = hand ? light.fill : light.edge;
    ctx.fill(g.grain);
  }
  ctx.restore();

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
  ctx.bezierCurveTo(-13, -11, -10, -14, 2, -13);
  const tilt = a.outside * 2 - 1;
  const palmWidth = 11 + 7 * (1 - tilt * tilt);
  ctx.bezierCurveTo(palmWidth, -12, palmWidth, 9, 3, 13);
  ctx.bezierCurveTo(-5, 16, -11, 10, -19, 11);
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
  // Mirror in the plane of the arm. The outer reach turns the thumb
  // toward camera, but a bouncing stick alone cannot roll the palm.
  ctx.scale(1, -1);
  const roll = a.outside;
  const pitch = -side * (a.angle - a.palm);
  const turn = -.17 + .32 * roll;

  ctx.rotate(turn);
  ctx.lineWidth = 1.2;
  ctx.lineJoin = "round";
  ctx.strokeStyle = g.edge;
  // The index overlaps the middle finger as the hand turns through
  // the sightline. Foreshorten the sides into the palm during the turn.
  for (let face = -1; face <= 1; face += 2) {
    const weight = Math.min(1, .5 + face * tilt);
    if (weight <= 0) continue;
    ctx.save();
    ctx.globalAlpha *= weight * (2 - weight);
    ctx.scale(.76 + .24 * weight, face * (.72 + .28 * weight));
    for (let i = 2; i >= 0; i--) {
      const drag = i === 0 ? a.spring : i === 1 ? (a.spring + a.trail) * .5 : a.trail;
      const loose = (1 + i) * (.15 * (1 - a.pinch) + .58 * drag);
      ctx.save();
      ctx.translate(4.2 - 2.44 * i - .78 * i * i + .39 * loose, 1.25 + i * 4.6 + .28 * loose);
      ctx.scale(1.03 - .085 * i, .99 - .08 * i);
      ctx.rotate(-.02 + .11 * i + .05 * loose);
      ctx.fillStyle = g.curled;
      ctx.fill(g.curl);
      ctx.stroke(g.curlEdge);
      ctx.fillStyle = "#8a3b239a";
      ctx.fill(g.folds);
      ctx.restore();
    }
    ctx.fillStyle = g.finger;
    ctx.fill(g.knuckle);
    ctx.stroke(g.knuckleEdge);
    ctx.fillStyle = "#87361495";
    ctx.fill(g.joint);
    ctx.fillStyle = "#ffe6ad92";
    ctx.fill(g.ridge);
    if (light) {
      ctx.save();
      ctx.globalAlpha *= .5 * light.glint;
      ctx.fillStyle = hand ? light.fill : light.edge;
      ctx.fill(g.ridge);
      ctx.restore();
    }
    ctx.fillStyle = "#6a280d42";
    ctx.fill(g.web);
    ctx.restore();
  }
  ctx.save();
  ctx.clip(g.pinch);
  ctx.rotate(pitch - turn);
  ctx.scale(a.length / 107, .81);
  ctx.strokeStyle = "#4f220c";
  contour(ctx, g.stick, g.wood);
  ctx.globalAlpha *= .6;
  ctx.fillStyle = g.contact;
  ctx.fill(g.stick);
  ctx.restore();
  ctx.save();
  ctx.translate(-1.22 + .28 * a.pinch, tilt * (3.62 - .44 * a.pinch + .21 * a.spring + .5 * roll));
  ctx.rotate(.19 + .03 * roll);
  ctx.scale(.92, .72 + .2 * roll);
  ctx.fillStyle = g.pad;
  ctx.fill(g.thumb);
  ctx.lineWidth = 1.3;
  ctx.stroke(g.thumbLine);
  ctx.fillStyle = "#ffd19c";
  ctx.fill(g.nail);
  ctx.fillStyle = "#8a3b2373";
  ctx.fill(g.foldThumb);
  ctx.restore();
  ctx.rotate(-turn);
  ctx.clip();
  ctx.fillStyle = g.heel;
  ctx.fillRect(-30, -15, 32, 30);
  ctx.fillStyle = "#7437197a";
  ctx.fill(g.creaseArm);
  ctx.fillStyle = "#ffdb9d7a";
  ctx.fill(g.sheen);
  ctx.restore();
}
