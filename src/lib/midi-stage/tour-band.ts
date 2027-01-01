import { playKnee, playPedals } from "./drum-pedals";
import { paintLightShaft } from "./light-shaft";
import { bandAccent, bandMotion, signaturePose, type BandMotion } from "./band-motion";
import { MEMBERS } from "./bandmates";
import { paintInShadow } from "./entrance-light";
import { stageKey, type Coverage } from "./stage-direction";
import { bandMark } from "./cinematic-stage";
import { concertCue, preceding } from "./concert-cues";
import { concertLighting } from "./concert-lighting";
import { playerLight, tourTruss, type PlayerLight, type Truss } from "./performance-light";
import { lacquer, lightPortrait, lightShoulders } from "./performer-light";
import type { StageQuality } from "./stage-quality";
import { makeDrumKit, playCymbals, playDrums, playDrumShoulders } from "./drum-kit";
import { legMarks, standingStance } from "./standing-stance";
import { makePickingHand, playPickingHand } from "./picking-hand";
import { makeFretHand, playFretHand } from "./fret-hand";
import { clipRestingHands, drawRestingKeys } from "./keyboard-fingers";
import { makeKeyboardHands, playKeyboardHands } from "./keyboard-hands";
import { LIVE_ID } from "./house-encore";
import { clapMotion } from "./ovation";
import { PERFORMER_CELLS } from "./performer-assets";
import { paintPortrait } from "./performer-portrait";
import { activeTorso, jointOffset, makeTorsoPanels, type TorsoTurn } from "./torso-turn";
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
    head: "M296 116H432V245L392 240Q367 230 359 229L352 224L352 228Q342 222 337 215L326 214L297 226Z",
    hairline: "M296 116H432V247L393 243L370 230L342 222L324 216L297 226Z",
    torso: "M238 105H502V351L422 364L391 369L290 374L238 361Z",
    base: "M0 371L266 363L450 355L768 353V768H0Z",
    arms: [],
  },
  {
    id: "drums",
    lamp: 496,
    hip: [386, 411],
    neck: [385, 254],
    hairline: "M348 150H483V252L441 251L440 260L433 261Q431 267 427 270Q425 280 414 277Q394 268 389 250L385 241L348 237Z",
    head: "M348 150H483V251H441Q441 261 432 260Q431 266 426 269Q424 280 414 276C404 272 393 262 390 253Q390 242 387 243L380 238Q373 244 365 237L348 236Z",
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
    head: "M240 91H416V227Q396 221 388 230L390 227Q374 233 365 218L364 223L357 208L352 203Q343 222 319 192L315 206Q313 217 306 220L309 214Q293 225 287 215L293 217Q276 209 281 199Q278 207 271 207L276 201Q265 206 261 197L267 199Q259 188 248 196L253 188L240 191Z",
    hairline: "M240 91H416V239Q394 225 379 222Q358 215 350 214Q338 208 317 199L303 215Q280 189 264 196L240 201Z",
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
    head: "M272 85H387V195L345 197Q343 205 332 203Q323 202 306 185L303 181L304 168Q296 169 291 158Q287 151 272 158Z",
    hairline: "M272 85H387V193L348 197L338 207L330 205Q305 188 300 168Q291 164 287 159L272 168Z",
    torso: "M125 70H669V369L374 394L372 424L302 430Q232 520 182 433H125Z",
    base: "M0 535H185L201 505L204 468H234Q256 463 270 444L298 422L344 416L386 370L768 383V768H0Z",
    arms: ["M177 329 Q192 303 210 314 Q216 326 223 331 Q228 340 237 346 Q250 371 246 380 Q244 385 239 385 Q235 392 222 390 L218 387 Q211 390 207 375 Q201 362 200 347Z"],
  },
] as const;

// Extend the original neck, collar and roots under the jaw. A turned
// head exposes the opposite side of the face cut. All samples use the
// same atlas exposure as the surrounding shirt and skin.
type Patch = readonly [path: string, fromX: number, fromY: number,
  toX: number, toY: number, scaleX: number, scaleY: number, shade?: number];
const patches: Record<Instrument, Patch[]> = {
  drums: [
    ["M398 271Q403 244 445 265L448 290L404 289Z", 398, 294, 398, 271, 1, 1],
    ["M364 242Q378 230 388 231Q407 235 406 268L387 282L365 269Z", 364, 247, 364, 231, 1.55, 1.45, .34],
  ],
  keys: [
    ["M332 223Q343 199 360 211Q366 215 366 230L358 233Z", 332, 222, 332, 210, 1.1, 2],
  ],
  guitar: [
    ["M262 199Q314 155 354 187Q368 196 367 204Q383 208 381 219Q387 220 387 228Q383 223 380 224L376 227Q366 222 361 225Q354 227 348 218L310 215L279 210Z", 266, 185, 262, 178, 3, 1.5, .38],
    ["M313 208L316 186Q330 181 341 192L339 210L321 217Z", 316, 205, 312, 181, 1.25, 2.7, .21],
  ],
  bass: [
    ["M311 192Q328 188 346 198L353 213L316 216Z", 311, 213, 311, 192, 1, 1],
    ["M286 170Q292 131 320 146Q320 184 327 199L307 203Z", 289, 166, 286, 138, 2.1, 2, .37],
  ],
};

function makeRig(ctx: Context, atlas: HTMLImageElement, exposure?: HTMLCanvasElement) {
  return FIGURES.map((figure) => {
    const texture = ctx.createPattern(exposure ?? atlas, "no-repeat");
    const [col, row] = PERFORMER_CELLS[figure.id];
    const scale = 1536 / atlas.naturalWidth;
    const transform = new DOMMatrix([scale, 0, 0, scale, -768 * col, -768 * row]);
    texture?.setTransform(transform);
    // Equipment and shoes keep the original light at floor level.
    const shell = exposure ? ctx.createPattern(atlas, "no-repeat") : null;
    shell?.setTransform(transform);
    const base = new Path2D(figure.base);
    const torso = new Path2D(figure.torso);
    const head = new Path2D(figure.head);
    const body = new Path2D();
    body.rect(0, 0, 768, 768);
    // Retain a few pixels of collar beneath the rotating head.
    body.addPath(new Path2D(figure.hairline));
    const hands = figure.id === "keys" ? makeKeyboardHands() : undefined;
    const kit = figure.id === "drums" ? makeDrumKit(ctx, shell) : undefined;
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
    const bridge = fret ? makeBridge(ctx, figure.id === "bass") : undefined;
    const legs = figure.id === "drums" ? undefined : makeLegs(figure.id, shell);
    if (figure.id === "guitar") {
      sleeve = new Path2D("M160 194 H239 Q267 212 252 246 L240 306 Q222 331 208 325 H160Z");
      noSleeve = new Path2D(sleeve);
      noSleeve.rect(0, 0, 768, 768);
    }
    const panels = makeTorsoPanels(figure.id);
    const collar = patches[figure.id].map(([d, x, y, u, v, scaleX, scaleY, shade]) => ({
      cut: new Path2D(d), x: u - x * scaleX, y: v - y * scaleY, scaleX, scaleY, shade,
    }));
    return { texture, base, torso, head, body, arms, hands, kit, fret, noSticks, sleeve, noSleeve, bridge, legs, panels, collar };
  });
}

type Rig = ReturnType<typeof makeRig>[number];
const rigs = new WeakMap<HTMLImageElement | HTMLCanvasElement, Rig[]>();
const pools = new Map<string, CanvasGradient>();

function getRig(ctx: Context, atlas: HTMLImageElement, exposure?: HTMLCanvasElement) {
  const key = exposure ?? atlas;
  let rig = rigs.get(key);
  if (!rig) {
    rig = makeRig(ctx, atlas, exposure);
    rigs.set(key, rig);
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

// Work in coordinates parallel to the strings. Continue the lacquer edge,
// pickguard, bridge pickup and strings beyond the cut, so an open strum
// doesn't show a hand-shaped patch or a second, stationary hand shadow.
function makeBridge(ctx: Context, bass: boolean) {
  const wood = ctx.createLinearGradient(0, -47, 0, 24);
  wood.addColorStop(0, bass ? "#6a966b" : "#885010");
  wood.addColorStop(0.22, bass ? "#95bf94" : "#b37923");
  wood.addColorStop(1, bass ? "#90bc8e" : "#a46a14");
  const edge = new Path2D(bass
    ? "M-24 -42 Q-5 -46 26 -34"
    : "M-49 -48 C-31 -57 -15 -45 20 -34");
  const body = new Path2D(edge);
  if (bass) {
    body.lineTo(17, -8);
    body.lineTo(9, 24);
    body.lineTo(-18, 23);
    body.lineTo(-27, -4);
  } else {
    body.lineTo(23, -15);
    body.lineTo(-16, 18);
    body.lineTo(-20, -6);
    body.lineTo(-47, -9);
  }
  body.closePath();
  const plate = new Path2D(bass
    ? "M2 35 Q0 -10 8 -10 L25 -10 V0 Q19 1 19 8 V18 H12 V35Z"
    : "M-19 34 Q-17 -7 -13 -10 Q9 -13 28 -18 Q29 -10 38 -10 V29 Q4 33 -19 34Z");
  const guard = ctx.createLinearGradient(-16, 0, 33, 24);
  guard.addColorStop(0, "#debe8d");
  guard.addColorStop(0.48, "#ffeac9");
  guard.addColorStop(1, "#fbe8c6");
  const pickup = new Path2D();
  pickup.roundRect(-16, bass ? 8 : -5, 10, bass ? 33 : 31, 3);
  const strings = new Path2D();
  const poles = new Path2D();
  const count = bass ? 4 : 6;
  for (let i = 0; i < count; i++) {
    const y = (bass ? 11 : 0) + i * 24 / (count - 1);
    strings.moveTo(bass ? -38 : -53, y);
    strings.lineTo(bass ? 72 : 55, y - 1);
    poles.moveTo(-9.5, y - 0.5);
    poles.arc(-11, y - 0.5, 1.5, 0, Math.PI * 2);
  }
  return { hand: makePickingHand(bass), wood, edge, body, plate, guard, pickup, poles, strings };
}

function playBridge(ctx: Context, rig: Rig, bass: boolean) {
  const b = rig.bridge!;
  ctx.save();
  ctx.clip(rig.arms[0]);
  ctx.fillStyle = "#211a18";
  ctx.fillRect(bass ? 204 : 248, 290, 80, 118);
  ctx.restore();
  ctx.save();
  ctx.translate(bass ? 230 : 278, bass ? 370 : 368);
  ctx.rotate(-0.38);
  ctx.fillStyle = b.wood;
  ctx.fill(b.body);
  ctx.strokeStyle = bass ? "#d4edcf" : "#4f260d";
  ctx.lineWidth = 1.2;
  ctx.stroke(b.edge);
  ctx.fillStyle = b.guard;
  ctx.fill(b.plate);
  ctx.fillStyle = bass ? "#211818" : "#ebcb97";
  ctx.fill(b.pickup);
  ctx.strokeStyle = bass ? "#110e0e" : "#684019";
  ctx.lineWidth = 1.6;
  ctx.stroke(b.pickup);
  ctx.fillStyle = bass ? "#544736" : "#80552b";
  ctx.fill(b.poles);
  ctx.strokeStyle = "#5931168c";
  ctx.lineWidth = bass ? 1.35 : 0.83;
  ctx.stroke(b.strings);
  ctx.translate(0, -0.75);
  ctx.strokeStyle = "#fff3d1bb";
  ctx.lineWidth = bass ? 0.82 : 0.6;
  ctx.stroke(b.strings);
  ctx.restore();
}

function play(ctx: Context, rig: Rig, id: Instrument, motion: BandMotion, turn?: TorsoTurn, light?: PlayerLight) {
  const { move } = motion;
  switch (id) {
    case "drums":
      playDrums(ctx, rig.kit!, motion, light);
      break;
    case "keys":
      playKeyboardHands(ctx, rig.hands!, rig.texture!, motion, turn, light);
      break;
    case "guitar":
    case "bass": {
      const bass = id === "bass";
      playFretHand(ctx, rig.fret!, rig.texture!, motion.travelL, motion.strings);
      playBridge(ctx, rig, bass);
      if (light) lacquer(ctx, light, motion, bass);
      if (!bass && move && move.sweep > 0 && move.sweep < 1 && rig.sleeve) {
        const angle = move.sweep * Math.PI * 2;
        const shoulder = 0.76 * (1 - Math.cos(angle));
        ctx.save();
        if (turn) {
          const shift = jointOffset(turn, 250, 222);
          // The elbow starts and ends on the instrument plane.
          const lift = .5 * (1 - Math.cos(angle));
          ctx.translate(lift * shift.x, lift * shift.y);
        }
        pivot(ctx, 250, 222, shoulder);
        ctx.save();
        ctx.clip(rig.body, "evenodd");
        ctx.fillStyle = rig.texture!;
        ctx.fill(rig.sleeve);
        ctx.restore();
        playPickingHand(ctx, rig.bridge!.hand, rig.texture!, rig.arms[0], motion, angle - shoulder);
        ctx.restore();
      } else playPickingHand(ctx, rig.bridge!.hand, rig.texture!, rig.arms[0], motion);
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
  ctx.globalAlpha = Math.min(1, power * 0.84);
  paintLightShaft(ctx, x, top, target, floor, width, color);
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
  ctx.fillStyle = "#292733";
  ctx.beginPath();
  ctx.moveTo(98, 630);
  ctx.lineTo(670, 630);
  ctx.lineTo(742, 696);
  ctx.lineTo(26, 696);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#343240";
  ctx.fillRect(26, 696, 716, 40);
  pool(ctx, "#05030c", 226, 660, 130, 24, .86);
  pool(ctx, "#05030c", 566, 656, 124, 25, .9);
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

// The piano and both rails of its X stand are a single foreground piece.
// Under the rails the atlas has no fabric, so carry the dark trouser folds
// through those narrow strips before painting the stand back over them.
function makeLegs(id: keyof typeof legMarks, shell: CanvasPattern | null) {
  const keys = id === "keys", bass = id === "bass";
  const stand = keys ? new Path2D(
    "M0 0H768V424L426 430L282 438L250 450H0Z"
    + "M235 433L332 427L338 445L325 453L493 658L467 660L294 446Z"
    + "M453 416H548V445L498 433L329 651L303 648L472 428Z"
    + "M0 618H768V768H0Z"
  ) : undefined;
  function leg(index: 0 | 1, thigh: string, shin: string, shoe?: string, fold?: string) {
    const mark = legMarks[id][index];
    return { mark, thigh: new Path2D(thigh), shin: new Path2D(shin),
      shoe: shoe && new Path2D(shoe), fold: fold && new Path2D(fold) };
  }
  const pair = keys ? [
    leg(0, "M284 434L356 431L321 520H259Z", "M206 516H330L304 631H185Z", undefined,
      "M290 439H321L340 473L330 494Z M281 433L334 432L329 452L284 447Z"),
    leg(1, "M350 429L425 427L446 489L451 511H386Z", "M390 507H489V621H390Z", undefined,
      "M438 469L453 487L404 551L457 619H441L394 565V524Z"),
  ] : bass ? [
    leg(0, "M184 408H312L298 443L272 535H167Z", "M131 531H276V674H232L216 663Q173 642 149 660H131Z",
      "M165 646L215 649L222 673H246V742H123V663L158 661Z"),
    leg(1, "M281 368H453V532H343L296 444Z", "M332 528H479V671Q451 655 409 681H332Z",
      "M398 660L449 657L458 671H513V745H378V682L386 676Z"),
  ] : [
    leg(0, "M208 406H342L327 438L304 530H205Z", "M160 526H305V679L213 663Q188 657 160 635Z",
      "M191 646L226 656V665H280V734H142V663L186 659Z"),
    leg(1, "M312 365H482V524H368L326 435Z", "M359 520H534V641Q456 677 359 670Z",
      "M421 658L468 653L481 663H540V750H359V671H420Z"),
  ];
  return { id, pair, stand, shell };
}

// The left and right edges of each fold meet on one horizontal line,
// even when the upper and lower leg project to different lengths.
function legPanel(ctx: Context, top: number, bottom: number, x: number, y: number, endX: number, endY: number) {
  const dx = (endX - x) / (bottom - top), dy = (endY - y) / (bottom - top);
  ctx.transform(1, 0, dx, 1 + dy, x - top * dx, y - top * dy);
}

function playLegs(ctx: Context, pose: Rig, motion: BandMotion) {
  const { id, pair, stand, shell } = pose.legs!;
  const stance = standingStance(id, motion);
  ctx.fillStyle = stand && shell ? shell : pose.texture!;
  for (let i = 0; i < 2; i++) {
    const { mark, thigh, shin, shoe, fold } = pair[i];
    const { hipX, hipY, kneeX, kneeY, ankleX, ankleY, angle } = i ? stance.right : stance.left;
    if (shoe) {
      ctx.save();
      pivot(ctx, mark.toe, mark.floor, angle);
      if (shell) ctx.fillStyle = shell;
      ctx.fill(shoe);
      ctx.restore();
    }
    ctx.save();
    legPanel(ctx, mark.knee, mark.cuff, kneeX, kneeY, ankleX, ankleY);
    ctx.fill(shin);
    if (fold) {
      ctx.clip(shin);
      ctx.fillStyle = "#251e1b";
      ctx.fill(fold);
    }
    ctx.restore();
    ctx.save();
    legPanel(ctx, mark.hip, mark.knee, hipX, hipY, kneeX, kneeY);
    ctx.clip(pose.base);
    ctx.fill(thigh);
    if (fold) {
      ctx.clip(thigh);
      ctx.fillStyle = "#251e1b";
      ctx.fill(fold);
    }
    ctx.restore();
  }
  if (stand) {
    ctx.clip(pose.base);
    ctx.clip(pose.body, "evenodd");
    ctx.clip(stand);
  }
}

// The lead runs from the moving jack to a point behind Sol's planted knee.
// Keep the bend slack through his dip instead of splitting it at the hip.
function bassCable(ctx: Context, motion: BandMotion) {
  const drop = motion.dip + motion.sink;
  const x = 303 - 125 * Math.cos(motion.lean) + motion.shift;
  const y = 421 - 125 * Math.sin(motion.lean) + drop;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x - 2, y + 28, 166 - drop * 0.7 + motion.shift, 506, 216 + motion.shift * 0.6, 509 + drop * 0.5);
  ctx.strokeStyle = "#131114";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = "#433429";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.translate(motion.shift, drop);
  ctx.beginPath();
  ctx.moveTo(210, 439);
  ctx.lineTo(275, 417);
  ctx.quadraticCurveTo(257, 481, 204, 486);
  ctx.closePath();
  ctx.fillStyle = "#161111";
  ctx.fill();
  ctx.restore();
}

function paintShirt(ctx: Context, pose: Rig, raised: boolean, base = false) {
  if (!base) for (const patch of pose.collar) {
    ctx.save();
    ctx.clip(patch.cut);
    ctx.translate(patch.x, patch.y);
    ctx.scale(patch.scaleX, patch.scaleY);
    ctx.fillStyle = pose.texture!;
    ctx.fillRect(0, 0, 768, 768);
    if (patch.shade) {
      ctx.fillStyle = `rgba(61, 12, 0, ${patch.shade})`;
      ctx.fillRect(0, 0, 768, 768);
    }
    ctx.restore();
  }
  ctx.save();
  ctx.clip(pose.body, "evenodd");
  if (pose.kit) ctx.clip(pose.kit.baseCut, "evenodd");
  if (pose.kit) ctx.clip(pose.kit.noSleeves, "evenodd");
  if (pose.noSticks) ctx.clip(pose.noSticks, "evenodd");
  if (pose.noSleeve && raised) {
    // The lifted sleeve reveals the side of the black shirt.
    ctx.fillStyle = "#221f20";
    ctx.fillRect(244, 217, 21, 107);
    ctx.clip(pose.noSleeve, "evenodd");
  }
  ctx.fillStyle = pose.texture!;
  ctx.fill(pose.torso);
  ctx.restore();
}

// Print the overlapping collar and shirt stencils once per lighting
// exposure. Keep the hands and instruments on their original planes.
function paintTurn(ctx: Context, pose: Rig, turn: TorsoTurn, raised: boolean) {
  const panels = pose.panels;
  const { base, edge, top } = panels;
  let print = raised ? panels.lifted : panels.rest;
  if (!print) {
    print = document.createElement("canvas");
    print.width = turn.radius * 2;
    print.height = turn.anchor - top;
    const ink = print.getContext("2d");
    if (!ink) return paintShirt(ctx, pose, raised);
    ink.translate(-edge, -top);
    paintShirt(ink, pose, raised);
    if (raised) panels.lifted = print;
    else panels.rest = print;
  }
  ctx.save();
  ctx.clip(base, "evenodd");
  paintShirt(ctx, pose, raised, true);
  ctx.restore();
  for (const side of ["left", "right"] as const) {
    ctx.save();
    ctx.transform(...turn[side].sleeve);
    ctx.clip(panels[side].arm);
    ctx.drawImage(print, edge, top);
    ctx.restore();
    ctx.save();
    ctx.transform(...turn[side].shoulder);
    ctx.clip(panels[side].chest);
    ctx.drawImage(print, edge, top);
    ctx.restore();
  }
}

function drawMusician(ctx: Context, atlas: HTMLImageElement, figure: Figure, pose: Rig, motion: BandMotion | null,
  light?: PlayerLight) {
  const cell = atlas.naturalWidth / 2;
  const [col, row] = PERFORMER_CELLS[figure.id];
  ctx.save();
  if (motion && pose.texture) {
    if (figure.id === "bass") bassCable(ctx, motion);
    if (pose.legs) playLegs(ctx, pose, motion);
    else {
      if (pose.kit && motion.footwork) {
        playPedals(ctx, pose.kit.pedals, motion.footwork);
        ctx.clip(pose.kit.pedals.foreground, "evenodd");
      }
      ctx.clip(pose.base);
      if (pose.kit) ctx.clip(pose.kit.baseCut, "evenodd");
      if (pose.kit) ctx.clip(pose.kit.noSleeves, "evenodd");
      ctx.clip(pose.body, "evenodd");
    }
  }
  const restingHands = pose.hands && !(motion && pose.texture);
  if (restingHands) clipRestingHands(ctx);
  if (!motion || !pose.texture || !pose.fret) ctx.drawImage(atlas, col * cell, row * cell, cell, cell, 0, 0, 768, 768);
  ctx.restore();
  if (restingHands) drawRestingKeys(ctx);
  if (motion && pose.texture) {
    ctx.save();
    const drop = motion.dip + motion.sink;
    if (pose.fret) ctx.translate(motion.shift, drop);
    if (pose.kit) {
      if (motion.footwork) playKnee(ctx, pose.kit.pedals, pose.texture, motion.footwork);
      ctx.translate(0, motion.chest);
    }
    pivot(ctx, figure.hip[0], figure.hip[1], motion.lean);
    const twist = activeTorso(figure.id, motion.twist);
    const raised = !!motion.move && motion.move.sweep > 0 && motion.move.sweep < 1;
    if (twist) paintTurn(ctx, pose, twist, raised);
    else paintShirt(ctx, pose, raised);
    if (pose.kit) playDrumShoulders(ctx, pose.kit, pose.texture, motion, twist);
    if (light) lightShoulders(ctx, figure.neck[0], figure.neck[1], motion.twist, light);
    ctx.save();
    if (twist) {
      const neck = jointOffset(twist, figure.neck[0], figure.neck[1]);
      ctx.translate(neck.x, neck.y);
    }
    ctx.translate(0, motion.headY);
    pivot(ctx, figure.neck[0], figure.neck[1], motion.nod);
    paintPortrait(ctx, figure.id, pose.head, pose.texture, motion.portrait, motion.turn, light);
    if (light) lightPortrait(ctx, figure.id, motion, light);
    ctx.restore();
    play(ctx, pose, figure.id, motion, twist, light);
    ctx.restore();
    if (pose.kit) playCymbals(ctx, pose.kit, pose.texture, motion, light);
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
    const turn = duo ? (actor === id ? 1 : -1 / .78) * (move?.light ?? 0) : 0;
    const motion: BandMotion = {
      turn, twist: turn * .8, strings: undefined, keysL: undefined, keysR: undefined,
      move, lean: move?.lean ?? 0, dip: move?.dip ?? 0, nod: (move?.nod ?? 0) + Math.sin(beat * Math.PI * 2) * 0.026,
      left: 0, right: 0, pick: 0, kick: 0, snare: 0, reboundL: 0, reboundR: 0,
      travelL: 0, travelR: 0, ringL: 0, ringR: 0, tom: 0, floorTom: 0, swing: 0,
      held: 0, impact: 0, follow: 0, feature: 0, headY: 0, chest: 0, drumPose: undefined,
      portrait: { time: t, beat, look: turn, audience: 0, thanks: null, focus: 0, gaze: 0, exhale: 0,
        expression: move?.light ?? 0, lag: (move?.nod ?? 0) * 2 },
      shift: move?.shift ?? 0, sink: 0,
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

// Keep the same articulation on the compact stage without moving its floor.
export function paintCompactPlayer(ctx: Context, atlas: HTMLImageElement, state: DrawState,
  beat: number, id: Instrument, x: number, y: number, size: number) {
  const i = FIGURES.findIndex(f => f.id === id);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 768, size / 768);
  drawMusician(ctx, atlas, FIGURES[i], getRig(ctx, atlas)[i], bandMotion(state, id, beat));
  ctx.restore();
}

// The larger venues carry a live video wall on the featured player's side.
// Render the same joints again at portrait scale so the picture never trails
// a strike. Reusing the atlas avoids a readback from the main stage canvas.
function liveWall(ctx: Context, atlas: HTMLImageElement, figure: Figure, pose: Rig, motion: BandMotion,
  tint: string, w: number, h: number, lights: number, light?: PlayerLight) {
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
  drawMusician(ctx, atlas, figure, pose, motion, light);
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
  exposure?: HTMLCanvasElement,
  room?: Truss,
  quality: StageQuality = "full",
  coverage?: Coverage,
) {
  const react = !state.reduced && state.feel.preset !== "calm" && state.t >= 0;
  const moving = react && (state.status === "playing" || state.status === "paused");
  const rig = getRig(ctx, atlas, exposure);
  const colors = tourColors(state.activeVenue?.id ?? "garage");
  // The top 6% includes the count-in lamps. The highways begin at 34.5%.
  // Uniformly scale each cell inside that space and keep each foot planted.
  const { lights } = state.feel;
  const lit = moving && lights > 0 && state.tour !== false && quality !== "performance";
  // The band can also be rendered on its own, without the back wall.
  let truss = lit ? room : undefined;
  if (lit && !truss) {
    const cue = concertCue(state.song, state.t, false, state.music);
    truss = tourTruss(state, cue, concertLighting(state, cue));
  }
  const focus = state.finale ? "band" : tourBandFocus(state.song, state.t, !lights || !moving);
  const solo = focus === "keys" || focus === "guitar";
  const feature = moving ? state.feature?.amount ?? 0 : 0;
  const chorus = focus === "band";
  const pulse = moving && !state.finale ? Math.exp(-6 * (beat % 1)) : 0;
  const accent = bandAccent(state);
  const opening = coverage?.kind === "ensemble" ? coverage.opening : undefined;
  const mix = opening?.mix ?? 0;
  const film = opening ? mix : coverage ? 1 : 0;
  // Pull down the back wall during solos, leaving the lanes untouched.
  if (lights) {
    const scrim = ctx.createLinearGradient(0, 0, 0, h * 0.41);
    scrim.addColorStop(0, "#070a1900");
    scrim.addColorStop(0.25, "#070a19");
    scrim.addColorStop(0.76, "#070a19");
    scrim.addColorStop(1, "#070a1900");
    ctx.save();
    const depth = solo ? 0.65 : focus === "break" ? 0.73 : 0.32 + feature * 0.22;
    ctx.globalAlpha = lights * (depth + (.94 - depth) * mix);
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
    const key = state.finale?.key ?? stageKey(coverage, figure.id);
    const waiting = opening?.[figure.id].shade ?? 0;
    // Hold both silhouettes while the light moves from the pickup to
    // the answer. Manual lenses keep the venue's ordinary specials.
    const featured = Math.max(coverage?.kind === "duet" ? 0 : (motion?.feature ?? 0) * (1 - mix), move, key);
    const lead = focus === figure.id;
    const { center, floor, size } = bandMark(w, h, figure.id);
    const noteLight = Math.max(attack, (motion?.held ?? 0) * 0.48);
    const color = colors[i % 2];
    const tint = lead ? (figure.id === "keys" ? "#ffe097" : "#8beaff") : color;
    const base = lead ? 1 : solo || focus === "break" ? 0.12 : chorus ? 0.79 : 0.43;
    const roomWash = base * (1 - feature) + 0.24 * feature;
    const wash = roomWash * (1 - mix) + .055 * mix + .76 * featured;
    const power = lights * (wash * (1 + pulse * (.24 - .16 * film)) + noteLight * (lead ? 0.6 : 0.28));
    if (waiting && lights) {
      // Keep a cool edge behind the players waiting to come in.
      pool(ctx, "#709bd4", center, floor - .52 * size, .44 * size, .58 * size, waiting * lights * .32);
    }
    if (key && lights) {
      // Soft tungsten backlight and a narrower, off-axis pool on the neck.
      const side = center < w / 2 ? -1 : 1;
      const y = floor - size * (drums ? .56 : .67);
      pool(ctx, "#ff9947", center + side * .085 * size, y, .41 * size, .49 * size, lights * key * .62);
      spotlight(ctx, center + side * size * .43, h * .027, center, floor, size * .34,
        "#ffcd87", key * lights * .66);
    }
    spotlight(ctx, w * figure.lamp / 1440, h * 32 / 790, center, floor, size * 0.38, tint, power);
    if (move && lights) {
      const lamp = center + (figure.lamp < 720 ? 1 : -1) * size * 0.66;
      spotlight(ctx, lamp, h * 0.04, center, floor, size * 0.45, MEMBERS[figure.id].color, 1.4 * move * lights);
    }
    const special = Math.max(lead ? (1 - film) * (1 - feature) : 0, featured);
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
    // Sample the lamp field in poster space, before a lens, crop or
    // wall magnification is applied. Leaning carries the face across it.
    let light: PlayerLight | undefined;
    if (truss && motion) {
      const reach = (figure.hip[1] - figure.neck[1]) * Math.sin(motion.lean);
      const dx = figure.neck[0] - 384 + motion.shift + reach;
      const dy = figure.neck[1] - 35 + motion.headY + (drums ? motion.chest : motion.dip + motion.sink);
      const row = (v: number) => (floor - (720 - v) * size / 768) * 790 / h + 110;
      light = playerLight(truss, (center + dx * size / 768) * 1440 / w, row(dy), row(drums ? 338 : 375),
        wash, special, ovation, key);
    }
    if (videoWall && motion?.feature && (state.activeVenue?.id === "world-arena" || state.activeVenue?.id === "amphitheater")) {
      liveWall(ctx, atlas, figure, pose, motion, tint, w, h, lights, light);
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
    if (waiting && lights) {
      paintInShadow(ctx, waiting * Math.min(1, lights * 1.18), quality === "performance", layer => {
        drawMusician(layer, atlas, figure, pose, motion, light);
        if (drums) drumLogo(layer, motion?.kick ?? 0, tint, lights);
      });
    } else {
      drawMusician(ctx, atlas, figure, pose, motion, light);
      if (drums) drumLogo(ctx, motion?.kick ?? 0, tint, lights);
    }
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
