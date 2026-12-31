import type { Instrument } from "./types";
import type { PlayerLight } from "./performance-light";
import { faceSize } from "./front-portrait";

type Context = CanvasRenderingContext2D;
const radius = faceSize / 2;
const profiles = new WeakMap<CanvasPattern, HTMLCanvasElement>();

// Register the profile once at the same scale as the projected views.
// The profile itself is still drawn directly with the moving eyes and hair.
export function profileLight(ctx: Context, id: Instrument, cut: Path2D, texture: CanvasPattern,
  x: number, y: number, light: PlayerLight, mirror: boolean) {
  let image = profiles.get(texture);
  if (!image) {
    image = document.createElement("canvas");
    image.width = image.height = faceSize;
    const ink = image.getContext("2d", { willReadFrequently: true });
    if (!ink) return;
    ink.translate(radius - x, radius - y);
    ink.fillStyle = texture;
    ink.fill(cut);
    profiles.set(texture, image);
  }
  ctx.save();
  ctx.translate(x, y);
  portraitLight(ctx, id, image, light, mirror);
  ctx.restore();
}

// Separate incident light from the artwork. A bright curl reflects more
// than the recess between locks. The outline facing the lamp catches a
// narrow glancing band. Skin gets a broad, softer response near the cheek.
export function reflection(id: Instrument, data: Uint8ClampedArray, output: Uint8ClampedArray,
  side: number, tint: string) {
  const rgb = parseInt(tint.slice(1), 16);
  const breadth = id === "bass" ? 34 : id === "guitar" ? 53 : 44;
  const alpha = (x: number, y: number) => x < 0 || x >= faceSize || y < 0 ? 0 : data[4 * (y * faceSize + x) + 3] / 255;
  for (let y = 0; y < faceSize; y++) {
    const elevation = (radius - y) / breadth;
    for (let x = 0; x < faceSize; x++) {
      const i = 4 * (y * faceSize + x);
      if (!data[i+3]) continue;
      const luma = (data[i] + 2 * data[i+1] + data[i+2]) / 1020;
      const approach = ((x - radius) * side / breadth + elevation * .53);
      const incidence = Math.max(0, Math.min(1, .29 + .68 * approach));
      const rim = 1 - .58 * alpha(x + side * 2, y - 2) - .29 * alpha(x + side * 5, y - 4)
        - .13 * alpha(x + side * 10, y - 7);
      const hair = Math.min(1, Math.max(0, (elevation + .25) * 2.5));
      const gloss = (.28 + .72 * hair) * (1 - Math.exp(-5 * luma));
      const response = incidence * incidence * (.21 + .66 * gloss) + rim * (.28 + incidence * .33);
      output[i+3] = data[i+3] * Math.min(.86, response);
      output[i] = rgb >> 16;
      output[i+1] = (rgb >> 8) & 255;
      output[i+2] = rgb & 255;
    }
  }
}

function reflect(id: Instrument, source: Uint8ClampedArray, side: number, tint: string) {
  const surface = document.createElement("canvas");
  surface.width = surface.height = faceSize;
  const ctx = surface.getContext("2d");
  if (!ctx) return;
  const pixels = ctx.createImageData(faceSize, faceSize);
  reflection(id, source, pixels.data, side, tint);
  ctx.putImageData(pixels, 0, 0);
  return surface;
}

const prints = new WeakMap<HTMLCanvasElement, ReturnType<typeof develop>>();

function develop(id: Instrument, source: Uint8ClampedArray, left: string, right: string) {
  return { left, right, a: reflect(id, source, -1, left), b: reflect(id, source, 1, right) };
}

// Each signed view is immutable. Resolve its two reflectance maps only
// once, then dim them independently as the lighting crosses the player.
export function portraitLight(ctx: Context, id: Instrument, image: HTMLCanvasElement, light: PlayerLight, mirror: boolean) {
  const left = mirror ? light.fill : light.edge;
  const right = mirror ? light.edge : light.fill;
  let pair = prints.get(image);
  if (!pair || pair.left !== left || pair.right !== right) {
    const source = image.getContext("2d")?.getImageData(0, 0, faceSize, faceSize);
    if (!source) return;
    pair = develop(id, source.data, left, right);
    prints.set(image, pair);
  }
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * (mirror ? light.right : light.left);
  if (pair.a) ctx.drawImage(pair.a, -radius, -radius);
  ctx.globalAlpha = alpha * (mirror ? light.left : light.right);
  if (pair.b) ctx.drawImage(pair.b, -radius, -radius);
  ctx.globalAlpha = alpha;
}
