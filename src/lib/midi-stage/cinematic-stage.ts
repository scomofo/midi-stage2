import { coverageAt, type Coverage } from "./stage-direction";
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

export type BandView = "director" | "band" | "kit" | Instrument;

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
  if (view && view !== "director") {
    const { center, floor, size } = bandMark(width, height, view);
    const zoom = Math.min(h * 1.69, w * (view === "drums" ? 1.07 : 1.28)) / size;
    const offset = view === "bass" ? .065 : view === "guitar" ? .038 : 0;
    const x = w * .5 - (center - size * offset) * zoom;
    const y = h * .135 - (floor - size * hairline[view]) * zoom;
    return { width, height, x, y, zoom, feature: lead, close: true };
  }
  const coverage: Coverage | undefined = shot && state.t >= 0
    ? coverageAt(state.song, state.t, state.speed) : undefined;
  if (coverage?.kind === "duet") {
    const a = bandMark(width, height, coverage.from), b = bandMark(width, height, coverage.to);
    const span = Math.abs(a.center - b.center) + .47 * (a.size + b.size);
    const top = Math.min(a.floor - a.size * hairline[coverage.from], b.floor - b.size * hairline[coverage.to]);
    const bottom = Math.max(a.floor, b.floor) - .15 * Math.min(a.size, b.size);
    const zoom = Math.min(w * .94 / span, h * .86 / (bottom - top));
    const x = w * .5 - (a.center + b.center) * .5 * zoom;
    const y = Math.min(0, h * .1 - top * zoom);
    return { width, height, x, y, zoom, feature: lead, close: true, coverage };
  }
  if (coverage?.kind === "portrait") {
    // A single slow push, anchored to the face and the playing hand.
    // Reframe from the score rather than oscillating around the player.
    const { id, progress } = coverage;
    const { center, floor, size } = bandMark(width, height, id);
    const zoom = Math.min(h * (1.64 + .16 * progress), w * (id === "drums" ? 1.08 : 1.24)) / size;
    const x = w * (id === "guitar" || id === "bass" ? .52 : .5) - center * zoom;
    const y = h * .12 - (floor - size * hairline[id]) * zoom;
    return { width, height, x, y, zoom, feature: lead, close: true, coverage };
  }
  // Keep both feet in frame. With a locked horizon it is the players
  // who supply the movement through a chorus or a held ending.
  return { width, height, x: (w - width) / 2, y: 0, zoom: 1, feature: lead, close: false,
    coverage: coverage?.opening ? coverage : undefined };
}
