import { BAND_ORDER } from "@/lib/midi-stage/band-bonds";
import { MEMBERS, PORTRAITS } from "@/lib/midi-stage/bandmates";
import { VENUES } from "@/lib/midi-stage/career";
import { PERFORMER_CELLS } from "@/lib/midi-stage/performer-assets";
import { RIVALS } from "@/lib/midi-stage/rivals";
import type { Instrument } from "@/lib/midi-stage/types";

type Context = CanvasRenderingContext2D;
const paper = "#fff2d3";
const ink = "#111320";
const gold = "#ffcb4f";
const display = 'italic 700 100px "Barlow Condensed", sans-serif';
const label = '600 25px "IBM Plex Mono", monospace';
const logo = '800 29px "Syne", sans-serif';
// Literal asset paths allow the portable build to embed these in the game.
const scenes = {
  garage: "/art/venues/garage.jpg",
  "neon-club": "/art/venues/neon-club.jpg",
  "music-hall": "/art/venues/music-hall.jpg",
  amphitheater: "/art/venues/amphitheater.jpg",
  "world-arena": "/art/venues/world-arena.jpg",
};

// Fit the ink, including the italic overhang, within the same print area on every edition.
function headline(ctx: Context, text: string, x: number, y: number, width: number, height: number, color: string) {
  ctx.save();
  ctx.font = display;
  const metrics = ctx.measureText(text);
  ctx.translate(x, y);
  ctx.scale(width / (metrics.actualBoundingBoxRight + metrics.actualBoundingBoxLeft),
    height / (metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent));
  ctx.fillStyle = color;
  ctx.fillText(text, metrics.actualBoundingBoxLeft, metrics.actualBoundingBoxAscent);
  ctx.restore();
}

function masthead(ctx: Context, color: string, number: number, sweep: boolean) {
  ctx.fillStyle = ink;
  ctx.fillRect(34, 34, 1132, 1732);
  ctx.fillStyle = color;
  [18, 31, 22, 27].forEach((h, i) => ctx.fillRect(65 + i * 10, 105 - h, 6, h));
  ctx.font = logo;
  ctx.fillStyle = paper;
  ctx.fillText("MIDI / STAGE 2", 117, 103);
  ctx.font = label;
  ctx.fillStyle = color;
  ctx.textAlign = "right";
  ctx.fillText("WORLD TOUR   /   " + (sweep ? "COMPLETE SET" : "NO. 0" + number + " OF 04"), 1136, 103);
  ctx.textAlign = "left";
  ctx.fillRect(64, 128, 1072, 4);
  const title = sweep ? "ALL FOUR" : "HEAD TO HEAD";
  headline(ctx, title, 74, 170, 1054, 137, color);
  headline(ctx, title, 68, 162, 1054, 137, paper);
}

// Two sizes of the same pressed-foil seal, overprinting the portrait seams on the full set.
function seal(ctx: Context, sweep: boolean) {
  ctx.save();
  ctx.translate(sweep ? 600 : 958, sweep ? 858 : 1206);
  ctx.rotate(.14);
  if (sweep) ctx.scale(.8, .8);
  const foil = ctx.createLinearGradient(-110, -110, 110, 110);
  ["#e58423", "#ffdd6f", "#fff6c8", gold, "#e79221", "#fff5ae"].forEach((color, i) => foil.addColorStop(i / 5, color));
  ctx.beginPath();
  for (let i = 0; i < 60; i++) {
    const angle = Math.PI * i / 30, r = i % 2 ? 137 : 154;
    ctx.lineTo(r * Math.cos(angle), r * Math.sin(angle));
  }
  ctx.closePath();
  ctx.lineWidth = 10;
  ctx.lineJoin = "round";
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.fillStyle = foil;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 122, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  for (const [index, text] of ["SIGNATURE", sweep ? "SWEEP" : "WINNER"].entries()) {
    for (const [i, letter] of [...text].entries()) {
      ctx.save();
      ctx.rotate((i - (text.length - 1) / 2) * (index ? -.27 : .24));
      ctx.fillText(letter, 0, index ? 107 : -90);
      ctx.restore();
    }
  }
  ctx.scale(.88, .88);
  ctx.fill(new Path2D("M-44 -62H44Q44 1 9 16V41H36V56H-36V41H-9V16Q-44 1 -44 -62"));
  ctx.lineWidth = 10;
  ctx.stroke(new Path2D("M-40 -44H-70Q-69 -4 -27 -4M40 -44H70Q69 -4 27 -4"));
  ctx.fillStyle = gold;
  ctx.fill(new Path2D("M2 -49H19L3 -28H16L-13 0L-4 -21H-17Z"));
  ctx.restore();
}

function portrait(ctx: Context, art: HTMLImageElement, id: Instrument, quadrant?: number) {
  const [col, row] = PERFORMER_CELLS[id];
  const cell = art.naturalWidth / 2;
  const { color, name, role } = MEMBERS[id];
  ctx.save();
  ctx.translate(64, 336);
  if (quadrant !== undefined) {
    ctx.translate((quadrant % 2) * 542, Math.floor(quadrant / 2) * 528);
    ctx.scale(530 / 1072, 516 / 1044);
  }
  ctx.beginPath();
  ctx.rect(0, 0, 1072, 1044);
  ctx.clip();
  ctx.drawImage(art, col * cell + 5, row * cell + 5, cell - 10, cell - 10, 0, 0, 1072, 1072);
  // Anchor the two right-hand captions to the outer edge, clear of the central seal.
  const right = quadrant === 1 || quadrant === 3;
  ctx.translate(right ? 385 : 0, 850);
  ctx.rotate(-.075);
  ctx.fillStyle = ink;
  ctx.fill(new Path2D(right ? "M68 0H770V208H-11Z" : "M-50 0H689L610 208H-50Z"));
  ctx.fillStyle = color;
  ctx.fill(new Path2D(right ? "M442 -56H770V0H421ZM28 0H52L-27 208H-51Z" : "M-50 -56H266L245 0H-50ZM705 0H729L650 208H626Z"));
  ctx.fillStyle = ink;
  ctx.font = '600 35px "IBM Plex Mono", monospace';
  ctx.letterSpacing = "4px";
  ctx.fillText(role.toUpperCase(), right ? 481 : 34, -15);
  ctx.letterSpacing = "0px";
  headline(ctx, name.toUpperCase(), right ? 78 : 52, 25, 552, 148, paper);
  ctx.restore();
}

function encore(ctx: Context, scene: HTMLImageElement, id: Instrument, score: number, color: string, sweep: boolean) {
  const show = RIVALS[id];
  ctx.drawImage(scene, 64, 1404, 438, 193);
  ctx.fillStyle = color;
  ctx.font = label;
  ctx.fillText(sweep ? "04 / 04   SIGNATURE WINS" : "SIGNATURE REMATCH  /  " + show.name.toUpperCase(), 536, 1436, 596);
  headline(ctx, sweep ? "WORLD TOUR" : show.title.toUpperCase(), 536, 1460, 596, 76, paper);
  ctx.fillStyle = paper;
  const billing = sweep ? BAND_ORDER.map(id => MEMBERS[id].name).join("  /  ") : VENUES.find(v => v.id === show.venueId)!.name;
  ctx.fillText(billing.toUpperCase(), 536, 1584, 596);
  ctx.fillStyle = color;
  ctx.fillRect(64, 1621, 1072, 115);
  ctx.fillStyle = ink;
  ctx.font = '600 29px "IBM Plex Mono", monospace';
  ctx.fillText(sweep ? "COMBINED BEST" : "PERSONAL BEST", 98, 1688);
  ctx.font = '600 72px "IBM Plex Mono", monospace';
  ctx.textAlign = "right";
  ctx.fillText(score.toLocaleString("en-CA") + " PTS", 1100, 1702, 668);
}

/** Print the four signature wins separately or as one 8 × 12 inch poster at 300 ppi. */
export async function makeRivalPrint(id: Instrument, score: number, sweep: boolean): Promise<Blob> {
  const index = BAND_ORDER.indexOf(id);
  if (index < 0 || !Number.isSafeInteger(score) || score <= 0) throw new Error("Win a signature rematch to earn a poster.");
  const art = new Image(), scene = new Image();
  art.crossOrigin = scene.crossOrigin = "anonymous";
  art.src = PORTRAITS;
  const venueId = sweep ? "world-arena" : RIVALS[id].venueId;
  scene.src = scenes[venueId as keyof typeof scenes];
  await Promise.all([art.decode(), scene.decode(),
    ...[display, label, logo].map(font => document.fonts?.load(font).catch(() => undefined)),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = 2400;
  canvas.height = 3600;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Could not prepare rival poster.");
  ctx.scale(2, 2);
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 1200, 1800);
  const color = sweep ? gold : MEMBERS[id].color;
  masthead(ctx, color, index + 1, sweep);
  if (sweep) BAND_ORDER.forEach((member, i) => portrait(ctx, art, member, i));
  else portrait(ctx, art, id);
  seal(ctx, sweep);
  encore(ctx, scene, id, score, color, sweep);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not export rival poster.")), "image/png");
  });
}
