import { preceding } from "./concert-cues";
import { LIVE_ID } from "./house-encore";
import { lowerBound } from "./engine";
import { PERFORMER_CELLS } from "./performer-assets";
import type { DrawState } from "./renderer";
import { tourColors } from "./tour-art";
import type { Instrument, Song } from "./types";

type Context = CanvasRenderingContext2D;

// Joint coordinates are local to the original 768-unit cells. Expose the key
// bed / pickguard behind each moving wrist while the stand, feet and neck stay put.
const FIGURES = [
  {
    id: "keys",
    x: 0.256,
    lamp: 254,
    feet: [245, 705, 468, 692],
    arms: [
      "M260 331 Q274 309 295 330 L325 349 Q358 351 370 374 L367 380 L356 380 L348 388 L335 381 L326 388 L309 365 Q270 362 260 344Z",
      "M391 328 Q405 312 422 332 L438 343 Q467 343 489 364 L478 375 L465 377 L457 367 L442 365 L438 378 L429 378 L420 365 Q403 363 391 347Z",
    ],
  },
  {
    id: "drums",
    x: 0.428,
    lamp: 496,
    arms: [
      "M225 314 L224 277 Q229 245 257 252 Q277 269 269 309 L281 329 L274 345 L236 330Z",
      "M469 348 L489 321 Q507 309 504 283 Q503 246 531 252 Q556 255 549 311 L530 321 Q504 389 469 348Z",
    ],
    // The original sticks are replaced with rotating shafts at the two grips.
    sticks: "M248 261 L284 151 L299 155 L265 262Z M499 165 L511 161 L537 257 L512 263Z",
  },
  {
    id: "guitar",
    x: 0.588,
    lamp: 944,
    feet: [209, 712, 471, 717],
    arms: ["M200 312 Q209 290 233 300 L260 338 Q310 355 306 376 L283 396 Q264 391 247 364Z"],
  },
  {
    id: "bass",
    x: 0.74,
    lamp: 1186,
    feet: [182, 704, 431, 714],
    arms: ["M176 329 Q185 306 208 311 L224 334 Q238 340 251 384 L215 393 Q203 384 199 353Z"],
  },
] as const;

function makeRig(ctx: Context, atlas: HTMLImageElement) {
  return FIGURES.map((figure) => {
    const texture = ctx.createPattern(atlas, "no-repeat");
    const [col, row] = PERFORMER_CELLS[figure.id];
    const scale = 1536 / atlas.naturalWidth;
    texture?.setTransform(new DOMMatrix([scale, 0, 0, scale, -768 * col, -768 * row]));
    const body = new Path2D();
    body.rect(0, 0, 768, 768);
    const arms = figure.arms.map((d) => new Path2D(d));
    for (const path of arms) body.addPath(path);
    let noSticks: Path2D | undefined;
    if (figure.id === "drums") {
      noSticks = new Path2D(figure.sticks);
      noSticks.rect(0, 0, 768, 768);
    }
    return { texture, body, arms, noSticks };
  });
}

type Rig = ReturnType<typeof makeRig>[number];
const rigs = new WeakMap<HTMLImageElement, Rig[]>();
const pools = new Map<string, CanvasGradient>();

function pool(
  ctx: Context,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
  amount: number,
) {
  if (amount <= 0) return;
  let gradient = pools.get(color);
  if (!gradient) {
    gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.3, color + "73");
    gradient.addColorStop(1, color + "00");
    pools.set(color, gradient);
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w, h);
  ctx.globalAlpha = Math.min(1, amount);
  ctx.fillStyle = gradient;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function pivot(ctx: Context, x: number, y: number, angle: number) {
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.translate(-x, -y);
}

function wrist(ctx: Context, rig: Rig, arm: number, x: number, y: number, angle: number) {
  ctx.save();
  pivot(ctx, x, y, angle);
  ctx.fillStyle = rig.texture!;
  ctx.fill(rig.arms[arm]);
  ctx.restore();
}

function stick(ctx: Context, x: number, y: number, angle: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-30, 0);
  ctx.lineTo(107, 0);
  ctx.strokeStyle = "#542d12";
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.strokeStyle = "#f3ba68";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();
}

function play(ctx: Context, rig: Rig, id: Instrument, beat: number, attack: number) {
  const wave = Math.sin(beat * Math.PI * 2);
  switch (id) {
    case "drums": {
      // Alternate the rebound on eighths. Rotate the sticks at the grip
      // independently of the forearm so their tips land on the cymbals.
      const phase = Math.cos(beat * Math.PI * 2);
      const left = Math.max(attack, Math.max(0, phase) ** 4);
      const right = Math.max(attack * 0.65, Math.max(0, -phase) ** 4);
      ctx.fillStyle = "#b36f42";
      ctx.beginPath();
      ctx.arc(273, 333, 15, 0, Math.PI * 2);
      ctx.moveTo(502, 346);
      ctx.arc(489, 346, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      pivot(ctx, 273, 332, -0.32 * left);
      stick(ctx, 248, 281, -1.24 - left * 1.9);
      ctx.fillStyle = rig.texture!;
      ctx.fill(rig.arms[0]);
      ctx.restore();
      ctx.save();
      pivot(ctx, 489, 345, 0.31 * right);
      stick(ctx, 526, 285, -1.76 + right * 1.71);
      ctx.fillStyle = rig.texture!;
      ctx.fill(rig.arms[1]);
      ctx.restore();
      break;
    }
    case "keys":
      ctx.save();
      ctx.clip(rig.arms[0]);
      ctx.fillStyle = "#281f1c";
      ctx.fillRect(292, 329, 101, 54);
      ctx.fillStyle = "#f5e3c0";
      ctx.fillRect(307, 379, 65, 13);
      ctx.fillStyle = "#171619";
      for (let i = 0; i < 6; i++) ctx.fillRect(309 + i * 11, 378, 7, 6);
      ctx.restore();
      ctx.save();
      ctx.clip(rig.arms[1]);
      ctx.fillStyle = "#f5e3c0";
      ctx.fillRect(421, 368, 72, 11);
      ctx.fillStyle = "#171619";
      for (let i = 0; i < 6; i++) ctx.fillRect(422 + i * 11, 371, 7, 6);
      ctx.restore();
      wrist(ctx, rig, 0, 277, 336, -0.08 - 0.07 * wave + attack * 0.1);
      wrist(ctx, rig, 1, 407, 335, -0.12 + 0.1 * wave + attack * 0.14);
      break;
    case "guitar":
    case "bass": {
      const bass = id === "bass";
      ctx.save();
      ctx.clip(rig.arms[0]);
      ctx.translate(bass ? 230 : 278, bass ? 370 : 366);
      ctx.rotate(-0.38);
      ctx.fillStyle = bass ? "#649e81" : "#ac661b";
      ctx.fillRect(-64, -52, 91, 86);
      ctx.fillStyle = "#f6e3bd";
      ctx.fillRect(-23, -23, 61, 52);
      ctx.fillStyle = "#393032";
      ctx.fillRect(13, -24, 9, 54);
      for (let i = 0; i < 4; i++) ctx.fillRect(-20, -9 + i * 6, 58, 2);
      ctx.restore();
      if (bass) wrist(ctx, rig, 0, 192, 326, 0.12 * wave + 0.15 * attack);
      else wrist(ctx, rig, 0, 218, 314, 0.29 * (attack - wave * 0.7));
      break;
    }
  }
}

/** Human parts respond to successful hits. Accompaniment follows the latest
 * onset in the song, so pause and seeking don't accumulate animation drift. */
function response(state: DrawState, id: Instrument) {
  for (const player of state.players) {
    if (!player.enabled || player.id !== id) continue;
    if (state.status === "paused") return 0;
    for (let i = state.flashes.length - 1; i >= 0; i--) {
      const flash = state.flashes[i];
      if (flash.player !== id || flash.until <= state.now) continue;
      if (flash.kind === "hit") return Math.min(1, (flash.until - state.now) / 0.16);
      if (state.status === "ready" && flash.kind === "press") {
        return Math.min(1, (flash.until - state.now) / 0.1);
      }
    }
    return 0;
  }
  if (state.status === "ready") return 0;
  for (const part of state.song.parts) {
    if (part.id !== id) continue;
    const index = lowerBound(part.notes, state.t + 1e-6) - 1;
    if (index >= 0) {
      const age = Math.max(0, state.t - part.notes[index].time) / state.speed;
      return Math.max(0, 1 - age / 0.16);
    }
  }
  return 0;
}

type Focus = "keys" | "guitar" | "band" | "break" | null;

// Use the authored section names, including the single marker at t=0 when
// rehearsing a passage. A seek should always land on exactly the same look.
export function tourBandFocus(song: Pick<Song, "id" | "sections">, time: number, quiet: boolean): Focus {
  if (quiet || time < 0) return null;
  const name = song.sections[preceding(song.sections, time)]?.name;
  if (song.id === LIVE_ID) {
    if (name === "Your riff") return "keys";
    if (name === "Guitar reply") return "guitar";
    if (name === "Full band") return "band";
    if (name === "Breakdown") return "break";
  }
  return name && /chorus/i.test(name) ? "band" : null;
}

// Each column comes from a fixed truss fixture in tour-show.ts. Soft edges
// and the floor pool make the shaft visible behind the actual player.
function spotlight(ctx: Context, x: number, top: number, target: number, floor: number, width: number, color: string, power: number) {
  if (power < 0.01) return;
  ctx.save();
  const shaft = ctx.createLinearGradient(x, top, target, floor);
  shaft.addColorStop(0, color + "f0");
  shaft.addColorStop(0.38, color + "84");
  shaft.addColorStop(1, color + "0d");
  ctx.fillStyle = shaft;
  ctx.globalAlpha = Math.min(1, power * 0.36);
  const source = width * 0.08;
  for (let i = 0; i < 3; i++) {
    const radius = width * (1 - i * 0.21);
    ctx.beginPath();
    ctx.moveTo(x - source, top);
    ctx.lineTo(x + source, top);
    ctx.lineTo(target + radius, floor);
    ctx.lineTo(target - radius, floor);
    ctx.fill();
  }
  pool(ctx, color, x, top, width * 0.6, width * 0.39, power);
  pool(ctx, "#fff8dc", x, top, width * 0.28, width * 0.07, power);
  pool(ctx, color, target, floor, width * 1.62, width * 0.23, power * 0.86);
  ctx.restore();
}

function drumLogo(ctx: Context) {
  // Silk-screened mark on the bass drum head, in the atlas artwork's coordinates.
  ctx.save();
  ctx.translate(408, 584);
  ctx.rotate(-0.06);
  ctx.fillStyle = "#332226";
  ctx.beginPath();
  ctx.arc(0, 0, 65, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f5dab3";
  ctx.fillRect(-34, -10, 11, 30);
  ctx.fillRect(-15, -33, 11, 64);
  ctx.fillRect(4, -22, 11, 46);
  ctx.fillRect(23, -4, 11, 20);
  ctx.restore();
}

function riser(ctx: Context, tint: string, level: number) {
  // The bass drum is upstage on a flight case with a recessed strip light.
  ctx.fillStyle = "#131520";
  ctx.fillRect(26, 696, 716, 130);
  ctx.fillStyle = "#343240";
  ctx.fillRect(26, 696, 716, 40);
  ctx.fillStyle = "#090c16";
  ctx.fillRect(28, 743, 712, 66);
  ctx.fillStyle = "#67606a";
  ctx.fillRect(26, 734, 716, 5);
  ctx.fillRect(26, 815, 716, 4);
  ctx.save();
  ctx.fillStyle = tint;
  ctx.globalAlpha = level;
  for (let i = 0; i < 12; i++) ctx.fillRect(42 + i * 58, 754, 48, 7);
  pool(ctx, tint, 384, 758, 410, 43, level * 0.32);
  ctx.restore();
}

export function paintTourBand(
  ctx: Context,
  w: number,
  h: number,
  state: DrawState,
  beat: number,
  atlas: HTMLImageElement,
) {
  const react = !state.reduced && state.feel.preset !== "calm" && state.t >= 0;
  const moving = react && (state.status === "playing" || state.status === "paused");
  let rig = rigs.get(atlas);
  if (!rig) {
    rig = makeRig(ctx, atlas);
    rigs.set(atlas, rig);
  }
  const cell = atlas.naturalWidth / 2;
  const colors = tourColors(state.activeVenue?.id ?? "garage");
  // The top 6% includes the count-in lamps. The highways begin at 34.5%.
  // Uniformly scale each cell inside that space and keep each foot planted.
  const scale = Math.min(w * 0.195, h * 0.337);
  const { lights } = state.feel;
  const focus = tourBandFocus(state.song, state.t, !lights || !moving);
  const solo = focus === "keys" || focus === "guitar";
  const chorus = focus === "band";
  const pulse = moving ? Math.exp(-6 * (beat % 1)) : 0;
  // Pull down the back wall during solos, leaving the lanes untouched.
  if (lights) {
    const scrim = ctx.createLinearGradient(0, 0, 0, h * 0.41);
    scrim.addColorStop(0, "#070a1900");
    scrim.addColorStop(0.25, "#070a19");
    scrim.addColorStop(0.76, "#070a19");
    scrim.addColorStop(1, "#070a1900");
    ctx.save();
    ctx.globalAlpha = lights * (solo ? 0.65 : focus === "break" ? 0.73 : 0.32);
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h * 0.41);
    ctx.restore();
  }
  for (let i = 0; i < FIGURES.length; i++) {
    const figure = FIGURES[i];
    const drums = figure.id === "drums";
    const [col, row] = PERFORMER_CELLS[figure.id];
    const attack = react ? response(state, figure.id) : 0;
    const held = react && state.judges.get(figure.id)?.activeHolds.size;
    const lead = focus === figure.id;
    const size = drums ? scale * 0.92 : scale;
    const floor = h * (drums ? 0.298 : 0.342);
    const center = w * figure.x;
    const accent = Math.max(attack, held ? 0.48 : 0);
    const color = colors[i % 2];
    const tint = lead ? (figure.id === "keys" ? "#ffe097" : "#8beaff") : color;
    const wash = lead ? 1 : solo || focus === "break" ? 0.12 : chorus ? 0.79 : 0.43;
    const power = lights * (wash * (1 + pulse * 0.24) + accent * (lead ? 0.6 : 0.28));
    spotlight(ctx, w * figure.lamp / 1440, h * 32 / 790, center, floor, size * 0.38, tint, power);
    if (lead) {
      const lamp = figure.id === "keys" ? 375 : 823;
      spotlight(ctx, w * lamp / 1440, h * 26 / 790, center, floor, size * 0.39, "#fff7da", power * 0.82);
    }
    const pose = rig[i];
    ctx.save();
    ctx.translate(center - size / 2, floor - (size * 15) / 16);
    ctx.scale(size / 768, size / 768);
    pool(ctx, tint, 384, 360, 460, 444, power * 0.86);
    if (drums) riser(ctx, color, Math.min(power, 1));
    pool(ctx, tint, 384, 720, 412, 54, power * 0.75);
    pool(ctx, "#070514", 364, 720, 401, 38, 0.78);
    if (!drums) {
      const [lx, ly, rx, ry] = figure.feet;
      pool(ctx, "#030413", lx, ly, 127, 23, 1);
      pool(ctx, "#030413", rx, ry, 147, 21, 1);
    }
    ctx.save();
    if (moving && pose.texture) {
      ctx.clip(pose.body, "evenodd");
      if (pose.noSticks) ctx.clip(pose.noSticks, "evenodd");
    }
    ctx.drawImage(atlas, col * cell, row * cell, cell, cell, 0, 0, 768, 768);
    ctx.restore();
    if (moving && pose.texture) play(ctx, pose, figure.id, beat, attack);
    if (drums) drumLogo(ctx);
    if (solo && !lead) pool(ctx, "#060b1d", 384, 378, 510, 543, 0.54 * lights);
    if (lead || chorus) {
      pool(ctx, "#fff2ca", 336, 174, 151, 126, power * 0.14);
      pool(ctx, tint, 384, 650, 450, 131, power * 0.21);
    }
    pool(ctx, "#fff4d6", 384, 720, 193, 25, attack * lights * 0.74);
    ctx.restore();
  }
}
