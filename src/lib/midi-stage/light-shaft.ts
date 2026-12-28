// A fixed aperture, a soft penumbra and a bright central shaft scattered by
// haze. Build the falloff once, then tint only for the finite stage palette.
// Never key this cache by position, intensity or an interpolated cue color.
const width = 96;
const height = 144;
const shafts = new Map<string, HTMLCanvasElement>();
let falloff: Uint8ClampedArray | undefined;

function lightFalloff() {
  const alpha = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++) {
    const depth = y / (height - 1);
    const radius = 0.065 + 0.935 * depth;
    const range = 1 - depth;
    for (let x = 0; x < width; x++) {
      const angle = ((x + 0.5) * 2 / width - 1) / radius;
      const r2 = angle * angle;
      // A little structure along the ray makes the light read as air, without
      // moving noise or a wall-clock animation during pauses.
      const veil = 0.94 + 0.04 * Math.cos(18 * angle) + 0.02 * Math.cos(47 * angle);
      const focus = 0.63 * Math.exp(-4.1 * r2 * r2) + 0.37 * Math.exp(-10 * r2);
      alpha[y * width + x] = 255 * veil * focus * range;
    }
  }
  return alpha;
}

function shaftTexture(ctx: CanvasRenderingContext2D, tint: string) {
  const stored = shafts.get(tint);
  if (stored) return stored;
  const surface = ctx.canvas.ownerDocument.createElement("canvas");
  surface.width = width;
  surface.height = height;
  const brush = surface.getContext("2d")!;
  const pixels = brush.createImageData(width, height);
  const color = parseInt(tint.slice(1), 16);
  const alpha = falloff ??= lightFalloff();
  for (let i = 0; i < alpha.length; i++) {
    const offset = 4 * i;
    pixels.data[offset] = color >> 16;
    pixels.data[offset + 1] = (color >> 8) & 255;
    pixels.data[offset + 2] = color & 255;
    pixels.data[offset + 3] = alpha[i];
  }
  brush.putImageData(pixels, 0, 0);
  shafts.set(tint, surface);
  return surface;
}

/** Project the lens and foot of a shaft onto the same horizontal planes
 * as the truss and stage. A reversed vertical scale gives a floor uplight. */
export function paintLightShaft(ctx: CanvasRenderingContext2D, x: number, y: number,
  endX: number, endY: number, spread: number, tint: string) {
  const radius = spread * 1.26;
  ctx.save();
  ctx.transform(2 * radius, 0, endX - x, endY - y, x - radius, y);
  ctx.drawImage(shaftTexture(ctx, tint), 0, 0, 1, 1);
  ctx.restore();
}
