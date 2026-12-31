import { forearmLight } from "./performer-light";
import type { DrumPerformance } from "./drum-performance";
import type { PlayerLight } from "./performance-light";

type Context = CanvasRenderingContext2D;
type Arm = ReturnType<DrumPerformance["pose"]>[number];

// Cache the bevels and contours alongside the kit. Local +x runs along
// the arm, with mirrored wrists. The fingers wrap in shaft space.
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
  const palm = ctx.createRadialGradient(-7, 8, 1, 0, 0, 23);
  palm.addColorStop(0, "#ffc182");
  palm.addColorStop(.42, "#d98047");
  palm.addColorStop(.65, "#8e4424cc");
  palm.addColorStop(.81, "#68230a58");
  palm.addColorStop(1, "#893b1700");
  // A hooked index finger, with three progressively shorter curls
  // behind it. Each pad spans the shaft even at the top of the bounce.
  const knuckle = new Path2D("M-4.6 -2C-4.7 -6 -3.8 -8.6 -1 -9Q3 -10 4.3 -6L4 -2Q5.5 1 4.4 3Q4.4 7 1.7 8Q-1.2 9.8 -3 7.8Q-5.6 5 -4.6 -2Z");
  const ridge = new Path2D("M-3.6 -3Q-4 -7 0 -8Q2 -8 3 -6Q-.8 -7 -3.6 -3ZM-3 -1Q-2 1 1 1Q-1 2 -3 -1Z");
  const creaseLine = new Path2D("M-4 -2Q-3 0 .9 -.4Q-2 1 -4 -2ZM-4 1Q-3 2 -.7 2Q-3 3 -4 1Z");
  const finger = ramp(-9, 9, [[0,"#8b3e1a"],[.14,"#d88449"],[.32,"#ffc988"],
    [.51,"#e99151"],[.68,"#ffbb76"],[.88,"#b95b2d"],[1,"#793117"]]);
  const thumb = new Path2D("M-6.8 10.2Q-7 6 -3 4Q1 2 3 -1C6.3 -4.5 11 -5.8 13.1 -2C15.7 2 12.2 5.1 9 6.3C6 7.7 6 11.7 .4 12.3Q-4.6 13.4 -6.8 10.2Z");
  const nail = new Path2D("M6 -.6Q9 -3 12 -2Q15 1 11 3Q9 4 7 4Q5 2 6 -.6Z");
  const foldThumb = new Path2D("M1 1.4Q4 2 4.4 6Q3.3 3 1 1.4ZM.7 3Q3 4 3 6Z");
  const web = new Path2D("M-7 11Q-10 6 -4 3L4 -3Q10 -8 14 -2Q14 5 7 8Q-1 16 -7 11Z");
  return {
    tendon, fold, crease, stick, butt, grain, contact, knuckle, ridge, creaseLine,
    thumb, foldThumb, nail, web, forearm, elbow,
    arm: ramp(-17, 18, skin), finger, wood, palm,
    pad: ramp(-5, 14, [[0, "#b86634"], [.15, "#f3aa6a"], [.27, "#ffca90"],
      [.46, "#e99959"], [.76, "#cc763f"], [1, "#b06233ef"]]),
    thumbEdge: ramp(2, 13, [[0, "#55220de6"], [.64, "#642711da"], [1, "#6c250c29"]]),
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
  ctx.restore();

  // Anchor the index and thumb pinch to the solved fulcrum. The stick
  // shortens in projection, but the width of the hand does not.
  ctx.save();
  ctx.translate(a.dx, a.dy);
  ctx.rotate(a.angle);
  // In a matched grip each thumb sits on the inside of its own
  // handle. Reflect the curl across the shaft, independently of the
  // elbow angle. Pronating the wrist must never swap thumb and pinky.
  ctx.scale(1, side);
  const roll = side * Math.sin(a.angle - a.palm);
  const along = -Math.cos(a.angle - a.palm);
  const tuck = .5 - .5 * roll;
  const curl = .83 + .17 * roll;
  ctx.strokeStyle = "#55220de6";
  ctx.lineWidth = 1.18;
  for (let i = 3; i >= 0; i--) {
    const drag = i === 1 ? a.spring : i === 2 ? (a.spring + a.trail) * .5 : a.trail;
    const loose = i * (.24 * (1 - a.pinch) + .92 * drag);
    ctx.save();
    ctx.translate(6.8 - i * (8.55 - .34 * i), -(4.7 - .24 * i * i + loose) * curl);
    ctx.rotate((-.26 + .108 * i + .07 * loose) * curl);
    ctx.scale(1.06 - .073 * i, 1.09 + i * (.11 - .07 * i) + .08 * a.pinch - .051 * loose);
    contour(ctx, g.knuckle, g.finger);
    if (light) {
      const alpha = ctx.globalAlpha;
      ctx.globalAlpha *= .5 * light.glint;
      ctx.fillStyle = hand ? light.fill : light.edge;
      ctx.fill(g.ridge);
      ctx.globalAlpha = alpha;
    }
    ctx.fillStyle = "#ffe4ba70";
    ctx.fill(g.ridge);
    ctx.fillStyle = "#76230c9b";
    ctx.fill(g.creaseLine);
    ctx.restore();
  }
  // Roll the thenar pad around the index, keeping its nail at the
  // near edge of the wood. Never invert the thumb through zero scale.
  ctx.translate(1.2 * a.pinch + 1.6 * along + 3.2 * tuck, 3.4 - a.pinch + .65 * a.spring - .9 * tuck);
  ctx.scale(1 - .18 * tuck, 1 - .23 * tuck);
  ctx.rotate(.13 * (1 - roll) - .045 * a.pinch + .13 * a.spring);
  ctx.fillStyle = "#5219044d";
  ctx.fill(g.web);
  ctx.lineWidth = 1.15;
  ctx.strokeStyle = g.thumbEdge;
  contour(ctx, g.thumb, g.pad);
  ctx.fillStyle = "#fff0c980";
  ctx.globalAlpha *= 1 - .8 * tuck;
  ctx.fill(g.nail);
  ctx.fillStyle = "#8a3b2373";
  ctx.fill(g.foldThumb);
  ctx.restore();
}
