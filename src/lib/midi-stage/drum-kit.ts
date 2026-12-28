import type { BandMotion } from "./band-motion";

type Context = CanvasRenderingContext2D;

// Cut each plate free of its stand. The rack tom overlaps the moving
// elbow, so paint its top rim on the fixed layer along with the brass.
export function makeDrumKit(ctx: Context) {
  const hat = new Path2D("M113 304H226L236 327Q277 342 295 359L304 366V385H210L200 365L190 357H113Z");
  const crash = new Path2D("M531 331L597 309V280H621V307H700V349H626L610 343L592 348H531Z");
  const tom = new Path2D("M442 382Q485 361 533 367V392H442Z");
  const baseCut = new Path2D(hat);
  baseCut.addPath(crash);
  baseCut.addPath(tom);
  baseCut.rect(226, 296, 40, 25);
  baseCut.rect(479, 348, 23, 18);
  baseCut.rect(0, 0, 768, 768);

  // Trim the two short ends of the printed sticks from the gripping hands.
  const palms = [
    new Path2D("M250 258L260 256L257 266L250 263Z M240 295L247 299L242 317L231 316Z"),
    new Path2D("M510 245H535L528 260Q522 266 516 258H510Z M527 297L536 295L540 316L531 317Z"),
  ];
  for (const mask of palms) mask.rect(0, 0, 768, 768);
  const fingers = new Path2D("M224 251H274V305L242 296L223 298Z M500 250H552V298L533 295L505 301Z");
  function skin(x: number, y: number, r: number) {
    const tone = ctx.createRadialGradient(x, y, 0, x, y, r);
    tone.addColorStop(0, "#e9a76e");
    tone.addColorStop(0.69, "#bd6e3c");
    tone.addColorStop(0.91, "#8f4520");
    tone.addColorStop(1, "#602c0d");
    return tone;
  }
  const joints = [
    {
      palm: new Path2D("M233 287Q232 278 243 265Q249 257 260 263Q269 274 260 300L249 318L238 315Q230 295 233 287Z"),
      shade: skin(251, 283, 35),
      elbow: new Path2D("M240 334C238 314 258 308 269 325Q281 338 284 347Q243 355 240 334Z"),
      shadow: skin(262, 326, 27),
    },
    {
      palm: new Path2D("M511 282L514 266Q519 251 529 262Q541 266 544 289Q541 307 529 310L518 303Z"),
      shade: skin(524, 284, 27),
      elbow: new Path2D("M466 339Q477 312 495 323Q509 330 506 350Q503 363 490 364Q480 362 466 345Z"),
      shadow: skin(484, 341, 28),
    },
  ];
  const shaft = new Path2D("M-26 0H107");
  const bevel = new Path2D("M-25 -1H106");
  return { hat, crash, tom, baseCut, palms, fingers, joints, shaft, bevel };
}

type Kit = ReturnType<typeof makeDrumKit>;
const pivots = [
  { ex: 255, ey: 332, gx: 248, gy: 281, rest: -1.24 },
  { ex: 489, ey: 345, gx: 526, gy: 285, rest: -1.76 },
];

function pivot(ctx: Context, x: number, y: number, angle: number) {
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.translate(-x, -y);
}

function arm(ctx: Context, kit: Kit, texture: CanvasPattern, path: Path2D, hand: number, motion: BandMotion) {
  const { ex, ey, gx, gy, rest } = pivots[hand];
  const joint = kit.joints[hand];
  const { lean, ringL, ringR, left, right, snare } = motion;
  const cross = motion.move?.cross ?? 0;
  const rebound = (0.22 + 0.11 * motion.feature) * (hand ? -motion.reboundR : motion.reboundL);
  let bend = hand ? -1.28 * cross : 1.18 * cross;
  let angle = rest + (hand ? 0.38 : -0.36) * cross + rebound * (1 - cross);
  let reach = 107;

  // Solve full contact in the rotating wrist's coordinates. Interpolate
  // from rest on a consistent side of the circle, including on rebound.
  function strike(amount: number, tx: number, ty: number, elbow: number, outward = false) {
    const weight = amount * (1 - cross);
    if (!weight) return;
    const x = 386 + (tx - 386) * Math.cos(lean) + (ty - 411) * Math.sin(lean) - ex;
    const y = 411 + (ty - 411) * Math.cos(lean) - (tx - 386) * Math.sin(lean) - ey;
    const dx = ex + x * Math.cos(elbow) + y * Math.sin(elbow) - gx;
    const dy = ey + y * Math.cos(elbow) - x * Math.sin(elbow) - gy;
    const contact = outward ? Math.atan2(dy, dx) : Math.atan2(-dy, -dx) - Math.PI;
    bend += weight * elbow;
    angle += weight * (contact - rest - rebound);
    reach += weight * (Math.hypot(dx, dy) - 107);
    // The inward strokes travel out towards the audience in mid-arc.
    if (hand && !outward) reach -= 28 * Math.sin(Math.PI * weight);
  }

  if (hand === 0) {
    // Carry the fill across the kit. The free stick sweeps in over the
    // hat to the low drum while the other can still land on the rack.
    strike(motion.floorTom, 248, 440, 1.86, true);
    strike(left * (1 - motion.floorTom), 144 - 3 * ringL, 310 + 8 * ringL, -0.2);
  } else {
    // Give a snare strike priority over the tail of an overlapping fill.
    strike(snare, 435, 433, -1.63);
    strike(motion.tom * (1 - snare), 485, 373, -0.18);
    strike(right * (1 - snare) * (1 - motion.tom), 651 + ringR, 315 + 8 * ringR, 0.23, true);
  }

  ctx.save();
  ctx.fillStyle = joint.shadow;
  ctx.fill(joint.elbow);
  pivot(ctx, ex, ey, bend);
  // The stick may expose the heel of the palm between thumb and fingers.
  ctx.fillStyle = joint.shade;
  ctx.fill(joint.palm);
  ctx.save();
  ctx.clip(kit.palms[hand], "evenodd");
  ctx.fillStyle = texture;
  ctx.fill(path);
  ctx.restore();
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(angle);
  ctx.scale(reach / 107, 1);
  ctx.lineCap = "round";
  ctx.strokeStyle = "#542d12";
  ctx.lineWidth = 10;
  ctx.stroke(kit.shaft);
  ctx.strokeStyle = "#e6a55d";
  ctx.lineWidth = 6;
  ctx.stroke(kit.shaft);
  ctx.strokeStyle = "#ffe1a0";
  ctx.lineWidth = 2;
  ctx.stroke(kit.bevel);
  ctx.restore();
  ctx.clip(kit.fingers);
  ctx.clip(kit.palms[hand], "evenodd");
  ctx.fillStyle = texture;
  ctx.fill(path);
  ctx.restore();
}

export function playDrums(ctx: Context, kit: Kit, texture: CanvasPattern, arms: Path2D[], motion: BandMotion) {
  arm(ctx, kit, texture, arms[0], 0, motion);
  arm(ctx, kit, texture, arms[1], 1, motion);
}

export function playCymbals(ctx: Context, kit: Kit, texture: CanvasPattern, motion: BandMotion) {
  ctx.save();
  // The felt underneath the plate stays seated on the fixed stand.
  ctx.fillStyle = "#532e0e";
  ctx.beginPath();
  ctx.arc(198, 364, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(600, 339, 21, 10);
  ctx.fillStyle = texture;
  ctx.fill(kit.tom);
  ctx.save();
  pivot(ctx, 207, 338, -0.13 * motion.ringL);
  ctx.fill(kit.hat);
  ctx.restore();
  pivot(ctx, 611, 332, 0.19 * motion.ringR);
  ctx.fill(kit.crash);
  ctx.restore();
}
