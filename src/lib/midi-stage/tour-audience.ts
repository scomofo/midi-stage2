import { crowdWave, type ConcertCue } from "./concert-cues";
import { clapMotion } from "./ovation";
import type { DrawState } from "./renderer";
import { tourColors } from "./tour-art";

type Context = CanvasRenderingContext2D;
type Scene = Pick<DrawState, "status" | "demo" | "reduced" | "feel" | "t" | "speed" | "applause" | "crowdReaction" | "concertEnergy" | "ovation" | "recovery">;
const dark = "#070914";
const tau = Math.PI * 2;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
function ease(n: number) {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
}
const width = 64, height = 80, headY = 30;

// Keep roughly the same number of articulated fans in the pit. The distant
// rows are painted once, so even a stadium costs only a handful of blits.
const houses = {
  garage: { pit: 7, rows: 0, gesture: "friends" },
  "neon-club": { pit: 10, rows: 0, gesture: "batons" },
  "music-hall": { pit: 11, rows: 2, gesture: "applause" },
  amphitheater: { pit: 13, rows: 4, gesture: "flags" },
  "world-arena": { pit: 15, rows: 8, gesture: "phones" },
} as const;
type Gesture = typeof houses[keyof typeof houses]["gesture"];

export function houseAudience(id: string) {
  return Object.hasOwn(houses, id) ? houses[id as keyof typeof houses] : houses.garage;
}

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

// Hand-painted placards. The two marks match the streak and Overdrive
// rewards. Keep the folded corners and strips of tape at every venue.
const signs = [
  "M0 -18 L5 -6 L19 -5 L8 4 L11 17 L0 10 L-12 17 L-8 4 L-19 -5 L-5 -6 Z",
  "M-1 -18 H14 L4 -4 H14 L-12 19 L-4 4 H-14 Z",
];
const haloX = profiles.length * width;
const signX = haloX + hands.length * 24;
const signWidth = 100;

// Cache both banks in one small texture. No per-person path construction,
// lighting gradients, image downloads or browser globals during SSR.
function makeAtlas(id: string, fullWidth: boolean) {
  const atlas = document.createElement("canvas");
  atlas.width = 2 * (signX + signs.length * signWidth);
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
    brush.save();
    brush.translate(signX + signWidth / 2, height / 2);
    brush.lineJoin = "round";
    for (const mark of signs) {
      const paper = new Path2D("M-42 -24 L40 -26 L43 20 L37 26 L-40 25 Z");
      brush.lineWidth = 5;
      brush.strokeStyle = dark;
      brush.stroke(paper);
      brush.fillStyle = tint;
      brush.fill(paper);
      brush.fillStyle = dark;
      brush.fill(new Path2D("M-37 -19 L35 -20 L37 17 L33 21 L-35 20 Z"));
      brush.fillStyle = tint;
      brush.fill(new Path2D("M-32 -14 L-19 -11 L-23 -8 Z M-32 5 L-22 1 L-21 6 Z M20 9 L23 5 L32 14 Z M22 -5 L30 -11 L32 -8 Z"));
      brush.fillStyle = "#fff4da";
      brush.fill(new Path2D(mark));
      brush.fillStyle = "#fff4dadb";
      brush.fill(new Path2D("M-43 -16 L-30 -28 L-26 -24 L-40 -11 Z M27 23 L40 12 L44 17 L31 28 Z"));
      brush.translate(signWidth, 0);
    }
    brush.restore();
    // The lower half of the first hand cell holds a wristband reflection.
    const glow = brush.createRadialGradient(haloX + 12, 56, 0, haloX + 12, 56, 12);
    glow.addColorStop(0, "#fffbe7");
    glow.addColorStop(.36, tint + "aa");
    glow.addColorStop(1, tint + "00");
    brush.fillStyle = glow;
    brush.fillRect(haloX, 44, 24, 24);
    brush.translate(0, height);
  }
  return { atlas, id, fullWidth, stands: makeStands(id, fullWidth) };
}

let cached: ReturnType<typeof makeAtlas> | undefined;
function noise(seed: number) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

const standHeight = 134;
const wingWidth = 324;

// The left half stores the upper rows. The right half holds the lights in
// those same seats, ready to reveal in sections when a wave sweeps past.
function makeStands(id: string, fullWidth: boolean) {
  const { rows, gesture } = houseAudience(id);
  if (!rows) return;
  const canvas = document.createElement("canvas");
  const span = fullWidth ? 720 : wingWidth;
  canvas.width = 2 * span;
  canvas.height = standHeight * 2;
  const ctx = canvas.getContext("2d")!;
  const colors = tourColors(id);
  for (let side = 0; side < 2; side++) {
    const tint = colors[side];
    ctx.save();
    ctx.translate(0, side * standHeight);
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, standHeight);
    ctx.clip();
    for (let row = 0; row < rows; row++) {
      const radius = 10 - rows + row * .75;
      const spacing = radius * 2.7;
      for (let seat = 0; seat < span / spacing; seat++) {
        const seed = (seat + 160 * (row + 8 * side)) * 5;
        const x = (seat + noise(seed) * .7) * spacing;
        if (x < radius || x > span - radius * 2) continue;
        const y = 107 - rows * 10 + row * 10 + noise(seed + 1) * 9 + 12 * Math.sin(x / 460);
        ctx.fillStyle = dark;
        ctx.strokeStyle = tint + "65";
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, tau);
        ctx.stroke();
        ctx.fill();
        ctx.fillRect(x - radius * 1.8, y + radius * .65, radius * 3.6, radius * 4);
        if (gesture === "applause" || noise(seed + 2) < .62) continue;
        const light = x + span, top = y - radius - noise(seed + 3) * 6;
        ctx.fillStyle = tint + "52";
        ctx.fillRect(light - 3, top - 3, 6, 6);
        ctx.fillStyle = noise(seed + 4) < .45 ? tint : "#fff8db";
        ctx.fillRect(light - 1, top - 1, 2, 2);
      }
    }
    ctx.restore();
  }
  if (!fullWidth) {
    // Fade out at the edge of the wings to keep the highway clear.
    const mask = ctx.createLinearGradient(0, 0, canvas.width, 0);
    for (const start of [0, .5]) {
      mask.addColorStop(start, "#000");
      mask.addColorStop(start + .32, "#000");
      mask.addColorStop(start + .5, "#0000");
    }
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

export function phoneLight(cue: ReturnType<typeof audienceCue>, x: number) {
  const shimmer = cue.still ? 0 : .08 * Math.sin(cue.beat * Math.PI / 4 - x / 65);
  return clamp(.22 + shimmer + cue.level * .33 + audienceWave(cue, 0, x) * .8 + cue.clap * .42 + cue.reply * .32);
}

function paintStands(ctx: Context, canvas: HTMLCanvasElement, cue: ReturnType<typeof audienceCue>,
  gesture: Gesture, fullWidth: boolean) {
  const span = fullWidth ? 720 : wingWidth;
  const source = cue.side * standHeight;
  ctx.drawImage(canvas, 0, source, span, standHeight, 0, 459, span, standHeight);
  if (gesture === "applause") return;
  const alpha = ctx.globalAlpha;
  const strips = fullWidth ? 10 : 6;
  const step = span / strips;
  for (let i = 0; i < strips; i++) {
    const x = step * i;
    ctx.globalAlpha = alpha * phoneLight(cue, x);
    ctx.drawImage(canvas, span + x, source, step, standHeight, x, 459, step, standHeight);
  }
  ctx.globalAlpha = alpha;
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
  const still = state.reduced || state.feel.preset === "calm" || state.feel.crowd < .03 || state.t < 0 || !(state.speed > 0) ||
    (state.status !== "playing" && state.status !== "paused");
  const live = !still && !state.demo;
  const reaction = live ? state.crowdReaction : null;
  const applause = live ? state.applause : null;
  // Both banks meet the sound on the same frame, including when a player
  // earns applause just before a tempo change. Raise hands before contact.
  const ovation = live ? state.ovation : undefined;
  const last = ovation?.beats.at(-1);
  const armsUp = ovation && last !== undefined ? ease(Math.min(
    (state.t - ovation.time) / (.2 * state.speed),
    1 + (last - state.t) / (.35 * state.speed),
  )) : 0;
  // Friends on the returning musician's side jump first. Give the opposite
  // bank a moment to answer. This short reply never restarts on a seek.
  const comeback = live ? state.recovery : undefined;
  let reply = 0;
  if (comeback) {
    const first = comeback.id === "drums" || comeback.id === "keys" ? 0 : 1;
    const age = (state.t - comeback.time) / state.speed - (side === first ? 0 : .29);
    reply = ease(Math.min(age / .23, (.82 - age) / .59));
  }
  // A full house keeps hands and phones up between phrases. Leave enough
  // headroom for each local player's streak and Overdrive wave.
  const carry = live ? .52 * clamp(state.concertEnergy ?? 0) : 0;
  const elapsed = reaction ? (state.t - reaction.time) / state.speed : 0;
  // Let a player read the design at full height before the fan lowers it.
  const signAge = elapsed - side * .12;
  const signEnd = reaction?.kind === "overdrive" ? 1.88 : 1.42;
  return {
    side, still, beat: still ? 0 : beat, reaction, reply, armsUp,
    clap: armsUp ? clapMotion(ovation, state.t, state.speed) : 0,
    signLift: reaction ? ease(Math.min(signAge / .32, (signEnd - signAge) / .42)) : 0,
    elapsed,
    level: carry + (1 - carry) * (applause?.level ?? 0),
    lift: applause ? applause.lift * (.65 + (side ? .35 : -.35) * applause.side) : 0,
  };
}

export function audienceWave(cue: ReturnType<typeof audienceCue>, row: number, x: number) {
  if (!cue.reaction || row * .23 >= cue.reaction.strength) return 0;
  // Delay each bank by at most .6 s so the wave settles even after Overdrive.
  return crowdWave(cue.reaction, cue.elapsed, row * .13 + x / 2320 + cue.side * .06);
}

type Prop = "baton" | "flag" | "streak" | "overdrive";

// A baton follows the angle of the wrist. The pennant curls farther at
// the free end of the cloth than at the pole.
function handheld(ctx: Context, tint: string, prop: Prop, sway: number, atlas: HTMLCanvasElement, side: number) {
  const flag = prop === "flag";
  const length = prop === "baton" ? 38 : flag ? 65 : 83;
  ctx.lineWidth = flag ? 2.2 : 5;
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.lineTo(0, -length);
  if (prop === "baton") {
    ctx.strokeStyle = tint + "3b";
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.lineWidth = 5;
  }
  ctx.strokeStyle = tint;
  ctx.stroke();
  if (prop === "streak" || prop === "overdrive") {
    const left = signX + (prop === "overdrive" ? signWidth : 0);
    ctx.drawImage(atlas, left * 2, side * height * 2, signWidth * 2, height * 2,
      -signWidth / 2, -length - height / 2, signWidth, height);
  } else if (flag) {
    ctx.save();
    ctx.translate(0, -length);
    const tip = 4 + sway * 6;
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(16, -7, 24, 9, 48, tip);
    ctx.lineTo(35, tip + 11);
    ctx.lineTo(47, tip + 23);
    ctx.bezierCurveTo(24, 30, 16, 16, 0, 26);
    ctx.fill();
    ctx.fillStyle = "#fff6c8";
    ctx.beginPath();
    ctx.arc(13, 12, 6, 0, tau);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.strokeStyle = "#eafcff";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.strokeStyle = tint + "aa";
  ctx.fillStyle = dark;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-6, -12, 12, 13, 3);
  ctx.fill();
  ctx.stroke();
}

// Solve a two-link arm from shoulder to wrist. The elbow folds outward as
// hands come together overhead. Keep the phone upright through the sway.
function raise(ctx: Context, atlas: HTMLCanvasElement, side: number, tint: string, direction: number,
  hand: number, reach: number, sway: number, gap: number, gleam: number, prop?: Prop) {
  const x = 34 + (hand === 2 ? -31 + 19 * gap : -12 + direction * sway * 14) * reach;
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
  if (prop) handheld(ctx, tint, prop, sway, atlas, side);
  else ctx.drawImage(atlas, 2 * (profiles.length * width + hand * 24), side * height * 2, 48, 72, -12, -headY, 24, 36);
  ctx.fillStyle = tint;
  ctx.fillRect(-4, 2, 8, 2.6);
  if (gleam > 0) {
    ctx.globalAlpha *= gleam;
    ctx.drawImage(atlas, 2 * haloX, (side * height + 44) * 2, 48, 48, -12, -9, 24, 24);
    ctx.fillStyle = "#fffbe8";
    ctx.fillRect(-4, 2, 8, 2.6);
  }
  ctx.restore();
}

export function paintTourAudience(ctx: Context, w: number, h: number, state: DrawState, cue: ConcertCue, fullWidth = false) {
  const { crowd } = state.feel;
  if (crowd < .03) return;
  const id = state.activeVenue?.id ?? "garage";
  if (cached?.id !== id || cached.fullWidth !== fullWidth) cached = makeAtlas(id, fullWidth);
  const { atlas, stands } = cached;
  const { pit, gesture } = houseAudience(id);
  const colors = tourColors(id);
  const population = !fullWidth && state.players.filter(player => player.enabled).length >= 3 ? 6 : pit;
  ctx.save();
  ctx.scale(w / 1440, h / 790);
  ctx.translate(0, -110);
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.globalAlpha = Math.min(1, crowd / .7);

  for (let side = 0; side < 2; side++) {
    ctx.save();
    if (side) { ctx.translate(1440, 0); ctx.scale(-1, 1); }
    const bank = audienceCue(state, cue.beatPosition, side);
    const { beat, still, level, lift, reply, armsUp, clap } = bank;
    const gleam = state.feel.lights * Math.max(clap, reply * .58);
    if (stands) paintStands(ctx, stands, bank, gesture, fullWidth);
    // In the concert film the pit spans the whole stage. Only the first
    // rows reach the bottom of this crop, so skip the hidden spectators.
    for (let row = 0; row < (fullWidth ? 3 : fans.length); row++) {
      const count = Math.max(4, Math.round(population * (fullWidth ? 1.45 : 1) / (1 + .54 * row)));
      const signSeat = Math.floor(count * (fullWidth ? .19 : .27));
      for (let i = 0; i < count; i++) {
        const p = fans[row][i + side * 22];
        const s = p.size;
        const x = (i + p.x) * (fullWidth ? 720 : 515 - row * 62) / count;
        // Keep every moving wrist inside its wing, even in the front row.
        const flag = gesture === "flags" && row === 1 && (i === (count > 4 ? 1 : 0) || (fullWidth && i === 8));
        const holder = row === 0 && i === signSeat;
        const wing = fullWidth || x + (flag || holder ? 125 : 60) * s < 340;
        const wave = wing ? audienceWave(bank, row, x) * crowd : 0;
        const roll = wing && level ? level * (.5 + .5 * Math.cos(tau * (beat / 8 - row * .07 - x / 900 - side * .25))) ** 4 : 0;
        const response = wing ? clamp(wave + .52 * roll + .28 * lift + .75 * reply + .22 * armsUp + .3 * clap) : 0;
        const sway = still ? 0 : Math.sin(beat * Math.PI / 2 + p.phase);
        const nod = still ? 0 : Math.cos(beat * tau * p.tempo + p.phase * .42);
        const bounce = nod * s * (1.3 + cue.lift + response * 2) + response * 26;
        const y = 538 + (id === "garage" ? 40 : 0) + row * 86 + p.y + x * .045 - bounce;
        const drift = x + sway * s * (1.7 + 2.3 * response);
        // Leave a pair of free hands in front of every bank, even when
        // props are up and a wide concert shot crops the nearest rows.
        const clapper = row === 0 && (i === signSeat + 1 || i % 5 === 1);
        const baton = gesture === "batons" && !clapper && (p.hand === 1 || (row === 0 && i % 4 === 0));
        const base = flag ? .18 : baton ? .16 : (gesture === "friends" ? .28 : .37) - p.threshold * 1.35;
        const participation = clamp(base + .72 * level + .62 * wave + .65 * reply);
        const raised = !wing ? 0 : holder ? bank.signLift : Math.max(participation, armsUp);
        if (raised > .04) {
          const reach = Math.min(1, raised * 2.6);
          ctx.save();
          ctx.translate(drift, y);
          ctx.scale(s, s);
          let hand = p.hand;
          if (holder || flag || baton) hand = 0;
          else if (clapper || (gesture === "applause" && i % 3)) hand = 2;
          else if (gesture === "phones" && i % 3 === 0) hand = 3;
          else if (hand === 0 || (i + row) % 3 === 2) hand = 2;
          if (hand === 2) {
            // Replace the idle backbeat, even in the rows nearest the
            // camera. Closed palms meet exactly at each recorded clap.
            const idle = Math.max(0, Math.abs(Math.cos(beat * Math.PI * .5 + p.phase * .045)) - .14);
            const gap = idle * (1 - armsUp) + armsUp * (1 - clap);
            raise(ctx, atlas, side, colors[side], -1, 2, reach, sway, gap, gleam);
            raise(ctx, atlas, side, colors[side], 1, 2, reach, sway, gap, gleam);
          } else if (holder) {
            ctx.globalAlpha *= ease(raised * 1.6);
            raise(ctx, atlas, side, colors[side], 1, 0, raised, sway * .58, 0, gleam, bank.reaction?.kind);
          } else {
            const pump = (.84 + .09 * nod + .07 * response) * (1 - armsUp) + (.72 + .28 * clap) * armsUp;
            raise(ctx, atlas, side, colors[side], flag && i < 2 ? 1 : p.direction, hand, reach * pump, sway, 0, gleam,
              flag ? "flag" : baton ? "baton" : undefined);
          }
          ctx.restore();
        }
        // Only resample the head and shoulders. The unlit shirt below is
        // solid, and most of the front row is cropped by the viewport.
        const bottom = y + (height - headY) * s;
        if (bottom < 900) {
          const waist = (p.profile % 2 ? 24 : 28) * s;
          ctx.fillStyle = dark;
          ctx.fillRect(drift - waist, bottom - 1, 2 * waist, 901 - bottom);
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
