import type { ConcertCue } from "./concert-cues";
import { beatsBetween } from "./tempo-clock.ts";
import type { DrawState } from "./renderer";

type Context = CanvasRenderingContext2D;
type Stage = Pick<DrawState, "t" | "tour" | "feel" | "reduced" | "activeVenue" | "concertEnergy" | "overdriveActive">
  & { song: Pick<DrawState["song"], "bpm" | "duration" | "beats" | "tempoMap"> };

// Each bank completes one movement over a whole number of bars. The
// slowest sweep belongs to the sun behind the outdoor stage.
const periods: Record<string, number> = {
  garage: 8, "neon-club": 4, "music-hall": 16, amphitheater: 32, "world-arena": 8,
};

function ease(value: number) {
  const x = Math.max(0, Math.min(1, value));
  return x * x * (3 - 2 * x);
}

// Use chart beats and the recorded crowd meter, never wall time or live
// analyser data. A pause, chapter jump or backwards seek lands on the same cue.
export function concertLighting(state: Stage, cue: ConcertCue) {
  const { concertEnergy, feel, song, t } = state;
  if (concertEnergy == null || state.tour === false || state.reduced || feel.preset === "calm" || !feel.lights) return null;
  const venue = state.activeVenue?.id ?? "garage";
  const beat = t < 0 || !song.beats.length ? t * song.bpm / 60 : cue.beatPosition;
  const left = beatsBetween(song, t, song.duration);
  // The first half of the reveal accompanies the count-in. Replays start
  // at beat zero, with the band in the light and the wings still in shadow.
  const iris = Math.min(ease((beat + 2) / 4), ease(left / 3));
  const phase = beat * 2 * Math.PI / (periods[venue] ?? 8);
  const swell = (1 - Math.cos(beat * Math.PI / 2)) / 2;
  const spread = 0.35 + 0.4 * cue.lift + 0.25 * concertEnergy;
  const power = feel.lights * (0.24 + 0.43 * spread + 0.33 * concertEnergy)
    * (1 - 0.24 * swell) * (0.25 + 0.75 * iris) * (state.overdriveActive ? 0.45 : 1);
  return { venue, phase, iris, spread, power, lights: feel.lights };
}

export type Lighting = NonNullable<ReturnType<typeof concertLighting>>;

// A feathered aperture over the band, below the crowd, labels and highway.
// It lives in screen space so a close-up never takes the iris off centre.
export function paintIris(ctx: Context, w: number, h: number, cue: Lighting | null) {
  if (!cue || cue.iris === 1) return;
  ctx.save();
  ctx.translate(w / 2, h * 0.19);
  ctx.scale(w / 2, h * 0.31);
  const opening = 0.05 + cue.iris * 1.04;
  const shade = ctx.createRadialGradient(0, 0, opening, 0, 0, opening + 0.33);
  shade.addColorStop(0, "#04061000");
  shade.addColorStop(0.55, "#0406108f");
  shade.addColorStop(1, "#040610fa");
  ctx.globalAlpha = Math.min(1, (1 - cue.iris) * 3) * Math.sqrt(cue.lights);
  ctx.fillStyle = shade;
  ctx.fillRect(-1, -1, 2, 4);
  ctx.restore();
}

// Cast a shaft of light from a fixture, with a hotter core in the haze.
function shaft(ctx: Context, x: number, y: number, endX: number, endY: number, width: number, tint: string) {
  const fill = ctx.createLinearGradient(x, y, endX, endY);
  fill.addColorStop(0, tint + "eb");
  fill.addColorStop(0.35, tint + "62");
  fill.addColorStop(1, tint + "00");
  ctx.fillStyle = fill;
  for (let i = 0; i < 2; i++) {
    const r = i ? width * 0.46 : width;
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(endX + r, endY);
    ctx.lineTo(endX - r, endY);
    ctx.fill();
  }
}

function filament(ctx: Context, tint: string, width: number) {
  ctx.strokeStyle = tint + "57";
  ctx.lineWidth = width * 5;
  ctx.stroke();
  ctx.strokeStyle = tint;
  ctx.lineWidth = width * 2;
  ctx.stroke();
  ctx.strokeStyle = "#fff7dc";
  ctx.lineWidth = width;
  ctx.stroke();
}

// Called once per wing in the same mirrored 1440 × 900 poster coordinates
// as the physical trusses, pendants and uplights in tour-art.ts.
export function paintConcertWing(ctx: Context, cue: Lighting, side: number, tint: string) {
  const { venue, phase, power, spread } = cue;
  const swing = Math.cos(phase);
  ctx.save();
  if (venue === "garage") {
    // The three amber pendants answer one another across the room.
    for (let i = 0; i < 3; i++) {
      const x = i === 0 ? 94 : i === 1 ? 363 : 555;
      const y = i === 0 ? 221 : i === 1 ? 208 : 165;
      ctx.globalAlpha = power * (0.58 + 0.42 * Math.cos(phase - i * 0.86 + side * Math.PI));
      shaft(ctx, x, y, x, 424, 100 + 92 * spread, "#ffb051");
    }
  } else if (venue === "neon-club") {
    // Two banks of narrow, crossed lasers cut through the club haze.
    ctx.globalAlpha = power;
    const reach = 550 + 180 * swing;
    shaft(ctx, 293, 375, reach, 96, spread * 273, tint);
    ctx.beginPath();
    for (let i = -3; i <= 3; i++) {
      ctx.moveTo(293, 375);
      ctx.lineTo(reach + i * 90 * spread, 110);
    }
    filament(ctx, tint, 1.1);
  } else if (venue === "music-hall") {
    // The sweep travels along three nested gilded organ arches.
    ctx.globalAlpha = power;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const r = 335 + i * 46;
      const a = Math.PI + 0.18 + (0.5 + 0.39 * Math.sin(phase - i * 0.56)) * 0.87;
      ctx.moveTo(720 + r * Math.cos(a), 435 + r * Math.sin(a));
      ctx.arc(720, 435, r, a, a + 0.54);
    }
    filament(ctx, "#ffb74b", 3);
    shaft(ctx, 323, 151, 512 + 140 * swing, 414, 142 * spread, "#ffce79");
  } else if (venue === "amphitheater") {
    // Widen a fan from the rim of the striped sun on the horizon.
    ctx.globalAlpha = power * 0.72;
    ctx.beginPath();
    for (let i = 0; i < 11; i++) {
      const angle = 0.2 + i * 0.112 + 0.12 * swing;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const length = 220 + (i % 2 ? 185 : 420) * spread;
      ctx.moveTo(720 - 148 * dx, 331 - 148 * dy);
      ctx.lineTo(720 - length * (dx + 0.038 * dy), 331 - length * (dy - 0.038 * dx));
      ctx.lineTo(720 - length * (dx - 0.038 * dy), 331 - length * (dy + 0.038 * dx));
    }
    const rays = ctx.createRadialGradient(720, 331, 148, 720, 331, 620);
    rays.addColorStop(0, "#fff5b5");
    rays.addColorStop(1, "#ffaf5000");
    ctx.fillStyle = rays;
    ctx.fill();
  } else {
    // The stadium uplights split apart as the halo rises behind the kit.
    ctx.globalAlpha = power;
    for (let i = 0; i < 4; i++) {
      const x = 221 + i * 144;
      shaft(ctx, x, 374, x + (i - 1.5) * (140 + 125 * swing) * spread, 86, 74, tint);
    }
    ctx.beginPath();
    const edge = Math.PI + 0.18 + (0.46 - 0.44 * swing);
    for (let i = 0; i < 4; i++) {
      const radius = 195 + 12 * i;
      ctx.moveTo(720 + radius * Math.cos(edge), 365 + (radius + 10) * Math.sin(edge));
      ctx.ellipse(720, 365, radius, radius + 10, 0, edge, edge + 0.46);
    }
    filament(ctx, tint, 2.8);
  }
  ctx.restore();
}
