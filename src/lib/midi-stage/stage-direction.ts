import { preceding } from "./concert-cues";
import { concertPhrase } from "./concert-direction";
import { exchanges } from "./stage-exchange";
import { openingAt, openingHold } from "./stage-opening";
import { songClock } from "./tempo-clock";
import type { Instrument, Song } from "./types";

export type Coverage =
  | { kind: "ensemble"; opening?: ReturnType<typeof openingAt> }
  | { kind: "portrait"; id: Instrument; progress: number }
  | { kind: "duet"; from: Instrument; to: Instrument; transfer: number };

const wide: Coverage = { kind: "ensemble" };
const seat = { keys: 0, drums: 1, guitar: 2, bass: 3 };

function smooth(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

// Hold a single composition across a cue. A two-shot must include
// the outgoing gesture and the reply. Longer sight lines need the wide.
function handoff(song: Song, boundary: number, speed: number) {
  const marks = exchanges(song);
  const cue = marks[preceding(marks, boundary + .035)];
  if (!cue || Math.abs(cue.time - boundary) > .035) return;
  const before = concertPhrase(song, boundary - .001, speed);
  const after = concertPhrase(song, boundary + .001, speed);
  // Reserve space for the shots either side. Never break up a chorus.
  const minimum = 6.5 * speed - 1e-6;
  if (!before?.lead || !after?.lead || before.end - before.start < minimum
    || after.end - after.start < minimum) return;
  return cue;
}

/** The editor reads absolute chart time. No cut counter, timer or camera
 * history to invalidate when scrubbing a take or changing playback rate. */
export function coverageAt(song: Song, t: number, speed: number): Coverage {
  if (t < 0) return wide;
  // An imported opening label may trail the first attack by a few ticks.
  // Give the lead-in and the labelled passage one shared lighting plan.
  const marker = song.sections[0]?.time ?? 0;
  const startOfShow = marker > 0 && marker <= 1.5 ? marker : 0;
  const phrase = concertPhrase(song, Math.max(t, startOfShow), speed);
  if (!phrase?.lead) return wide;
  const clock = songClock(song);
  const closing = clock.timeAt(clock.beatAt(song.duration) - 4);
  if (t >= closing) return wide;
  const { start, end, lead } = phrase;
  // Make a single decision for the entire boundary, on both sides of
  // beat one. Do not start a handoff that the final wide would interrupt.
  const incoming = start + 2.1 * speed <= closing && handoff(song, start, speed);
  const outgoing = end + 2.1 * speed <= closing && handoff(song, end, speed);
  const finish = Math.min(closing, end - (outgoing ? 1.8 * speed : 0));
  const hold = Math.abs(start - startOfShow) < 1e-6 ? openingHold(song, speed, finish) : undefined;
  if (hold && t < hold.end) {
    return { kind: "ensemble", opening: openingAt(hold.opening, t, speed, hold.end) };
  }
  const begin = Math.max(hold?.end ?? 2.1 * speed, start + (incoming ? 2.1 * speed : 0));
  const cue = t < begin ? incoming : t >= finish ? outgoing : undefined;
  if (cue) {
    if (Math.abs(seat[cue.from] - seat[cue.to]) !== 1) return wide;
    // Keep the camera still. The light changes hands just after the cue.
    return { kind: "duet", from: cue.from, to: cue.to,
      transfer: smooth(((t - cue.time) / speed + .44) / 1.18) };
  }
  // Reject a short insert after reserving the opening and closing shots.
  if (t < begin || finish - begin < 1.8 * speed - 1e-6 || end - start < 4 * speed - 1e-6) return wide;
  // At an uninterrupted solo, share the midpoint on both sides of
  // a section boundary. A longer run simply holds its middle phrases.
  const from = !incoming && concertPhrase(song, start - .001, speed)?.lead === lead ? .5 : 0;
  const to = !outgoing && concertPhrase(song, end + .001, speed)?.lead === lead ? .5 : 1;
  return { kind: "portrait", id: lead, progress: from + (to - from) * smooth((t - begin) / (finish - begin)) };
}

/** The same lighting cue drives the warm special, its falloff on the player
 * and the counterlight on their shoulders. Manual cameras stay neutral. */
export function stageKey(shot: Coverage | undefined, id: Instrument) {
  if (shot?.kind === "ensemble") return shot.opening?.[id].key ?? 0;
  if (shot?.kind === "portrait") return id === shot.id ? .94 : 0;
  if (shot?.kind !== "duet") return 0;
  if (id === shot.from) return 1 - .68 * shot.transfer;
  if (id === shot.to) return .32 + .68 * shot.transfer;
  return 0;
}
