import { ENCORES, FINALE_ID, VENUES, getTotalStars, type CareerData } from "@/lib/midi-stage/career";

const ink = "#090d1b";
const paper = "#fff6e4";
const mint = "#99f8e2";
const silver = "#c7d6ee";
const display = '"Syne", sans-serif';
const mono = '"IBM Plex Mono", monospace';
const sans = '"IBM Plex Sans", sans-serif';

function circle(ctx: CanvasRenderingContext2D, radius: number, fill: string | CanvasGradient) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
}

function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = paper;
  ctx.beginPath();
  ctx.moveTo(0, -radius);
  for (let i = 0; i < 4; i++) {
    ctx.quadraticCurveTo(0, 0, radius, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fill();
  ctx.restore();
}

function drawRecord(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.translate(600, 606);
  const foil = ctx.createConicGradient(-1.15, 0, 0);
  const reflections = ["#929dc4", "#bcecff", "#fffeea", "#c5bbe3", "#878fb2", "#dbeefa", "#929dc4"];
  for (const offset of [0, .5]) {
    reflections.forEach((color, i) => foil.addColorStop(offset + i / 12, color));
  }
  circle(ctx, 348, paper);
  circle(ctx, 345, ink);
  circle(ctx, 342, foil);
  // Thin concentric grooves, with slightly wider gaps between the five cuts.
  ctx.strokeStyle = "rgba(15, 20, 51, .29)";
  ctx.lineWidth = 1;
  for (let r = 142; r < 338; r += 2) {
    if ((r - 142) % 40 < 4) continue;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  circle(ctx, 136, ink);
  circle(ctx, 126, mint);
  circle(ctx, 123, ink);
  ctx.textAlign = "center";
  ctx.fillStyle = mint;
  ctx.font = `600 29px ${mono}`;
  ctx.letterSpacing = "2px";
  ctx.fillText("PLATINUM", 1, -39);
  ctx.fillText("RECORD", 1, 61);
  circle(ctx, 17, foil);
  circle(ctx, 10, ink);
  for (const x of [-91, 91]) sparkle(ctx, x, 0, 13);
  sparkle(ctx, 250, -238, 43);
  sparkle(ctx, -290, -186, 30);
  ctx.restore();
}

function drawStage(ctx: CanvasRenderingContext2D, image: HTMLImageElement) {
  // Feather the artwork into the record above and the set list below.
  const layer = document.createElement("canvas");
  layer.width = image.naturalWidth;
  layer.height = image.naturalHeight;
  const art = layer.getContext("2d");
  if (!art) throw new Error("Could not prepare stadium artwork.");
  art.drawImage(image, 0, 0);
  art.globalCompositeOperation = "destination-in";
  const mask = art.createLinearGradient(0, 0, 0, layer.height);
  mask.addColorStop(0, "transparent");
  mask.addColorStop(.21, ink);
  mask.addColorStop(.7, ink);
  mask.addColorStop(.91, "transparent");
  art.fillStyle = mask;
  art.fillRect(0, 0, layer.width, layer.height);
  ctx.drawImage(layer, 36, 692, 1128, 496);
}

function compose(ctx: CanvasRenderingContext2D, image: HTMLImageElement, career: CareerData) {
  const finale = ENCORES.find((record) => record.songId === FINALE_ID)!;
  const earned = ENCORES.filter((record) => career.encoreSongIds.includes(record.songId));
  const number = (n: number) => n.toLocaleString("en-CA");
  const line = (y: number, width: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(80, y, 1040, width);
  };
  const label = (text: string, x: number, y: number, align: CanvasTextAlign, color = mint) => {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.font = `600 24px ${mono}`;
    ctx.letterSpacing = "2px";
    ctx.fillText(text, x, y);
    ctx.letterSpacing = "0px";
  };

  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, 1200, 1800);
  const halo = ctx.createRadialGradient(600, 640, 235, 600, 640, 540);
  halo.addColorStop(0, "#7991c9");
  halo.addColorStop(.5, "#30325e");
  halo.addColorStop(1, ink);
  ctx.fillStyle = halo;
  ctx.fillRect(36, 36, 1128, 1150);
  for (const [x, y, r] of [[174, 355, 32], [235, 470, 11], [109, 600, 11], [1000, 419, 21], [1085, 564, 9], [1040, 629, 40]]) {
    sparkle(ctx, x, y, r);
  }
  drawRecord(ctx);
  drawStage(ctx, image);

  ctx.strokeStyle = silver;
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 1152, 1752);
  ctx.lineWidth = 1;
  ctx.strokeRect(36, 36, 1128, 1728);
  label("MIDI STAGE", 80, 96, "left");
  label("WORLD TOUR", 1120, 96, "right");
  sparkle(ctx, 600, 87, 17);
  ctx.fillStyle = paper;
  ctx.font = `800 155px ${display}`;
  ctx.textAlign = "center";
  ctx.fillText(finale.title.toUpperCase(), 600, 223, 1060);

  label("SONG BEST", 80, 1148, "left", paper);
  ctx.fillStyle = mint;
  ctx.font = "40px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("★".repeat(career.songStars[FINALE_ID]), 270, 1151);
  label(VENUES.find(({ id }) => id === finale.venueId)!.name.toUpperCase(), 1120, 1148, "right", paper);

  line(1190, 3, silver);
  label("TOUR STOPS", 80, 1241, "left");
  label("ENCORES EARNED", 1120, 1241, "right");
  VENUES.forEach((venue, index) => {
    const song = earned.find((record) => record.venueId === venue.id);
    const y = 1303 + index * 58;
    line(y - 40, 1, "#474e67");
    label(String(index + 1).padStart(2, "0"), 80, y, "left", silver);
    ctx.font = `600 34px ${sans}`;
    ctx.fillStyle = paper;
    ctx.fillText(venue.name, 158, y);
    ctx.textAlign = "right";
    ctx.fillStyle = song ? mint : silver;
    ctx.fillText(song?.title ?? "—", 1120, y);
  });

  ctx.fillStyle = paper;
  ctx.fillRect(80, 1590, 1040, 132);
  ctx.fillStyle = ink;
  for (const x of [390, 810]) ctx.fillRect(x, 1614, 2, 84);
  const stat = (title: string, value: string, x: number, width: number) => {
    label(title, x, 1637, "center", ink);
    ctx.font = `600 48px ${mono}`;
    ctx.fillText(value, x, 1693, width);
  };
  stat("CAREER STARS", number(getTotalStars(career)), 235, 270);
  stat("CAREER SCORE", number(career.totalScore), 600, 380);
  stat("ENCORES", `${earned.length} / ${ENCORES.length}`, 965, 270);
}

/** A 2:3 print, drawn locally only when the player requests it. */
export async function makePlatinumPoster(career: CareerData): Promise<Blob> {
  if (!career.finaleCleared || !career.encoreSongIds.includes(FINALE_ID)) {
    throw new Error("Complete the stadium finale to earn a platinum record.");
  }
  const image = new Image();
  image.src = "/art/venues/world-arena.jpg";
  await Promise.all([
    image.decode(),
    ...[`800 155px ${display}`, `600 24px ${mono}`, `600 34px ${sans}`].map(
      (font) => document.fonts?.load(font).catch(() => undefined),
    ),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = 2400;
  canvas.height = 3600;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Could not prepare poster canvas.");
  ctx.scale(2, 2);
  compose(ctx, image, career);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not export poster."));
    }, "image/png");
  });
}
