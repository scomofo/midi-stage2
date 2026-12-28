import type { GraphicsQuality } from "./feel";

export type StageQuality = "full" | "balanced" | "performance";
export type PlaySample = { fps: number; mode: GraphicsQuality; detail: StageQuality | "still" };
export type FrameSummary = { frames: number; p95: number; longest: number };

const levels: StageQuality[] = ["full", "balanced", "performance"];

/** Measure the game loop over complete seconds of play. The snapshot can
 * be read on pause without updating React on the timing-critical path. */
export class PlayRate {
  private last?: number;
  private elapsed = 0;
  private frames = 0;
  private readonly gaps = new Uint32Array(1001);
  private total = 0;
  private longest = 0;
  recent?: PlaySample;

  beginSet() {
    this.reset();
    this.recent = undefined;
    this.total = this.longest = 0;
    this.gaps.fill(0);
  }

  // Constant storage during play. Only search the histogram when the
  // player opens the room, and only after enough frames for a 95th percentile.
  summary(): FrameSummary | undefined {
    if (this.total < 20) return;
    let rank = Math.ceil(.95 * this.total);
    let p95 = 0;
    while (p95 < 1000 && (rank -= this.gaps[p95]!) > 0) p95++;
    return { frames: this.total, p95, longest: this.longest };
  }

  reset() {
    this.last = undefined;
    this.elapsed = this.frames = 0;
  }

  record(stamp: number | undefined, mode: GraphicsQuality, detail: PlaySample["detail"]) {
    if (stamp === undefined || !Number.isFinite(stamp)) return this.reset();
    const gap = stamp - (this.last ?? stamp);
    this.last = stamp;
    // Keep visible stalls in the distribution even if they break an FPS
    // window. Pauses reset last, and a suspended tab starts a new window.
    if (gap > 0 && gap <= 1000) {
      const ms = Math.round(gap);
      this.gaps[ms]!++;
      this.total++;
      this.longest = Math.max(this.longest, ms);
    }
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
  private slow = 0;
  private reserve = false;

  get quality() {
    return levels[this.index]!;
  }

  get underLoad() { return this.reserve; }

  reset() {
    this.index = this.mode === "performance" ? 2 : 0;
    this.reserve = false;
    this.breakSequence();
  }

  private breakSequence() {
    this.previous = undefined;
    this.pressure = this.headroom = this.slow = 0;
  }

  sample(mode: GraphicsQuality = "auto", stamp?: number): StageQuality {
    if (this.mode !== mode) {
      this.mode = mode;
      this.reset();
    }
    if (mode === "full") return this.quality;
    if (stamp === undefined || !Number.isFinite(stamp)) {
      // Keep the selected level through pauses. Do not count the deliberate
      // 32–150 ms spacing of the idle preview or redraws for keyboard seeks.
      this.breakSequence();
      return this.quality;
    }
    const gap = stamp - (this.previous ?? stamp);
    this.previous = stamp;
    if (gap <= 0 || gap > 250) {
      this.pressure = this.headroom = this.slow = 0;
      return this.quality;
    }

    // When the lightest stage still falls below 30 Hz for a sustained
    // stretch, protect the next frame's inputs and note lanes. Do not
    // oscillate as soon as the reduced work starts to pay off.
    if (this.index === 2) {
      this.slow = gap > 34 ? this.slow + 1 : Math.max(0, this.slow - 2);
      if (this.slow >= 6 && !this.reserve) {
        this.reserve = true;
        this.headroom = 0;
      }
      if (this.reserve) {
        this.headroom = gap <= 22 ? this.headroom + gap : Math.max(0, this.headroom - 150);
        if (this.headroom >= 4000) {
          this.reserve = false;
          this.headroom = this.slow = this.pressure = 0;
        }
        return this.quality;
      }
    }
    if (mode === "performance") return this.quality;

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
export function stageSize(quality: StageQuality, w: number, h: number, dpr: number, underLoad = false) {
  const scale = quality === "full" ? dpr : quality === "balanced"
    ? Math.min(.8 * dpr, 1152 / w, 720 / h)
    : underLoad ? Math.min(.5 * dpr, 640 / w, 400 / h)
    : Math.min(.625 * dpr, 800 / w, 500 / h);
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}
