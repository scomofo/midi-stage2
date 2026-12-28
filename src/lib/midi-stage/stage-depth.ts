import { bandMark } from "./cinematic-stage";
import { PERFORMER_CELLS } from "./performer-assets";
import { tourColors } from "./tour-art";

type Context = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;

// A camera push changes apparent size faster at the stage lip than at the
// back wall. Work relative to the existing lens so the band keeps its marks.
// Keep the horizon anchored at the shoes and never sample beyond the room.
export function depthPlane(zoom: number, pivot: number, distance: "wall" | "lip", topInset = 1) {
  const scale = distance === "wall" ? 0.62 + 0.38 / zoom : 1 + Math.min(0.055, (zoom - 1) * 0.32);
  return { scale, x: (1 - scale) * pivot, y: Math.min(topInset, (1 - scale) * 0.342) };
}

export function projectPlane(ctx: Context, w: number, h: number, zoom: number, pivot: number, distance: "wall" | "lip", topInset?: number) {
  if (zoom === 1) return;
  const plane = depthPlane(zoom, pivot, distance, topInset);
  ctx.translate(w * plane.x, h * plane.y);
  ctx.scale(plane.scale, plane.scale);
}

function shape(ctx: Context, path: string, color: Paint, edge?: string) {
  const outline = new Path2D(path);
  ctx.fillStyle = color;
  ctx.fill(outline);
  if (edge) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = edge;
    ctx.stroke(outline);
  }
}

function shade(ctx: Context, x: number, y: number, rx: number, ry: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, "#02020b");
  shadow.addColorStop(0.62, "#030410aa");
  shadow.addColorStop(1, "#03041800");
  ctx.fillStyle = shadow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

// Compact foldback wedges with recessed handles, punched grilles, feet and
// chromed corners. The drawing is cached at display resolution, not animated.
function wedge(ctx: Context, x: number, y: number, scale: number, tint: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  shade(ctx, 3, 4, 89, 11);
  const shell = ctx.createLinearGradient(0, -48, 0, 0);
  shell.addColorStop(0, "#394155");
  shell.addColorStop(0.19, "#242939");
  shell.addColorStop(1, "#090a12");
  shape(ctx, "M-52 -36L-27 -47L45 -40L55 -9L45 0L-54 -6Z", shell, "#0a0b10");
  shape(ctx, "M-52 -36L-27 -47L45 -40L22 -31Z", "#151927", tint + "a6");
  shape(ctx, "M-45 -36L-26 -44L34 -39L20 -34Z", "#03060c");
  shape(ctx, "M-53 -35L23 -29L43 -1L-55 -5Z", "#070a12", "#404854");
  shape(ctx, "M25 -29L44 -38L54 -10L45 -2Z", "#171c28", "#373741");
  shape(ctx, "M30 -26L43 -32L46 -24L36 -19Z", "#070811");
  ctx.save();
  ctx.transform(1, 0.065, 0.34, 1, -46, -31);
  ctx.fillStyle = "#1d2331";
  ctx.fillRect(0, 0, 66, 20);
  ctx.fillStyle = "#070b12";
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 18; col++) ctx.fillRect(1 + col * 3.6 + row % 2, 1 + row * 3.3, 2, 2);
  }
  ctx.fillStyle = "#e0cfab";
  ctx.fillRect(28, 16, 10, 2.5);
  ctx.restore();
  shape(ctx, "M-53 -35L23 -30L26 -27L-53 -33Z", tint + "bc");
  for (const [x, y] of [[-52,-36], [23,-30], [44,-39], [43,-3], [-53,-8]]) {
    ctx.fillStyle = "#787987";
    ctx.fillRect(x - 2, y, 5, 2.4);
    ctx.fillStyle = "#dce7f5";
    ctx.fillRect(x - 2, y, 2, 1);
  }
  ctx.restore();
}

function lead(ctx: Context, line: string, hue: string) {
  const path = new Path2D(line);
  ctx.lineWidth = 3.6;
  ctx.strokeStyle = "#02040aaf";
  ctx.stroke(path);
  ctx.save();
  ctx.translate(0, -1.6);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = hue + "66";
  ctx.stroke(path);
  ctx.restore();
}

function pedalboard(ctx: Context, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(1, -0.045, 0.26, 0.53, 0, 0);
  shade(ctx, 0, 7, 64, 22);
  ctx.fillStyle = "#060711";
  ctx.fillRect(-44, -12, 88, 34);
  ctx.fillStyle = "#414151";
  ctx.fillRect(-44, -13, 88, 26);
  ["#ad4026", "#e5c86c", "#4872ac", "#343848"].forEach((box, i) => {
    const px = -40 + i * 21;
    ctx.fillStyle = box;
    ctx.fillRect(px, -18, 17, 27);
    ctx.fillStyle = "#171722";
    ctx.fillRect(px + 2, -4, 13, 10);
    for (const dx of [2, 7, 12]) ctx.fillRect(px + dx, -21, 3, 8);
    ctx.fillStyle = i === 1 ? "#b3ffad" : "#d5dee2";
    ctx.fillRect(px + 7, -9, 3, 3);
  });
  ctx.restore();
}

// The touring set has a physical foreground separate from the club wall.
// Limit the allocation to the strip from just below the shoes to the lip.
const top = 265, height = 79, width = 1440;
export function createApron(id: string, pixels: number) {
  const surface = document.createElement("canvas");
  surface.width = Math.min(2880, Math.max(1440, Math.ceil(pixels)));
  surface.height = Math.ceil(height * surface.width / width);
  const ctx = surface.getContext("2d")!;
  ctx.scale(surface.width / width, surface.height / height);
  ctx.translate(0, -top);
  const colors = tourColors(id);
  for (const side of [0, 1]) {
    const hue = colors[side];
    ctx.save();
    if (side) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    lead(ctx, "M115 267C157 304 238 278 299 303S415 295 434 315C477 359 283 318 265 322Q231 333 223 313", hue);
    lead(ctx, "M479 272C509 290 553 283 556 292C567 308 462 310 444 299C417 278 407 322 371 317", hue);
    ctx.fillStyle = "#cec5ac99";
    ctx.fillRect(336, 303, 7, 10);
    ctx.fillRect(272, 315, 6, 12);
    if (side) pedalboard(ctx, 502, 294);
    else {
      // A set list taped next to the keyboard stand.
      ctx.save();
      ctx.transform(1, 0.07, -0.3, 0.58, 352, 278);
      ctx.fillStyle = "#c5b89e";
      ctx.fillRect(0, 0, 31, 40);
      ctx.fillStyle = "#393547";
      for (let i = 0; i < 7; i++) ctx.fillRect(5, 6 + i * 4.6, 20 - (i % 3) * 3, 1.5);
      ctx.fillRect(9, -3, 13, 6);
      ctx.restore();
    }
    wedge(ctx, 215, 322, id === "garage" ? 0.9 : 1.05, hue);
    wedge(ctx, 461, 332, 0.84, hue);
    if (id === "world-arena") wedge(ctx, 93, 315, 0.84, hue);
    ctx.restore();
  }
  return surface;
}

export function paintApron(ctx: Context, apron: HTMLCanvasElement, w: number, h: number, zoom: number, pivot: number) {
  ctx.save();
  projectPlane(ctx, w, h, zoom, pivot, "lip");
  ctx.drawImage(apron, 0, h * top / 790, w, h * height / 790);
  ctx.restore();
}

// Reflect only the planted lower legs. Fade before the moving knees and the
// monitor cabinets. The riser occludes the drummer's feet.
export function createFootprints(atlas: HTMLImageElement, w: number, h: number) {
  const surface = document.createElement("canvas");
  surface.width = 1440;
  surface.height = 80;
  const ctx = surface.getContext("2d")!;
  ctx.scale(1440 / w, 790 / h);
  ctx.translate(0, -h * 0.31);
  const cell = atlas.naturalWidth / 2;
  for (const id of ["keys", "guitar", "bass"] as const) {
    const [col, row] = PERFORMER_CELLS[id];
    const { center, floor, size } = bandMark(w, h, id);
    ctx.save();
    ctx.translate(center, floor - size * (id === "keys" ? 0.045 : 0.012));
    ctx.transform(1, 0, (center / w - 0.5) * -0.32, -0.73, 0, 0);
    ctx.drawImage(atlas, col * cell, (row + 0.68) * cell, cell, 0.27 * cell,
      -size / 2, -size * (0.9375 - 0.68), size, 0.27 * size);
    ctx.restore();
  }
  ctx.resetTransform();
  ctx.globalCompositeOperation = "destination-in";
  const falloff = ctx.createLinearGradient(0, 19, 0, 72);
  falloff.addColorStop(0, "#ffffffb0");
  falloff.addColorStop(0.52, "#ffffff36");
  falloff.addColorStop(1, "#ffffff00");
  ctx.fillStyle = falloff;
  ctx.fillRect(0, 0, surface.width, surface.height);
  return surface;
}
