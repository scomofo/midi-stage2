import type { Instrument } from "./types";
import type { PlayerLight } from "./performance-light";
import { lightProfile, orientHead, turnedEyes } from "./head-turn";
import { frontViews } from "./performer-assets";
import { eyeDrop, frontWeight, paintResponse, type acknowledge } from "./front-portrait";

export type PortraitMotion = {
  time: number;
  beat: number;
  look: number;
  expression: number;
  audience?: number;
  thanks?: ReturnType<typeof acknowledge>;
  focus?: number;
  gaze?: number;
  exhale?: number;
  lag: number;
};

type Context = CanvasRenderingContext2D;
type Landmark = readonly [x: number, y: number, length: number, angle: number];

// Positions in the 768-unit atlas cells. Eyes follow the slope of the
// painted lashes. Dex's far eye is hidden behind the bridge of his nose.
const faces: Record<Instrument, { eyes: Landmark[]; lips: Landmark; blink: number }> = {
  keys: { eyes: [[371.8, 190.2, 14.8, .43], [394.6, 198.8, 6.7, .4]], lips: [374.5, 216.7, 13, .19], blink: .4 },
  drums: { eyes: [[415.4, 238.3, 13.5, .43]], lips: [418.7, 262, 11.9, .14], blink: 3.2 },
  guitar: { eyes: [[338.7, 171, 11.6, .36], [361.8, 177.7, 6.8, .23]], lips: [338, 194.8, 14, .23], blink: 7.85 },
  bass: { eyes: [[330.7, 158.7, 13.4, .32], [355.6, 161.5, 5, -.38]], lips: [335, 184.6, 13.7, .09], blink: 5.1 },
};

function ease(t: number) {
  const v = Math.min(1, Math.max(0, t));
  return v * v * (3 - 2 * v);
}

// A brief close, slower opening, and occasional double blink. Sample
// absolute playback time so a cut, repeat or seek needs no stored state.
export function expressionAt(id: Instrument, motion: PortraitMotion) {
  const { time, beat, lag, look, expression } = motion;
  const offset = faces[id].blink;
  const cycle = (time + offset) % 14.6;
  const blink = (start: number) => ease((cycle - start) / .058) * ease((start + .19 - cycle) / .106);
  const closed = Math.max(blink(.92), blink(5.27), blink(5.56), blink(8.74), blink(12.51));
  const glance = ease(Math.abs(look) * 2);
  const effort = ease(expression);
  const instrument = ease((cycle - 7.8) / .4) * ease((9.45 - cycle) / .33);
  // Avoid interrupting a short exchange with a blink. A player can
  // briefly look along their own instrument between those exchanges.
  const focus = .64 * glance + .21 * effort + (.5 * (motion.audience ?? 0) + .38 * instrument) * (1 - glance);
  const breath = (beat + offset) % 9;
  const exhale = ease((breath - 6.9) / .43) * ease((8.64 - breath) / .9);
  const aim = Math.max(-1, Math.min(1, look + (motion.gaze ?? 0)));
  return {
    open: Math.min(1, focus + .65 * ease(motion.focus ?? 0)) * (1 - closed * (1 - glance)),
    gaze: .54 + aim * (aim < 0 ? .26 : .16),
    part: Math.min(1, .68 * effort + Math.max(.28 * exhale, .76 * (motion.exhale ?? 0))),
    smile: glance * effort,
    trail: Math.max(-1, Math.min(1, lag + .15 * look)),
  };
}
type Expression = ReturnType<typeof expressionAt>;

// Draw the small painted detail at the same resolution as the face,
// keeping its edges soft in a close-up. Reuse it for the foreshortened
// far eye. The original closed lash supplies the lower shadow.
let detail: Context | null = null;
function lids({ open, gaze }: Expression) {
  if (!detail) {
    const surface = document.createElement("canvas");
    surface.width = 20;
    surface.height = 12;
    detail = surface.getContext("2d");
    if (!detail) return;
  }
  const ctx = detail;
  ctx.clearRect(0, 0, 20, 12);
  ctx.save();
  ctx.translate(3, 6);
  ctx.scale(13, 13);
  const arch = .24 - open * .54;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(.55, arch, 1, 0);
  ctx.quadraticCurveTo(.6, .27, 0, 0);
  ctx.fillStyle = "#ddb793";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "#321810";
  ctx.beginPath();
  ctx.arc(gaze, -.012, .214, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#160d0b";
  ctx.beginPath();
  ctx.arc(gaze, -.023, .162, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f4d7b4";
  ctx.beginPath();
  ctx.arc(gaze - .069, -.015, .043, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-.085, -.09);
  ctx.quadraticCurveTo(.5, arch - .095, 1, 0);
  ctx.quadraticCurveTo(.52, arch + .064, -.085, -.09);
  ctx.fillStyle = "#23110c";
  ctx.fill();
  ctx.restore();
  return ctx.canvas;
}

function eyesAt(ctx: Context, eyes: Landmark[], pose: Expression) {
  const paint = lids(pose);
  if (!paint) return;
  for (const [i, [x, y, length, angle]] of eyes.entries()) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(length / 13, length / 13);
    ctx.globalAlpha *= ease(pose.open / .45) * (i ? .59 : .92);
    ctx.drawImage(paint, -3, -6);
    ctx.restore();
  }
}

function mouth(ctx: Context, [x, y, length, angle]: Landmark, { part, smile }: Expression) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(length, length);
  ctx.globalAlpha *= .66 * ease(part / .32);
  ctx.fillStyle = "#592017";
  ctx.beginPath();
  ctx.moveTo(-.06 * smile, -.116 * smile);
  ctx.bezierCurveTo(.18, .024, .72, -.12 * part, .97, .01 - .05 * smile);
  ctx.quadraticCurveTo(.36, .07 + .25 * part, -.06 * smile, -.116 * smile);
  ctx.fill();
  ctx.restore();
}

type Lock = { root: [number, number]; amount: number; cut: string; hair: string };

// Each movable lock overlaps the fixed hair on its inside edge. The
// hidden cut follows the outer silhouette, clear of skin and clothes.
const locks: Record<Instrument, Lock[]> = {
  drums: [
    {
      root: [407, 212], amount: .115,
      cut: "M348 150H483V205Q458 182 426 201Q394 208 378 201Q358 196 348 218Z",
      hair: "M348 150H483V212Q454 199 440 208Q405 221 381 212Q355 207 348 223Z",
    },
    {
      root: [449, 207], amount: .19,
      cut: "M451 198Q461 204 483 209V248H450Q462 220 451 198Z",
      hair: "M453 192L483 204V247H443Q449 227 443 221Z",
    },
  ],
  keys: [
    {
      root: [333, 158], amount: .125,
      cut: "M296 150Q323 163 340 146Q319 178 330 203Q332 212 335 219L296 227Z",
      hair: "M296 141Q329 168 341 139L343 221Q329 212 313 219L296 223Z",
    },
    {
      root: [415, 176], amount: .133,
      cut: "M406 162Q418 173 432 171V241H392Q411 228 411 204Q413 192 406 162Z",
      hair: "M403 160H432V240L385 237Q399 228 401 204Q406 188 403 160Z",
    },
  ],
  guitar: [
    {
      root: [296, 145], amount: .132,
      cut: "M240 130Q284 145 305 134Q292 140 289 153Q285 170 265 178Q251 182 240 195Z",
      hair: "M240 118H307L305 169Q282 182 267 189Q256 192 255 196Q256 184 240 191Z",
    },
    {
      root: [383, 143], amount: .133,
      cut: "M378 126L416 138V227Q399 214 391 198Q383 188 389 176Q394 156 378 126Z",
      hair: "M378 123Q399 139 416 128V214Q397 217 393 226L395 218Q390 223 381 224Q386 205 373 199Q382 171 378 123Z",
    },
  ],
  bass: [],
};

function makeHair(id: Instrument) {
  const fixed = new Path2D();
  fixed.rect(0, 0, 768, 768);
  const strands = locks[id].map(({ cut, hair, root, amount }) => {
    fixed.addPath(new Path2D(cut));
    return { path: new Path2D(hair), root, amount };
  });
  return { strands, fixed };
}

const hair = new WeakMap<Path2D, ReturnType<typeof makeHair>>();

export function paintPortrait(ctx: Context, id: Instrument, head: Path2D, texture: CanvasPattern, motion: PortraitMotion | null, turn = 0, light?: PlayerLight) {
  ctx.fillStyle = texture;
  if (!motion) return ctx.fill(head);
  if (turn) {
    ctx.save();
    const turned = orientHead(ctx, id, head, texture, turn, light);
    const local = turn < -.5
      ? { ...motion, look: -motion.look, gaze: -(motion.gaze ?? 0), lag: -motion.lag } : motion;
    if (turned) {
      const pose = expressionAt(id, local);
      if (frontViews()) {
        if (turn === -.5 && motion.thanks) paintResponse(ctx, id, motion.thanks);
        const front = frontWeight(1 + 2 * turn);
        ctx.translate(0, -eyeDrop[id] * front);
        ctx.globalAlpha *= 1 - front;
      }
      if (pose.open > .06) eyesAt(ctx, turnedEyes(id, turn, faces[id].eyes[0]), pose);
    } else {
      paintFace(ctx, id, head, local);
      if (light) lightProfile(ctx, id, head, texture, light, turn < -.5);
    }
    ctx.restore();
  } else {
    paintFace(ctx, id, head, motion);
    if (light) lightProfile(ctx, id, head, texture, light, false);
  }
}

function paintFace(ctx: Context, id: Instrument, head: Path2D, motion: PortraitMotion) {
  const pose = expressionAt(id, motion);
  if (locks[id].length && Math.abs(pose.trail) > .002) {
    let rig = hair.get(head);
    if (!rig) {
      rig = makeHair(id);
      hair.set(head, rig);
    }
    for (const { root: [x, y], path, amount } of rig.strands) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-pose.trail * amount);
      ctx.translate(-x, -y);
      ctx.fill(path);
      ctx.restore();
    }
    ctx.save();
    ctx.clip(rig.fixed, "evenodd");
    ctx.fill(head);
    ctx.restore();
  } else ctx.fill(head);
  const { eyes, lips } = faces[id];
  if (pose.open > .06) eyesAt(ctx, eyes, pose);
  if (pose.part > .01) mouth(ctx, lips, pose);
}
