import { ENCORES, FINALE_ID } from "./career";
import type { DrawState } from "./renderer";
import { beatsBetween, songClock } from "./tempo-clock";

export type CurtainState = Pick<DrawState, "status" | "tour" | "practice" | "demo" | "reduced" | "feel" | "t" | "speed" | "strikes">
  & { song: Pick<DrawState["song"], "id" | "original" | "bpm" | "duration" | "tempoMap"> };

const encores = new Set<string>(ENCORES.map(({ songId }) => songId));

/** Lead into the closing cue by two beats, including changes of tempo. */
export function finaleLeadIn(song: CurtainState["song"]) {
  const clock = songClock(song);
  return Math.max(0, clock.timeAt(clock.beatAt(song.duration) - 6));
}

/** One cue for the room, the pit and the lighting desk. In a replay the
 * same strikes are reconstructed up to the playhead, including after a seek.
 * Keep practice explicit. A complete imported song can have one section. */
export function curtainCall(state: CurtainState) {
  const { song, strikes, t, speed, status } = state;
  if (!strikes || state.demo || state.practice || state.tour === false || state.reduced ||
      state.feel.preset === "calm" || (status !== "playing" && status !== "paused") ||
      !(t >= 0 && t < song.duration && speed > 0 && song.bpm > 0)) return null;
  const left = beatsBetween(song, t, song.duration);
  if (!(left > 0 && left <= 4)) return null;
  if (!Object.values(strikes).some(hit => hit && hit.time <= t)) return null;

  const tier = !song.original ? "set" : song.id === FINALE_ID ? "finale" : encores.has(song.id) ? "encore" : "set";
  const span = Math.min(4, beatsBetween(song, 0, song.duration));
  return { progress: 1 - left / span, tier } as const;
}
