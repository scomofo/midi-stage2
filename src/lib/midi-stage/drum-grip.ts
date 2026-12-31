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

  // The knuckle catches the light and the fingertip hooks back under the shaft.
  const knuckle = new Path2D("M-9 -3C-4 -4 0 -6 6 -5Q10 -5 11 -1L11 2C10 7 6 9 1 10Q-3 10 -3 6L-2 4Q-11 2 -9 -3Z");
  const outline = new Path2D("M-9 -3C-4 -4 0 -6 6 -5Q10 -5 11 -1L11 2C10 7 6 9 1 10Q-3 10 -3 6L-2 4");
  const joint = new Path2D("M5 2Q9 0 11 1Q8 1 5 3ZM7 3L11 2L7 3.6ZM1 4Q5 5 7 4Q4 6 1 4Z");
  const ridge = new Path2D("M-5 -2Q1 -5 6 -4Q9 -4 9 -1Q6 -3 -5 -2Z");
  const finger = ramp(-5, 10, [
    [0, "#be602f"], [.13, "#ffba7c"], [.28, "#ef9c59"], [.44, "#d57d41"],
    [.53, "#ffba7a"], [.72, "#d57742"], [1, "#76331c"],
  ]);
  const palmLines = new Path2D("M-15 -6Q-9 -8 -3 -8L0 -7Q-7 -8 -15 -6ZM-18 5Q-11 4 -7 1Q-11 5 -18 5Z");
  const pinch = new Path2D("M11.5 -4L22 -7V4L12.5 2Q10 0 11.5 -4Z");
  const shadow = new Path2D("M-12 -5C-2 -17 11 -11 12 2C11 9 -5 14 -12 7Z");
  const thumb = new Path2D("M-14 -5Q-8 -14 0 -11L8 -8Q13 -8 14 -4C15 0 11 3 7 2L-1 0Q-6 4 -10 3Q-15 2 -14 -5Z");
  const thumbLine = new Path2D("M-13 -10Q-7 -14 0 -11L8 -8Q13 -8 14 -4C15 0 11 3 7 2L-1 0Q-7 5 -13 3");
  const nail = new Path2D("M7 -6Q12 -6 12 -2Q12 0 8 0L6 -1Q5 -3 7 -6Z");
  const foldThumb = new Path2D("M3 -8Q0 -6 0 -4Q-1 -7 3 -8ZM3 -6Q2 -4 2 -3Q.5 -5 3 -6ZM-3 -1Q-7 4 -11 3Q-7 3 -3 -1Z");
  const pad = ramp(-12, 4, [
    [0, "#b65a26"], [.18, "#ef974f"], [.45, "#ffc27c"],
    [.65, "#f4a463"], [.8, "#d57541"], [1, "#9a4420"],
  ]);
  const heel = ctx.createRadialGradient(-15, 0, 0, -15, 0, 13);
  heel.addColorStop(0, "#e59152");
  heel.addColorStop(.42, "#e59152bb");
  heel.addColorStop(1, "#e5915200");
  const edge = ctx.createLinearGradient(-13, 0, 12, 0);
  edge.addColorStop(0, "#6b260900");
  edge.addColorStop(.6, "#6b2609bd");
  edge.addColorStop(1, "#52200ee8");
  return {
    tendon, fold, crease, stick, butt, grain, contact, forearm, elbow, knuckle, ridge, outline, joint,
    palmLines, shadow, thumb, thumbLine, nail, foldThumb, pad, edge, heel, pinch,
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

  // Index to pinky follows a receding arc. Draw the smaller fingers
  // first so their curled tips tuck behind the leading knuckles.
  ctx.scale(1, -1);
  const tuck = a.outside;
  const turn = .02 + .2 * tuck;
  ctx.rotate(turn);
  ctx.fillStyle = "#ffdba455";
  ctx.fill(g.palmLines);
  ctx.fillStyle = "#93201726";
  ctx.fill(g.shadow);
  ctx.lineWidth = 1.15;
  ctx.lineJoin = "round";
  ctx.strokeStyle = g.edge;
  for (let i = 3; i >= 0; i--) {
    const drag = i === 1 ? a.spring : i === 2 ? (a.spring + a.trail) * .5 : a.trail;
    const loose = i * (.15 * (1 - a.pinch) + .72 * drag);
    ctx.save();
    ctx.translate(
      3.6 + (1.8 - 1.36 * tuck) * i - 1.17 * i * i + .34 * loose,
      -8.3 + (5.7 - .17 * tuck) * i + .3 * loose,
    );
    ctx.rotate(.08 + .07 * i + .05 * loose + .14 * tuck);
    ctx.scale(1.02 - .08 * i, .98 - .08 * i);
    ctx.fillStyle = g.finger;
    ctx.fill(g.knuckle);
    ctx.stroke(g.outline);
    if (light) {
      const alpha = ctx.globalAlpha;
      ctx.globalAlpha *= .5 * light.glint;
      ctx.fillStyle = hand ? light.fill : light.edge;
      ctx.fill(g.ridge);
      ctx.globalAlpha = alpha;
    }
    ctx.fillStyle = "#ffe4ba87";
    ctx.fill(g.ridge);
    ctx.fillStyle = "#70240b6c";
    ctx.fill(g.joint);
    ctx.restore();
  }
  ctx.save();
  // Reuse the actual wood between the curled index and opposing thumb.
  ctx.clip(g.pinch);
  ctx.rotate(-side * (a.angle - a.palm) - turn);
  ctx.scale(a.length / 107, .81);
  ctx.strokeStyle = "#4f220c";
  ctx.lineWidth = 1.12;
  contour(ctx, g.stick, g.wood);
  ctx.globalAlpha *= .4;
  ctx.fillStyle = g.contact;
  ctx.fill(g.stick);
  ctx.restore();
  // Keep the opposing thumb visible as the hand rolls out to the cymbals.
  ctx.save();
  ctx.translate(-1.51 + .48 * a.pinch, 2.4 - .8 * a.pinch + .34 * a.spring + .17 * tuck);
  ctx.rotate(-.28 + .49 * tuck + .04 * a.pinch);
  ctx.scale(.93 - .045 * tuck, .82);
  ctx.fillStyle = g.pad;
  ctx.fill(g.thumb);
  ctx.lineWidth = 1.05;
  ctx.stroke(g.thumbLine);
  ctx.fillStyle = "#ffca94";
  ctx.fill(g.nail);
  ctx.fillStyle = "#8a3b2373";
  ctx.fill(g.foldThumb);
  ctx.restore();
  ctx.clip();
  ctx.fillStyle = g.heel;
  ctx.fillRect(-30, -15, 30, 30);
  ctx.restore();
}
