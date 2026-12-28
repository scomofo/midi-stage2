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

/** One timing test. A controller exposes button state at each browser poll,
 * whereas keyboard and MIDI events carry their own DOM timestamp. */
export class TapClock {
  private readonly started: number;
  private previousPoll: number | undefined;
  private pollGapMs: number | null = null;

  constructor(started = performance.now()) {
    this.started = started;
  }

  poll(now = performance.now()) {
    this.pollGapMs = this.previousPoll !== undefined && now > this.previousPoll ? now - this.previousPoll : null;
    this.previousPoll = now;
  }

  read(event?: InputTime, now = performance.now()) {
    const stamp = inputStamp(event, this.started, now);
    if (stamp === null) return null;
    // When inputStamp falls back to dispatch time there is no measurement.
    // A real, matching timestamp can still have a sub-millisecond delay.
    const gapMs = this.previousPoll !== undefined ? this.pollGapMs
      : event?.isTrusted && stamp > 0 && event.timeStamp === stamp ? now - stamp : null;
    return { stamp, gapMs };
  }
}
