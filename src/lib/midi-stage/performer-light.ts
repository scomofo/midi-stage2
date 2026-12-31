import { headOrientation } from "./head-turn";
import type { BandMotion } from "./band-motion";
import type { PlayerLight } from "./performance-light";
import type { Instrument } from "./types";

type Context = CanvasRenderingContext2D;

// Local falloffs sit on the animated joint, never on the background.
// Apply before the next limb so an arm or stick can cross the lit face.
const falloffs = new Map<string, HTMLCanvasElement>();

function patch(ctx: Context, x: number, y: number, w: number, h: number, tint: string, energy: number, tilt = 0) {
  if (energy < .004) return;
  let image = falloffs.get(tint);
  if (!image) {
    const brush = document.createElement("canvas").getContext("2d");
    if (!brush) return;
    image = brush.canvas;
    image.width = image.height = 96;
    const g = brush.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, tint);
    g.addColorStop(.42, tint + "90");
    g.addColorStop(1, tint + "00");
    brush.fillStyle = g;
    brush.fillRect(0, 0, 96, 96);
    falloffs.set(tint, image);
  }
  ctx.save();
  ctx.translate(x, y);
  if (tilt) ctx.rotate(tilt);
  ctx.globalAlpha *= Math.min(1, energy);
  ctx.drawImage(image, -w, -h, w * 2, h * 2);
  ctx.restore();
}

export function lightPortrait(ctx: Context, id: Instrument, motion: BandMotion, light: PlayerLight) {
  const { x, y, facing } = headOrientation(id, motion.turn);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-motion.nod - motion.lean);
  // The moving chin shades the shirt underneath. Keep the facial fill
  // narrow enough to leave the eye sockets and lip line in shadow.
  patch(ctx, facing * 9, 46, 38, 16, "#180c22", light.shade);
  patch(ctx, 20 * facing, 13, 25, 27, light.warmth, .11 * light.key);
  if (light.tungsten) patch(ctx, -18 * facing, -4, 23, 44, light.warmth, .23 * light.tungsten);
  ctx.restore();
}

export function lightShoulders(ctx: Context, x: number, y: number, twist: number, light: PlayerLight) {
  const { left, right, edge, fill } = light;
  if (light.tungsten) {
    const side = left > right ? -1 : 1;
    patch(ctx, x + side * 57, y + 36, 31, 55, light.warmth, light.tungsten * .38, -.52 * side);
  }
  patch(ctx, x - 56, y + 46, 34, 66, edge, left * (.235 - .09 * twist), .46);
  patch(ctx, x + 54, y + 45, 35, 65, fill, right * (.258 + .1 * twist), -.41);
}

// Brushed brass sends a moving fan back to the camera. It rocks with
// the cymbal, and the reflection crosses the grooves as the plate tips.
export function brass(ctx: Context, light: PlayerLight, ring: number, crash: boolean) {
  const { glint, direction, edge, fill, warmth } = light;
  const swing = (crash ? -1 : 1) * ring;
  const u = Math.tanh(direction + 1.95 * swing);
  const energy = glint * (.83 + .6 * Math.abs(ring));
  ctx.save();
  ctx.translate(crash ? 613 : 209, crash ? 332 : 345);
  ctx.rotate(crash ? -.054 : .29);
  const w = crash ? 74 : 90;
  const h = crash ? 9 : 19;
  ctx.beginPath();
  ctx.ellipse(0, 0, w, h, 0, 0, 2 * Math.PI);
  ctx.clip();
  patch(ctx, -40, -4, 79, h * 1.8, edge, .51 * energy);
  patch(ctx, 49, 1, 65, h * 1.6, fill, .55 * energy);
  patch(ctx, w * u * .84, 1, 19, h * 2.1, warmth, .88 * energy, u * -.43);
  patch(ctx, w * u * .84, 2, 4.2, h * 1.7, "#fffae8", .75 * energy, u * -.43);
  patch(ctx, w * u * .84, h * .66, 45, 2.3, "#fff6da", energy);
  ctx.restore();
}

// Starting on the thumb, follow the moving wrist back toward the elbow.
// The caller clips the light to the continuous outline of the arm.
export function forearmLight(ctx: Context, light: PlayerLight, hand: number, angle: number, reach: number) {
  const tint = hand ? light.fill : light.edge;
  const energy = hand ? light.right : light.left;
  patch(ctx, -4, -13, 19, 11, tint, .55 * energy);
  ctx.translate(-19, 0);
  ctx.rotate(angle);
  patch(ctx, -reach * .63, -14, reach, 14, tint, .58 * energy);
  patch(ctx, -reach * .69, -16, reach * .72, 4, tint, .6 * energy);
  patch(ctx, -reach * .72, 9, reach * .68, 9, light.warmth, .14 * light.key);
}

export function tomRim(ctx: Context, light: PlayerLight) {
  const x = 507 + 48 * light.direction;
  const y = 378 + .002 * (x - 525) ** 2;
  patch(ctx, 472, 385, 44, 9, light.edge, .42 * light.left, -.29);
  patch(ctx, 546, 378, 25, 8, light.fill, .45 * light.right, .13);
  patch(ctx, x, y, 8, 10, "#fffde0", light.glint, -.14);
  patch(ctx, x, y - 2, 28, 1.8, light.warmth, light.glint, .004 * (x - 525));
}

export function lacquer(ctx: Context, light: PlayerLight, motion: BandMotion, bass: boolean) {
  const { direction, glint, edge, fill, warmth } = light;
  const angle = motion.lean * 5 + motion.twist * .65;
  const u = Math.tanh(direction + angle);
  const x = bass ? 230 : 278;
  const y = bass ? 370 : 368;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.38);
  patch(ctx, -54, 21, 53, 66, edge, .32 * light.left);
  patch(ctx, -48 + 32 * u, 28, 19, 51, warmth, .42 * glint, .29);
  patch(ctx, -48 + 32 * u, 26, 4, 42, "#fff8cd", .48 * glint, .29);
  patch(ctx, 65 + 46 * u, 13, 75, 19, fill, .49 * glint);
  patch(ctx, -9, bass ? 24 : 9, 5, 24, "#fffadb", glint * (.51 + .38 * motion.impact));
  ctx.restore();
}

export function keyLight(ctx: Context, light: PlayerLight, motion: BandMotion) {
  const { direction, glint, edge, fill, warmth } = light;
  const x = 365 + direction * 136;
  patch(ctx, 232, 408, 72, 22, edge, .4 * light.left);
  patch(ctx, 517, 389, 75, 22, fill, .42 * light.right);
  patch(ctx, x, 404 - .055 * (x - 365), 19, 26, warmth, .54 * glint, .43);
  patch(ctx, x, 391 - .055 * (x - 365), 92, 3, "#ffffeb", .9 * glint, -.055);
  // Contact shadows follow both wrists, including lifted notes.
  patch(ctx, 342 + motion.travelL * 25, 384, 28, 8, "#240f26", .32 * light.key * (1 - motion.left));
  patch(ctx, 456 + motion.travelR * 18, 378, 28, 8, "#240f26", .32 * light.key * (1 - motion.right));
}
