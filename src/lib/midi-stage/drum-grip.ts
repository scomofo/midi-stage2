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
  // Seen from the audience, the three supporting fingers tuck behind
  // the thumb. Their overlapping edges share one tapered contour.
  const fingers = new Path2D("M-6 5 Q-9 9 -6 10.3 Q-3 11.5 -.6 10.7 Q3 11.8 5.7 9.4 Q10 9.1 10 5.5 Q10.5 2 8 1 Q5 -1 0 0 Q-5 1 -6 5Z");
  const folds = new Path2D("M-3 11Q-1 11 -.6 8Q0 10 -1 11ZM2 10Q5 9 5.4 6Q5.8 10 2 10Z");
  const under = ramp(1, 12, [[0, "#773b26"], [.45, "#b6643d"], [.73, "#d88952"], [1, "#924522"]]);
  const index = new Path2D("M-6 -6 C-6 -10 -2 -11 2 -11 Q6 -11 10 -8 L14 -5 C16 -3 15 0 13 1 Q11 1.3 7 -1 Q3 -3 -3 -3 Q-6 -3 -6 -6Z");
  const finger = ramp(-11, 0, [[0, "#b66339"], [.23, "#edab6f"], [.6, "#ec995e"], [1, "#9f4b29"]]);
  const shadow = new Path2D("M-5 -3 Q3 -5.5 8 -2.5 Q13 1.7 15 -2 Q15 3 9 .5 Q3 -3 -5 -3Z");
  const lightEdge = new Path2D("M-1 -10Q7 -11 12 -5Q8 -9 -1 -10Z");
  const gap = new Path2D("M11 -.5 Q12 -3 16 -4 L134 -8 V8 L16 4 Q12 3 11 .5Z");
  const thumb = new Path2D("M-10 4 C-5 1 -4 .8 2 .5 L10 .4 C15 .5 15 4.6 11 6.1 L6 7 Q0 7.2 -5 9Z");
  const nail = new Path2D("M8 1.3 Q12.9 .8 13 2.9 Q12 4.8 8.3 4.64 Q7 3.3 8 1.3Z");
  const pad = ramp(-1, 9, [
    [0, "#a6532c"], [.21, "#f3a669"], [.45, "#ffb97b"], [.71, "#e4965e"], [1, "#af5a34"],
  ]);
  const seam = new Path2D("M-4 8Q-.5 6 5 6.2Q13 6.8 14 2Q14 6 8 6.9Q2 6.6 -4 8Z");
  const heel = ctx.createRadialGradient(-12, 1, 1, -11, 1, 14);
  heel.addColorStop(0, "#f1aa69");
  heel.addColorStop(.58, "#e99860e0");
  heel.addColorStop(1, "#e5915200");
  return {
    jointSkin, rim, tendon, fold, stick, butt, grain, contact, forearm, elbow, index, shadow, lightEdge,
    gap, fingers, folds, under, thumb, nail, seam, pad, heel,
    arm: ramp(-17, 18, skin), finger, wood, palm,
  };
}

type Grip = ReturnType<typeof makeDrumGrip>;

function contour(ctx: Context, shape: Path2D, paint: CanvasGradient) {
  ctx.stroke(shape);
  ctx.fillStyle = paint;
  ctx.fill(shape);
}

// Turning across the kit changes the visible depth of the grip. Keep
// the fingers on the same side of the hand as the forearm passes upright.
export function gripView(a: Arm) {
  const projection = 1 - a.outside * 2;
  const edge = 1 - projection * projection;
  const thumbY = -2.6 + .84 * projection - .45 * (1 - a.pinch);
  return { projection, edge, thumbY, depth: 1 - .12 * edge };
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
  // Keep the section under the fingers continuous at oblique angles.
  contour(ctx, g.stick, g.wood);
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
  ctx.bezierCurveTo(10, -10, 11, 5, 3, 9.3);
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
  const { projection, thumbY, depth } = gripView(a);
  const angle = (a.angle - a.palm) * side;
  // Flex carries the fist toward the drum. A change to the stick
  // angle alone cannot rotate the hand or fold the index flat.
  const turn = .71 * Math.tanh(8.5 * Math.sin(bend));
  ctx.save();
  ctx.rotate(turn);
  ctx.scale(1, depth);
  const release = .48 * a.spring + .32 * a.ring + .2 * a.trail;
  ctx.translate(.25 - .3 * projection, .3 + 1.35 * release + .35 * (1 - a.pinch));
  ctx.fillStyle = g.under;
  ctx.fill(g.fingers);
  ctx.fillStyle = "#68261691";
  ctx.fill(g.folds);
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
  ctx.rotate(turn);
  ctx.scale(1, depth);
  ctx.translate(0, -.3);
  ctx.fillStyle = g.finger;
  ctx.fill(g.index);
  ctx.fillStyle = "#81462884";
  ctx.fill(g.shadow);
  ctx.fillStyle = "#ffe2ae66";
  ctx.fill(g.lightEdge);
  ctx.translate(-.7, thumbY + 3.04);
  ctx.fillStyle = g.pad;
  ctx.fill(g.thumb);
  ctx.fillStyle = "#7f391f80";
  ctx.fill(g.seam);
  ctx.fillStyle = "#ffce94a6";
  ctx.fill(g.nail);
  ctx.restore();
  ctx.clip();
  ctx.fillStyle = g.heel;
  ctx.fillRect(-30, -15, 32, 30);
  ctx.restore();
}
