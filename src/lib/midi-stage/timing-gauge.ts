import type { Judge } from "./engine.ts";
import { TIMING_CENTER_MS, timingBand } from "./timing-summary.ts";
import type { Callout } from "./types.ts";

const directions = { early: "EARLY", centered: "ON TIME", late: "LATE" };

/** A single player’s last attack and five quieter reference marks.
 * Judge offsets already include calibration and playback speed. Only the
 * width of the playable window needs converting from chart seconds. */
export function timingGauge(
  hit: Pick<Callout, "grade" | "delta">,
  judge: Pick<Judge, "windows" | "speed" | "stats">,
) {
  if (hit.grade !== "perfect" && hit.grade !== "great" && hit.grade !== "good") return null;
  if (!Number.isFinite(hit.delta)) return null;
  const windowMs = judge.windows[2]! * 1000 / judge.speed;
  const position = (ms: number) => Math.max(-1, Math.min(1, ms / windowMs));
  const band = timingBand(hit.delta);
  const magnitude = Math.round(Math.abs(hit.delta));
  const sign = !magnitude ? "" : hit.delta < 0 ? "−" : "+";
  // The newest success is already in offsets. Draw it once, as a diamond.
  const offsets = judge.stats.offsets;
  const previous = [];
  for (let i = Math.max(0, offsets.length - 6); i < offsets.length - 1; i++) {
    previous.push(position(offsets[i]!));
  }
  return {
    label: `${directions[band]}  ${sign}${magnitude} ms`,
    centered: band === "centered",
    centerWidth: position(TIMING_CENTER_MS),
    tick: position(hit.delta),
    previous,
  };
}

/** The scale stays stationary. Prior hits use short vertical strokes, so the
 * current one is distinct even without colour or motion. */
export function paintTimingGauge(
  ctx: CanvasRenderingContext2D, gauge: NonNullable<ReturnType<typeof timingGauge>>,
  x: number, y: number, half: number, radius: number,
) {
  const span = half * gauge.centerWidth;
  ctx.fillStyle = "rgba(143,212,196,0.28)";
  ctx.fillRect(x - span, y - radius, 2 * span, 2 * radius);
  ctx.fillStyle = "rgba(239,232,220,0.42)";
  ctx.fillRect(x - half, y - 0.5, 2 * half, 1);
  for (let i = -2; i <= 2; i++) {
    const height = i === 0 ? radius + 1 : 2;
    ctx.fillRect(x + i * half / 2 - 0.5, y - height, 1, height * 2);
  }
  ctx.fillStyle = "#e9f3ff";
  const alpha = ctx.globalAlpha;
  for (let i = 0; i < gauge.previous.length; i++) {
    ctx.globalAlpha = alpha * (0.78 - 0.1 * (gauge.previous.length - i));
    ctx.fillRect(x + gauge.previous[i]! * half - 1, y - radius * 0.75, 2, radius * 1.5);
  }
  ctx.globalAlpha = alpha;
  const tick = x + gauge.tick * half;
  ctx.beginPath();
  ctx.moveTo(tick, y - radius - 1);
  ctx.lineTo(tick + radius, y);
  ctx.lineTo(tick, y + radius + 1);
  ctx.lineTo(tick - radius, y);
  ctx.closePath();
  ctx.strokeStyle = "#080d14";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = gauge.centered ? "#93f5da" : "#fff6de";
  ctx.fill();
}
