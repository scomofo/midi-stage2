import type { Grade, Instrument, JudgeResult, Player, Song } from "./types";
import type { ReplayCheer, ReplayNote } from "./replay-audio";
import type { StemMix } from "./stem-mix";
import type { Ovation } from "./ovation";
import type { SoloMoment } from "./solo";

export type Cue = {
  time: number;
  id: Instrument;
  grade: Grade;
  pitch: number;
  lane: number;
  chartTime?: number;
  combo: number;
  points: number;
};

export type ScoreSample = { time: number; score: number };

export type Take = {
  version: 1;
  arrangementVersion?: Song["arrangementVersion"];
  key: string;
  songId: string;
  duration: number;
  score: number;
  venue: string;
  partner?: Instrument;
  crowd?: { energy: number; targets: number };
  speed: number;
  mix: StemMix;
  events: Cue[];
  scores?: ScoreSample[];
  notes: ReplayNote[];
  cheers: ReplayCheer[];
  ovations?: Ovation[];
  solos?: SoloMoment[];
  boosts: { time: number; end: number }[];
};

const MAX_EVENTS = 50000;
// One change each for an attack, its sustain and a possible solo award.
export const MAX_SCORE_SAMPLES = 3 * MAX_EVENTS;

export function bestKey(song: Song, difficulty: string, speed: number, players: Player[]) {
  return `midi-stage-best/${song.id}${song.variation ? "/" + song.variation : ""}/${difficulty}/${speed}/${players.filter((p) => p.enabled).map((p) => p.id).join(",")}`;
}

// Monitor voices and judgments are separate. Extra notes are audible, missed
// notes are silent, and two MIDI octaves can share a single graded lane.
export class TakeRecorder {
  private readonly events: Cue[] = [];
  private scores: ScoreSample[] | undefined = [];
  private readonly notes: ReplayNote[] = [];
  private readonly cheers: ReplayCheer[] = [];
  private readonly ovations: Ovation[] = [];
  private readonly boosts: Take["boosts"] = [];
  private readonly held = new Map<string, ReplayNote>();
  private overflow = false;

  // Capture the scoreboard itself. Completed sustains, solo bonuses and
  // recovered combo points don't necessarily produce a judgment cue.
  scoreAt(time: number, score: number) {
    const samples = this.scores;
    if (!samples || this.overflow) return;
    const last = samples.at(-1);
    if (score === (last?.score ?? 0)) return;
    if (!Number.isFinite(time) || !Number.isSafeInteger(score) || score < (last?.score ?? 0)) {
      this.scores = undefined;
      return;
    }
    // Late inputs can report an earlier clock. Their points first become
    // visible now, in the same update as the existing total.
    if (last && time <= last.time) last.score = score;
    else if (samples.length < MAX_SCORE_SAMPLES) samples.push({ time: Math.max(0, time), score });
    else this.scores = undefined;
  }

  judge(id: Instrument, time: number, result: JudgeResult, combo: number) {
    if (this.events.length >= MAX_EVENTS) { this.overflow = true; return; }
    const { note, grade, score } = result;
    this.events.push({ id, time, grade, combo, pitch: note?.pitch ?? 60, lane: note?.lane ?? result.lane ?? 0,
      chartTime: note?.time, points: score ?? 0 });
  }

  attack(token: string, id: Instrument, time: number, pitch: number, velocity: number, duration: number, instrument = id) {
    if (this.notes.length >= MAX_EVENTS) { this.overflow = true; return; }
    this.release(token, time);
    const note = { id, time, pitch, velocity, duration, instrument };
    this.notes.push(note);
    if (instrument !== "drums") this.held.set(token, note);
  }

  release(token: string, time: number) {
    const note = this.held.get(token);
    if (note) note.duration = Math.max(0.01, Math.min(note.duration, time - note.time));
    this.held.delete(token);
  }

  silence(time: number) {
    for (const token of this.held.keys()) this.release(token, time);
  }

  cheer(time: number, duration: number, intensity: number) {
    if (time >= 0 && !this.overflow) this.cheers.push({ time, duration, intensity });
  }

  ovation(cue: Ovation) {
    if (!this.overflow) this.ovations.push(cue);
  }

  boost(time: number) {
    this.boosts.push({ time, end: Infinity });
    this.cheer(time, 1.5, 0.78);
  }

  endBoost(time: number) {
    const boost = this.boosts.at(-1);
    if (boost && !Number.isFinite(boost.end)) boost.end = time;
  }

  finish(key: string, song: Song, venue: string, speed: number, score: number, mix: StemMix, partner?: Instrument,
    crowd?: Take["crowd"], solos?: SoloMoment[]): Take | null {
    // A silent part is still a chapter of a concert. Its backing and the
    // audience's response belong to this show, even with no notes to replay.
    if (this.overflow || (!crowd && (!score || !this.notes.length))) return null;
    this.silence(song.duration);
    this.endBoost(song.duration);
    this.events.sort((a, b) => a.time - b.time);
    this.notes.sort((a, b) => a.time - b.time);
    this.cheers.sort((a, b) => a.time - b.time);
    // The score includes a brief grace period at the end. Keep the movie on
    // the song clock even when a late miss arrives during that grace period.
    if (this.scores?.length) {
      while (this.scores.length && this.scores.at(-1)!.time > song.duration) this.scores.pop();
      this.scoreAt(song.duration, score);
    }
    return { version: 1, key, songId: song.id, duration: song.duration, score, venue, speed, mix, ...(partner && { partner }),
      ...(this.scores?.length && { scores: this.scores }),
      ...(song.arrangementVersion && { arrangementVersion: song.arrangementVersion }),
      ...(solos?.length && { solos }),
      ...(crowd && { crowd }), ...(this.ovations.length > 0 && { ovations: this.ovations }),
      events: this.events, notes: this.notes, cheers: this.cheers, boosts: this.boosts };
  }
}
