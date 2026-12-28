import { MEMBERS, PORTRAITS } from "./bandmates";
import { PERFORMER_CELLS } from "./performer-assets";
import type { SoloFrame } from "./solo";

type View = SoloFrame["view"];
type Context = CanvasRenderingContext2D;
const gold = "#ffcc59";
const ink = "#080c18";
const paper = "#fff5da";

let sheet: HTMLImageElement | undefined;

// Use the same illustrated portraits as the tour pass. A cue must work
// immediately, including on a cold cache or if the image never decodes.
export function soloPortrait() {
  if (!sheet && typeof Image !== "undefined") {
    sheet = new Image();
    sheet.decoding = "async";
    sheet.src = PORTRAITS;
  }
  return sheet?.complete && sheet.naturalWidth ? sheet : undefined;
}

// Leave the venue card, timing gauge and every binding in their normal
// positions. In a band, stay above the numbered player strips and to the
// left of chord names. In a replay, clear the title and transport.
export function soloPlacement(w: number, h: number, tour: boolean, players: number, replay: boolean) {
  if (replay) return {
    x: Math.round(w * .04), y: Math.round(h * .21),
    width: Math.min(300, Math.floor(w * .29)), height: Math.min(76, Math.floor(h * .11)),
  };
  if (players === 1 && w >= 590) return {
    x: Math.round(w * (tour ? .029 : .02)), y: Math.round(h * (tour ? .36 : .30)),
    width: Math.min(300, Math.floor(w * (tour ? .26 : .24))), height: Math.min(82, Math.floor(h * .15)),
  };
  return {
    x: 10, y: 8, width: Math.min(254, Math.floor(w * .3)),
    height: Math.min(64, Math.floor(h * (tour ? .345 : .2)) - 40),
  };
}

export function soloCue(view: View) {
  if (view.status === "won") return "+" + view.bonus.toLocaleString("en-US") + " PTS";
  if (view.status === "lost") {
    switch (view.reason) {
      case "release": return "HOLD TO THE END";
      case "extra": return "EXTRA HIT";
      case "timing": return view.next === "perfect" ? "NEEDED PERFECT" : "NEEDED GREAT";
      case "end": return "SONG ENDED";
      default: return "MISSED NOTE";
    }
  }
  switch (view.next) {
    case "hold": return "HOLD IT";
    case "perfect": return "PERFECT NEXT";
    case "great": return "GREAT OR BETTER";
    default: return "HIT THE GOLD";
  }
}

// Use five points in both the partner cue and note badge, regardless of font.
function star(ctx: Context, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + .29 * r, y - .36 * r);
  ctx.lineTo(x + .98 * r, y - .28 * r);
  ctx.lineTo(x + .47 * r, y + .18 * r);
  ctx.lineTo(x + .61 * r, y + .89 * r);
  ctx.lineTo(x, y + .53 * r);
  ctx.lineTo(x - .61 * r, y + .89 * r);
  ctx.lineTo(x - .47 * r, y + .18 * r);
  ctx.lineTo(x - .98 * r, y - .28 * r);
  ctx.lineTo(x - .29 * r, y - .36 * r);
  ctx.closePath();
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(2, .35 * r);
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.fillStyle = gold;
  ctx.fill();
}

export function paintSoloRim(ctx: Context, x: number, y: number, width: number, height: number, lane: number, accent: boolean) {
  const thickness = Math.min(2.6, Math.max(1.2, width * .06));
  const inset = thickness + .55;
  const half = height * .5 + inset;
  ctx.beginPath();
  ctx.roundRect(x - width * .5 - inset, y - half, width + 2 * inset, half * 2, Math.min(half, width * .16));
  ctx.strokeStyle = ink;
  ctx.lineWidth = thickness + 2;
  ctx.stroke();
  ctx.strokeStyle = gold;
  ctx.lineWidth = thickness;
  ctx.stroke();
  if (accent) {
    // Use the shoulder so a star cannot hide the next fret on a rapid
    // single-string run. Tight chords need a smaller, centred crown.
    const radius = Math.max(4, Math.min(11, width * .22, height * .55));
    const offset = Math.min(width * .46, lane * .5 - radius - 1);
    if (offset >= radius * 1.35) star(ctx, x - offset, y - half, radius);
    else star(ctx, x, y - half - radius * .72, radius);
  }
}

export function paintSoloBanner(
  ctx: Context, view: View, rect: ReturnType<typeof soloPlacement>, portrait?: HTMLImageElement,
) {
  const { x, y, width, height } = rect;
  if (width < 130 || height < 18) return;
  const mate = MEMBERS[view.partner];
  const live = view.status === "playing";
  const tint = live ? gold : view.status === "won" ? "#93f5da" : "#ff967e";
  const cue = soloCue(view);
  const compact = height < 46;
  const face = !compact && portrait && width >= 182 ? Math.min(height - 4, width * .28) : 0;
  const left = face + 10;
  const room = width - left - 16;
  ctx.save();
  ctx.translate(x, y);
  // Keep the speaker's colour on the spine even when the result changes.
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width - 10, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = mate.color;
  ctx.fillRect(0, 0, 3, height);
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, width, 2);
  if (portrait && face) {
    const [column, row] = PERFORMER_CELLS[view.partner];
    const cell = portrait.naturalWidth * .5;
    const crop = (cell - 6) * face / (height - 4);
    ctx.drawImage(portrait, column * cell + (cell - crop) * .5, row * cell + 3, crop, cell - 6, 3, 2, face, height - 4);
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const progress = view.done + "/" + view.total;
  if (compact) {
    ctx.fillStyle = tint;
    ctx.font = "italic 700 " + Math.min(18, height * .68) + "px 'Barlow Condensed', sans-serif";
    ctx.fillText("SOLO " + progress + "   " + cue, left, height * .55, room);
  } else {
    const label = live ? view.id.toUpperCase() + " SOLO" : view.support ? "CHARGE ASSIST"
      : view.status === "won" ? "SOLO WON" : "SOLO LOST";
    ctx.font = "700 " + Math.min(14, height * .22) + "px 'Barlow Condensed', sans-serif";
    ctx.fillStyle = mate.color;
    ctx.fillText(mate.name.toUpperCase() + "  /  " + label, left, height * .24, room - 30);
    ctx.fillStyle = paper;
    ctx.font = "600 " + Math.min(13, height * .21) + "px 'IBM Plex Mono', monospace";
    ctx.fillText(progress, left + room - 26, height * .24, 26);
    const size = Math.min(30, height * .4);
    const accent = live && view.next === "perfect";
    if (accent) star(ctx, left + size * .42, height * .58, size * .4);
    ctx.font = "italic 700 " + size + "px 'Barlow Condensed', sans-serif";
    ctx.fillStyle = tint;
    const offset = accent ? size : 0;
    ctx.fillText(cue, left + offset, height * .58, room - offset);
    for (let i = 0; i < view.total; i++) {
      ctx.fillStyle = i < view.done ? tint : "#3d4858";
      ctx.fillRect(left + i * room / view.total, height - 9, room / view.total - 3, 4);
    }
  }
  ctx.restore();
}
