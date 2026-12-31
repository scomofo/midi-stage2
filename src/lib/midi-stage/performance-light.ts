import type { ConcertCue } from "./concert-cues";
import type { Lighting } from "./concert-lighting";
import type { DrawState } from "./renderer";
import { beatsBetween } from "./tempo-clock";
import { tourColors } from "./tour-art";

type Scene = Pick<DrawState, "feel" | "reduced" | "song" | "t" | "activeVenue" | "overdriveActive">;

// Each wing uses mirrored 1440 x 900 poster coordinates. The beams in
// the haze and the incident light on the players share these exact rays.
export function tourTruss(state: Scene, cue: ConcertCue, lighting: Lighting | null) {
  const id = state.activeVenue?.id ?? "garage";
  const colors = tourColors(id);
  const { heads, lights } = state.feel;
  const still = state.reduced || state.feel.preset === "calm";
  const parked = still || heads === "park" || state.t < 0;
  const beat = parked ? 0 : cue.beatPosition;
  const power = lights * (lighting ? 0.16 + lighting.iris * (0.1 + cue.lift * 0.13 + cue.pulse * 0.08)
    : !still && state.t < 0 ? 0.16 : 0.35 + cue.pulse * 0.2 + cue.lift * 0.31 + cue.level * 0.14);
  const ending = parked ? 0 : Math.min(1, Math.max(0, 1 - beatsBetween(state.song, state.t, state.song.duration) / 2));
  const lamps = [];
  for (let side = 0; side < 2; side++) {
    for (let n = 0; n < 5; n++) {
      const x = 133 + n * 121;
      const phase = n * 0.87 + beat * Math.PI / 8;
      const swing = parked ? 0
        : heads === "cross" ? (720 - x) * (1 + Math.cos(phase))
        : heads === "circle" ? Math.sin(phase) * 183
        : heads === "chase" ? Math.sin(phase * 2) * 158
        : Math.cos(phase) * 95 + cue.lift * (203 - n * 83);
      const aim = (x + swing) * (1 - ending) + (500 + n * 41) * ending;
      const y = n % 2 ? 142 : 136;
      const active = id === "world-arena" ? n !== 2 : id === "amphitheater" ? n < 2
        : id === "garage" ? n === 0 || n === 3 : n % 2 === 0;
      const color = id === "garage" ? (n === 0 ? "#ffb051" : "#91efdc")
        : id === "music-hall" ? (n === 2 ? colors[side] : "#ffce79")
        : n === 2 || n === 1 ? "#fff6da" : colors[side];
      const bank = 0.78 + 0.22 * Math.cos(phase + side * Math.PI);
      const amount = active ? power * bank * (id === "garage" ? 0.61 : 1) : 0;
      const width = (n % 2 ? 63 : 106) * (0.72 + cue.lift * 0.52);
      lamps.push({ x, y, aim, width, color, amount, side });
    }
  }
  return { lamps, power, lights, id, colors, iris: lighting?.iris ?? 1,
    boost: !!state.overdriveActive };
}

export type Truss = ReturnType<typeof tourTruss>;

const clamp = (v: number) => Math.max(0, Math.min(1, v));

// Sample a wide patch on the body rather than a single pixel. This keeps
// a narrow moving beam from flashing on and off at a silhouette boundary.
export function incident(truss: Truss, x: number, y: number) {
  let left = 0, right = 0, moment = 0;
  for (const lamp of truss.lamps) {
    if (!lamp.amount || y <= lamp.y || y >= 425) continue;
    const d = (y - lamp.y) / (425 - lamp.y);
    const centre = lamp.x + (lamp.aim - lamp.x) * d;
    const distance = (lamp.side ? 1440 - x : x) - centre;
    const radius = 42 + lamp.width * (0.065 + 0.935 * d);
    const u = distance / radius;
    const intensity = lamp.amount * Math.exp(-2.4 * u * u) * (1 - d * .55);
    if (lamp.side) right += intensity;
    else left += intensity;
    moment += intensity * (lamp.side ? u : -u);
  }
  return { left, right, moment };
}

// Warm front fill keeps eyes legible. Coloured edge light is strongest
// on the shoulder facing each wing. The sun is behind the inner shoulders.
export function playerLight(truss: Truss, x: number, headY: number, instrumentY: number,
  wash: number, special: number, ovation: number, keyLight = 0) {
  const { id, colors, iris, boost, lights } = truss;
  const strength = lights * (.32 + .68 * iris) * (boost ? .77 : 1);
  const head = incident(truss, x, headY);
  const hands = incident(truss, x, instrumentY);
  const hot = clamp(special * lights + .68 * ovation);
  const side = (720 - x) / 360;
  const sunset = id === "amphitheater";
  const key = sunset ? -side : side;
  const gain = id === "garage" ? .69 : id === "music-hall" ? .83 : 1;
  const base = gain * strength * (.49 + .35 * clamp(wash));
  const left = clamp(base * (1 + .28 * key) + .62 * head.left + .16 * hot);
  const right = clamp(base * (1 - .28 * key) + .62 * head.right + .16 * hot);
  const edge = sunset ? (side > 0 ? colors[0] : "#ffbd68") : colors[0];
  const fill = sunset && side > 0 ? "#ffcf78" : colors[1];
  return {
    left, right, edge, fill,
    key: clamp(.28 * strength + .41 * hot + .54 * (head.left + head.right)),
    glint: clamp(.58 * base + .76 * (hands.left + hands.right) + .35 * hot),
    direction: Math.tanh((hands.right - hands.left) * 1.4 + hands.moment * 5 - key * .57),
    shade: clamp(strength * (.18 + (1 - clamp(wash)) * .14) - .1 * hot),
    warmth: keyLight ? "#ffca83" : sunset || id === "music-hall" ? "#ffde93" : "#fff1ca",
    tungsten: keyLight * strength,
  };
}

export type PlayerLight = ReturnType<typeof playerLight>;
