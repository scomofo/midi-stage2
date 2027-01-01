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
  // Fade the forearm into the lit bicep only on the side facing the
  // sleeve. The centre follows the upper-arm highlight in drum-kit.
  const jointSkin = ctx.createRadialGradient(6, -5, 0, 6, -5, 28);
  jointSkin.addColorStop(0, "#e9a76e");
  jointSkin.addColorStop(.41, "#d48c56");
  jointSkin.addColorStop(.6, "#d890585e");
  jointSkin.addColorStop(.82, "#dc935e00");
  const rim = ctx.createRadialGradient(6, -5, 0, 6, -5, 28);
  rim.addColorStop(.53, "#52200e00");
  rim.addColorStop(.84, "#52200eae");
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
  palm.addColorStop(.76, "#d6895220");
  palm.addColorStop(1, "#84301600");
  const creaseArm = new Path2D("M-22 -7Q-19 -5 -20 -2Q-20 -5 -22 -7ZM-19 5Q-17 9 -12 9Q-17 9 -19 5Z");
  const sheen = new Path2D("M-18 -5Q-10 -7 -5 -8Q-8 -6 -18 -5ZM-16 -1Q-7 -4 -2 -3Q-8 -3 -16 -1Z");
  // Hinge the index over the shaft. Its proximal joint forms the high
  // point on the back of the hand, then the fingertip turns underneath.
  const knuckle = new Path2D("M-12 -6Q-8 -10 -4 -11L3 -12Q7 -12 10 -9L14 -6Q16 -4 15 -1Q14 1 11 1L5 -2Q-4 -4 -12 -6Z");
  const knuckleEdge = new Path2D("M-11 -8Q-5 -11 3 -12Q7 -12 10 -9L14 -6Q16 -4 15 -1Q14 1 11 1");
  const joint = new Path2D("M-7 -5Q0 -6 6 -4Q10 -3 12 0Q10 -2 5 -3Q1 -5 -7 -5ZM10 -9Q11 -7 9 -6Q10 -7 10 -9ZM8 -10Q10 -9 8 -7Q9 -9 8 -10Z");
  const ridge = new Path2D("M-8 -8Q-2 -11 3 -11Q7 -11 9 -8Q6 -10 2 -9L-8 -8Z");
  const finger = ramp(-12, 2, [
    [0, "#a9572d"], [.14, "#f8b47e"], [.35, "#eaa169"], [.7, "#cc784b"], [1, "#893e23"],
  ]);
  const curl = new Path2D("M-6 -3Q-4 -5 0 -4Q4 -3 4 0Q4 3 1 4Q-4 4 -6 2Q-8 0 -6 -3Z");
  const curlEdge = new Path2D("M0 -4Q4 -3 4 0Q4 3 1 4Q-4 4 -6 2Q-8 0 -6 -3");
  const folds = new Path2D("M-2 -3Q0 -3 1 -1Q0 -2 -2 -3ZM-1 2Q1 2 2 1Q1 3 -1 2Z");
  const curled = ramp(-4, 4, [
    [0, "#773115"], [.28, "#cb7845"], [.55, "#ed9e65"], [.8, "#ca7349"], [1, "#853e25"],
  ]);
  // A shadowed section behind the fingers keeps the contact continuous
  // even when the index lifts slightly away from the thumb on a rebound.
  const socket = new Path2D("M-1 -3.45L20 -3.4V3.4L-1 3.45Z");
  const gap = new Path2D("M11 0 Q12 -1 15 -3.7 L134 -8 V8 L15 3.7 Q12 1 11 0Z");
  const thumb = new Path2D("M-10 5Q-5 -1 3 0L11 0Q15 0 15 3Q15 6 11 7L5 7Q2 7 -2 9Q-9 10 -10 5Z");
  const thumbLine = new Path2D("M-7 3Q-4 0 3 0L11 0Q15 0 15 3Q15 6 11 7L5 7Q2 7 -2 9Q-6 10 -8 8");
  const nail = new Path2D("M9 1Q14 1 14 3Q13 5 9 5Q8 3 9 1Z");
  const foldThumb = new Path2D("M3 1Q5 2 4 5Q4 2 3 1ZM5 1Q7 2 6 4Q6 2 5 1ZM-8 5Q-4 5 -2 4Q-4 6 -8 5Z");
  const pad = ramp(-1, 10, [
    [0, "#b15b2b"], [.2, "#f1a36a"], [.38, "#ffbf83"],
    [.58, "#f1a265"], [.8, "#d47c48"], [1, "#9a4420"],
  ]);
  const heel = ctx.createRadialGradient(-12, 1, 1, -11, 1, 14);
  heel.addColorStop(0, "#f1aa69");
  heel.addColorStop(.58, "#e99860e0");
  heel.addColorStop(1, "#e5915200");
  const edge = ctx.createLinearGradient(-8, 0, 11, 0);
  edge.addColorStop(0, "#6b260900");
  edge.addColorStop(.42, "#6b2609b8");
  edge.addColorStop(1, "#52200eeb");
  return {
    jointSkin, rim, tendon, fold, creaseArm, stick, butt, grain, contact, forearm, elbow, knuckle, ridge, knuckleEdge, joint,
    socket, gap, sheen, curl, curlEdge, folds, curled, thumb, thumbLine, nail, foldThumb, pad, edge, heel,
    arm: ramp(-17, 18, skin), finger, wood, palm,
  };
}

type Grip = ReturnType<typeof makeDrumGrip>;

function contour(ctx: Context, shape: Path2D, paint: CanvasGradient) {
  ctx.stroke(shape);
  ctx.fillStyle = paint;
  ctx.fill(shape);
}

// Project one set of fingers around the wood. Move the centres at
// mid-turn, keeping each pad rounded even when the thumb faces the lens.
export function gripView(a: Arm) {
  const tilt = a.outside * 2 - 1;
  const profile = Math.abs(tilt);
  const projection = -tilt * (2 - profile);
  const edge = (1 - projection * projection) ** 3;
  const thumbY = -3.18 - tilt * (3.95 + .36 * (1 - a.pinch));
  return { projection, edge, thumbY, depth: .84 + .16 * profile };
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
  ctx.fillStyle = "#7b4222";
  ctx.fill(g.socket);
  ctx.restore();

  // One silhouette from the rounded elbow to the heel of the thumb.
  // Build the outline in two frames, joining them at the moving wrist.
  ctx.save();
  ctx.rotate(line);
  ctx.scale(1, side);
  ctx.beginPath();
  ctx.moveTo(-1, -16);
  ctx.bezierCurveTo(11, -16, reach - 12, -9.6, reach - 3, -9.6);
  ctx.save();
  ctx.translate(reach, 0);
  ctx.rotate(bend);
  ctx.translate(19, 0);
  ctx.bezierCurveTo(-13, -9.6, -10, -12, 1, -11);
  ctx.bezierCurveTo(11, -10, 12, 5, 3, 10);
  ctx.bezierCurveTo(-5, 13, -11, 9.6, -19, 9.6);
  ctx.restore();
  ctx.bezierCurveTo(reach - 15, 9.6, 17, 17, -2, 16);
  ctx.bezierCurveTo(-22, 15, -25, -15, -1, -16);
  ctx.closePath();
  // Paint over the shared elbow in shoulder space, leaving the outside
  // contour and wrist aligned to the forearm as it folds.
  ctx.save();
  ctx.rotate((a.roll - line) * side);
  ctx.scale(side, side);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = g.rim;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = g.arm;
  ctx.fill();
  ctx.fillStyle = g.elbow;
  ctx.fill();
  ctx.save();
  ctx.scale(Math.min(1.3, reach / 25), .77);
  ctx.fillStyle = g.forearm;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.rotate((a.roll - line) * side);
  ctx.scale(side, side);
  ctx.fillStyle = g.jointSkin;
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
  // Turn one set of fingers through the sightline. Each finger recedes
  // toward the butt. The three distinct release curves are in playing time.
  const { projection, edge, thumbY, depth } = gripView(a);
  const angle = (a.angle - a.palm) * side;
  ctx.save();
  // Follow the bend from forearm to palm. A rebound can pivot the
  // wood in the grip without dragging the knuckles through the same arc.
  const turn = .52 * Math.tanh(8 * Math.sin(bend));
  ctx.rotate(turn);
  ctx.lineWidth = 1.04;
  ctx.lineJoin = "round";
  ctx.strokeStyle = g.edge;
  for (let i = 2; i >= 0; i--) {
    const drag = i === 0 ? a.spring : i === 1 ? a.ring : a.trail;
    const loose = (.56 + .5 * i) * (.26 * (1 - a.pinch) + 1.1 * drag);
    ctx.save();
    const x = 7.2 - i * 5.28 - .32 * loose;
    const y = 6.25 + 2.78 * i + loose;
    ctx.translate(x + 1.6 * edge, y * projection - (4.5 + 2.7 * i) * edge);
    ctx.scale(1 - .08 * i, (1 - .09 * i) * depth);
    ctx.rotate((-.12 + .1 * i + .085 * loose) * projection);
    ctx.fillStyle = g.curled;
    ctx.fill(g.curl);
    ctx.stroke(g.curlEdge);
    ctx.fillStyle = "#8a3b239a";
    ctx.fill(g.folds);
    ctx.restore();
  }
  ctx.scale(1, projection);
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
  ctx.restore();
  // The exposed shaft starts between the index and thumb,
  // preserving the solver’s exact angle, contact point and bead length.
  ctx.save();
  ctx.rotate(angle);
  ctx.clip(g.gap);
  ctx.scale(a.length / 107, .81);
  ctx.strokeStyle = "#512709";
  ctx.lineWidth = 1.4;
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
  ctx.save();
  ctx.rotate(1.42 * turn);
  // As the forearm turns edge-on, slide the pad over the fulcrum.
  // Keep its thickness constant so it never vanishes into the wood.
  ctx.translate(-1.1, thumbY);
  ctx.scale(.91, .94);
  ctx.fillStyle = g.pad;
  ctx.fill(g.thumb);
  ctx.lineWidth = 1.04;
  ctx.strokeStyle = g.edge;
  ctx.stroke(g.thumbLine);
  ctx.fillStyle = "#ffd19c";
  ctx.fill(g.nail);
  ctx.fillStyle = "#8a3b2373";
  ctx.fill(g.foldThumb);
  ctx.restore();
  ctx.clip();
  ctx.fillStyle = g.heel;
  ctx.fillRect(-30, -15, 32, 30);
  ctx.fillStyle = "#7437197a";
  ctx.fill(g.creaseArm);
  ctx.fillStyle = "#ffdb9d42";
  ctx.fill(g.sheen);
  ctx.restore();
}
