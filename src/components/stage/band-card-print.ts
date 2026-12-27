import { MEMBERS, PORTRAITS } from "@/lib/midi-stage/bandmates";
import { PERFORMER_CELLS } from "@/lib/midi-stage/performer-assets";
import type { Instrument } from "@/lib/midi-stage/types";

type Context = CanvasRenderingContext2D;
const ink = "#13131d";
const paper = "#fff1d4";
const display = '800 152px "Syne", sans-serif';
const logo = '800 34px "Syne", sans-serif';
const label = '600 28px "IBM Plex Mono", monospace';
const track = '700 44px "IBM Plex Sans", sans-serif';

// Each signature is drawn in its own hand on a 500 × 200 patch of the print.
const signatures: Record<Instrument, string> = {
  keys: `
    M8 143 Q44 93 102 19 Q90 78 83 137 Q123 72 179 13
    C146 105 141 166 177 126 L212 85
    C190 125 185 158 237 109 L258 84 L233 138
    C252 108 297 51 297 89 Q296 101 284 97
    M362 94 C359 52 275 119 298 137 Q313 147 364 84
    C335 138 347 161 428 100 M226 55 l6 -10
    M415 51 C399 2 370 44 416 80 C472 43 457 11 415 51
    M39 187 Q242 143 484 161 Q293 169 212 191`,
  drums: `
    M47 150 L122 19 L76 132
    M16 82 C142 -27 278 22 162 115 C118 150 25 168 40 132
    L175 103 C259 84 247 58 211 77 C148 109 163 174 275 104
    M266 71 Q310 139 393 164 M416 34 L256 157 L379 43
    M16 178 L251 152 L186 193 L473 119`,
  guitar: `
    M32 60 Q158 -3 244 24 Q193 19 146 40
    M175 23 C140 141 43 235 16 161 Q7 118 128 123
    Q161 123 194 82 C135 176 207 124 232 77
    C189 152 240 139 285 72 C346 -22 258 30 243 104
    Q233 149 298 115 C371 81 331 63 298 98
    C255 151 349 133 387 84 C407 58 371 84 383 105
    C395 128 328 146 364 128 L472 101
    M408 61 L483 28 L434 88 L438 9 L472 75 Z
    M128 171 Q269 136 452 158`,
  bass: `
    M173 61 C256 3 173 3 98 32 C-35 88 155 72 171 108
    C198 169 -3 183 18 138 Q35 109 119 107
    M254 89 C214 69 160 149 217 140 C265 132 271 78 248 90
    C230 103 257 145 334 72 C429 -16 358 1 312 72
    C260 154 300 164 441 88 M70 188 Q215 148 476 153
    M167 191 Q260 170 381 172`,
};

function portrait(ctx: Context, art: HTMLImageElement, id: Instrument) {
  const [col, row] = PERFORMER_CELLS[id];
  const cell = art.naturalWidth / 2;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(art, col * cell + 5, row * cell + 5, cell - 10, cell - 10, 36, 36, 936, 936);
  const shade = ctx.createLinearGradient(0, 590, 0, 972);
  shade.addColorStop(0, ink + "00");
  shade.addColorStop(1, ink + "ac");
  ctx.fillStyle = shade;
  ctx.fillRect(36, 590, 936, 382);

  ctx.save();
  ctx.translate(84, 700);
  ctx.rotate(-0.12);
  ctx.scale(1.17, 1.17);
  ctx.lineCap = ctx.lineJoin = "round";
  const signature = new Path2D(signatures[id]);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 13;
  ctx.stroke(signature);
  ctx.strokeStyle = paper;
  ctx.lineWidth = 7;
  ctx.stroke(signature);
  ctx.restore();
}

function nameStrip(ctx: Context, id: Instrument) {
  const { color, name, role } = MEMBERS[id];
  const [col, row] = PERFORMER_CELLS[id];
  ctx.fillStyle = color;
  ctx.fillRect(972, 36, 192, 936);
  ctx.fillStyle = ink;
  ctx.fillRect(969, 36, 6, 936);
  ctx.fillRect(972, 36, 192, 94);
  ctx.fillRect(972, 875, 192, 6);
  ctx.font = label;
  ctx.textAlign = "center";
  ctx.fillText(`0${1 + col + 2 * row} / 04`, 1068, 936);
  ctx.fillStyle = color;
  ctx.fillText(role.toUpperCase(), 1068, 93, 160);

  ctx.save();
  ctx.translate(1069, 504);
  ctx.rotate(-Math.PI / 2);
  ctx.transform(1, 0, -0.14, 1, 0, 0);
  ctx.font = display;
  ctx.fillStyle = ink;
  const title = name.toUpperCase();
  ctx.scale(630 / ctx.measureText(title).width, 1);
  ctx.fillText(title, 0, 52);
  ctx.restore();
}

// Preserve the type size across the setlist, even for long import filenames.
function trackTitle(ctx: Context, title: string) {
  const text = title.trim().replace(/\s+/g, " ");
  if (ctx.measureText(text).width <= 950) return text;
  let prefix = "";
  for (const char of text) {
    if (ctx.measureText(prefix + char + "…").width > 950) break;
    prefix += char;
  }
  return prefix.trimEnd() + "…";
}

function setlist(ctx: Context, titles: string[], color: string) {
  ctx.fillStyle = ink;
  ctx.fillRect(36, 972, 1128, 92);
  ctx.fillStyle = color;
  [19, 39, 28, 35].forEach((h, i) => ctx.fillRect(65 + i * 13, 1036 - h, 8, h));
  ctx.textAlign = "left";
  ctx.font = logo;
  ctx.fillStyle = paper;
  ctx.fillText("MIDI / STAGE", 132, 1030);
  ctx.font = label;
  ctx.textAlign = "right";
  ctx.fillStyle = color;
  ctx.fillText("WORLD TOUR  /  OUR SETLIST", 1134, 1029);
  ctx.fillRect(36, 1064, 108, 400);
  ctx.fillStyle = ink;
  ctx.fillRect(142, 1064, 4, 400);
  titles.forEach((title, i) => {
    const y = 1064 + i * 80;
    if (i) ctx.fillRect(36, y - 1, 1128, 2);
    ctx.font = label;
    ctx.textAlign = "center";
    ctx.fillText(`0${i + 1}`, 90, y + 50);
    ctx.font = track;
    ctx.textAlign = "left";
    ctx.fillText(trackTitle(ctx, title), 172, y + 55);
  });
}

/** A 4 × 5 inch print at 300 pixels per inch, made entirely in this browser. */
export async function makeBandCard(id: Instrument, titles: string[]): Promise<Blob> {
  if (titles.length !== 5 || titles.some(title => !title.trim())) {
    throw new Error("Five songs are needed for a signed card.");
  }
  const art = new Image();
  art.crossOrigin = "anonymous";
  art.src = PORTRAITS;
  await Promise.all([
    art.decode(),
    ...[display, logo, label, track].map(font => document.fonts?.load(font).catch(() => undefined)),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 1500;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not prepare the signed card.");
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  portrait(ctx, art, id);
  nameStrip(ctx, id);
  setlist(ctx, titles, MEMBERS[id].color);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, 1128, 1428);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not export the signed card.")), "image/png");
  });
}
