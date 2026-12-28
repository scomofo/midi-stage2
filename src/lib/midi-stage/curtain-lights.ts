import { curtainCall, type CurtainState } from "./curtain-call";

type Context = CanvasRenderingContext2D;
const ivory = "#fffadd", gold = "#ffd065";
function ease(t: number) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

// Rise on the first beat, hold while the foil falls, then let the room
// settle. All positions are functions of the score, including after a seek.
export function closingLight(state: CurtainState) {
  const call = state.feel.lights > 0 && curtainCall(state);
  if (!call) return null;
  const { progress: phase, tier } = call;
  const light = state.feel.lights * (tier === "set" ? .82 : 1) * ease(phase * 6) * ease((1 - phase) * 4);
  return { phase, light, particles: light * state.feel.juice, tier, finale: tier === "finale" };
}
type Light = NonNullable<ReturnType<typeof closingLight>>;

// The garage crew plugs in one last string of incandescent lamps across
// the gap in the ceiling rig. The two chases meet above the drummer.
function festoon(ctx: Context, phase: number, light: number) {
  ctx.beginPath();
  ctx.moveTo(486, 117);
  ctx.quadraticCurveTo(603, 189, 720, 189);
  ctx.strokeStyle = "#190f16";
  ctx.lineWidth = 3;
  ctx.globalAlpha = light;
  ctx.stroke();
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 27);
  glow.addColorStop(0, "#ffda8d");
  glow.addColorStop(.22, "#ff9a4188");
  glow.addColorStop(1, "#ff823100");
  for (let i = 0; i < 10; i++) {
    const u = (i + .5) / 10;
    const x = 486 + u * 234, y = 189 - 72 * (1 - u) ** 2;
    ctx.globalAlpha = light;
    ctx.fillStyle = "#231721";
    ctx.fillRect(x - 2, y - 1, 4, 8);
    ctx.globalAlpha = light * (.08 + .92 * ease(6 * phase - 2.3 * u));
    ctx.save();
    ctx.translate(x, y + 8);
    ctx.fillStyle = glow;
    ctx.fillRect(-27, -27, 54, 54);
    ctx.fillStyle = ivory;
    ctx.beginPath();
    ctx.ellipse(0, 1, 3, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function meters(ctx: Context, phase: number, light: number, tint: string) {
  // The two halves of the neon skyline cascade out from the centre.
  for (let i = 0; i < 41; i++) {
    const x = 706 - i * 16;
    const rise = ease(6 * phase - .044 * i);
    const level = .54 + .21 * Math.sin(phase * 15 - .33 * i) + .25 * Math.sin(i * 2.39 + 5.5 * phase);
    const top = Math.round(18 * rise * level);
    if (!top) continue;
    ctx.fillStyle = tint;
    ctx.globalAlpha = light * .45;
    ctx.beginPath();
    for (let j = 0; j < top; j++) ctx.rect(x, 278 - 8 * j, 12, 5);
    ctx.fill();
    ctx.fillStyle = ivory;
    ctx.globalAlpha = light * .88;
    ctx.fillRect(x, 277 - 8 * top, 12, 3);
  }
}

function sunburst(ctx: Context, phase: number, light: number) {
  // Long and short inlaid brass blades unfold between the organ pipes.
  const spread = ease(phase * 2.5) * 1.19;
  for (let i = 0; i < 14; i++) {
    const angle = spread * (i + .5) / 14;
    const dx = -Math.sin(angle), dy = -Math.cos(angle);
    const radius = (208 + 50 * angle - (i % 2) * 29) * (.55 + .45 * ease(phase * 3.1));
    const x = 720 + dx * radius, y = 347 + dy * radius;
    ctx.beginPath();
    ctx.moveTo(720 + 52 * dx, 347 + 52 * dy);
    ctx.lineTo(x - 6 * dy, y + 6 * dx);
    ctx.lineTo(x + 16 * dx, y + 16 * dy);
    ctx.lineTo(x + 6 * dy, y - 6 * dx);
    ctx.closePath();
    ctx.fillStyle = gold;
    ctx.globalAlpha = light * (i % 2 ? .25 : .52);
    ctx.fill();
    ctx.globalAlpha = light * .87;
    ctx.strokeStyle = ivory;
    ctx.lineWidth = 1.15;
    ctx.stroke();
  }
}

function fountains(ctx: Context, phase: number, light: number, tint: string, stadium: boolean) {
  // Trace the hot tip and cooling tail of each comet separately. The
  // stadium's outer bank launches a second volley on the third beat.
  for (let bank = 0; bank < (stadium ? 2 : 1); bank++) {
    const t = (phase - bank * .46) / .82;
    if (t < 0 || t >= 1) continue;
    const origin = bank ? 230 : stadium ? 426 : 327;
    const power = light * ease(6 * t) * ease(4 * (1 - t));
    for (let pass = 0; pass < 3; pass++) {
      ctx.beginPath();
      for (let i = -4; i <= 4; i++) {
        const age = t - Math.abs(i) * .038;
        if (age < 0) continue;
        const reach = 215 - Math.abs(i) * 13 + (i % 2 ? -19 : 0);
        for (let k = 0; k <= 6; k++) {
          const a = Math.max(0, age - k / 6 * (pass === 2 ? .045 : .29));
          const x = origin + i * 88 * a, y = 365 - reach * 4 * a * (1 - a);
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }
      ctx.lineWidth = pass === 0 ? 9 : pass === 1 ? 2 : 4;
      ctx.strokeStyle = pass === 2 ? ivory : tint;
      ctx.globalAlpha = power * (pass === 0 ? .18 : .96);
      ctx.stroke();
    }
  }
}

// Individual points lift out of the two arcs of seating and settle into
// the four-bar mark from the kick drum. Draw all the LEDs in one path.
const diodes = [
  { x: -40, top: -11, rows: 6 }, { x: -14, top: -44, rows: 13 },
  { x: 14, top: -30, rows: 9 }, { x: 40, top: -4, rows: 4 },
].flatMap(({ x, top, rows }, bar) => Array.from({ length: rows * 3 }, (_, i) => ({
  x: 730 + x * .9 + (i % 3 - 1) * 5.8, y: 215 + top * .9 + Math.floor(i / 3) * 6.3,
  wing: bar < 2 ? -1 : 1, delay: (i % 9) * .013,
  start: 115 + (bar * 27 + i * 41) % 263, rise: 86 + (i * 19 + bar * 29) % 108,
})));

function formation(ctx: Context, phase: number, light: number) {
  const power = light * ease(phase * 5);
  ctx.beginPath();
  for (const led of diodes) {
    const u = 1 - ease((phase - led.delay) * 2.95);
    const x = led.x + u * led.wing * led.start;
    const y = led.y + u * (u * led.rise - 58);
    ctx.moveTo(x + 2.3, y);
    ctx.arc(x, y, 2.3, 0, Math.PI * 2);
  }
  ctx.strokeStyle = gold;
  ctx.globalAlpha = power * .22;
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.globalAlpha = power * .55;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = ivory;
  ctx.globalAlpha = power;
  ctx.fill();
}

// Two independent banks of foil. Assign each strip its own launch, drag,
// tumble and drift once. A curled ribbon shows the bright and dark faces
// on alternate turns. The individual scraps turn edge-on as they fall.
const foil = Array.from({ length: 2 }, (_, side) => Array.from({ length: 78 }, (_, i) => {
  const seed = i + 93 * side;
  const fraction = (factor: number) => seed * factor % 1;
  return {
    delay: .04 + .32 * fraction(.727),
    range: 610 * fraction(.618034) - 187,
    height: 168 + 120 * fraction(.3799),
    spin: 9 + 13 * fraction(.513),
    offset: seed * 2.4,
  };
}));

function streamers(ctx: Context, cue: Light, side: number, tint: string, garage: boolean) {
  const count = cue.finale ? 78 : cue.tier === "encore" ? 60 : 36;
  const curls = garage ? 0 : cue.finale ? 8 : cue.tier === "encore" ? 5 : 2;
  for (let i = 0; i < (garage ? count / 2 : count); i++) {
    const f = foil[side][i];
    const a = (cue.phase - f.delay) / (1 - f.delay);
    if (a <= 0) continue;
    const drag = 1 - Math.exp(-6 * a);
    const roll = f.offset + a * f.spin;
    const x = 280 + f.range * (1 - Math.exp(-3 * a)) + 13 * Math.sin(roll * .63);
    const y = 366 - drag * f.height + 222 * a * a;
    const face = Math.cos(roll);
    const metal = i % 3 && !garage ? tint : gold;
    const shine = cue.particles * ease((372 - y) / 26);
    if (i < curls) {
      const turns = Math.min(6, a * 22);
      const tail = Math.sin(Math.PI * a);
      for (let j = 0; j < turns; j++) {
        const u = x - j * 3 * face, v = y + j * 12 * tail;
        const fold = (j % 2 ? -1 : 1) * (10 + 4 * face);
        const f = Math.min(1, turns - j);
        ctx.beginPath();
        ctx.moveTo(u, v);
        ctx.quadraticCurveTo(u + fold * f, v + 4 * tail * f,
          u + f * (2 * fold * (1 - f) - 3 * face * f), v + tail * f * (8 + 4 * f));
        ctx.globalAlpha = shine * (j % 2 ? .67 : .97);
        ctx.strokeStyle = j % 2 ? metal : ivory;
        ctx.lineWidth = 3.4;
        ctx.stroke();
      }
    } else {
      const length = (garage ? 6 : 4) + 2 * Math.sin(f.offset);
      const dx = length * Math.sin(roll), dy = length * face;
      ctx.beginPath();
      ctx.moveTo(x - dx, y - dy);
      ctx.lineTo(x + dx, y + dy);
      ctx.lineWidth = .8 + (garage ? 5.1 : 3.4) * Math.abs(Math.sin(roll * .78));
      ctx.globalAlpha = shine * (.65 + .32 * face);
      ctx.strokeStyle = face > .48 ? ivory : metal;
      ctx.stroke();
    }
  }
}

// The caller mirrors the second wing and clips both to the back wall.
export function paintClosingWing(ctx: Context, id: string, side: number, tint: string, cue: Light) {
  const { phase, light, particles } = cue;
  if (id === "garage") festoon(ctx, phase, light);
  else if (id === "music-hall") sunburst(ctx, phase, light);
  else if (id === "neon-club") meters(ctx, phase, light, tint);
  else if (particles) fountains(ctx, phase, particles, id === "world-arena" ? tint : gold, id === "world-arena");
  if (particles) {
    ctx.lineCap = "butt";
    streamers(ctx, cue, side, id === "music-hall" ? gold : tint, id === "garage");
    ctx.lineCap = "round";
  }
  if (id === "world-arena" && !side) formation(ctx, phase, light);
}
