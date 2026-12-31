import type { DrumFootworkPose } from "./drum-footwork";

type Context = CanvasRenderingContext2D;

// In Dex's mirrored kit the kick pedal is on screen right. Its heel
// hinge stays on the riser while the ankle pivots about the ball of
// the foot. Boot, cuff and chain all follow the same moving board.
export function pedalLink(pressure: number, lift: number) {
  const board = .085 - .275 * (1 - pressure);
  const boot = board + .248 * lift;
  const toeX = 64 * Math.cos(board);
  const toeY = 64 * Math.sin(board);
  return {
    board, boot, toeX, toeY,
    ankleX: toeX - 43 * Math.cos(boot) + 38 * Math.sin(boot),
    ankleY: toeY - 43 * Math.sin(boot) - 38 * Math.cos(boot),
  };
}

export function makePedals(ctx: Context) {
  function paint(x: number, y: number, w: number, h: number, colors: string[]) {
    const gradient = ctx.createLinearGradient(x, y, x + w, y + h);
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    return gradient;
  }
  // Lift the static boot out of the atlas. The rim, mounting arm and
  // struts are in front of the moving leg, on the fixed hardware layer.
  const foreground = new Path2D("M517 506L550 475Q570 470 580 459L595 457V541L600 546V604L633 604L638 675L529 668L516 610Z");
  foreground.rect(0, 0, 768, 768);
  const brace = new Path2D("M522 641L536 624L513 606L517 601L541 618L598 539L604 545L568 583L608 594L608 603L565 591L546 620L573 643L564 653L540 627L527 648Z");
  const knee = new Path2D("M333 416L372 403L415 407L418 427L400 435L395 458Q365 455 327 461L318 446Z");
  const shade = paint(-27, 0, 58, 0, ["#100d0c", "#211916", "#0f0c0c", "#2e2520", "#211b18", "#382821"]);
  const leather = paint(-25, -47, 0, 49, ["#100e0f", "#2a201c", "#110e0d", "#42312a", "#130f10", "#08080b"]);
  const copper = paint(-7, 0, 15, 0, ["#301d10", "#b78349", "#fee59f", "#8f5c29", "#422813", "#21140d"]);
  const cuff = new Path2D("M-24 -22Q-21 -14 -28 -4Q-32 0 -27 4Q-33 14 -24 17Q-9 21 14 11Q29 7 26 -3L24 -21Z");
  const seam = new Path2D("M-25 -5Q-3 -6 15 -27Q3 -10 -25 -5ZM-26 8Q-7 8 12 1Q-3 12 -26 8ZM16 9L24 1Q23 7 16 9Z");
  const boot = new Path2D("M-61 -55L-20 -55Q-20 -36 -10 -30L2 -24Q16 -22 17 -13Q17 -5 10 -3L-60 -3Q-67 -7 -65 -22Z");
  const sole = new Path2D("M-65 -14L-24 -10Q9 -6 17 -14Q20 -5 15 -2L8 0H-20L-38 -4L-42 0H-65Z");
  const welt = new Path2D("M-64 -10Q-39 -8 -21 -6Q8 -3 17 -10M-25 -11Q-21 -23 -8 -26");
  const toeCap = new Path2D("M-17 -19Q-6 -29 6 -21Q13 -18 12 -15Q2 -21 -17 -19Z");
  const laces = new Path2D("M-27 -34L-15 -39M-22 -30L-12 -34M-18 -26L-7 -30");
  const deck = new Path2D("M-6 0H81L78 5H3Z");
  const mount = new Path2D("M-10 2L17 1L89 15V21L-10 9Z");
  const pin = new Path2D();
  pin.arc(0, 0, 6.5, 0, 2 * Math.PI);
  const upright = new Path2D("M-6 3L-7 -45Q0 -50 6 -45L7 3Z");
  const spring = new Path2D("M-7 -33H2M-7 -29H2M-7 -25H2M-7 -21H2M-7 -17H2M-7 -13H2M-7 -9H2");
  const lower = new Path2D();
  lower.ellipse(0, 0, 88, 17, 0, 0, Math.PI * 2);
  const bronze = paint(-86, 0, 171, 0, ["#653106", "#ad6726", "#4c2b09", "#90541d", "#f7be63", "#65380c"]);
  return { foreground, brace, knee, shade, leather, copper, cuff, seam, boot, sole, welt, toeCap, laces, deck, mount, pin, lower, bronze, upright, spring };
}

type Rig = ReturnType<typeof makePedals>;

function pedal(ctx: Context, rig: Rig, pressure: number, heel: number, shift: number, drop: number) {
  const { board, boot, toeX, toeY, ankleX, ankleY } = pedalLink(pressure, heel);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#08070a";
  ctx.fillStyle = "#29211e";
  ctx.fill(rig.mount);
  ctx.stroke(rig.mount);

  ctx.save();
  ctx.translate(4, 4);
  ctx.fillStyle = rig.copper;
  ctx.fill(rig.pin);
  ctx.fillStyle = "#160d0c";
  ctx.fillRect(-3, -1, 6, 2);
  ctx.restore();

  // Distinct hinge and cam. The actual beater is behind the kick head.
  ctx.save();
  ctx.rotate(board);
  ctx.fillStyle = "#857060";
  ctx.fill(rig.deck);
  ctx.stroke(rig.deck);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(79, 79 * Math.sin(board));
  ctx.lineTo(79, -25);
  ctx.lineTo(86, -25);
  ctx.lineTo(86, 18);
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#161116";
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#b08b65";
  ctx.stroke();
  ctx.save();
  ctx.translate(toeX, toeY);
  ctx.rotate(boot);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#0b090a";
  ctx.fillStyle = rig.leather;
  ctx.fill(rig.boot);
  ctx.stroke(rig.boot);
  ctx.fillStyle = "#141012";
  ctx.fill(rig.sole);
  ctx.stroke(rig.sole);
  ctx.lineWidth = 1.15;
  ctx.strokeStyle = "#8b7056";
  ctx.stroke(rig.welt);
  ctx.fillStyle = "#fff0cd47";
  ctx.fill(rig.toeCap);
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = "#0e0c0c";
  ctx.stroke(rig.laces);
  ctx.translate(0, -.8);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#baa185";
  ctx.stroke(rig.laces);
  ctx.restore();

  // Seat pressure moves the knee. Follow the ankle with the cuff,
  // taking up the change in distance in the folds above the boot.
  const dx = 25 + .64 * shift - ankleX;
  const dy = -182 + drop - 9 * heel - ankleY;
  ctx.save();
  ctx.translate(ankleX, ankleY);
  ctx.rotate(Math.atan2(dx, -dy));
  const length = Math.hypot(dx, dy);
  ctx.beginPath();
  ctx.moveTo(-25, 0);
  ctx.bezierCurveTo(-21, -43, -38, -length + 30, -30, -length);
  ctx.lineTo(28, -length);
  ctx.bezierCurveTo(35, -length + 40, 23, -50, 25, 0);
  ctx.closePath();
  ctx.fillStyle = rig.shade;
  ctx.fill();
  ctx.fill(rig.cuff);
  ctx.fillStyle = "#efbc843a";
  ctx.fill(rig.seam);
  ctx.beginPath();
  ctx.moveTo(-24, -8);
  ctx.quadraticCurveTo(9, -30 - 14 * heel, 19, -109);
  ctx.quadraticCurveTo(16, -49 + 10 * heel, -24, -8);
  ctx.fillStyle = "#08050782";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(22, -10);
  ctx.quadraticCurveTo(27, -62, 19, -114);
  ctx.quadraticCurveTo(30, -94, 22, -10);
  ctx.fillStyle = "#a17a4936";
  ctx.fill();
  ctx.restore();

  // Cast-metal upright and return spring sit in front of the boot.
  ctx.save();
  ctx.translate(84, 16);
  ctx.fillStyle = "#211918";
  ctx.strokeStyle = "#0b0708";
  ctx.lineWidth = 2;
  ctx.fill(rig.upright);
  ctx.stroke(rig.upright);
  ctx.fillStyle = "#805a3c";
  ctx.fillRect(2, -42, 1.5, 41);
  ctx.save();
  ctx.scale(1, 1 - pressure * .17);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "#ae815a";
  ctx.stroke(rig.spring);
  ctx.restore();
  ctx.translate(-3, -40);
  ctx.rotate(board * 5);
  ctx.fillStyle = rig.copper;
  ctx.fill(rig.pin);
  ctx.fillStyle = "#241917";
  ctx.fillRect(-4, -1.6, 8, 3.2);
  ctx.restore();
}

export function playPedals(ctx: Context, rig: Rig, foot: DrumFootworkPose) {
  const { kick, heel, hat, hatHeel, seatX, seatY } = foot;
  ctx.save();
  ctx.translate(530, 641);
  pedal(ctx, rig, kick, heel, seatX, seatY);
  ctx.restore();
  ctx.save();
  ctx.translate(252, 649);
  ctx.scale(-.85, .88);
  pedal(ctx, rig, 1 - hat, hatHeel, -seatX, seatY);
  ctx.restore();
}

export function playKnee(ctx: Context, rig: Rig, texture: CanvasPattern, foot: DrumFootworkPose) {
  ctx.save();
  ctx.clip(rig.knee);
  // Keep the trouser texture tucked behind the hoops as the knee lifts.
  const lift = 6 * foot.hat + 4 * foot.hatHeel;
  ctx.translate(361 + foot.seatX * .6, 459 + .35 * foot.seatY);
  ctx.scale(1.1, 1.05 + lift / 34);
  ctx.translate(-361, -459);
  ctx.fillStyle = texture;
  ctx.fillRect(289, 376, 185, 125);
  ctx.restore();
  ctx.fillStyle = texture;
  ctx.fill(rig.brace);
  ctx.save();
  ctx.translate(614, 601);
  ctx.fillStyle = rig.copper;
  ctx.fillRect(-5, 0, 10, 12);
  ctx.fillStyle = "#22150e";
  ctx.fillRect(-7, 5, 14, 4);
  ctx.translate(-52, -13);
  ctx.fillStyle = rig.copper;
  ctx.fill(rig.pin);
  ctx.fillStyle = "#392614";
  ctx.fillRect(-2, -2, 4, 4);
  ctx.restore();
}

export function lowerHat(ctx: Context, rig: Rig, opening: number) {
  ctx.save();
  // Follow the stand axis. The upper plate keeps its exact hit point.
  ctx.translate(207 - 4.5 * opening, 350 + 15 * opening);
  ctx.rotate(.29);
  ctx.fillStyle = rig.bronze;
  ctx.strokeStyle = "#40210a";
  ctx.lineWidth = 2.3;
  ctx.fill(rig.lower);
  ctx.stroke(rig.lower);
  ctx.beginPath();
  ctx.ellipse(0, -2, 87, 16, 0, 0, 2 * Math.PI);
  ctx.fillStyle = "#441e0d88";
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 1, 87, 17, 0, .12, Math.PI - .14);
  ctx.strokeStyle = "#e0a451";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}
