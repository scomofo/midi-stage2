import { tourColors } from "./tour-art";

// The original atlas doubles as a silhouette. Offset its alpha toward the
// shadow side, leaving a coloured rim on edges that face each bank of lamps.
// This is done on a change of room, never in the per-joint animation loop.
function expose(atlas: HTMLImageElement, venue: string, lights: number) {
  const size = atlas.naturalWidth;
  const makeSurface = () => {
    const surface = document.createElement("canvas");
    surface.width = surface.height = size;
    return surface;
  };
  const print = makeSurface();
  const output = print.getContext("2d");
  const mask = makeSurface();
  const edge = mask.getContext("2d");
  if (!edge || !output) return;
  output.drawImage(atlas, 0, 0);
  output.globalCompositeOperation = "source-atop";
  const strength = lights * (venue === "garage" ? 0.68 : venue === "music-hall" ? 0.8 : 1);
  const colors = tourColors(venue);
  for (const side of [0, 1]) {
    // The near edge catches a narrow key light. Behind it a softer colour
    // falls off across the shoulder. Keep enough contrast in the faces.
    const tint = colors[side];
    // Downsample the broad fill masks to soften the transition into skin
    // and fabric. Reserve native resolution for the narrow edge highlight.
    for (const [radius, opacity, divisor] of [[14, 0.084, 8], [6, 0.18, 4], [2, 0.34, 1]]) {
      const span = Math.ceil(size / divisor);
      const offset = radius * span / 1536;
      edge.globalCompositeOperation = "source-over";
      edge.fillStyle = tint;
      edge.fillRect(0, 0, span, span);
      edge.globalCompositeOperation = "destination-out";
      edge.drawImage(atlas, side ? -offset : offset, offset * (side ? 0.3 : 0.8), span, span);
      output.globalAlpha = strength * opacity;
      output.drawImage(mask, 0, 0, span, span, 0, 0, size, size);
    }
  }
  mask.width = 0;
  return print;
}

// The exposure is immutable. Re-entering a matching room in the film can
// reuse the live texture and its path rig. Bound this to the latest match
// per decoded image, even when the player visits all five venues.
const recent = new WeakMap<HTMLImageElement, { id: string; level: number; image: HTMLCanvasElement }>();

export class VenueRim {
  private source?: HTMLImageElement;
  private venue?: string;
  private level = 0;
  private image?: HTMLCanvasElement;

  texture(atlas: HTMLImageElement, id: string, lights: number) {
    const level = Math.round(lights * 4) / 4;
    if (!level) return;
    if (atlas !== this.source || id !== this.venue || level !== this.level) {
      const cached = recent.get(atlas);
      if (cached?.id === id && cached.level === level) this.image = cached.image;
      else {
        this.image = expose(atlas, id, level);
        if (this.image) recent.set(atlas, { id, level, image: this.image });
      }
      this.level = level;
      this.source = atlas;
      this.venue = id;
    }
    return this.image;
  }
}
