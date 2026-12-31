import { concertShot } from "./concert-direction";
import type { DrawState } from "./renderer";
import type { Instrument } from "./types";

// The floor and riser anchors are shared with the articulated band. Their
// positions stay fixed in world space as the camera cuts between lenses.
const marks = { keys: 0.256, drums: 0.428, guitar: 0.588, bass: 0.74 };
const hairline = { keys: 0.79, drums: 0.74, guitar: 0.82, bass: 0.83 };

export function bandMark(w: number, h: number, id: Instrument) {
  const drums = id === "drums";
  return {
    center: w * marks[id],
    floor: h * (drums ? 0.298 : 0.342),
    size: Math.min(w * 0.195, h * 0.337) * (drums ? 0.92 : 1),
  };
}

export type BandView = "band" | "kit" | Instrument;

type Scene = Pick<DrawState, "tour" | "song" | "t" | "speed" | "reduced" | "feel" | "overdriveActive" | "ovation" | "crowdView" | "bandView">;

/** Resolve from song position alone, so a seek has the same framing as a
 * continuous take. Reserve the apron for the front rows in ensemble shots.
 * Use a cut into a slow push for a solo instead of racing past other faces. */
export function replayFrame(w: number, h: number, state: Scene) {
  // From the pit the stage is farther away. Keep the entire band in frame
  // even during a solo and leave the lower half for the closest spectators.
  if (state.crowdView && state.tour !== false) {
    return { width: w * 1.12, height: h * 1.49, x: -w * .06, y: 0, zoom: 1, feature: undefined, close: false };
  }
  const width = w * 1.36, height = h * 1.88;
  const moving = !state.reduced && state.feel.preset !== "calm" && state.feel.camera !== false
    && state.tour !== false && !state.overdriveActive && !state.ovation;
  const shot = moving ? concertShot(state.song, state.t, state.speed, state.feel.preset === "arena") : null;
  const lead = shot?.feature;
  // A locked lens changes framing only. Keep the same musical spotlight
  // and performance as the director's cut, including across a seek.
  const view = state.tour !== false && state.bandView;
  if (view === "band") {
    return { width: w * 1.44, height: h * 2.13, x: -w * .22, y: 0, zoom: 1, feature: lead, close: false };
  }
  if (view === "kit") {
    // Keep the top of the lift, both boards and the front of the
    // riser in frame. The usual drums portrait crops below the snare.
    const { center, floor, size } = bandMark(width, height, "drums");
    const zoom = Math.min(h * 1.14, w * 1.06) / size;
    const x = w * .5 - center * zoom;
    const y = h * .5 - (floor - size * .375) * zoom;
    return { width, height, x, y, zoom, feature: lead, close: true };
  }
  if (view) {
    const { center, floor, size } = bandMark(width, height, view);
    const zoom = Math.min(h * 1.69, w * (view === "drums" ? 1.07 : 1.28)) / size;
    const offset = view === "bass" ? .065 : view === "guitar" ? .038 : 0;
    const x = w * .5 - (center - size * offset) * zoom;
    const y = h * .135 - (floor - size * hairline[view]) * zoom;
    return { width, height, x, y, zoom, feature: lead, close: true };
  }
  if (lead && lead.amount >= 0.62) {
    const { center, floor, size } = bandMark(width, height, lead.id);
    const drift = Math.sin(0.43 * state.t / state.speed);
    const zoom = 3.2 + 0.09 * drift;
    const x = w * (0.5 + 0.025 * drift) - center * zoom;
    const y = h * 0.12 - (floor - size * hairline[lead.id]) * zoom;
    return { width, height, x, y, zoom, feature: lead, close: true };
  }
  // A subtle track across the entire band for the chorus, then pull back
  // to show the whole room for Overdrive and the last bar.
  const zoom = shot?.zoom ?? 1;
  const pan = shot ? w * (0.5 - shot.pivot) * (zoom - 1) : 0;
  return {
    width, height, x: (w - width * zoom) / 2 + pan, y: h * 0.6 * (1 - zoom),
    zoom, feature: lead, close: false,
  };
}
