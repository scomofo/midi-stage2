import { createHouseBand } from "./house-band";
import { inputStamp, type InputTime } from "./input-clock";
import {
  BREAK,
  EIGHTH,
  TOTAL_STEPS,
  bandNote,
  canPlay,
  newTake,
  strike,
  type HouseKey,
  type Riff,
  type Take,
} from "./house-lights";

type Status = "ready" | "starting" | "playing" | "paused" | "complete";
export type HouseFrame = {
  status: Status;
  step: number;
  take: Take;
  saved: Riff | null;
  error: boolean;
};
export const openingFrame: HouseFrame = {
  status: "ready",
  step: 0,
  take: newTake(),
  saved: null,
  error: false,
};

// This instrument owns its context. Suspending the context pauses both the
// song clock and all already-scheduled voices, including the reverb tail.
export class HouseSession {
  private state = openingFrame;
  private ctx: AudioContext | null = null;
  private band: ReturnType<typeof createHouseBand> | null = null;
  private origin = 0;
  private acceptingInputSince = 0;
  private next = 0;
  private raf = 0;
  private operation = 0;
  private publish: (frame: HouseFrame) => void;

  constructor(publish: (frame: HouseFrame) => void) {
    this.publish = publish;
  }

  private update(change: Partial<HouseFrame>) {
    this.state = { ...this.state, ...change };
    this.publish(this.state);
  }

  private audio() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: "interactive" });
      this.ctx.onstatechange = () => {
        if (this.ctx?.state !== "running" && this.state.status === "playing") this.pause();
      };
    }
    return this.ctx;
  }

  private failed = () => {
    this.dispose();
    this.update({ ...openingFrame, saved: this.state.saved, error: true });
  };

  // Unlock the monitor from the MIDI permission gesture, never on page load.
  unlock() {
    if (this.state.status !== "ready" && this.state.status !== "complete") return;
    const ticket = this.operation;
    try {
      void this.audio()
        .resume()
        .catch(() => {
          if (ticket === this.operation) this.failed();
        });
    } catch {
      this.failed();
    }
  }

  private position(ctx: AudioContext) {
    const latency = ctx.outputLatency || ctx.baseLatency || 0;
    const first = this.state.take.mode === "replay" ? BREAK : 0;
    return Math.max(first, (ctx.currentTime - latency - this.origin) / EIGHTH);
  }

  tap(key: HouseKey, event?: InputTime) {
    if (this.state.status === "starting" || this.state.status === "paused") return false;
    try {
      const ctx = this.audio();
      if (this.state.status === "playing") {
        const now = performance.now();
        const stamp = inputStamp(event, this.acceptingInputSince, now);
        if (stamp === null) return false;
        const current = this.position(ctx);
        const pos = current - (now - stamp) / (1000 * EIGHTH);
        if (!canPlay(this.state.take, pos)) return false;
        this.update({ take: strike(this.state.take, pos, key), step: Math.floor(current) });
      } else if (ctx.state !== "running") {
        this.unlock();
      }
      this.band ??= createHouseBand(ctx);
      this.band.tap(key);
      return true;
    } catch {
      this.failed();
      return false;
    }
  }

  async play(take?: Take) {
    const resuming = !take && this.state.status === "paused";
    if (!resuming && !take) return;
    const ticket = ++this.operation;
    try {
      const ctx = this.audio();
      const resume = ctx.resume();
      this.update({ status: "starting", error: false });
      await resume;
      if (ticket !== this.operation) return;
      this.acceptingInputSince = performance.now();
      if (take) {
        this.band?.stop();
        this.band = createHouseBand(ctx);
        this.next = take.mode === "replay" ? BREAK : 0;
        this.origin = ctx.currentTime + 0.12 - this.next * EIGHTH;
        this.update({ take, step: this.next, status: "playing" });
      } else {
        this.update({ status: "playing" });
      }
      this.tick();
    } catch {
      if (ticket === this.operation) this.failed();
    }
  }

  private tick = () => {
    const ctx = this.ctx;
    const { take, status, step } = this.state;
    if (status !== "playing" || !ctx || !this.band) return;
    const now = ctx.currentTime;
    const position = this.position(ctx);
    if (position >= TOTAL_STEPS) {
      const saved = take.reply === "player" ? take.riff : this.state.saved;
      this.update({ status: "complete", step: TOTAL_STEPS, saved });
      return;
    }
    // RAF only wakes the scheduler. Schedule on AudioContext time and skip
    // stale onsets instead of bunching them after an unusually slow frame.
    while (this.next < TOTAL_STEPS && this.origin + this.next * EIGHTH < now + 0.22) {
      const t = this.origin + this.next * EIGHTH;
      if (t >= now - 0.07) this.band.step(this.next, bandNote(take, this.next), t);
      this.next++;
    }
    const current = Math.floor(position);
    if (step !== current) this.update({ step: current });
    this.raf = requestAnimationFrame(this.tick);
  };

  pause() {
    if (this.state.status === "starting") {
      this.reset();
    } else if (this.state.status === "playing" && this.ctx) {
      const ticket = ++this.operation;
      cancelAnimationFrame(this.raf);
      this.update({ status: "paused" });
      void this.ctx.suspend().catch(() => {
        if (this.operation === ticket) this.failed();
      });
    }
  }

  reset() {
    this.dispose();
    this.update({ ...openingFrame, saved: this.state.saved });
  }

  dispose() {
    this.operation++;
    cancelAnimationFrame(this.raf);
    this.band?.stop();
    this.band = null;
    if (this.ctx) {
      this.ctx.onstatechange = null;
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
