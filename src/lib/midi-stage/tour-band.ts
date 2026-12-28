import { bandAccent, bandMotion, signaturePose, type BandMotion } from "./band-motion";
import { MEMBERS } from "./bandmates";
import { bandMark } from "./cinematic-stage";
import { preceding } from "./concert-cues";
import { makeDrumKit, playCymbals, playDrums } from "./drum-kit";
import { makeFretHand, playFretHand } from "./fret-hand";
import { makeKeyboardHands, playKeyboardHands } from "./keyboard-hands";
import { LIVE_ID } from "./house-encore";
import { clapMotion } from "./ovation";
import { PERFORMER_CELLS } from "./performer-assets";
import type { DrawState } from "./renderer";
import { tourColors } from "./tour-art";
import type { Instrument, Song } from "./types";

type Context = CanvasRenderingContext2D;

// All joints and stencils use the atlas's original 768-unit cells. Overlap
// the waist seams inside the dark trousers, behind the guitars and the kit.
const FIGURES = [
  {
    id: "keys",
    lamp: 254,
    feet: [245, 705, 468, 692],
    hip: [346, 375],
    neck: [352, 225],
    head: "M296 116H432V245L392 240L370 233L342 228L324 218L297 226Z",
    hairline: "M296 116H432V247L391 243L370 230L342 222L324 214L297 226Z",
    torso: "M238 105H502V351L422 364L391 369L290 374L238 361Z",
    base: "M0 371L266 363L450 355L768 353V768H0Z",
    arms: [],
  },
  {
    id: "drums",
    lamp: 496,
    hip: [386, 411],
    neck: [385, 254],
    head: "M348 150H483V252L437 252L430 276L417 279L397 272L377 245L348 240Z",
    torso: "M214 144H557V311L528 315L514 368L466 381L433 429L307 444L283 352L214 323Z",
    base: "M0 296H213L283 345L302 426L423 416L468 383L514 374L540 308H768V768H0Z",
    arms: [
      "M225 307 L225 255 L247 255 L252 261 Q259 258 268 262 L273 286 L263 310 Q269 333 251 335 Q235 334 239 316Z",
      "M468 343 L489 321 Q507 309 504 283 Q503 246 531 252 Q556 255 549 311 L530 321 Q521 360 500 367 Q480 371 468 343Z",
    ],
    // The original sticks are replaced with rotating shafts at the two grips.
    sticks: "M247 261 L284 151 L299 155 L266 262Z M499 165 L511 161 L537 257 L512 263Z",
  },
  {
    id: "guitar",
    lamp: 944,
    feet: [209, 712, 471, 717],
    hip: [326, 423],
    neck: [327, 211],
    head: "M240 91H416V213L385 228L374 225L368 230L355 215L346 211L336 209L308 229L299 236L296 229L279 238L282 222L275 227L281 207Q263 202 259 197L254 190L248 196L250 186L240 191Z",
    hairline: "M240 91H416V200L382 210L350 197L328 202L302 216Q277 180 258 182L240 191Z",
    torso: "M128 70H660V375L384 402L319 452L280 480H237V495H128Z",
    base: "M0 495H238V466H283L319 437L373 389L768 380V768H0Z",
    arms: ["M200 312 Q221 285 236 305 Q244 323 264 341 Q273 345 284 348 Q308 360 304 369 Q309 373 300 383 Q296 391 284 393 Q271 393 267 382 Q259 377 252 362 L244 355 Q206 331 200 312Z"],
  },
  {
    id: "bass",
    lamp: 1186,
    feet: [182, 704, 431, 714],
    hip: [303, 421],
    neck: [307, 188],
    head: "M272 85H387V192L345 197Q343 205 332 203Q323 201 303 181L291 168H272Z",
    hairline: "M272 85H387V193L344 198L334 198L321 189L298 165Q290 158 287 165L272 168Z",
    torso: "M125 70H669V369L374 394L372 424L302 430Q232 520 182 433H125Z",
    base: "M0 535H185L201 505L204 468H234Q256 463 270 444L298 422L344 416L386 370L768 383V768H0Z",
    arms: ["M177 329 Q192 303 210 314 Q216 326 223 331 Q228 340 237 346 Q250 371 246 380 Q244 385 239 385 Q235 392 222 390 L218 387 Q211 390 207 375 Q201 362 200 347Z"],
  },
] as const;

function makeRig(ctx: Context, atlas: HTMLImageElement) {
  return FIGURES.map((figure) => {
    const texture = ctx.createPattern(atlas, "no-repeat");
    const [col, row] = PERFORMER_CELLS[figure.id];
    const scale = 1536 / atlas.naturalWidth;
    texture?.setTransform(new DOMMatrix([scale, 0, 0, scale, -768 * col, -768 * row]));
    const base = new Path2D(figure.base);
    const torso = new Path2D(figure.torso);
    const head = new Path2D(figure.head);
    const body = new Path2D();
    body.rect(0, 0, 768, 768);
    // Retain a few pixels of collar beneath the rotating head.
    if ("hairline" in figure) body.addPath(new Path2D(figure.hairline));
    else body.addPath(head, new DOMMatrix().translate(0, -6));
    const hands = figure.id === "keys" ? makeKeyboardHands() : undefined;
    const kit = figure.id === "drums" ? makeDrumKit(ctx) : undefined;
    const fret = figure.id === "guitar" || figure.id === "bass" ? makeFretHand(figure.id) : undefined;
    if (fret) body.addPath(fret.cut);
    const arms = hands?.cuts ?? figure.arms.map((d) => new Path2D(d));
    for (const path of arms) body.addPath(path);
    let noSticks: Path2D | undefined;
    if (figure.id === "drums") {
      noSticks = new Path2D(figure.sticks);
      noSticks.rect(0, 0, 768, 768);
    }
    // Separate the guitarist's upper arm for the overhead sweep. The
    // shoulder and elbow have different axes and different ranges.
    let sleeve: Path2D | undefined, noSleeve: Path2D | undefined;
    let wood: CanvasGradient | undefined;
    if (figure.id === "guitar") {
      sleeve = new Path2D("M160 194 H239 Q267 212 252 246 L240 306 Q222 331 208 325 H160Z");
      noSleeve = new Path2D(sleeve);
      noSleeve.rect(0, 0, 768, 768);
      wood = ctx.createLinearGradient(0, -48, 0, 17);
      wood.addColorStop(0, "#643606");
      wood.addColorStop(0.45, "#a9711a");
      wood.addColorStop(1, "#c7943a");
    }
    return { texture, base, torso, head, body, arms, hands, kit, fret, noSticks, sleeve, noSleeve, wood };
  });
}

type Rig = ReturnType<typeof makeRig>[number];
const rigs = new WeakMap<HTMLImageElement, Rig[]>();
const pools = new Map<string, CanvasGradient>();

function getRig(ctx: Context, atlas: HTMLImageElement) {
  let rig = rigs.get(atlas);
  if (!rig) {
    rig = makeRig(ctx, atlas);
    rigs.set(atlas, rig);
  }
  return rig;
}

function pool(
  ctx: Context,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
  amount: number,
) {
  if (amount <= 0) return;
  let gradient = pools.get(color);
  if (!gradient) {
    gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.3, color + "73");
    gradient.addColorStop(1, color + "00");
    pools.set(color, gradient);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  ctx.globalAlpha = Math.min(1, amount);
  ctx.fillStyle = gradient;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function pivot(ctx: Context, x: number, y: number, angle: number) {
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.translate(-x, -y);
}

function wrist(ctx: Context, rig: Rig, arm: number, x: number, y: number, angle: number) {
  ctx.save();
  // A rounded elbow stays inside the cuff through the entire arc.
  ctx.beginPath();
  ctx.arc(x, y, 17, 0, 2 * Math.PI);
  ctx.fillStyle = "#42261b";
  ctx.fill();
  pivot(ctx, x, y, angle);
  ctx.fillStyle = rig.texture!;
  ctx.fill(rig.arms[arm]);
  ctx.restore();
}

function play(ctx: Context, rig: Rig, id: Instrument, motion: BandMotion) {
  const { follow, swing, feature, move } = motion;
  switch (id) {
    case "drums":
      playDrums(ctx, rig.kit!, rig.texture!, rig.arms, motion);
      break;
    case "keys":
      playKeyboardHands(ctx, rig.hands!, rig.texture!, motion);
      break;
    case "guitar":
    case "bass": {
      const bass = id === "bass";
      playFretHand(ctx, rig.fret!, rig.texture!, motion.travelL, Math.max(motion.impact, motion.held));
      ctx.save();
      ctx.clip(rig.arms[0]);
      ctx.fillStyle = "#211a18";
      ctx.fillRect(244, 290, 80, 118);
      ctx.beginPath();
      if (bass) {
        ctx.moveTo(157, 347);
        ctx.quadraticCurveTo(199, 319, 245, 330);
      } else {
        ctx.moveTo(215, 338);
        ctx.quadraticCurveTo(232, 324, 261, 329);
      }
      ctx.lineTo(321, 326);
      ctx.lineTo(321, 411);
      ctx.lineTo(157, 411);
      ctx.clip();
      ctx.translate(bass ? 230 : 278, bass ? 370 : 368);
      ctx.rotate(-0.38);
      ctx.fillStyle = rig.wood ?? "#649e81";
      ctx.fillRect(-64, -52, 91, 86);
      // Continue the curved pickguard and the pickup behind the player's
      // hand. Keep the strings fixed while the forearm clears the bridge.
      ctx.beginPath();
      ctx.moveTo(38, -23);
      if (bass) ctx.bezierCurveTo(6, -23, -5, -19, 1, 29);
      else ctx.bezierCurveTo(-13, -22, -18, -18, -16, 31);
      ctx.lineTo(38, 33);
      ctx.closePath();
      ctx.strokeStyle = "#593720";
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.fillStyle = "#eed6ad";
      ctx.fill();
      ctx.fillStyle = bass ? "#2b2423" : "#674324";
      ctx.fillRect(bass ? -16 : -23, -17, 10, 36);
      ctx.fillStyle = bass ? "#56473e" : "#c49d68";
      ctx.fillRect(bass ? -15 : -22, -16, 2, 34);
      const strings = bass ? 4 : 6;
      for (let i = 0; i < strings; i++) {
        const y = -9 + i * 18 / (strings - 1);
        ctx.fillStyle = "#62432c";
        ctx.fillRect(-49, y, 87, bass ? 1.6 : 1.1);
        ctx.fillStyle = "#ffeda377";
        ctx.fillRect(-49, y - 0.65, 87, 0.7);
      }
      ctx.restore();
      if (bass) wrist(ctx, rig, 0, 192, 326, (0.235 + feature * 0.06) * swing - 0.04 * follow);
      else if (move && move.sweep > 0 && move.sweep < 1 && rig.sleeve) {
        const angle = move.sweep * Math.PI * 2;
        const shoulder = 0.76 * (1 - Math.cos(angle));
        ctx.save();
        pivot(ctx, 250, 222, shoulder);
        ctx.save();
        ctx.clip(rig.body, "evenodd");
        ctx.fillStyle = rig.texture!;
        ctx.fill(rig.sleeve);
        ctx.restore();
        wrist(ctx, rig, 0, 218, 314, angle - shoulder + (0.38 + feature * 0.1) * swing);
        ctx.restore();
      } else wrist(ctx, rig, 0, 218, 314, (0.38 + feature * 0.1) * swing);
      break;
    }
  }
}

type Focus = "keys" | "guitar" | "band" | "break" | null;

// Use the authored section names, including the single marker at t=0 when
// rehearsing a passage. A seek should always land on exactly the same look.
export function tourBandFocus(song: Pick<Song, "id" | "sections">, time: number, quiet: boolean): Focus {
  if (quiet || time < 0) return null;
  const name = song.sections[preceding(song.sections, time)]?.name;
  if (song.id === LIVE_ID) {
    if (name === "Your riff") return "keys";
    if (name === "Guitar reply") return "guitar";
    if (name === "Full band") return "band";
    if (name === "Breakdown") return "break";
  }
  return name && /chorus/i.test(name) ? "band" : null;
}

// Each column comes from a fixed truss fixture in tour-show.ts. Soft edges
// and the floor pool make the shaft visible behind the actual player.
function spotlight(ctx: Context, x: number, top: number, target: number, floor: number, width: number, color: string, power: number) {
  if (power < 0.01) return;
  ctx.save();
  const shaft = ctx.createLinearGradient(x, top, target, floor);
  shaft.addColorStop(0, color + "f0");
  shaft.addColorStop(0.38, color + "84");
  shaft.addColorStop(1, color + "0d");
  ctx.fillStyle = shaft;
  ctx.globalAlpha = Math.min(1, power * 0.36);
  const source = width * 0.08;
  for (let i = 0; i < 3; i++) {
    const radius = width * (1 - i * 0.21);
    ctx.beginPath();
    ctx.moveTo(x - source, top);
    ctx.lineTo(x + source, top);
    ctx.lineTo(target + radius, floor);
    ctx.lineTo(target - radius, floor);
    ctx.fill();
  }
  pool(ctx, color, x, top, width * 0.6, width * 0.39, power);
  pool(ctx, "#fff8dc", x, top, width * 0.28, width * 0.07, power);
  pool(ctx, color, target, floor, width * 1.62, width * 0.23, power * 0.86);
  ctx.restore();
}

function drumLogo(ctx: Context, kick: number, tint: string, lights: number) {
  // Silk-screened mark on the bass drum head, in the atlas artwork's coordinates.
  ctx.save();
  ctx.translate(408, 584);
  ctx.rotate(-0.06);
  if (kick > 0) {
    // A kick flexes the skin and sends a ring out toward the rigid rim.
    ctx.save();
    ctx.globalAlpha = kick * lights;
    ctx.strokeStyle = tint;
    ctx.lineWidth = 4 + 8 * kick;
    ctx.beginPath();
    ctx.arc(0, 0, 103 - 31 * kick, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.scale(1 + kick * 0.065, 1 + kick * 0.065);
  }
  ctx.fillStyle = "#332226";
  ctx.beginPath();
  ctx.arc(0, 0, 65, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f5dab3";
  ctx.fillRect(-34, -10, 11, 30);
  ctx.fillRect(-15, -33, 11, 64);
  ctx.fillRect(4, -22, 11, 46);
  ctx.fillRect(23, -4, 11, 20);
  ctx.restore();
}

function riser(ctx: Context, tint: string, level: number) {
  // The bass drum is upstage on a flight case with a recessed strip light.
  ctx.fillStyle = "#131520";
  ctx.fillRect(26, 696, 716, 130);
  ctx.fillStyle = "#343240";
  ctx.fillRect(26, 696, 716, 40);
  ctx.fillStyle = "#090c16";
  ctx.fillRect(28, 743, 712, 66);
  ctx.fillStyle = "#67606a";
  ctx.fillRect(26, 734, 716, 5);
  ctx.fillRect(26, 815, 716, 4);
  ctx.save();
  ctx.fillStyle = tint;
  ctx.globalAlpha = level;
  for (let i = 0; i < 12; i++) ctx.fillRect(42 + i * 58, 754, 48, 7);
  pool(ctx, tint, 384, 758, 410, 43, level * 0.32);
  ctx.restore();
}

type Figure = typeof FIGURES[number];

// The lead runs from the moving jack to a point behind Sol's planted knee.
// Keep the bend slack through his dip instead of splitting it at the hip.
function bassCable(ctx: Context, motion: BandMotion) {
  const x = 303 - 125 * Math.cos(motion.lean);
  const y = 421 - 125 * Math.sin(motion.lean) + motion.dip;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x - 2, y + 28, 166 - motion.dip * 0.7, 506, 216, 509);
  ctx.strokeStyle = "#131114";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = "#433429";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(210, 439);
  ctx.lineTo(275, 417);
  ctx.quadraticCurveTo(257, 481, 204, 486);
  ctx.closePath();
  ctx.fillStyle = "#161111";
  ctx.fill();
  ctx.restore();
}

function drawMusician(ctx: Context, atlas: HTMLImageElement, figure: Figure, pose: Rig, motion: BandMotion | null) {
  const cell = atlas.naturalWidth / 2;
  const [col, row] = PERFORMER_CELLS[figure.id];
  ctx.save();
  if (motion && pose.texture) {
    if (figure.id === "bass") bassCable(ctx, motion);
    ctx.clip(pose.base);
    if (pose.kit) ctx.clip(pose.kit.baseCut, "evenodd");
    ctx.clip(pose.body, "evenodd");
  }
  ctx.drawImage(atlas, col * cell, row * cell, cell, cell, 0, 0, 768, 768);
  ctx.restore();
  if (motion && pose.texture) {
    ctx.save();
    if (motion.dip) ctx.translate(0, motion.dip);
    pivot(ctx, figure.hip[0], figure.hip[1], motion.lean);
    ctx.save();
    ctx.clip(pose.body, "evenodd");
    if (pose.kit) ctx.clip(pose.kit.baseCut, "evenodd");
    if (pose.noSticks) ctx.clip(pose.noSticks, "evenodd");
    if (pose.noSleeve && motion.move && motion.move.sweep > 0 && motion.move.sweep < 1) {
      // The lifted sleeve reveals the side of the black shirt.
      ctx.fillStyle = "#221f20";
      ctx.fillRect(244, 217, 21, 107);
      ctx.clip(pose.noSleeve, "evenodd");
    }
    ctx.fillStyle = pose.texture;
    ctx.fill(pose.torso);
    ctx.restore();
    ctx.save();
    pivot(ctx, figure.neck[0], figure.neck[1], motion.nod);
    ctx.fillStyle = pose.texture;
    ctx.fill(pose.head);
    ctx.restore();
    play(ctx, pose, figure.id, motion);
    ctx.restore();
    if (pose.kit) playCymbals(ctx, pose.kit, pose.texture, motion);
  }
}

// The band book uses the actual performance rig. Work in a 480-unit
// square and leave the bottom strip clear for the book's controls.
export function paintMovePreview(ctx: Context, atlas: HTMLImageElement, id: Instrument, t: number, partner?: Instrument) {
  const rig = getRig(ctx, atlas);
  const duo = partner && partner !== id;
  const cue = { id, partner, time: 0.2 };
  const beat = t * 100 / 60;
  for (let i = 0; i < FIGURES.length; i++) {
    const figure = FIGURES[i];
    const actor = figure.id;
    if (actor !== id && actor !== partner) continue;
    const move = signaturePose(actor, cue, t, 1, 100);
    const motion: BandMotion = {
      move, lean: move?.lean ?? 0, dip: move?.dip ?? 0, nod: (move?.nod ?? 0) + Math.sin(beat * Math.PI * 2) * 0.026,
      left: 0, right: 0, pick: 0, kick: 0, snare: 0, reboundL: 0, reboundR: 0,
      travelL: 0, travelR: 0, ringL: 0, ringR: 0, tom: 0, swing: 0,
      held: 0, impact: 0, follow: 0, feature: 0,
    };
    // Reserve the full reach of the windmill on the picking side.
    const x = duo ? (id === actor ? 120 : 360) + (actor === "guitar" ? 31 : 0) : 240;
    const size = duo ? (actor === "drums" || actor === "guitar" ? 284 : 330) : 432;
    const tint = MEMBERS[actor].color;
    const light = move?.light ?? 0;
    ctx.save();
    pool(ctx, tint, x, 233, size * 0.52, size * 0.46, 0.14 + light * 0.56);
    pool(ctx, tint, x, 381, size * 0.47, 21, 0.42 + light * 0.44);
    pool(ctx, "#090b11", x, 383, size * 0.36, 16, 0.9);
    ctx.translate(x - size / 2, 385 - size * 15 / 16);
    ctx.scale(size / 768, size / 768);
    drawMusician(ctx, atlas, figure, rig[i], motion);
    if (actor === "drums") drumLogo(ctx, 0, tint, 1);
    ctx.restore();
  }
}

// The larger venues carry a live video wall on the featured player's side.
// Render the same joints again at portrait scale so the picture never trails
// a strike. Reusing the atlas avoids a readback from the main stage canvas.
function liveWall(ctx: Context, atlas: HTMLImageElement, figure: Figure, pose: Rig, motion: BandMotion,
  tint: string, w: number, h: number, lights: number) {
  const brightness = motion.feature * Math.min(1, lights * 1.6);
  if (brightness < 0.015 || w < 960 || h < 410) return;
  const left = figure.lamp < 720;
  const width = Math.min(w * 0.105, h * 0.204);
  const height = width * 1.18;
  const x = w * (left ? 0.097 : 0.903);
  const y = h * 0.177;
  pool(ctx, tint, x, y, width * 0.98, height, brightness * 0.57);
  ctx.save();
  ctx.transform(1, left ? 0.075 : -0.075, 0, 1, x, y);
  ctx.translate(-width / 2, -height / 2);
  ctx.globalAlpha = brightness;
  ctx.fillStyle = "#070914";
  ctx.fillRect(-5, -6, width + 10, height + 12);
  ctx.fillStyle = tint;
  ctx.fillRect(0, -4, width, 1.5);
  ctx.fillRect(0, height + 2, width, 1.5);
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  const screen = ctx.createLinearGradient(0, height, width, 0);
  screen.addColorStop(0, "#120d26");
  screen.addColorStop(0.67, tint + "88");
  screen.addColorStop(1, "#131126");
  ctx.fillStyle = screen;
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  const crop = figure.id === "drums" ? 406 : 352;
  ctx.translate(width / 2, height / 2);
  ctx.scale(width / crop, width / crop);
  ctx.translate(-figure.neck[0], figure.id === "drums" ? -298 : -258);
  drawMusician(ctx, atlas, figure, pose, motion);
  ctx.restore();
  ctx.globalAlpha = 0.12 * brightness;
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 0.28 * brightness;
  ctx.fillStyle = "#0d0c24";
  for (let row = 0; row < height; row += 3) ctx.fillRect(0, row, width, 1);
  ctx.restore();
}

// Follow the performer even when camera cuts are disabled. The beam holds
// between claps so fast phrases read as one sustained spotlight.
export function ovationSpotlight(state: Pick<DrawState, "ovation" | "t" | "speed" | "status" | "reduced" | "feel">, id: Instrument) {
  const { ovation: cue, t, speed, feel } = state;
  if (state.reduced || feel.preset === "calm" || !feel.lights || !cue || cue.id !== id ||
    !(speed > 0) || t < 0 || (state.status !== "playing" && state.status !== "paused")) return 0;
  const fade = Math.max(0, Math.min(1, (t - cue.time) / (0.2 * speed), (cue.beats[3] + 0.35 * speed - t) / (0.35 * speed)));
  return feel.lights * fade * fade * (3 - 2 * fade) * (1.12 + 0.32 * clapMotion(cue, t, speed));
}

export function paintTourBand(
  ctx: Context,
  w: number,
  h: number,
  state: DrawState,
  beat: number,
  atlas: HTMLImageElement,
  videoWall = true,
) {
  const react = !state.reduced && state.feel.preset !== "calm" && state.t >= 0;
  const moving = react && (state.status === "playing" || state.status === "paused");
  const rig = getRig(ctx, atlas);
  const colors = tourColors(state.activeVenue?.id ?? "garage");
  // The top 6% includes the count-in lamps. The highways begin at 34.5%.
  // Uniformly scale each cell inside that space and keep each foot planted.
  const { lights } = state.feel;
  const focus = tourBandFocus(state.song, state.t, !lights || !moving);
  const solo = focus === "keys" || focus === "guitar";
  const feature = moving ? state.feature?.amount ?? 0 : 0;
  const chorus = focus === "band";
  const pulse = moving ? Math.exp(-6 * (beat % 1)) : 0;
  const accent = bandAccent(state);
  // Pull down the back wall during solos, leaving the lanes untouched.
  if (lights) {
    const scrim = ctx.createLinearGradient(0, 0, 0, h * 0.41);
    scrim.addColorStop(0, "#070a1900");
    scrim.addColorStop(0.25, "#070a19");
    scrim.addColorStop(0.76, "#070a19");
    scrim.addColorStop(1, "#070a1900");
    ctx.save();
    ctx.globalAlpha = lights * (solo ? 0.65 : focus === "break" ? 0.73 : 0.32 + feature * 0.22);
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h * 0.41);
    ctx.restore();
  }
  for (let i = 0; i < FIGURES.length; i++) {
    const figure = FIGURES[i];
    const drums = figure.id === "drums";
    const motion = bandMotion(state, figure.id, beat, accent);
    const attack = motion?.impact ?? 0;
    const move = motion?.move?.light ?? 0;
    const featured = Math.max(motion?.feature ?? 0, move);
    const lead = focus === figure.id;
    const { center, floor, size } = bandMark(w, h, figure.id);
    const noteLight = Math.max(attack, (motion?.held ?? 0) * 0.48);
    const color = colors[i % 2];
    const tint = lead ? (figure.id === "keys" ? "#ffe097" : "#8beaff") : color;
    const base = lead ? 1 : solo || focus === "break" ? 0.12 : chorus ? 0.79 : 0.43;
    const wash = base * (1 - feature) + 0.24 * feature + 0.76 * featured;
    const power = lights * (wash * (1 + pulse * 0.24) + noteLight * (lead ? 0.6 : 0.28));
    spotlight(ctx, w * figure.lamp / 1440, h * 32 / 790, center, floor, size * 0.38, tint, power);
    if (move && lights) {
      const lamp = center + (figure.lamp < 720 ? 1 : -1) * size * 0.66;
      spotlight(ctx, lamp, h * 0.04, center, floor, size * 0.45, MEMBERS[figure.id].color, 1.4 * move * lights);
    }
    const special = Math.max(lead ? 1 - feature : 0, featured);
    if (special) {
      const lamp = [375, 617, 823, 1065][i];
      spotlight(ctx, w * lamp / 1440, h * 26 / 790, center, floor, size * 0.39, "#fff7da", power * 0.82 * special);
    }
    const pose = rig[i];
    const ovation = ovationSpotlight(state, figure.id);
    if (ovation) {
      const lamp = w * [375, 617, 823, 1065][i] / 1440;
      spotlight(ctx, lamp, h * 0.033, center, floor, size * 0.44, "#ffcf83", ovation);
    }
    if (videoWall && motion?.feature && (state.activeVenue?.id === "world-arena" || state.activeVenue?.id === "amphitheater")) {
      liveWall(ctx, atlas, figure, pose, motion, tint, w, h, lights);
    }
    ctx.save();
    ctx.translate(center - size / 2, floor - (size * 15) / 16);
    ctx.scale(size / 768, size / 768);
    pool(ctx, tint, 384, 360, 460, 444, power * 0.86);
    if (drums) riser(ctx, color, Math.min(power, 1));
    pool(ctx, tint, 384, 720, 412, 54, power * 0.75);
    pool(ctx, "#070514", 364, 720, 401, 38, 0.78);
    if (!drums) {
      const [lx, ly, rx, ry] = figure.feet;
      pool(ctx, "#030413", lx, ly, 127, 23, 1);
      pool(ctx, "#030413", rx, ry, 147, 21, 1);
    }
    drawMusician(ctx, atlas, figure, pose, motion);
    if (drums) drumLogo(ctx, motion?.kick ?? 0, tint, lights);
    if (solo && !lead) pool(ctx, "#060b1d", 384, 378, 510, 543, 0.54 * lights * (1 - Math.max(featured, Math.min(1, ovation))));
    if (special || chorus) {
      const amount = chorus ? power : power * special;
      pool(ctx, "#fff2ca", 336, 174, 151, 126, amount * 0.14);
      pool(ctx, tint, 384, 650, 450, 131, amount * 0.21);
    }
    pool(ctx, "#fff4d6", 384, 720, 193, 25, attack * lights * 0.74);
    ctx.restore();
  }
}
