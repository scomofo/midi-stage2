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
  const stick = new Path2D("M2 -3.45L40 -3.35Q70 -3.35 98 -1.65C104 -5 107 -2.7 107 0C107 2.7 104 5 98 1.65Q70 3.35 40 3.35L2 3.45Z");
  const butt = new Path2D("M-30 -3.55L0 -3.45V3.45L-30 3.55C-34 3.5 -34 -3.5 -30 -3.55Z");
  const grain = new Path2D("M21 -1.3Q59 -2 96 -.8Q60 -.4 21 -1.3Z");
  const contact = ctx.createLinearGradient(6, 0, 22, 0);
  contact.addColorStop(0, "#3d1404ed");
  contact.addColorStop(.46, "#511e07a8");
  contact.addColorStop(1, "#581c0900");
  // A foreshortened overhand grip. The knuckles blend into the back
  // of the hand. Only the folded ends of the fingers have a hard edge.
  const palm = ctx.createRadialGradient(-4, -2, 1, 0, 0, 21);
  palm.addColorStop(0, "#f6b579");
  palm.addColorStop(.5, "#df9053");
  palm.addColorStop(.73, "#ad5e3380");
  palm.addColorStop(1, "#893b1700");
  const knuckle = new Path2D("M-8 -3Q-3 -3 1 -4C5 -5 8 -4 9 -2L9 1C9 4 6 5 2 4L-6 3Z");
  const creaseLine = new Path2D("M1 -4C5 -5 8 -4 9 -2Q11 4 6 4Q2 5 -2 3");
  const ridge = new Path2D("M-5 -2Q1 -4 4 -3Q6 -3 6 -1Q1 -2 -5 -2Z");
  const joint = new Path2D("M5 -.5Q4 1 5 3Q3 1 5 -.5ZM6 1L6 3Q5 2 6 1Z");
  const finger = ctx.createLinearGradient(-7, 0, 10, 0);
  for (const [t, color] of [
    [0, "#dc8f5100"], [.32, "#e6975ca9"], [.57, "#ffc389"],
    [.74, "#e99454"], [.89, "#bc622f"], [1, "#75331a"],
  ] as const) finger.addColorStop(t, color);
  const thumb = new Path2D("M-13 6Q-7 8 -3 7L7 5C15 3 16 10 11 12L4 15Q-8 19 -13 6Z");
  const web = new Path2D("M-10 7Q-5 7 6 4Q13 2 14 8Q15 12 4 15Q-7 17 -10 7Z");
  const nail = new Path2D("M7 6Q12 4 12 8Q12 10 8 10Q6 9 7 6Z");
  const foldThumb = new Path2D("M1 6Q4 7 3 11Q3 8 1 6ZM.7 8Q2 8 2 11Z");
  const extensor = new Path2D("M-17 -3Q-7 -3 3 -1L6 0Q-4 -2 -17 -3ZM-18 2Q-4 2 5 5Q-6 3 -18 2Z");
  const thumbEdge = ctx.createLinearGradient(-12, 0, 10, 0);
  thumbEdge.addColorStop(0, "#64271100");
  thumbEdge.addColorStop(.57, "#64271187");
  thumbEdge.addColorStop(1, "#652408db");
  const pad = ramp(5, 15, [[0, "#b86634"], [.14, "#f3aa6a"], [.3, "#ffca90"],
    [.54, "#e99959"], [.86, "#cc763f"], [1, "#9e4c25"]]);
  return {
    tendon, fold, crease, stick, butt, grain, contact, knuckle, ridge, creaseLine,
    thumb, foldThumb, nail, web, forearm, elbow, joint, pad, extensor, thumbEdge,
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
  ctx.bezierCurveTo(-13, -11, -10, -15, 2, -14);
  ctx.bezierCurveTo(13, -12, 15, 9, 6, 13);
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
  ctx.fillStyle = "#7330146a";
  ctx.fill(g.crease);

  // Stay in the wrist frame through the entire stroke. The shaft
  // rocks between the thumb and index while the last fingers uncurl.
  ctx.scale(1, -1);
  const tuck = a.outside;
  ctx.fillStyle = "#ffe6b72f";
  ctx.fill(g.extensor);
  ctx.lineWidth = .88;
  ctx.strokeStyle = "#60230eba";
  const arch = 4 * tuck * (1 - tuck);
  // Sweep a single arc of knuckles from the thumb side to the little
  // finger side. Keeping their spacing prevents them crossing on a fill.
  const turn = .07 + 1.23 * tuck;
  const rowX = -6.48 * Math.sin(turn);
  const rowY = 6.48 * Math.cos(turn);
  for (let i = 3; i >= 0; i--) {
    const drag = i === 1 ? a.spring : i === 2 ? (a.spring + a.trail) * .5 : a.trail;
    const loose = i * (.22 * (1 - a.pinch) + .85 * drag);
    ctx.save();
    const curve = (1.85 - .68 * i) * i * (1 - tuck);
    ctx.translate(
      5 + 3.2 * tuck + 2.6 * arch + rowX * i + curve + .47 * loose,
      -9.85 + 11.85 * tuck - 1.65 * arch + rowY * i + .26 * loose + tuck * i * (.91 - .33 * i),
    );
    ctx.rotate(turn - .24 * (1 - tuck) + .065 * i + .065 * loose);
    ctx.scale(.96 - .05 * i + .24 * tuck, .99 - .038 * i);
    ctx.fillStyle = g.finger;
    ctx.fill(g.knuckle);
    ctx.stroke(g.creaseLine);
    if (light) {
      const alpha = ctx.globalAlpha;
      ctx.globalAlpha *= .5 * light.glint;
      ctx.fillStyle = hand ? light.fill : light.edge;
      ctx.fill(g.ridge);
      ctx.globalAlpha = alpha;
    }
    ctx.fillStyle = "#ffe4ba78";
    ctx.fill(g.ridge);
    ctx.fillStyle = "#76230c91";
    ctx.fill(g.joint);
    ctx.restore();
  }
  // On the outside of the kit the thumb rolls behind the index.
  const rock = side * Math.sin(a.angle - a.palm);
  ctx.translate(-.35 + .65 * a.pinch - 4 * tuck, -.95 - a.pinch + .4 * a.spring + 10 * tuck);
  ctx.scale(1 - .26 * tuck, 1 - .77 * tuck);
  ctx.rotate(-.14 + .19 * tuck + .035 * a.pinch - .27 * rock);
  ctx.globalAlpha *= 1 - tuck * tuck;
  ctx.fillStyle = "#52190464";
  ctx.fill(g.web);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = g.thumbEdge;
  contour(ctx, g.thumb, g.pad);
  ctx.fillStyle = "#fff0c980";
  ctx.globalAlpha *= 1 - .8 * tuck;
  ctx.fill(g.nail);
  ctx.fillStyle = "#8a3b2373";
  ctx.fill(g.foldThumb);
  ctx.restore();
}
