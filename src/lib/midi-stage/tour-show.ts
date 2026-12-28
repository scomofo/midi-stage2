import { paintLightShaft } from "./light-shaft";
import { VENUES } from "./career";
import { beatsBetween } from "./tempo-clock.ts";
import type { ConcertCue, OverdriveCue } from "./concert-cues";
import { paintConcertWing, studioLighting, type Lighting } from "./concert-lighting";
import type { DrawState } from "./renderer";
import { tourColors } from "./tour-art";

type Context = CanvasRenderingContext2D;
const ivory = "#fff6da";

export { paintTourAudience } from "./tour-audience";

// Rasterize each lamp color once. The same falloff projects onto lens flares,
// haze and floor pools, even when the fixtures move or change brightness.
const lightsByColor = new Map<string, HTMLCanvasElement>();

function glow(ctx: Context, x: number, y: number, rx: number, ry: number, tint: string, intensity: number) {
  if (intensity < 0.01) return;
  let light = lightsByColor.get(tint);
  if (!light) {
    light = ctx.canvas.ownerDocument.createElement("canvas");
    light.width = light.height = 128;
    const brush = light.getContext("2d")!;
    const radial = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
    radial.addColorStop(0, tint);
    radial.addColorStop(0.32, tint + "70");
    radial.addColorStop(1, tint + "00");
    brush.fillStyle = radial;
    brush.fillRect(0, 0, 128, 128);
    lightsByColor.set(tint, light);
  }
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * Math.min(1, intensity);
  ctx.drawImage(light, x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = alpha;
}

// The yoke stays attached to the truss. Only the head tilts, with the lens
// at the optical origin of its beam. Unlit heads still silhouette the rig.
function fixture(ctx: Context, x: number, y: number, aim: number, tint: string, power: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#090c16";
  ctx.fillRect(-4, -28, 8, 14);
  ctx.fillRect(-15, -19, 30, 9);
  ctx.rotate(-0.62 * Math.atan2(aim - x, 425 - y));
  ctx.fillStyle = "#272a3c";
  ctx.fillRect(-11, -20, 22, 19);
  ctx.fillStyle = "#090b13";
  ctx.fillRect(-8, -19, 16, 17);
  ctx.fillRect(-13, -8, 26, 8);
  ctx.globalAlpha = Math.min(1, power * 2.4);
  ctx.fillStyle = tint;
  ctx.fillRect(-10, -5, 20, 6);
  ctx.restore();
  if (power < 0.01) return;
  glow(ctx, x, y, 56, 50, tint, power * 0.94);
  glow(ctx, x, y, 83, 5, tint, power * 0.76);
  glow(ctx, x, y, 16, 9, ivory, Math.min(1, power * 2.2));
}

// All positions share the poster's design coordinates. Put the musical cues on
// real fixtures in the painting so switching rooms changes more than the tint.
export function paintTourRig(ctx: Context, w: number, h: number, state: DrawState, cue: ConcertCue,
  boost: OverdriveCue | null, lighting: Lighting | null = null) {
  const id = state.activeVenue?.id ?? "garage";
  const colors = tourColors(id);
  const { lights, heads } = state.feel;
  if (!lights) return;
  const still = state.reduced || state.feel.preset === "calm";
  const parked = still || heads === "park" || state.t < 0;
  const beat = parked ? 0 : cue.beatPosition;
  const wing = lighting ?? studioLighting(id, cue, lights, !!boost, parked);
  const lead = !still && state.t < 0;
  // Pull the white wash down when the venue's own fixtures take the lead.
  const power = lights * (lighting ? 0.16 + lighting.iris * (0.1 + cue.lift * 0.13 + cue.pulse * 0.08)
    : lead ? 0.16 : 0.35 + cue.pulse * 0.2 + cue.lift * 0.31 + cue.level * 0.14);
  const ending = parked ? 0 : Math.min(1, Math.max(0, 1 - beatsBetween(state.song, state.t, state.song.duration) / 2));
  ctx.save();
  ctx.scale(w / 1440, h / 790);
  ctx.translate(0, -110);
  for (let side = 0; side < 2; side++) {
    ctx.save();
    if (side) { ctx.translate(1440, 0); ctx.scale(-1, 1); }
    const tint = colors[side];
    const warm = side ? "#be99ff" : "#ffc064";
    if (!still && !lead) paintConcertWing(ctx, wing, side, tint);
    for (let n = 0; n < 5; n++) {
      const x = 133 + n * 121;
      const phase = n * 0.87 + beat * Math.PI / 8;
      const swing = parked ? 0
        : heads === "cross" ? (720 - x) * (1 + Math.cos(phase))
        : heads === "circle" ? Math.sin(phase) * 183
        : heads === "chase" ? Math.sin(phase * 2) * 158
        : Math.cos(phase) * 95 + cue.lift * (203 - n * 83);
      const aim = (x + swing) * (1 - ending) + (500 + n * 41) * ending;
      // Leave space for the garage pendants and the sunset. Larger venues
      // bring in more pairs with a gentle four-bar crossfade between banks.
      const y = n % 2 ? 142 : 136;
      const active = id === "world-arena" ? n !== 2 : id === "amphitheater" ? n < 2
        : id === "garage" ? n === 0 || n === 3 : n % 2 === 0;
      const color = id === "garage" ? (n === 0 ? "#ffb051" : "#91efdc")
        : id === "music-hall" ? (n === 2 ? tint : "#ffce79")
        : n === 2 || n === 1 ? ivory : tint;
      const bank = 0.78 + 0.22 * Math.cos(phase + side * Math.PI);
      const amount = active ? power * bank * (id === "garage" ? 0.61 : 1) : 0;
      fixture(ctx, x, y, aim, color, amount);
      if (!active) continue;
      const width = (n % 2 ? 63 : 106) * (0.72 + cue.lift * 0.52);
      ctx.globalAlpha = amount;
      paintLightShaft(ctx, x, y, aim, 425, width, color);
      glow(ctx, aim, 414, width * 1.5, 21, color, 0.45);
      ctx.globalAlpha = 1;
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
  const response = state.feel.callouts && state.ovation;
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
  ctx.fillText(response ? "4 ON-TIME HITS" : `WORLD TOUR   /   VENUE 0${index + 1}`, 17, -16);
  ctx.font = '700 23px "IBM Plex Sans", sans-serif';
  ctx.fillStyle = "#faf4e6";
  ctx.fillText(response ? "Crowd claps along" : venue.name, 16, 15);
  ctx.font = '600 14px "IBM Plex Mono", monospace';
  ctx.fillStyle = tint;
  if (response) {
    response.beats.forEach((beat, i) => {
      ctx.fillStyle = state.t >= beat ? tint : "#505768";
      ctx.fillRect(18 + 44 * i, 41, 38, 7);
    });
  } else ctx.fillText(`CAPACITY   ${venue.capacity.toUpperCase()}`, 17, 45);
  ctx.restore();
}
