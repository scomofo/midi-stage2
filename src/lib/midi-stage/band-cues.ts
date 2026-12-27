import { BAND_ORDER } from "./band-bonds";
import type { Grade, Instrument } from "./types";

export type Signature = { id: Instrument; time: number; partner?: Instrument };

export const SIGNATURE_DURATION = 1.6;

/** One move per musician per take. Keep the first qualifying song times so
 * the order is the same even when two parts report a hit on the same tick. */
export class BandCues {
  readonly partner?: Instrument;
  private readonly perfects: number[] = [];
  private readonly moves: Signature[] = [];

  constructor(partner?: Instrument) {
    this.partner = partner;
  }

  private mark(id: Instrument, time: number) {
    const previous = this.moves.find(move => move.id === id);
    if (previous) {
      if (previous.time <= time) return;
      previous.time = time;
    } else {
      this.moves.push({ id, time });
    }
    this.moves.sort((a, b) => a.time - b.time || BAND_ORDER.indexOf(a.id) - BAND_ORDER.indexOf(b.id));
  }

  judge(time: number, grade: Grade, combo: number) {
    if (!Number.isFinite(time) || (grade !== "perfect" && grade !== "great" && grade !== "good")) return;
    // The recorder sorts inputs by time. Keep only the earliest four here
    // so even a late input from a second device agrees with the movie.
    if (grade === "perfect" && (this.perfects.length < 4 || time < this.perfects[3])) {
      this.perfects.push(time);
      this.perfects.sort((a, b) => a - b);
      if (this.perfects.length >= 4) {
        this.perfects.length = 4;
        this.mark("keys", this.perfects[3]);
      }
    }
    if (combo >= 8) this.mark("drums", time);
    if (combo >= 12) this.mark("bass", time);
  }

  boost(time: number) {
    if (Number.isFinite(time) && time >= 0) this.mark("guitar", time);
  }

  sample(t: number, speed: number): Signature | undefined {
    if (!(speed > 0) || !Number.isFinite(speed) || t < 0 || !Number.isFinite(t)) return;
    // A busy phrase can trigger all four moves. Schedule from the previous
    // move's actual end, independent of when the next frame arrives.
    let end = 0;
    for (const move of this.moves) {
      const time = Math.max(move.time, end);
      if (t < time) break;
      // Clamp round-off at shared boundaries, e.g. 4.2 + 1.6.
      end = Math.round((time + SIGNATURE_DURATION * speed) * 1e9) / 1e9;
      if (t < end) {
        const { id } = move;
        return this.partner && this.partner !== id ? { id, time, partner: this.partner } : { id, time };
      }
    }
  }
}
