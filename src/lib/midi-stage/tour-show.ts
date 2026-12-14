import { VENUES } from "./career";
import { crowdWave, type ConcertCue, type OverdriveCue } from "./concert-cues";
import type { DrawState } from "./renderer";
import { tourColors } from "./tour-art";

type Context = CanvasRenderingContext2D;
const ivory = "#fff6da";

function noise(seed: number) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

// Only the finite set of venue and fixture colors reaches this unit gradient.
const lightsByColor = new Map<string, CanvasGradient>();

function glow(ctx: Context, x: number, y: number, rx: number, ry: number, tint: string, intensity: number) {
  if (intensity < 0.01) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  ctx.globalAlpha *= Math.min(1, intensity);
  let light = lightsByColor.get(tint);
  if (!light) {
    light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    light.addColorStop(0, tint);
    light.addColorStop(0.32, tint + "70");
    light.addColorStop(1, tint + "00");
    lightsByColor.set(tint, light);
  }
  ctx.fillStyle = light;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function beam(ctx: Context, x: number, y: number, foot: number, spread: number, tint: string, power: number) {
  ctx.fillStyle = "#0d101a";
  ctx.fillRect(x - 12, y - 22, 24, 23);
  ctx.fillStyle = ivory;
  ctx.fillRect(x - 9, y - 1, 18, 4);
  ctx.globalAlpha = Math.min(1, power);
  const gradient = ctx.createLinearGradient(x, y, foot, 425);
  gradient.addColorStop(0, tint + "ca");
  gradient.addColorStop(0.44, tint + "50");
  gradient.addColorStop(1, tint + "00");
  ctx.fillStyle = gradient;
  for (let i = 0; i < 2; i++) {
    const half = spread * (i ? 0.28 : 1);
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.lineTo(x + 6, y);
    ctx.lineTo(foot + half, 425);
    ctx.lineTo(foot - half, 425);
    ctx.fill();
  }
  glow(ctx, x, y, 32, 27, tint, 0.9);
  glow(ctx, foot, 414, spread * 1.5, 21, tint, 0.45);
  ctx.globalAlpha = 1;
}

// All positions share the poster's design coordinates. Put the musical cues on
// real fixtures in the painting so switching rooms changes more than the tint.
export function paintTourRig(ctx: Context, w: number, h: number, state: DrawState, cue: ConcertCue, boost: OverdriveCue | null) {
  const id = state.activeVenue?.id ?? "garage";
  const colors = tourColors(id);
  const { lights, heads } = state.feel;
  if (!lights) return;
  const still = state.reduced || state.feel.preset === "calm";
  const beat = cue.beatPosition;
  const lead = !still && state.t < 0;
  const power = lights * (lead ? 0.16 : 0.35 + cue.pulse * 0.2 + cue.lift * 0.31 + cue.level * 0.14);
  const ending = still ? 0 : Math.min(1, Math.max(0, 1 - (state.song.duration - state.t) * state.song.bpm / 120));
  ctx.save();
  ctx.scale(w / 1440, h / 790);
  ctx.translate(0, -110);
  for (let side = 0; side < 2; side++) {
    ctx.save();
    if (side) { ctx.translate(1440, 0); ctx.scale(-1, 1); }
    const tint = colors[side];
    const warm = side ? "#be99ff" : "#ffc064";
    for (let n = 0; n < 5; n++) {
      const x = 133 + n * 121;
      const phase = n * 0.87 + beat * Math.PI / 8;
      const swing = heads === "park" || still ? 0
        : heads === "cross" ? (720 - x) * (1 + Math.cos(phase))
        : heads === "circle" ? Math.sin(phase) * 183
        : heads === "chase" ? Math.sin(phase * 2) * 158
        : Math.cos(phase) * 95 + cue.lift * (203 - n * 83);
      const aim = (x + swing) * (1 - ending) + (500 + n * 41) * ending;
      const width = (n % 2 ? 57 : 98) * (id === "garage" ? 0.56 : 1) * (0.66 + cue.lift * 0.58);
      beam(ctx, x, 136 + (n % 2) * 6, aim, width, n % 2 ? tint : ivory, power * (id === "garage" ? 0.65 : 1));
    }
    glow(ctx, 166, 343, 225, 170, tint, power * 0.5);
    glow(ctx, 304, 426, 338, 51, tint, lights * (0.1 + cue.bass * 0.65 + cue.pulse * 0.2));
    const sweep = cue.sectionProgress;
    for (let n = 0; n < 13; n++) {
      const x = n * 55 + 25;
      const shine = sweep === null ? 0 : Math.exp(-(((n / 12 - 1 + sweep) * 7) ** 2)) * Math.sin(Math.PI * sweep);
      ctx.globalAlpha = lights * Math.min(1, 0.12 + 0.26 * cue.pulse + shine * (boost ? 0.3 : 1));
      ctx.fillStyle = shine > 0.4 ? ivory : tint;
      ctx.fillRect(x - 25, 461, 50, 4);
      ctx.globalAlpha = 1;
      glow(ctx, x, 462, 64, 31, tint, lights * shine * (boost ? 0.25 : 0.88));
    }
    if (id === "neon-club" || id === "world-arena") {
      ctx.strokeStyle = tint;
      ctx.globalAlpha = power * 0.62;
      for (let j = 0; j < 6; j++) {
        ctx.beginPath();
        ctx.moveTo(311, 386);
        ctx.lineTo(10 + j * 70, 128 + j * 18 + Math.sin(beat * Math.PI / 4) * 17);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (boost) {
      const phase = boost.phase ?? 0;
      const level = boost.level * (0.74 + 0.26 * Math.sin(Math.PI * phase) ** 2);
      if (id === "garage") {
        for (const x of [94, 363, 555]) glow(ctx, x, x === 94 ? 222 : x === 363 ? 208 : 163, 112, 159, warm, level);
      } else if (id === "amphitheater") {
        glow(ctx, 715, 320, 370, 172, warm, level * 0.78);
      } else if (id === "music-hall") {
        for (let i = 0; i < 3; i++) {
          ctx.lineWidth = 4;
          ctx.strokeStyle = warm;
          ctx.globalAlpha = level;
          ctx.beginPath();
          ctx.arc(720, 435, 335 + i * 46, Math.PI + 0.09, Math.PI * 1.236);
          ctx.stroke();
        }
      } else {
        for (let i = 0; i < 6; i++) {
          ctx.globalAlpha = level * (boost.phase === null ? 1 : 0.64 + 0.36 * Math.cos(2 * Math.PI * phase + i));
          ctx.strokeStyle = warm;
          ctx.lineWidth = 4;
          ctx.beginPath();
          if (id === "neon-club") {
            const x = 15 + i * 102;
            ctx.moveTo(x, 414);
            ctx.lineTo(x, 279 + i * 13);
            ctx.lineTo(x + 185, 102 + i * 21);
          } else {
            ctx.moveTo(0, 156 + i * 37);
            ctx.quadraticCurveTo(360, 265 + i * 37, 720, 265 + i * 37);
          }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
  if (lead) {
    const lamps = 5 - Math.ceil(-state.t * state.song.bpm / 60);
    for (let i = 0; i < 4; i++) {
      const x = 633 + i * 58;
      ctx.fillStyle = i < lamps ? ivory : "#1b1e2c";
      ctx.fillRect(x - 20, 161, 40, 9);
      if (i < lamps) glow(ctx, x, 165, 49, 44, colors[i % 2], lights);
    }
  }
  ctx.restore();
}

export function paintTourLabel(ctx: Context, w: number, h: number, state: DrawState) {
  const venue = state.activeVenue ?? VENUES[0];
  const index = VENUES.findIndex(item => item.id === venue.id);
  if (index < 0 || state.players.filter(player => player.enabled).length !== 1 || w < 1000) return;
  const tint = tourColors(venue.id)[0];
  const size = Math.min(1, w / 1440, h / 558);
  ctx.save();
  ctx.translate(w * 0.029, h * 0.635);
  ctx.scale(size, size);
  const scrim = ctx.createLinearGradient(-16, 0, 348, 0);
  scrim.addColorStop(0, "#070b13e6");
  scrim.addColorStop(0.76, "#070b1399");
  scrim.addColorStop(1, "#070b1300");
  ctx.fillStyle = scrim;
  ctx.fillRect(-16, -46, 366, 112);
  ctx.fillStyle = tint;
  ctx.fillRect(0, -29, 3, 80);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#c3cbd6";
  ctx.font = '600 14px "IBM Plex Mono", monospace';
  ctx.fillText(`WORLD TOUR   /   VENUE 0${index + 1}`, 17, -16);
  ctx.font = '700 23px "IBM Plex Sans", sans-serif';
  ctx.fillStyle = "#faf4e6";
  ctx.fillText(venue.name, 16, 15);
  ctx.font = '600 14px "IBM Plex Mono", monospace';
  ctx.fillStyle = tint;
  ctx.fillText(`CAPACITY   ${venue.capacity.toUpperCase()}`, 17, 45);
  ctx.restore();
}

// Four rows of deterministic silhouettes. Restrict reactions to the outer
// wings, even for a single wide player, and skip all movement in quiet modes.
const rows = Array.from({ length: 4 }, (_, row) =>
  Array.from({ length: 44 }, (_, column) => {
    const seed = row * 71 + column * 7;
    return { offset: noise(seed) - 0.45, y: noise(seed + 89), size: noise(seed + 71),
      phase: noise(seed + 93) * Math.PI, arm: noise(seed + 31), phone: noise(seed + 49) > 0.8 };
  }),
);

export function paintTourAudience(ctx: Context, w: number, h: number, state: DrawState, cue: ConcertCue) {
  const { crowd } = state.feel;
  if (crowd < 0.03) return;
  const id = state.activeVenue?.id ?? "garage";
  const colors = tourColors(id);
  const population = state.players.filter(player => player.enabled).length >= 3 ? 6
    : id === "garage" ? 7 : id === "neon-club" ? 12 : id === "music-hall" ? 14 : 22;
  const quiet = state.reduced || state.feel.preset === "calm";
  const reaction = !quiet && !state.demo && (state.status === "paused" || state.status === "playing") ? state.crowdReaction : null;
  const elapsed = reaction ? (state.t - reaction.time) / state.speed : -1;
  ctx.save();
  ctx.scale(w / 1440, h / 790);
  ctx.translate(0, -110);
  ctx.lineCap = "round";
  for (let side = 0; side < 2; side++) {
    ctx.save();
    if (side) { ctx.translate(1440, 0); ctx.scale(-1, 1); }
    const tint = colors[side];
    for (let row = 0; row < 4; row++) {
      const count = Math.max(4, population - row);
      for (let column = 0; column < count; column++) {
        const p = rows[row][column + side * 22];
        const x = (column + p.offset) * 554 / count;
        const s = 0.89 + 0.43 * row + p.size * 0.45;
        const delay = row * 0.13 + x / 2320 + side * 0.06;
        const wave = reaction && x < 230 && row * 0.23 < reaction.strength
          ? crowdWave(reaction, elapsed, delay) * reaction.strength * crowd : 0;
        const bounce = quiet ? 0 : Math.sin(cue.beatPosition * Math.PI + p.phase) * (1.8 + row + 3 * cue.lift);
        const y = 542 + (id === "garage" ? 67 : 0) + row * 98 + 37 * p.y + x * 0.047 - bounce - wave * 24;
        const skin = column % 2 ? "#080912" : "#0c0d19";
        ctx.globalAlpha = Math.sqrt(crowd);
        ctx.fillStyle = skin;
        ctx.strokeStyle = tint + "4a";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(x, y, 12 * s, 15 * s, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fill();
        ctx.fillRect(x - 7 * s, y + 8 * s, 14 * s, 13 * s);
        ctx.beginPath();
        ctx.ellipse(x, y + 40 * s, 26 * s, 25 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(x - 24 * s, y + 38 * s, 48 * s, 55 * s);
        if (p.arm > (id === "garage" ? 0.05 : 0.22) && wave <= 0.03) continue;
        const handX = x + s * (17 + 15 * p.size);
        const handY = y - s * (29 + p.y * 24 + wave * 28);
        ctx.strokeStyle = skin;
        ctx.lineWidth = 9 * s;
        ctx.beginPath();
        ctx.moveTo(x + 11 * s, y + 25 * s);
        ctx.lineTo(x + 24 * s, y - 2 * s);
        ctx.lineTo(handX, handY);
        ctx.stroke();
        ctx.fillStyle = tint;
        ctx.globalAlpha = crowd * (0.32 + wave * 0.6);
        ctx.fillRect(handX - 5 * s, handY + 5 * s, 10 * s, 2.5 * s);
        if (p.phone) {
          ctx.fillStyle = ivory;
          ctx.fillRect(handX - 4 * s, handY - 18 * s, 9 * s, 16 * s);
        } else {
          ctx.globalAlpha = crowd;
          ctx.lineWidth = 2.5 * s;
          ctx.beginPath();
          ctx.moveTo(handX - 6 * s, handY - 14 * s);
          ctx.lineTo(handX, handY);
          ctx.lineTo(handX + 5 * s, handY - 13 * s);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
  const shade = ctx.createLinearGradient(0, 562, 0, 900);
  shade.addColorStop(0, "#06081000");
  shade.addColorStop(1, "#060810e6");
  ctx.fillStyle = shade;
  ctx.globalAlpha = crowd;
  ctx.fillRect(0, 562, 1440, 338);
  ctx.restore();
}
