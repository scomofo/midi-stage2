import type { GraphicsQuality } from "./feel";

export type StageQuality = "full" | "balanced" | "performance";
export type PlaySample = { fps: number; mode: GraphicsQuality; detail: StageQuality | "still" };

const levels: StageQuality[] = ["full", "balanced", "performance"];

/** Measure the game loop over complete seconds of play. The snapshot can
 * be read on pause without updating React on the timing-critical path. */
export class PlayRate {
  private last?: number;
  private elapsed = 0;
  private frames = 0;
  recent?: PlaySample;

  reset() {
    this.last = undefined;
    this.elapsed = this.frames = 0;
  }

  record(stamp: number | undefined, mode: GraphicsQuality, detail: PlaySample["detail"]) {
    if (stamp === undefined || !Number.isFinite(stamp)) return this.reset();
    const gap = stamp - (this.last ?? stamp);
    this.last = stamp;
    if (!(gap > 0 && gap <= 250)) {
      this.elapsed = this.frames = 0;
      return;
    }
    this.elapsed += gap;
    this.frames++;
    if (this.elapsed >= 1000) {
      this.recent = { fps: Math.round(1000 * this.frames / this.elapsed), mode, detail };
      this.elapsed = this.frames = 0;
    }
  }
}

// Use the browser's presentation clock. Song speed, a seek and the time
// between calls to an instrumented draw() are not frame-rate measurements.
export class StageBudget {
  private mode: GraphicsQuality = "auto";
  private index = 0;
  private previous?: number;
  private pressure = 0;
  private headroom = 0;

  get quality() {
    return levels[this.index]!;
  }

  reset() {
    this.index = this.mode === "performance" ? 2 : 0;
    this.breakSequence();
  }

  private breakSequence() {
    this.previous = undefined;
    this.pressure = this.headroom = 0;
  }

  sample(mode: GraphicsQuality = "auto", stamp?: number): StageQuality {
    if (this.mode !== mode) {
      this.mode = mode;
      this.reset();
    }
    if (mode !== "auto") return this.quality;
    if (stamp === undefined || !Number.isFinite(stamp)) {
      // Keep the selected level through pauses. Do not count the deliberate
      // 32–150 ms spacing of the idle preview or redraws for keyboard seeks.
      this.breakSequence();
      return this.quality;
    }
    const gap = stamp - (this.previous ?? stamp);
    this.previous = stamp;
    if (gap <= 0 || gap > 250) {
      this.pressure = this.headroom = 0;
      return this.quality;
    }

    // Require a run of late frames. Ignore a single late paint, but respond
    // sooner to a machine falling below 30 Hz. Upgrade much more slowly.
    if (gap > 22) {
      this.headroom = Math.max(0, this.headroom - 180);
      this.pressure += gap > 36 ? 2 : 1;
      if (this.pressure >= 10) {
        this.index = Math.min(2, this.index + 1);
        this.pressure = this.headroom = 0;
      }
    } else {
      this.pressure = Math.max(0, this.pressure - 1);
      if (gap <= 19) this.headroom += gap;
      else this.headroom = Math.max(0, this.headroom - gap);
      if (this.headroom >= 4000) {
        this.index = Math.max(0, this.index - 1);
        this.pressure = this.headroom = 0;
      }
    }
    return this.quality;
  }
}

/** Bound the number of physical pixels spent on the scenery. The display
 * canvas, the highway projection and DOM overlays keep their native scale. */
export function stageSize(quality: StageQuality, w: number, h: number, dpr: number) {
  const scale = quality === "full" ? dpr : quality === "balanced"
    ? Math.min(.8 * dpr, 1152 / w, 720 / h)
    : Math.min(.625 * dpr, 800 / w, 500 / h);
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}
