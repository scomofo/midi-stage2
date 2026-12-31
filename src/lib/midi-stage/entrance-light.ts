// Grade the assembled figure once, after the limbs, sticks and kit have
// occluded one another. Fading each part separately exposes the joints.
// Reuse one surface for all four players, only during the opening wide.
type Context = CanvasRenderingContext2D;
const layers = new WeakMap<Context, Context>();

export function paintInShadow(ctx: Context, shade: number, compact: boolean, draw: (layer: Context) => void) {
  let layer = layers.get(ctx);
  if (!layer) {
    const canvas = document.createElement("canvas");
    const ink = canvas.getContext("2d");
    if (!ink) return draw(ctx);
    layers.set(ctx, ink);
    layer = ink;
  }
  // Include the stick lift and trailing cables outside a 768-unit cell.
  const span = 960;
  // The drum cell is smaller. Keep the larger backing store between
  // players so the canvas isn't resized twice on every frame.
  const size = Math.min(compact ? 224 : 960, Math.max(128, Math.ceil(Math.abs(ctx.getTransform().a) * span)));
  if (layer.canvas.width < size || layer.canvas.height < size) {
    layer.canvas.width = layer.canvas.height = size;
  }
  layer.clearRect(0, 0, size, size);
  layer.save();
  layer.scale(size / span, size / span);
  layer.translate(96, 96);
  draw(layer);
  layer.restore();

  layer.save();
  layer.globalCompositeOperation = "source-atop";
  layer.globalAlpha = shade;
  const blue = layer.createLinearGradient(0, 0, 0, size);
  blue.addColorStop(0, "#22385792");
  blue.addColorStop(.3, "#091227e9");
  blue.addColorStop(1, "#030616fa");
  layer.fillStyle = blue;
  layer.fillRect(0, 0, size, size);
  layer.restore();
  ctx.drawImage(layer.canvas, 0, 0, size, size, -96, -96, span, span);
}
