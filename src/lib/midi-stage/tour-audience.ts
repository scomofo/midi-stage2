import { crowdWave, type ConcertCue } from "./concert-cues";
import { clapMotion } from "./ovation";
import { curtainCall } from "./curtain-call";
import type { DrawState } from "./renderer";
import { paintPitPortrait, pitPortraits as profiles } from "./pit-portraits";
import { tourColors } from "./tour-art";

type Context = CanvasRenderingContext2D;
type Scene = Pick<DrawState, "status" | "demo" | "reduced" | "feel" | "t" | "speed" | "applause" | "crowdReaction" | "concertEnergy" | "ovation" | "recovery" | "finale">;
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

const hands = [
  // Open palm, horns, edge-on clapping hand, phone.
  "M-3 2 L-5 -3 L-9 -8 Q-9 -10 -5 -7 L-6 -16 Q-5 -18 -3 -13 L-2 -19 Q0 -21 0 -13 L2 -19 Q4 -20 3 -12 L6 -16 Q8 -16 5 -6 L3 2 Z",
  "M-3 2 L-6 -5 L-7 -14 Q-6 -19 -3 -9 Q-1 -11 0 -9 Q1 -11 3 -9 L6 -19 Q9 -19 5 -6 Q8 -8 7 -5 L3 2 Z",
  "M-3 2 Q-5 -5 -2 -17 Q0 -23 2 -16 L3 -7 L5 -9 Q7 -8 3 2 Z",
  "M-3 2 L-8 -5 L-8 -10 L-6 -14 V-24 Q-6 -26 -4 -26 H4 Q6 -26 6 -24 V-14 Q10 -11 7 -5 L3 2 Z",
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
function makeAtlas(id: string) {
  const atlas = document.createElement("canvas");
  atlas.width = 2 * (signX + signs.length * signWidth);
  atlas.height = 2 * 2 * height;
  const brush = atlas.getContext("2d")!;
  brush.scale(2, 2);
  const colors = tourColors(id);
  for (const [side, tint] of colors.entries()) {
    brush.save();
    brush.translate(width / 2, headY);
    // The bottom seam meets the waist. Keep its stroke out of the next bank.
    brush.beginPath();
    brush.rect(-width / 2, -headY, profiles.length * width, height);
    brush.save();
    brush.clip();
    for (let i = 0; i < profiles.length; i++) {
      paintPitPortrait(brush, i, tint, colors[1 - side]);
      brush.translate(width, 0);
    }
    brush.restore();
    brush.translate(profiles.length * width + 12 - width / 2, 0);
    for (const [i, shape] of hands.entries()) {
      const hand = new Path2D(shape);
      brush.lineWidth = 1.6;
      brush.strokeStyle = tint + "b4";
      brush.stroke(hand);
      brush.fillStyle = dark;
      brush.fill(hand);
      if (i === 3) {
        // Tiny viewfinder. Backlit performers sit in front of the footlights.
        const screen = brush.createLinearGradient(0, -24, 0, -8);
        screen.addColorStop(0, tint);
        screen.addColorStop(.28, "#492752");
        screen.addColorStop(.68, tint);
        screen.addColorStop(.74, "#fff4dd");
        screen.addColorStop(1, "#20152e");
        brush.fillStyle = screen;
        brush.fillRect(-4.5, -24, 9, 16);
        brush.fillStyle = "#fff4dda6";
        brush.fill(new Path2D("M-4-24L2-14H4ZM4-24L-1-13H-4Z"));
        brush.fillStyle = dark;
        brush.fillRect(-3, -16, 2, 5);
        brush.fillRect(1, -17, 2, 6);
        brush.fillStyle = "#ff355b";
        brush.fillRect(1.5, -22, 2, 2);
        brush.fillStyle = "#fff4dd";
        brush.fillRect(-1.5, -7, 3, 1);
      } else {
        brush.fillStyle = tint + "51";
        brush.fill(new Path2D("M-2-7Q1-4 2-8L2-4L-1 1Z"));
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
  // Pit portraits and props are identical in the film and live views.
  // Hold at most two balcony widths for the currently visible venue.
  return { atlas, id, stands: new Map<boolean, ReturnType<typeof makeStands>>() };
}

let cached: ReturnType<typeof makeAtlas> | undefined;
function noise(seed: number) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

const standHeight = 134;
const wingWidth = 324;
const lightGutter = 20;

// The hall has two rows under a balcony. The stadium has two extra
// walkways between decks, with smaller figures high up in the bowl.
const seats = {
  applause: [56, 71],
  flags: [40, 47, 59, 72],
  phones: [19, 23, 27, 40, 45, 50, 64, 74],
};

function paintTerrace(ctx: Context, span: number, gesture: keyof typeof seats, tint: string, side: number) {
  const bowl = gesture === "phones";
  const outdoor = gesture === "flags";
  const rows = seats[gesture];
  const bays = span === 720 ? 8 : 4;
  const aisle = span / bays;
  const slope = (x: number) => 6 + (bowl ? 18 : 11) * (1 - (1 - x / span) ** 2);
  // The right panel has the exact same projection as the seats, but
  // holds only light sources. Paint the soft falloff once per bank.
  const halo = document.createElement("canvas");
  halo.width = halo.height = 24;
  const brush = halo.getContext("2d")!;
  const wash = brush.createRadialGradient(12, 12, 0, 12, 12, 12);
  wash.addColorStop(0, "#fffde8");
  wash.addColorStop(.21, tint + "ad");
  wash.addColorStop(1, tint + "00");
  brush.fillStyle = wash;
  brush.fillRect(0, 0, 24, 24);

  function lamp(x: number, y: number, r: number, color: string) {
    const left = span + lightGutter + x;
    ctx.drawImage(halo, left - r * 6, y - r * 6, r * 12, r * 12);
    ctx.fillStyle = color;
    ctx.fillRect(left - r, y - r, r * 2, r * 2);
  }

  // Warm festoons outdoors, gold scallops above the theatre boxes
  // and open, continuous LED ribbons around the arena.
  function balcony(y: number) {
    const sag = bowl ? 0 : outdoor ? 7 : 11;
    const top = (x: number) => y + slope(x);
    for (let bay = 0; bay < bays; bay++) {
      const x = bay * aisle;
      ctx.beginPath();
      ctx.moveTo(x, top(x));
      ctx.quadraticCurveTo(x + aisle / 2, top(x + aisle / 2) + sag * 2, x + aisle, top(x + aisle));
      ctx.lineWidth = outdoor ? 1.8 : 6;
      ctx.strokeStyle = "#080b1a";
      ctx.stroke();
      ctx.lineWidth = bowl ? 2 : 1;
      ctx.strokeStyle = bowl ? tint + "64" : "#e9af657c";
      ctx.stroke();
      const bulbs = bowl ? 8 : outdoor ? 7 : 3;
      for (let i = 0; i < bulbs; i++) {
        const u = (i + .5) / bulbs;
        const left = x + u * aisle;
        lamp(left, top(left) + 4 * u * (1 - u) * sag, bowl ? .77 : 1.45, bowl ? tint : "#fff0be");
      }
    }
    if (!bowl) for (let bay = 0; bay <= bays; bay++) {
      const x = bay * aisle;
      ctx.fillStyle = outdoor ? "#110e1b" : "#241625";
      ctx.fillRect(x - 1.5, top(x) - 4, 3, 30);
      lamp(x, top(x) - 4, outdoor ? 1 : 2.2, "#fff0c4");
    }
  }

  if (!bowl) balcony(outdoor ? 24 : 33);
  rows.forEach((rowY, row) => {
    if (bowl && (row === 3 || row === 6)) balcony(rowY - 6);
    const radius = (bowl ? 1.9 : outdoor ? 3.7 : 5.8) + row * .48;
    const count = Math.floor(aisle / (radius * 2.7));
    for (let bay = 0; bay < bays; bay++) {
      const left = bay * aisle;
      if (bay) lamp(left, rowY + slope(left) + 1, .85, bowl ? "#fff6c5" : tint);
      for (let seat = 0; seat < count; seat++) {
        const seed = (seat + 20 * (bay + 8 * (row + 8 * side))) * 7;
        const x = left + radius + (seat + .5 + .52 * (noise(seed) - .5)) * (aisle - 2 * radius) / count;
        const y = rowY + slope(x) + (noise(seed + 1) - .5) * radius;
        const r = radius * (.82 + .34 * noise(seed + 2));
        ctx.fillStyle = row < 2 ? "#101326" : dark;
        ctx.strokeStyle = tint + (noise(seed + 3) < .45 ? "48" : "74");
        ctx.lineWidth = .85;
        ctx.beginPath();
        ctx.arc(x, y, r, .32 * Math.PI, .68 * Math.PI, true);
        ctx.quadraticCurveTo(x - 2 * r, y + 1.25 * r, x - 1.8 * r, y + 4 * r);
        ctx.lineTo(x + 1.8 * r, y + 4 * r);
        ctx.quadraticCurveTo(x + 2 * r, y + 1.25 * r, x + .54 * r, y + .84 * r);
        ctx.stroke();
        ctx.fill();
        if (noise(seed + 4) < .75) continue;
        const tip = x + r * (noise(seed + 5) > .5 ? 1.5 : -1.5);
        const up = y - r * (1.1 + noise(seed + 6) * 1.7);
        ctx.beginPath();
        ctx.moveTo(x, y + r * 1.8);
        ctx.lineTo(tip, y + r);
        ctx.lineTo(tip, up);
        ctx.lineWidth = .58 * r;
        ctx.strokeStyle = dark;
        ctx.stroke();
        if (bowl || outdoor) lamp(tip, up, .55 + r * .16, seat % 3 ? "#fffbea" : tint);
      }
    }
  });
}

function makeStands(id: string, fullWidth: boolean) {
  const { gesture } = houseAudience(id);
  if (gesture === "friends" || gesture === "batons") return;
  const canvas = document.createElement("canvas");
  const span = fullWidth ? 720 : wingWidth;
  // Keep even the outermost balcony lamps out of the unlit panel.
  canvas.width = 2 * span + lightGutter;
  canvas.height = standHeight * 2;
  const ctx = canvas.getContext("2d")!;
  const colors = tourColors(id);
  for (let side = 0; side < 2; side++) {
    ctx.save();
    ctx.translate(0, side * standHeight);
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, standHeight);
    ctx.clip();
    paintTerrace(ctx, span, gesture, colors[side], side);
    ctx.restore();
  }
  if (!fullWidth) {
    // Fade out at the edge of the wings to keep the highway clear.
    const mask = ctx.createLinearGradient(0, 0, canvas.width, 0);
    for (const start of [0, span + lightGutter]) {
      mask.addColorStop(start / canvas.width, "#000");
      mask.addColorStop((start + .64 * span) / canvas.width, "#000");
      mask.addColorStop((start + span) / canvas.width, "#0000");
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

export function terraceLight(cue: ReturnType<typeof audienceCue>, gesture: Gesture, x: number, span: number) {
  if (!cue.lights) return 0;
  const base = phoneLight(cue, x);
  if (cue.still || cue.curtain === null) return cue.lights * base;
  // Both banks follow the final measure. Meet in the middle in the
  // stadium, fan out under the festoons, rise together in the hall.
  const delay = gesture === "phones" ? .54 * x / span : gesture === "flags" ? .42 * (1 - x / span) : 0;
  const elapsed = cue.curtain - delay;
  const rise = ease(elapsed / .24);
  const crest = rise * (1 - .64 * ease((elapsed - .24) / .18));
  return cue.lights * clamp(base + crest * .9);
}

function paintStands(ctx: Context, canvas: HTMLCanvasElement, cue: ReturnType<typeof audienceCue>,
  gesture: Gesture, fullWidth: boolean) {
  const span = fullWidth ? 720 : wingWidth;
  const source = cue.side * standHeight;
  ctx.drawImage(canvas, 0, source, span, standHeight, 0, 459, span, standHeight);
  if (!cue.lights) return;
  const alpha = ctx.globalAlpha;
  const strips = fullWidth ? 10 : 6;
  const step = span / strips;
  for (let i = 0; i < strips; i++) {
    const x = step * i;
    ctx.globalAlpha = alpha * terraceLight(cue, gesture, x + step * .5, span);
    ctx.drawImage(canvas, span + lightGutter + x, source, step, standHeight, x, 459, step, standHeight);
  }
  ctx.globalAlpha = alpha;
}

const fans = Array.from({ length: 4 }, (_, row) => Array.from({ length: 44 }, (_, i) => {
  const seed = (row * 44 + i) * 11;
  return {
    x: noise(seed) * .52 + .18, y: noise(seed + 1) * 42,
    size: .91 + .43 * row + noise(seed + 2) * .29,
    phase: noise(seed + 3) * tau, tempo: noise(seed + 4) > .62 ? 1 : .5,
    // A coprime stride seats a full group before repeating a portrait.
    profile: (i * (row % 2 ? 7 : 5) + row * 3 + Math.floor(i / 22) * 5) % profiles.length,
    style: Math.floor(noise(seed + 5) * 4),
    delay: noise(seed + 7) * .14,
    threshold: noise(seed + 6), hand: (i + 3 * row + Math.floor(i / 22)) % hands.length,
    direction: noise(seed + 8) > .5 ? 1 : -1,
  };
}));

// Sample once per side. Real input lifts the nearest spectators first.
// Keeping the beat and the ripple on the song clock freezes both on pause.
export function audienceCue(state: Scene, beat: number, side: number, curtain: number | null = null) {
  const still = state.reduced || state.feel.preset === "calm" || state.feel.crowd < .03 || state.t < 0 || !(state.speed > 0) ||
    (state.status !== "playing" && state.status !== "paused");
  const live = !still && (!state.demo || !!state.finale);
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
    lights: state.feel.lights, curtain: live ? curtain : null,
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

type Fan = typeof fans[number][number];

// A quiet sway, a backbeat bounce, a two-step or a jump. Store a fan's
// rhythm and reaction delay with their seat so a seek finds the same pose.
export function pitMotion(fan: Pick<Fan, "phase" | "delay" | "style" | "tempo">,
  bank: ReturnType<typeof audienceCue>, gesture: Gesture, row: number, x: number, response: number) {
  if (bank.still) return { nod: 0, sway: 0, tilt: 0, rise: 0, finish: 0, glow: 0 };
  const { style, phase, delay, tempo } = fan;
  const beat = bank.beat - delay;
  const flight = gesture === "phones" ? x / 2360 : gesture === "flags" ? (720 - x) / 2450
    : gesture === "batons" ? bank.side * .16 : gesture === "friends" ? delay : row * .04;
  const age = bank.curtain === null ? -1 : bank.curtain - flight - row * .035 - delay * .4;
  const finish = ease(age / .21);
  const glow = ease(Math.min(age / .14, (.61 - age) / .38));
  const nod = Math.cos(beat * tau * tempo + phase * .32);
  const dance = style === 2;
  const sway = Math.sin(beat * Math.PI * (dance ? 1 : .5) + phase);
  const drive = clamp(response + finish * .68);
  const tilt = (dance ? .075 : .032) * sway * (.62 + drive) + (style === 0 ? nod * .026 : 0);
  // Load the knees ahead of the downbeat. A short ballistic arc gives the
  // leap a readable landing while neighbouring dancers keep swaying.
  const step = (beat + .24) / (gesture === "friends" ? 1 : 2);
  const u = (step - Math.round(step)) * (gesture === "friends" ? 1 : 2);
  const jump = style === 3 || (gesture === "friends" && style === 1);
  const arc = jump ? Math.max(0, 1 - (u / .26) ** 2) - .24 * Math.max(0, 1 - ((u + .36) / .12) ** 2) : 0;
  const rise = arc * (3 + drive * 18) + nod * (style === 1 ? 4 : 1.5) + 11 * finish;
  return { sway, nod, tilt, rise, finish, glow };
}

// A knitted tour scarf stretches between both wrists. The free ends trail
// the hands and the centre sags as the fan lowers their arms.
function scarf(ctx: Context, tint: string, reach: number, sway: number) {
  const span = 34 + 5 * reach;
  const sag = 7 + 11 * (1 - reach);
  ctx.save();
  ctx.translate(0, 33 - 62 * reach - 10);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * span, -8);
    ctx.rotate(-side * .21 - .22 * sway);
    ctx.fillStyle = tint;
    ctx.fillRect(-5, 0, 12, 34);
    ctx.fillStyle = "#13132866";
    ctx.fillRect(-5, 0, 12, 26);
    ctx.fillStyle = "#fff4df";
    ctx.fillRect(-5, 27, 12, 2);
    for (let i = -5; i < 7; i += 3) ctx.fillRect(i, 33, 1.5, 5);
    ctx.restore();
  }
  ctx.beginPath();
  ctx.moveTo(-span, -9);
  ctx.quadraticCurveTo(0, sag - 9, span, -9);
  ctx.lineTo(span, 10);
  ctx.quadraticCurveTo(0, sag + 10, -span, 10);
  ctx.closePath();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = tint;
  ctx.fill();
  ctx.translate(0, sag / 2);
  ctx.fillStyle = "#140f20";
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) ctx.fillRect((29 - i * 6) * side - 1.5, -8, 3, 13);
    ctx.fillRect(side * 17 - 4, -1, 8, 2);
  }
  for (const [i, length] of [7, 14, 10, 5].entries()) ctx.fillRect(-8 + i * 4.5, -length / 2, 3, length);
  ctx.restore();
}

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
  const grip = hand === hands.length;
  const x = 34 + (hand === 2 ? -31 + 19 * gap : grip ? 5 : -12 + direction * sway * 14) * reach;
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
  else if (grip) {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.roundRect(-5, -12, 10, 14, 3);
    ctx.fill();
  } else ctx.drawImage(atlas, 2 * (profiles.length * width + hand * 24), side * height * 2, 48, 72, -12, -headY, 24, 36);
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
  if (cached?.id !== id) cached = makeAtlas(id);
  const { atlas } = cached;
  if (!cached.stands.has(fullWidth)) cached.stands.set(fullWidth, makeStands(id, fullWidth));
  const stands = cached.stands.get(fullWidth);
  const { pit, gesture } = houseAudience(id);
  const colors = tourColors(id);
  const population = !fullWidth && state.players.filter(player => player.enabled).length >= 3 ? 6 : pit;
  // A scored audience is already standing after the last four beats.
  const curtain = state.finale ? (state.demo ? state.finale.rise : 1) : curtainCall(state)?.progress ?? null;
  const close = fullWidth && state.crowdView;
  const turn = (pit - houses.garage.pit) * 2;
  ctx.save();
  ctx.scale(w / 1440, h / 790);
  ctx.translate(0, -110);
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.globalAlpha = Math.min(1, crowd / .7);

  for (let side = 0; side < 2; side++) {
    ctx.save();
    if (side) { ctx.translate(1440, 0); ctx.scale(-1, 1); }
    const bank = audienceCue(state, cue.beatPosition, side, curtain);
    const { beat, still, level, lift, reply, armsUp, clap } = bank;
    const flash = Math.max(clap, reply * .58);
    if (stands) paintStands(ctx, stands, bank, gesture, fullWidth);
    // In the concert film the pit spans the whole stage. Only the first
    // rows reach the bottom of this crop, so skip the hidden spectators.
    for (let row = 0; row < (fullWidth ? 3 : fans.length); row++) {
      const count = Math.max(4, Math.round(population * (close ? 1.13 : fullWidth ? 1.45 : 1) / (1 + .54 * row)));
      const signSeat = Math.floor(count * (fullWidth ? .19 : .27));
      for (let i = 0; i < count; i++) {
        const p = fans[row][i + side * 22];
        const profile = (p.profile + turn) % profiles.length;
        const s = p.size * (close ? 1.24 + .18 * row : 1);
        const x = (i + p.x) * (fullWidth ? 720 : 515 - row * 62) / count;
        // Keep every moving wrist inside its wing, even in the front row.
        const flag = gesture === "flags" && row === 1 && (i === (count > 4 ? 1 : 0) || (fullWidth && i === 8));
        const holder = row === 0 && i === signSeat;
        const wing = fullWidth || x + (flag || holder ? 125 : 60) * s < 340;
        const wave = wing ? audienceWave(bank, row, x) * crowd : 0;
        const roll = wing && level ? level * (.5 + .5 * Math.cos(tau * (beat / 8 - row * .07 - x / 900 - side * .25))) ** 4 : 0;
        const response = wing ? clamp(wave + .52 * roll + .28 * lift + .75 * reply + .22 * armsUp + .3 * clap) : 0;
        const motion = pitMotion(p, bank, gesture, row, x, response);
        const { sway, nod, tilt, finish } = motion;
        const bounce = motion.rise + nod * s * (cue.lift + response * 2) + response * 22;
        const y = 538 + (id === "garage" ? 40 : 0) + row * (close ? 103 : 86) + p.y + x * .045 - bounce;
        const drift = x + sway * s * (2.2 + 2.3 * response);
        const gleam = state.feel.lights * Math.max(flash, motion.glow, wave * .65);
        // Leave a pair of free hands in front of every bank, even when
        // props are up and a wide concert shot crops the nearest rows.
        const clapper = row === 0 && (i === signSeat + 1 || i % 5 === 1);
        const baton = gesture === "batons" && !clapper && (p.hand === 1 || (row === 0 && i % 4 === 0));
        const base = flag ? .18 : baton ? .16 : (gesture === "friends" ? .28 : .37) - p.threshold * 1.35;
        const participation = clamp(base + .72 * level + .62 * wave + .65 * reply + 1.45 * finish);
        const showScarf = holder && finish > 0 && bank.signLift < .04;
        const raised = !wing ? 0 : holder ? (showScarf ? finish : bank.signLift) : Math.max(participation, armsUp);
        ctx.save();
        ctx.translate(drift, y);
        ctx.scale(s, s);
        if (!still) {
          ctx.translate(0, 50);
          ctx.rotate(tilt);
          ctx.translate(0, -50);
        }
        if (raised > .04) {
          const reach = Math.min(1, raised * 2.6);
          ctx.save();
          let hand = p.hand;
          if (holder || flag || baton) hand = 0;
          else if (clapper || (gesture === "applause" && i % 3)) hand = 2;
          else if (gesture === "phones" && i % 3 === 0) hand = 3;
          else if (hand === 0 || (i + row) % 3 === 2) hand = 2;
          if (showScarf) {
            ctx.globalAlpha *= ease(raised * 2);
            scarf(ctx, colors[side], raised, sway);
            for (const direction of [-1, 1]) raise(ctx, atlas, side, colors[side], direction, hands.length, raised, sway, 0, gleam);
          } else if (hand === 2) {
            // Replace the idle backbeat, even in the rows nearest the
            // camera. Closed palms meet exactly at each recorded clap.
            const idle = Math.max(0, Math.abs(Math.cos(beat * Math.PI * .5 + p.phase * .045)) - .14);
            const closing = gesture === "applause" ? Math.abs(Math.sin(beat * Math.PI)) : idle;
            const gap = (idle + (closing - idle) * finish) * (1 - armsUp) + armsUp * (1 - clap);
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
        const visible = Math.min(height, headY + (900 - y) / s + 4);
        ctx.drawImage(atlas, profile * width * 2, side * height * 2, width * 2, visible * 2,
          -width / 2, -headY, width, visible);
        ctx.restore();
        const bottom = y + (height - headY - 4) * s;
        if (bottom < 900) {
          const waist = (profile % 2 ? 24 : 28) * s;
          ctx.fillStyle = dark;
          ctx.fillRect(drift - waist, bottom, 2 * waist, 901 - bottom);
        }
      }
    }
    ctx.restore();
  }
  const shade = ctx.createLinearGradient(0, 562, 0, 900);
  shade.addColorStop(0, "#06081000");
  shade.addColorStop(1, close ? "#06081082" : "#060810ac");
  ctx.fillStyle = shade;
  ctx.globalAlpha = crowd;
  ctx.fillRect(0, 562, 1440, 338);
  ctx.restore();
}
