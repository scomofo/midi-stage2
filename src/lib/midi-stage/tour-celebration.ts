import { ENCORES, FINALE_ID } from "./career";
import { closingLight, paintClosingWing } from "./curtain-lights";
import type { DrawState } from "./renderer";
import { tourColors } from "./tour-art";

type Context = CanvasRenderingContext2D;
const encoreIds = new Set<string>(ENCORES.map(({ songId }) => songId));
type Show = Pick<DrawState, "t" | "speed" | "status" | "demo" | "tour" | "practice" | "reduced" | "feel" | "crowdReaction">
  & { song: Pick<DrawState["song"], "id" | "original" | "bpm" | "duration" | "sections"> };

// The chart owns the encore choreography. Only real streaks and Overdrive
// launch an extra wave. Both sources use song time, including during a pause.
export function celebrationCue(state: Show, sectionProgress: number | null) {
  const { song, t, status, feel, crowdReaction } = state;
  if (state.tour === false || state.reduced || feel.preset === "calm" || !feel.lights ||
    (status !== "playing" && status !== "paused") || t < 0 || t >= song.duration) return null;

  const encore = song.original && encoreIds.has(song.id);
  let phase = 0, strength = 0;
  let finale = false;
  if (encore && sectionProgress !== null) {
    phase = sectionProgress;
    strength = 0.62;
  }
  if (crowdReaction && !state.demo) {
    const age = (t - crowdReaction.time) / state.speed;
    const progress = age / (crowdReaction.kind === "overdrive" ? 1.9 : 1.55);
    if (progress >= 0 && progress < 1) {
      phase = progress;
      strength = 0.52 + 0.48 * crowdReaction.strength;
    }
  }

  // A practice slice keeps the song ID, but contains only its own marker.
  // Save the curtain call for the last four beats of a complete arrangement.
  if (encore && !state.practice && !state.demo && song.sections.length > 1) {
    const beatsLeft = (song.duration - t) * song.bpm / 60;
    if (beatsLeft <= 4) {
      phase = 1 - beatsLeft / 4;
      strength = 1;
      finale = song.id === FINALE_ID;
    }
  }
  if (!strength) return null;
  const light = feel.lights * strength * Math.sin(Math.PI * phase);
  return { phase, light, particles: light * feel.juice, finale };
}

const gold = "#ffcb68";
const ivory = "#fff7d8";

// Outline the same path three times for a soft halo and hot filament. Each
// bank of fixtures is batched, without per-bulb gradients or shadow filters.
function illuminate(ctx: Context, tint: string, light: number, width: number) {
  ctx.strokeStyle = tint;
  ctx.lineWidth = width * 5;
  ctx.globalAlpha = light * 0.2;
  ctx.stroke();
  ctx.lineWidth = width * 2;
  ctx.globalAlpha = light * 0.54;
  ctx.stroke();
  ctx.strokeStyle = ivory;
  ctx.lineWidth = width;
  ctx.globalAlpha = light;
  ctx.stroke();
}

// Trace the architecture painted in tour-art.ts. The origin is the left
// wing, mirrored on the other side. Each bank opens toward the audience.
function fixtures(ctx: Context, id: string, tint: string, phase: number, light: number) {
  ctx.beginPath();
  if (id === "garage") {
    // Edison bulbs on the slack cables across the roll-up door.
    for (let row = 0; row < 2; row++) {
      for (let i = 1; i < 16; i++) {
        const u = i / 16;
        const x = row ? 270 + u * 216 : 110 + u * 254;
        const y = row ? 122 - 5 * u + 234 * u * (1 - u) : 126 - 4 * u + 166 * u * (1 - u);
        ctx.moveTo(x, y + 3);
        ctx.lineTo(x, y + 6);
      }
    }
    illuminate(ctx, gold, light, 4);
  } else if (id === "neon-club") {
    // A chase travels up the bent neon tubes on the back wall.
    for (let i = 0; i < 5; i++) {
      const x = 15 + 102 * i, y = 279 + 13 * i;
      const u = phase * 1.35 - 0.07 * i;
      const start = Math.max(0, u - 0.44), end = Math.min(1, Math.max(0, u));
      ctx.moveTo(x + start * 185, y - start * (177 - 8 * i));
      ctx.lineTo(x + end * 185, y - end * (177 - 8 * i));
    }
    illuminate(ctx, tint, light, 4);
  } else if (id === "music-hall") {
    // Three tiers of gilded balcony rails, then the pipe organ arches.
    for (let i = 0; i < 3; i++) {
      const y = 180 + i * 98;
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(122, y, 244, y + 51);
      const r = 335 + i * 46, a = Math.PI + 0.18 + phase * 0.55;
      ctx.moveTo(720 + r * Math.cos(a), 435 + r * Math.sin(a));
      ctx.arc(720, 435, r, a, a + 0.46);
    }
    illuminate(ctx, gold, light, 3);
  } else if (id === "amphitheater") {
    // Fan a second sunrise out from the striped solar disc.
    for (let i = 0; i < 10; i++) {
      const angle = 0.03 + i * 0.091 + phase * 0.15;
      const x = Math.cos(angle), y = Math.sin(angle);
      const length = 215 + (i % 2 ? 132 : 226) * phase;
      ctx.moveTo(720 - 153 * x, 331 - 153 * y);
      ctx.lineTo(720 - length * x, 331 - length * y);
    }
    illuminate(ctx, gold, light, 2.5);
  } else {
    // A band of light rolls through each curved bank of stadium seating.
    for (let i = 0; i < 3; i++) {
      const y = 152 + i * 74;
      const x = (1 - phase) * 510;
      for (let j = 0; j < 24; j++) {
        const u = x + j * 8;
        const top = y + 109 * (1 - ((u - 720) / 720) ** 2);
        ctx.moveTo(u, top);
        ctx.lineTo(u, top + 5);
      }
    }
    illuminate(ctx, tint, light, 3.5);
  }
}

// Deterministic spark trajectories: an initial radial burst loses speed to
// drag, then falls under gravity. No mutable particles or per-frame RNG.
const sparks = Array.from({ length: 48 }, (_, i) => {
  const angle = i * 2.399963;
  const radius = 0.54 + 0.46 * ((i * 19) % 47) / 46;
  return { dx: Math.cos(angle) * radius, dy: Math.sin(angle) * radius };
});

function burst(ctx: Context, x: number, y: number, radius: number, age: number, tint: string, power: number) {
  if (age <= 0 || age >= 1) return;
  const tail = Math.max(0, age - 0.16);
  const headR = radius * (1 - (1 - age) ** 3);
  const tailR = radius * (1 - (1 - tail) ** 3);
  const headY = y + radius * 0.65 * age ** 2;
  const tailY = y + radius * 0.65 * tail ** 2;
  ctx.beginPath();
  for (const { dx, dy } of sparks) {
    ctx.moveTo(x + dx * tailR, tailY + dy * tailR);
    ctx.lineTo(x + dx * headR, headY + dy * headR);
  }
  const heat = power * Math.sin(Math.PI * age);
  illuminate(ctx, tint, heat, 2);
  // Keep the leading embers hot as the trails curve back toward the stage.
  ctx.beginPath();
  for (const { dx, dy } of sparks) {
    const px = x + dx * headR, py = headY + dy * headR;
    ctx.moveTo(px + 2.1, py);
    ctx.arc(px, py, 2.1, 0, Math.PI * 2);
  }
  ctx.fillStyle = ivory;
  ctx.globalAlpha = Math.min(1, heat * 1.45);
  ctx.fill();
}

export function paintTourCelebration(ctx: Context, w: number, h: number, state: DrawState, sectionProgress: number | null) {
  const closing = closingLight(state);
  const cue = closing ?? celebrationCue(state, sectionProgress);
  if (!cue) return;
  const { phase, light, particles, finale } = cue;
  const id = state.activeVenue?.id ?? "garage";
  const colors = tourColors(id);
  ctx.save();
  ctx.scale(w / 1440, h / 790);
  ctx.translate(0, -110);
  // Stop just above the nearest highway horizon (34.5% of canvas height).
  ctx.beginPath();
  ctx.rect(0, 110, 1440, 264);
  ctx.clip();
  ctx.lineCap = "round";
  for (let side = 0; side < 2; side++) {
    if (side) { ctx.translate(1440, 0); ctx.scale(-1, 1); }
    fixtures(ctx, id, colors[side], phase, light);
    if (closing) paintClosingWing(ctx, id, side, colors[side], closing);
    if (closing && finale && particles) {
      burst(ctx, 175, 211, 110, phase / 0.78, colors[side], particles);
      burst(ctx, 326, 202, 78, (phase - 0.24) / 0.76, gold, particles);
    }
  }
  ctx.restore();
}
