import { crowdWave, type ConcertCue } from "./concert-cues";
import type { DrawState } from "./renderer";
import { tourColors } from "./tour-art";

type Context = CanvasRenderingContext2D;
type Scene = Pick<DrawState, "status" | "demo" | "reduced" | "feel" | "t" | "speed" | "applause" | "crowdReaction">;
const dark = "#070914";
const tau = Math.PI * 2;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const width = 64, height = 80, headY = 30;

// Backlit profiles, seen from the pit. The neck endpoints join the same
// shoulders so the elbow and wrist joints work with every silhouette.
const profiles = [
  "M-7 11 Q-13 8 -12 -1 L-14 -4 L-12 -5 Q-13 -13 -7 -12 L-9 -15 L-3 -14 L-2 -17 L3 -14 L8 -15 L8 -12 Q14 -11 12 0 Q15 -1 12 5 L8 10",
  "M-7 11 Q-16 8 -12 -7 Q-11 -11 -5 -13 C-16 -22 -3 -29 3 -25 Q12 -21 5 -14 Q15 -10 12 1 L13 4 L10 5 L8 10",
  "M-7 11 Q-11 6 -12 1 L-15 -2 L-13 -6 Q-12 -17 1 -16 Q12 -15 13 -5 L21 -2 Q22 0 12 0 L11 5 L8 10",
  "M-7 11 Q-13 12 -13 8 Q-19 6 -16 1 Q-21 -2 -17 -6 Q-18 -13 -11 -12 Q-11 -17 -5 -16 Q-2 -22 3 -17 Q10 -19 10 -14 Q16 -15 15 -10 Q20 -7 16 -3 Q20 1 15 4 Q15 10 8 10",
  "M-7 11 L-18 15 Q-13 9 -14 0 Q-14 -18 1 -16 Q14 -16 13 0 Q13 9 17 13 L8 10",
  "M-7 11 Q-12 9 -12 1 Q-13 13 -22 17 Q-18 11 -19 -1 Q-19 -11 -12 -9 Q-6 -19 5 -14 Q14 -10 12 -1 L14 3 L11 4 L8 10",
];
const hands = [
  // Open palm, horns, edge-on clapping hand, phone.
  "M-3 2 L-5 -3 L-9 -8 Q-9 -10 -5 -7 L-6 -16 Q-5 -18 -3 -13 L-2 -19 Q0 -21 0 -13 L2 -19 Q4 -20 3 -12 L6 -16 Q8 -16 5 -6 L3 2 Z",
  "M-3 2 L-7 -15 Q-6 -19 -3 -9 L0 -10 L3 -9 L6 -19 Q9 -19 5 -4 L3 2 Z",
  "M-3 2 Q-5 -5 -2 -17 Q0 -23 2 -16 L3 -7 L5 -9 Q7 -8 3 2 Z",
  "M-3 2 L-8 -5 L-7 -10 L-6 -22 L6 -22 L7 -4 L3 2 Z",
];

// Cache both banks in one small texture. No per-person path construction,
// lighting gradients, image downloads or browser globals during SSR.
function makeAtlas(id: string) {
  const atlas = document.createElement("canvas");
  atlas.width = 2 * (profiles.length * width + hands.length * 24);
  atlas.height = 2 * 2 * height;
  const brush = atlas.getContext("2d")!;
  brush.scale(2, 2);
  for (const tint of tourColors(id)) {
    const light = brush.createLinearGradient(9, -16, -10, 45);
    light.addColorStop(0, tint + "90");
    light.addColorStop(.58, tint + "32");
    light.addColorStop(1, tint + "00");
    brush.save();
    brush.translate(width / 2, headY);
    for (const [i, head] of profiles.entries()) {
      const shoulder = i % 2 ? 23 : 27;
      const outline = new Path2D(head + ` L9 15 Q${shoulder} 18 ${shoulder} 29 L${shoulder + 1} 50 H-${shoulder + 1}
        L-${shoulder} 30 Q-${shoulder} 21 -8 15 Z`);
      brush.lineWidth = 2;
      brush.strokeStyle = light;
      brush.stroke(outline);
      brush.fillStyle = dark;
      brush.fill(outline);
      brush.fillStyle = tint + "1e";
      brush.fill(new Path2D("M10 18 Q25 24 22 36 Q18 25 6 24 Q13 22 10 18"));
      brush.fill(new Path2D("M-14 26 Q-19 29 -22 38 L-21 32 Q-20 25 -14 26"));
      brush.fillStyle = tint + "30";
      brush.fill(new Path2D("M-7 15 Q6 18 8 12 L9 15 Q18 17 23 22 Q10 18 8 17 Q1 22 -7 15"));
      brush.fillStyle = tint + "38";
      brush.fill(new Path2D("M1 -12 Q12 -12 10 -1 Q8 -10 1 -12"));
      brush.translate(width, 0);
    }
    brush.translate(12 - width / 2, 0);
    for (const [i, shape] of hands.entries()) {
      const hand = new Path2D(shape);
      brush.lineWidth = 1.6;
      brush.strokeStyle = tint + "99";
      brush.stroke(hand);
      brush.fillStyle = dark;
      brush.fill(hand);
      if (i === 3) {
        const screen = brush.createLinearGradient(0, -20, 0, -7);
        screen.addColorStop(0, tint);
        screen.addColorStop(.5, "#fff4dd");
        screen.addColorStop(1, "#494068");
        brush.fillStyle = screen;
        brush.fillRect(-4.5, -20, 9, 14);
        brush.fillStyle = "#ed5073";
        brush.fillRect(1.5, -19, 2, 2);
        brush.fillStyle = "#fff4dd";
        brush.fillRect(-1, -5, 2, 1.5);
      }
      brush.translate(24, 0);
    }
    brush.restore();
    brush.translate(0, height);
  }
  return { atlas, id };
}

let cached: ReturnType<typeof makeAtlas> | undefined;
function noise(seed: number) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

const fans = Array.from({ length: 4 }, (_, row) => Array.from({ length: 44 }, (_, i) => {
  const seed = (row * 44 + i) * 11;
  return {
    x: noise(seed) * .52 + .18, y: noise(seed + 1) * 42,
    size: .91 + .43 * row + noise(seed + 2) * .29,
    phase: noise(seed + 3) * tau, tempo: noise(seed + 4) > .62 ? 1 : .5,
    profile: Math.floor(noise(seed + 5) * profiles.length),
    threshold: noise(seed + 6), hand: (i + 3 * row + Math.floor(i / 22)) % hands.length,
    direction: noise(seed + 8) > .5 ? 1 : -1,
  };
}));

// Sample once per side. Real input lifts the nearest spectators first.
// Keeping the beat and the ripple on the song clock freezes both on pause.
export function audienceCue(state: Scene, beat: number, side: number) {
  const still = state.reduced || state.feel.preset === "calm" || state.t < 0 ||
    (state.status !== "playing" && state.status !== "paused");
  const live = !still && !state.demo;
  const reaction = live ? state.crowdReaction : null;
  const applause = live ? state.applause : null;
  return {
    side, still, beat: still ? 0 : beat, reaction,
    elapsed: reaction ? (state.t - reaction.time) / state.speed : 0,
    level: applause?.level ?? 0,
    lift: applause ? applause.lift * (.65 + (side ? .35 : -.35) * applause.side) : 0,
  };
}

export function audienceWave(cue: ReturnType<typeof audienceCue>, row: number, x: number) {
  if (!cue.reaction || row * .23 >= cue.reaction.strength) return 0;
  // Delay each bank by at most .6 s so the wave settles even after Overdrive.
  return crowdWave(cue.reaction, cue.elapsed, row * .13 + x / 2320 + cue.side * .06);
}

// Solve a two-link arm from shoulder to wrist. The elbow folds outward as
// hands come together overhead. Keep the phone upright through the sway.
function raise(ctx: Context, atlas: HTMLCanvasElement, side: number, tint: string, direction: number,
  hand: number, reach: number, sway: number, clap: number) {
  const x = 34 + (hand === 2 ? -31 + 19 * clap : -12 + direction * sway * 14) * reach;
  const y = 33 - 62 * reach;
  const dx = x - 15, dy = y - 22;
  const bend = Math.sqrt(Math.max(0, 28 ** 2 / (dx * dx + dy * dy) - .25));
  ctx.save();
  ctx.scale(direction, 1);
  ctx.beginPath();
  ctx.moveTo(15, 22);
  ctx.lineTo(15 + dx * .5 - dy * bend, 22 + dy * .5 + dx * bend);
  ctx.lineTo(x, y);
  ctx.strokeStyle = tint + "56";
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.translate(x, y);
  ctx.rotate(hand === 2 ? -.07 : sway * direction * (hand === 3 ? .09 : .29));
  ctx.drawImage(atlas, 2 * (profiles.length * width + hand * 24), side * height * 2, 48, 72, -12, -headY, 24, 36);
  ctx.fillStyle = tint;
  ctx.fillRect(-4, 2, 8, 2.6);
  ctx.restore();
}

export function paintTourAudience(ctx: Context, w: number, h: number, state: DrawState, cue: ConcertCue, fullWidth = false) {
  const { crowd } = state.feel;
  if (crowd < .03) return;
  const id = state.activeVenue?.id ?? "garage";
  if (cached?.id !== id) cached = makeAtlas(id);
  const { atlas } = cached;
  const colors = tourColors(id);
  const population = !fullWidth && state.players.filter(player => player.enabled).length >= 3 ? 6
    : id === "garage" ? 7 : id === "neon-club" ? 10 : id === "music-hall" ? 11 : id === "amphitheater" ? 13 : 15;
  ctx.save();
  ctx.scale(w / 1440, h / 790);
  ctx.translate(0, -110);
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.globalAlpha = Math.min(1, crowd / .7);

  for (let side = 0; side < 2; side++) {
    ctx.save();
    if (side) { ctx.translate(1440, 0); ctx.scale(-1, 1); }
    const bank = audienceCue(state, cue.beatPosition, side);
    const { beat, still, level, lift } = bank;
    // In the concert film the pit spans the whole stage. Only the first
    // rows reach the bottom of this crop, so skip the hidden spectators.
    for (let row = 0; row < (fullWidth ? 3 : fans.length); row++) {
      const count = Math.max(4, Math.round(population * (fullWidth ? 1.45 : 1) / (1 + .54 * row)));
      for (let i = 0; i < count; i++) {
        const p = fans[row][i + side * 22];
        const s = p.size;
        const x = (i + p.x) * (fullWidth ? 720 : 515 - row * 62) / count;
        // Keep every moving wrist inside its wing, even in the front row.
        const wing = fullWidth || x + 50 * s < 340;
        const wave = wing ? audienceWave(bank, row, x) * crowd : 0;
        const roll = wing && level ? level * (.5 + .5 * Math.cos(tau * (beat / 8 - row * .07 - x / 900 - side * .25))) ** 4 : 0;
        const response = wing ? clamp(wave + .52 * roll + .28 * lift) : 0;
        const sway = still ? 0 : Math.sin(beat * Math.PI / 2 + p.phase);
        const nod = still ? 0 : Math.cos(beat * tau * p.tempo + p.phase * .42);
        const bounce = nod * s * (1.3 + cue.lift + response * 2) + response * 26;
        const y = 538 + (id === "garage" ? 40 : 0) + row * 86 + p.y + x * .045 - bounce;
        const drift = x + sway * s * (1.7 + 2.3 * response);
        const raised = wing ? clamp((id === "garage" ? .28 : .37) + .72 * level + .62 * wave - p.threshold * 1.35) : 0;
        if (raised > .04) {
          const reach = Math.min(1, raised * 2.6);
          ctx.save();
          ctx.translate(drift, y);
          ctx.scale(s, s);
          if (p.hand === 2) {
            const clap = Math.max(0, Math.abs(Math.cos(beat * Math.PI * .5 + p.phase * .045)) - .14);
            raise(ctx, atlas, side, colors[side], -1, 2, reach, sway, clap);
            raise(ctx, atlas, side, colors[side], 1, 2, reach, sway, clap);
          } else {
            const pump = .84 + .09 * nod + .07 * response;
            raise(ctx, atlas, side, colors[side], p.direction, p.hand, reach * pump, sway, 0);
          }
          ctx.restore();
        }
        // Only resample the head and shoulders. The unlit shirt below is
        // solid, and most of the front row is cropped by the viewport.
        const bottom = y + (height - headY) * s;
        if (bottom < 900) {
          const waist = (p.profile % 2 ? 24 : 28) * s;
          ctx.fillStyle = dark;
          ctx.fillRect(drift - waist, bottom - 1, 2 * waist, 46 * s);
        }
        const visible = Math.min(height, headY + (900 - y) / s);
        ctx.drawImage(atlas, p.profile * width * 2, side * height * 2, width * 2, visible * 2,
          drift - width * s / 2, y - headY * s, width * s, visible * s);
      }
    }
    ctx.restore();
  }
  const shade = ctx.createLinearGradient(0, 562, 0, 900);
  shade.addColorStop(0, "#06081000");
  shade.addColorStop(1, "#060810ac");
  ctx.fillStyle = shade;
  ctx.globalAlpha = crowd;
  ctx.fillRect(0, 562, 1440, 338);
  ctx.restore();
}
