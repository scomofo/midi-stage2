/** The shared portion of native events, React events and Web MIDI messages. */
export type InputTime = Pick<Event, "isTrusted" | "timeStamp">;

// Allow a queued physical input through a slow paint. After a quarter second
// the previous transport or a stalled tab must not play a note in a new bar.
// This bound is on delivery delay. The chart's grading windows stay intact.
const MAX_QUEUE_MS = 250;

/** Return a DOM high-resolution timestamp in the audio clock's time domain.
 * Synthetic events, polling and older epoch clocks use the dispatch time.
 * A real event from before start/resume or a long stall is obsolete. */
export function inputStamp(event: InputTime | undefined, started: number, now = performance.now()): number | null {
  if (!event?.isTrusted || !(event.timeStamp > 0 && event.timeStamp <= now)) return now;
  const stamp = event.timeStamp;
  return stamp < started || now - stamp > MAX_QUEUE_MS ? null : stamp;
}
