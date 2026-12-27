import { VENUES, type TourPass, type Venue } from "@/lib/midi-stage/career";

type Context = CanvasRenderingContext2D;
const paper = "#fff1d4";
const ink = "#151620";
const display = '"Syne", sans-serif';
const mono = '"IBM Plex Mono", monospace';
const sans = '"IBM Plex Sans", sans-serif';
const two = (n: number) => String(n).padStart(2, "0");

function label(ctx: Context, text: string, x: number, y: number, size: number, color = ink) {
  ctx.font = `600 ${size}px ${mono}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.letterSpacing = "3px";
  ctx.fillText(text, x, y);
  ctx.letterSpacing = "0px";
}

function star(ctx: Context, x: number, y: number, filled: boolean) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 ? 11 : 24;
    const a = i * Math.PI / 5;
    ctx.lineTo(x + radius * Math.sin(a), y - radius * Math.cos(a));
  }
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.strokeStyle = ctx.fillStyle = ink;
  if (filled) ctx.fill();
  ctx.stroke();
}

// Keep imported titles readable, including filenames without spaces.
function printSong(ctx: Context, title: string) {
  const text = title.trim().replace(/\s+/g, " ");
  ctx.textAlign = "left";
  ctx.fillStyle = ink;
  for (const size of [56, 48, 40, 34]) {
    ctx.font = `700 ${size}px ${sans}`;
    const lines: string[] = [];
    let rest = text;
    while (rest && lines.length < (size <= 40 ? 3 : 2)) {
      if (ctx.measureText(rest).width <= 540) {
        lines.push(rest);
        rest = "";
        break;
      }
      let line = "";
      for (const char of rest) {
        if (ctx.measureText(line + char).width > 540) break;
        line += char;
      }
      const space = line.lastIndexOf(" ");
      if (rest[line.length] !== " ") {
        if (space > 0) line = line.slice(0, space);
        else if (size > 34) break;
      }
      lines.push(line);
      rest = rest.slice(line.length).trimStart();
    }
    if (rest && size > 34) continue;
    if (rest) {
      const last = Array.from(lines.pop()!);
      while (ctx.measureText(last.join("") + "…").width > 540) last.pop();
      lines.push(last.join("") + "…");
    }
    const top = 608 + size * .34 - (lines.length - 1) * size * .56;
    lines.forEach((line, i) => ctx.fillText(line, 916, top + i * size * 1.12));
    return;
  }
}

function stub(ctx: Context, index: number, accent: string) {
  ctx.fillStyle = accent;
  ctx.fillRect(1512, 0, 288, 900);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 1760, 860);
  ctx.fillStyle = ink;
  for (let x = 1552; x < 1760; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, 792);
    ctx.lineTo(x + 7, 792);
    ctx.lineTo(x - 10, 836);
    ctx.lineTo(x - 17, 836);
    ctx.fill();
  }
  label(ctx, "STOP", 1656, 82, 24);
  ctx.font = `800 96px ${display}`;
  ctx.fillText(two(index + 1), 1656, 174, 200);
  ctx.fillRect(1556, 210, 200, 4);
  ctx.save();
  ctx.translate(1656, 498);
  ctx.rotate(-Math.PI / 2);
  ctx.font = `800 58px ${display}`;
  ctx.fillText("BACKSTAGE", 0, 2, 496);
  label(ctx, "ARTIST PASS", 0, 54, 29);
  ctx.restore();

  // Die-cut notches and perforations leave actual holes in the PNG.
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  for (const y of [0, 900]) {
    ctx.beginPath();
    ctx.arc(1512, y, 31, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let y = 48; y < 870; y += 24) ctx.fillRect(1508, y, 8, 12);
  ctx.restore();
}

function compose(ctx: Context, art: HTMLImageElement, venue: Venue, index: number, pass: TourPass, title: string) {
  const accent = venue.primaryColor;
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 1800, 900);
  stub(ctx, index, accent);
  // Match the four-bar mark on the Studio marquee.
  ctx.fillStyle = ink;
  [22, 44, 31, 40].forEach((h, i) => ctx.fillRect(56 + i * 15, 98 - h, 9, h));
  ctx.textAlign = "left";
  ctx.font = `800 42px ${display}`;
  ctx.fillText("MIDI / STAGE", 134, 97);
  label(ctx, "WORLD TOUR", 1040, 93, 31);
  ctx.fillRect(1208, 80, 230, 4);
  VENUES.forEach((_, i) => {
    ctx.beginPath();
    ctx.arc(1208 + i * 57, 82, i === index ? 17 : 10, 0, Math.PI * 2);
    ctx.fillStyle = i === index ? accent : i < index ? ink : paper;
    ctx.fill();
    ctx.stroke();
  });
  ctx.fillStyle = ink;
  ctx.fillRect(56, 122, 1400, 5);
  const w = art.naturalWidth / 2, h = art.naturalHeight / 3;
  ctx.drawImage(art, index % 2 * w + 2, Math.floor(index / 2) * h + 2, w - 4, h - 4, 56, 156, 810, 540);
  ctx.strokeRect(56, 156, 810, 540);

  ctx.fillStyle = accent;
  ctx.fillRect(916, 156, 226, 52);
  label(ctx, "FIRST CLEAR", 1029, 190, 22);
  for (let i = 0; i < 5; i++) star(ctx, 1194 + i * 59, 183, i < pass.stars);
  ctx.textAlign = "left";
  ctx.font = `700 72px ${display}`;
  const words = venue.name.split(" ");
  const cut = words.length === 3 && words[0].length + words[1].length < 13 ? 2 : 1;
  ctx.fillText(words.slice(0, cut).join(" "), 912, 294, 544);
  ctx.fillText(words.slice(cut).join(" "), 912, 366, 544);
  ctx.font = `500 27px ${mono}`;
  ctx.fillText(venue.location, 916, 420, 540);
  ctx.fillRect(916, 458, 540, 3);
  label(ctx, "SONG", 948, 515, 22);
  printSong(ctx, title);

  const number = (n: number) => n.toLocaleString("en-CA");
  const stats = [
    ["SCORE", number(pass.score)],
    ["BEST STREAK", number(pass.maxCombo)],
    ["ATTACK ACCURACY", `${Math.floor(pass.accuracy * 10) / 10}%`],
    ["HOLDS", pass.holdTargets ? `${number(pass.holds)} / ${number(pass.holdTargets)}` : "Taps only"],
  ];
  ctx.fillStyle = ink;
  ctx.fillRect(56, 726, 1400, 128);
  stats.forEach(([name, value], i) => {
    const x = 231 + i * 350;
    if (i) {
      ctx.fillStyle = "#fff1d465";
      ctx.fillRect(x - 176, 750, 2, 80);
    }
    label(ctx, name, x, 771, 21, accent);
    ctx.fillStyle = paper;
    ctx.font = `600 44px ${mono}`;
    ctx.fillText(value, x, 825, 314);
  });
}

/** Render one souvenir locally on demand, with enough pixels for a 6 × 3 inch print. */
export async function makeTourPass(venue: Venue, pass: TourPass, songName: string): Promise<Blob> {
  const index = VENUES.findIndex(v => v.id === venue.id);
  if (index < 0 || !pass || pass.stars < 3) throw new Error("Clear this venue to earn a backstage pass.");
  const art = new Image();
  art.crossOrigin = "anonymous";
  art.src = "/art/band/backstage.webp";
  await Promise.all([
    art.decode(),
    ...[`800 42px ${display}`, `700 72px ${display}`, `500 27px ${mono}`, `600 24px ${mono}`, `700 56px ${sans}`]
      .map(font => document.fonts?.load(font).catch(() => undefined)),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = 1800;
  canvas.height = 900;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not prepare backstage pass.");
  compose(ctx, art, venue, index, pass, songName);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not export backstage pass.")), "image/png");
  });
}
