import type {
  Chart,
  ChartNote,
  Difficulty,
  Grade,
  GuitarPosition,
  Instrument,
  JudgeResult,
  JudgeStats,
  Lane,
  Note,
  Player,
  Song,
} from "./types";
import { INSTRUMENTS } from "./types";
import { LABELS } from "./songs";
import { preceding } from "./concert-cues";

export const PC = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

export const LANE_COLORS = [
  "#ff827c",
  "#ffbf62",
  "#72f2cf",
  "#80b2ff",
  "#f2dcb3",
  "#bfb1ff",
  "#ff96ad",
  "#82dee9",
];

export const DRUMS: Lane[] = [
  { name: "KICK", short: "KICK", notes: [35, 36], pitch: 36, pc: 0, color: LANE_COLORS[1]! },
  { name: "SNARE", short: "SNR", notes: [37, 38, 39, 40], pitch: 38, pc: 2, color: LANE_COLORS[0]! },
  { name: "HI-HAT", short: "HAT", notes: [42, 44, 46], pitch: 42, pc: 6, color: LANE_COLORS[2]! },
  { name: "TOMS", short: "TOM", notes: [41, 43, 45, 47, 48, 50], pitch: 45, pc: 9, color: LANE_COLORS[3]! },
  { name: "CRASH", short: "CRSH", notes: [49, 52, 55, 57], pitch: 49, pc: 1, color: LANE_COLORS[4]! },
  { name: "RIDE", short: "RIDE", notes: [51, 53, 59], pitch: 51, pc: 3, color: LANE_COLORS[5]! },
];

export const WINDOWS: Record<Difficulty, [number, number, number]> = {
  chill: [0.07, 0.12, 0.19],
  standard: [0.045, 0.09, 0.14],
  expert: [0.025, 0.055, 0.09],
};

export const KEYS: Record<Instrument, string[]> = {
  drums: ["Space", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ"],
  keys: ["KeyA", "KeyS", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft"],
  guitar: ["KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash", "Semicolon", "Quote"],
  bass: ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal"],
};

export function keyLabel(code: string) {
  if (code === "Space") return "SPACE";
  return code
    .replace(/^Key|^Digit/, "")
    .replace("BracketLeft", "[")
    .replace("Comma", ",")
    .replace("Period", ".")
    .replace("Slash", "/")
    .replace("Semicolon", ";")
    .replace("Quote", "'")
    .replace("Minus", "−")
    .replace("Equal", "=");
}

export function clamp(v: number, a: number, b: number) {
  return Math.min(b, Math.max(a, v));
}

export function pc(n: number) {
  return ((n % 12) + 12) % 12;
}

export function noteName(n: number) {
  return PC[pc(n)] + (Math.floor(n / 12) - 1);
}

export function defaultPlayers(): Player[] {
  return INSTRUMENTS.map((type) => ({
    id: type,
    type,
    label: LABELS[type],
    enabled: type === "keys",
    source: type,
  }));
}

export function lowerBound<T>(a: T[], t: number, field: keyof T = "time" as keyof T) {
  let l = 0;
  let r = a.length;
  while (l < r) {
    const m = (l + r) >>> 1;
    if ((a[m]![field] as number) < t) l = m + 1;
    else r = m;
  }
  return l;
}

function sourceFor(song: Song, player: Player) {
  return song.parts.find((p) => p.id === player.source) || song.parts.find((p) => p.type === player.type) || song.parts[0]!;
}

export function lanesFor(song: Song, player: Player): Lane[] {
  if (player.type === "guitar" && song.guitarMode === "strings") {
    const tuning = song.guitarTuning ?? [40, 45, 50, 55, 59, 64];
    if (!Array.isArray(tuning) || tuning.length !== 6
      || ![...tuning].every((pitch) => Number.isInteger(pitch) && pitch >= 0 && pitch <= 127)) {
      throw new RangeError("Guitar tuning must contain six open-string MIDI pitches, from string 6 to string 1.");
    }
    return tuning.map((pitch, index) => ({
      name: `String ${6 - index} · ${noteName(pitch)}`, short: `${6 - index} ${PC[pc(pitch)]}`,
      pitch, pc: pc(pitch), color: LANE_COLORS[index]!, guitarString: (6 - index) as GuitarPosition["string"],
    }));
  }
  if (player.type === "guitar" && song.guitarMode === "fret-strum") {
    return [52, 55, 57, 59, 62].map((pitch, index) => ({
      name: `Fret ${index + 1}`, short: String(index + 1), pitch, pc: pc(pitch), color: LANE_COLORS[index]!,
    }));
  }
  if (song.matching === "rhythm") {
    return sourceFor(song, player).notes.length
      ? [{ name: "RHYTHM HIT", short: "HIT", pitch: 60, pc: 0, color: LANE_COLORS[2]!, any: true }]
      : [];
  }
  if (player.type === "drums") return DRUMS.map((d) => ({ ...d, notes: [...(d.notes || [])] }));
  const part = sourceFor(song, player);
  const pitches = [...new Set(part.notes.map((n) => pc(n.pitch)))].sort((a, b) => a - b);
  // Carry the two pad colors into the first show and its beginner follow-up.
  const twoKeys = song.original && player.type === "keys" && pitches.length === 2 && pitches[0] === 4 && pitches[1] === 7;
  const colors = twoKeys ? ["#ad9aff", "#ffca44"] : LANE_COLORS;
  return pitches.map((p, i) => {
    const all = part.notes.filter((n) => pc(n.pitch) === p).map((n) => n.pitch).sort((a, b) => a - b);
    const pitch = all[Math.floor(all.length / 2)] || 60 + p;
    return { name: PC[p]!, short: PC[p]!, pitch, pc: p, color: colors[i % colors.length]! };
  });
}

export function laneForPitch(pitch: number, player: Player, lanes: Lane[]) {
  // The same pitch can be played on several strings. Use Judge.hitPitch for
  // authored string targets instead of assigning a string by its open pitch.
  if (lanes.some((lane) => lane.guitarString !== undefined)) return -1;
  const any = lanes.findIndex((lane) => lane.any);
  if (any >= 0) return any;
  if (player.type === "drums") return lanes.findIndex((l) => l.notes?.includes(pitch));
  return lanes.findIndex((l) => l.pc === pc(pitch));
}

const CHORD_TEMPLATES = [
  { suffix: "maj7", ints: [0, 4, 7, 11] },
  { suffix: "7", ints: [0, 4, 7, 10] },
  { suffix: "m7", ints: [0, 3, 7, 10] },
  { suffix: "", ints: [0, 4, 7] },
  { suffix: "m", ints: [0, 3, 7] },
  { suffix: "dim", ints: [0, 3, 6] },
  { suffix: "aug", ints: [0, 4, 8] },
  { suffix: "sus2", ints: [0, 2, 7] },
  { suffix: "sus4", ints: [0, 5, 7] },
  { suffix: "5", ints: [0, 7] },
];

// One bit per pitch class ignores inversions and octave doubles. Keep the
// first match in root and template order for suspended and augmented chords.
const CHORD_NAMES = new Map<number, string>();
for (let root = 0; root < 12; root++) {
  for (const { ints, suffix } of CHORD_TEMPLATES) {
    let mask = 0;
    for (const interval of ints) mask |= 1 << ((root + interval) % 12);
    if (!CHORD_NAMES.has(mask)) CHORD_NAMES.set(mask, PC[root] + suffix);
  }
}

function chordName(pitches: number[]) {
  let mask = 0;
  for (const pitch of pitches) {
    const pitchClass = pc(pitch);
    if (!Number.isInteger(pitchClass)) return null;
    mask |= 1 << pitchClass;
  }
  return CHORD_NAMES.get(mask) ?? null;
}

export function makeChart(song: Song, player: Player, start = 0, end = song.duration): Chart {
  const lanes = lanesFor(song, player);
  const part = sourceFor(song, player);
  const fretStrum = player.type === "guitar" && song.guitarMode === "fret-strum";
  const strings = player.type === "guitar" && song.guitarMode === "strings";
  const notes: ChartNote[] = part.notes
    .filter((n) => n.time >= start - 1e-6 && n.time < end - 1e-6)
    .map((n, id): ChartNote => {
      const position = n.guitarPosition;
      if (strings && (!position || !Number.isInteger(position.string) || position.string < 1 || position.string > 6
        || !Number.isInteger(position.fret) || position.fret < 0 || position.fret > 24
        || !Number.isInteger(n.pitch) || n.pitch < 0 || n.pitch > 127
        || n.pitch !== lanes[6 - position.string]!.pitch + position.fret)) {
        throw new RangeError(`Guitar note at ${n.time} must have an authored string, fret 0–24, and matching tuned pitch.`);
      }
      return {
        ...n,
        id,
        lane: strings ? 6 - position!.string : fretStrum
          ? (Number.isInteger(n.arcadeFret) && n.arcadeFret! >= 0 && n.arcadeFret! < 5 ? n.arcadeFret! : -1)
          : laneForPitch(n.pitch, player, lanes),
        duration: Math.min(n.duration, end - n.time),
        state: 0,
        hold: null,
      };
    })
    .filter((n) => n.lane >= 0)
    .sort((a, b) => a.time - b.time || (fretStrum || strings ? a.lane - b.lane : a.pitch - b.pitch));

  if (song.matching === "rhythm" && !fretStrum && !strings) {
    // One onset is one target, regardless of how many source pitches formed it.
    // Detection durations are not authored sustains, so rhythm targets are taps.
    const taps = new Map<number, ChartNote>();
    for (const note of notes) {
      const existing = taps.get(note.time);
      if (existing) existing.velocity = Math.max(existing.velocity, note.velocity);
      else taps.set(note.time, { ...note, duration: Math.min(0.06, end - note.time) });
    }
    return { lanes, notes: [...taps.values()] };
  }

  if (player.type === "keys" || player.type === "guitar") {
    const grouped = new Map<number, ChartNote[]>();
    for (const n of notes) {
      const key = fretStrum || strings ? n.time : Math.round(n.time * 1000);
      const list = grouped.get(key) || [];
      list.push(n);
      grouped.set(key, list);
    }
    // Groups and harmony are both in onset order. Keep the first match in
    // the open 80 ms window, even when several chords share a timestamp.
    const harmony = song.harmony ?? [];
    let chord = 0;
    for (const group of grouped.values()) {
      if (group.length < 2) continue;
      const pitches = group.map((n) => n.pitch);
      const name = chordName(pitches);
      if (!name && !fretStrum && !strings) continue;
      const laneIds = [...new Set(group.map((n) => n.lane))];
      const time = group[0]!.time;
      while (chord < harmony.length && time - harmony[chord]!.time >= 0.08) chord++;
      const target = harmony[chord];
      const roman = target && Math.abs(target.time - time) < 0.08 ? target.roman : undefined;
      for (const n of group) {
        n.chord = true;
        n.name = name ?? undefined;
        n.roman = roman;
        n.lanes = laneIds;
        n.pitches = pitches;
      }
    }
  }

  if (player.type === "drums" && song.original) return { lanes, notes };

  // One attack per visible lane. Imported drum layers (e.g. snare and clap)
  // can share a pad just as octave doubles share a pitch-class lane. Keep
  // all source notes for backing audio and merge only exact onsets here.
  const playable: ChartNote[] = [];
  const byTime = new Map<number, Map<number, ChartNote>>();
  for (const note of notes) {
    let atTime = byTime.get(note.time);
    if (!atTime) {
      atTime = new Map();
      byTime.set(note.time, atTime);
    }
    const existing = atTime.get(note.lane);
    if (existing) {
      if (strings && existing.pitch !== note.pitch) {
        throw new RangeError(`Guitar notes at ${note.time} cannot require two frets on the same string.`);
      }
      existing.duration = Math.max(existing.duration, note.duration);
      existing.velocity = Math.max(existing.velocity, note.velocity);
      if (!existing.pitches) existing.pitches = [existing.pitch];
      if (!existing.pitches.includes(note.pitch)) existing.pitches.push(note.pitch);
    } else {
      atTime.set(note.lane, note);
      playable.push(note);
    }
  }

  if (player.type !== "drums" && !strings && !fretStrum) {
    // A laptop key has to come up before it can attack again. End its
    // visible tail at the next head on that lane. The normal 90 ms release
    // tolerance gives time to lift, even when the two pitches are octaves.
    // A MIDI player can hold those pitches independently. Preserve that
    // voicing up to the next use of the *same* pitch. Never edit the song.
    const nextLane = new Map<number, number>();
    const nextPitch = new Map<number, number>();
    for (let i = playable.length - 1; i >= 0; i--) {
      const note = playable[i]!;
      const next = nextLane.get(note.lane);
      if (next !== undefined && next < note.time + note.duration - 1e-8) {
        const pitched = Math.min(note.duration, (nextPitch.get(note.pitch) ?? end) - note.time);
        note.duration = next - note.time;
        if (pitched > note.duration + 1e-8) note.pitchedDuration = pitched;
      }
      nextLane.set(note.lane, note.time);
      nextPitch.set(note.pitch, note.time);
    }
  }
  return { lanes, notes: playable };
}

type ComboAttack = { note: ChartNote; weight: number; boosted: boolean; multiplier: number };

function comboMultiplier(combo: number, boosted: boolean) {
  const base = Math.min(4, 1 + Math.floor(combo / 10));
  return boosted ? base * 2 : base;
}

export class Judge {
  notes: ChartNote[];
  lanes: Lane[];
  windows: number[];
  speed: number;
  drums: boolean;
  // Carry the original song time through synchronous callbacks. Reading the
  // audio clock again here would stamp a queued release at dispatch time.
  onJudge: (r: JudgeResult, time: number) => void;
  cursor = 0;
  // A missed attack never enters activeHolds, but still counts against tour mastery.
  missedHolds = 0;
  held = new Map<string, Set<ChartNote>>();
  activeHolds = new Set<ChartNote>();
  readonly holdOutcomes = new Map<number, { time: number; completed: boolean }>();
  overdriveMeter = 0;
  overdriveActive = false;
  overdriveActivated = false;
  private voicingInputs = new Map<ChartNote, { time: number; pitches: Set<number> }>();
  // Only retained while an earlier target could still arrive on a delayed
  // input. A null entry is a definite combo break (extra or dropped hold).
  private pendingCombo?: { before: number; attacks: (ComboAttack | null)[] };
  // Both are in song seconds. Only expiry waits for the slowest input.
  private maxInputDelay = 0;
  private readonly holdOffsets = new Map<ChartNote, number>();
  stats: JudgeStats = {
    score: 0,
    combo: 0,
    maxCombo: 0,
    perfect: 0,
    great: 0,
    good: 0,
    miss: 0,
    extra: 0,
    holdBreaks: 0,
    holds: 0,
    weight: 0,
    offsets: [],
  };
  demoCursor = 0;
  demoReleases: { token: string; at: number }[] = [];

  constructor(chart: Chart, opts: {
    difficulty: Difficulty;
    speed: number;
    drums: boolean;
    maxInputDelayMs?: number;
    onJudge: Judge["onJudge"];
  }) {
    this.notes = chart.notes.map((n) => ({ ...n, state: 0, hold: null }));
    this.lanes = chart.lanes;
    this.windows = WINDOWS[opts.difficulty].map((x) => x * opts.speed);
    this.speed = opts.speed;
    this.setMaxInputDelayMs(opts.maxInputDelayMs ?? 0);
    this.drums = opts.drums;
    this.onJudge = opts.onJudge;
  }

  triggerOverdrive(): boolean {
    if (this.overdriveActive || this.overdriveMeter < 30) return false;
    this.overdriveActive = true;
    this.overdriveActivated = true;
    return true;
  }

  updateOverdrive(dt: number) {
    if (this.overdriveActive) {
      this.overdriveMeter = Math.max(0, this.overdriveMeter - dt * (100 / 10));
      if (this.overdriveMeter <= 0) {
        this.overdriveActive = false;
      }
    }
  }

  get multiplier() {
    return comboMultiplier(this.stats.combo, this.overdriveActive);
  }

  get accuracy() {
    const s = this.stats;
    const n = s.perfect + s.great + s.good + s.miss + s.extra;
    return n ? (100 * s.weight) / n : 100;
  }

  isHold(note: Pick<ChartNote, "duration">): boolean {
    return !this.drums && note.duration / this.speed >= 0.35;
  }

  // A route change can move pending deadlines, but cannot reopen a miss or
  // replace the correction belonging to a note that is already sounding.
  setMaxInputDelayMs(ms: number) {
    this.maxInputDelay = Number.isFinite(ms) ? Math.max(0, ms) * this.speed / 1000 : 0;
  }

  private reachedTail(n: ChartNote, rawTime: number, tolerance: number) {
    const threshold = n.time + n.duration - tolerance * this.speed;
    const offset = this.holdOffsets.get(n);
    // Use the same round-off margin as attacks at a corrected boundary.
    return offset ? rawTime - offset >= threshold - 1e-8 : rawTime >= threshold;
  }

  private breakCombo() {
    this.stats.combo = 0;
    if (this.pendingCombo && this.pendingCombo.attacks.at(-1) !== null) this.pendingCombo.attacks.push(null);
  }

  // Score the next attack immediately, as if any targets past their normal
  // window were missed. Compare against corrected time: early inputs can
  // also jump ahead of a target still available to an uncalibrated player.
  private attackMultiplier(note: ChartNote, weight: number, time: number) {
    const expiredBefore = time - this.windows[2]! - 1e-8;
    for (let i = this.cursor; i < this.notes.length && this.notes[i]!.time < expiredBefore; i++) {
      const earlier = this.notes[i]!;
      if (earlier.state) continue;
      const pending = this.pendingCombo ??= { before: this.stats.combo, attacks: [] };
      if (!pending.attacks.some(entry => entry?.note === earlier)) {
        pending.attacks.push({ note: earlier, weight: 0, boosted: false, multiplier: 0 });
      }
    }
    if (!this.pendingCombo) {
      this.stats.combo++;
      this.stats.maxCombo = Math.max(this.stats.maxCombo, this.stats.combo);
      return this.multiplier;
    }
    const attacks = this.pendingCombo.attacks;
    const hit = { note, weight, boosted: this.overdriveActive, multiplier: 0 };
    const gap = attacks.findIndex(entry => entry?.note === note);
    if (gap < 0) attacks.push(hit);
    else attacks[gap] = hit;
    this.reconcileCombo();
    return hit.multiplier;
  }

  // A recovered attack may restore a multiplier on subsequent notes. Apply
  // just the difference, preserving Overdrive at each original strike and
  // the multiplier used for its sustain. Never replay audio or feedback.
  private reconcileCombo() {
    const pending = this.pendingCombo!;
    let combo = pending.before;
    let firstOpen = -1;
    for (const [index, entry] of pending.attacks.entries()) {
      if (!entry || entry.note.state !== 1) {
        if (entry?.note.state === 0 && firstOpen < 0) {
          firstOpen = index;
          pending.before = combo;
        }
        combo = 0;
        continue;
      }
      const multiplier = comboMultiplier(++combo, entry.boosted);
      if (entry.multiplier && entry.multiplier !== multiplier) {
        const points = 100 * entry.weight + (entry.note.hold === "complete" ? 50 : 0);
        this.stats.score += points * (multiplier - entry.multiplier);
        if (entry.note.hold) entry.note.holdMultiplier = multiplier;
      }
      entry.multiplier = multiplier;
      this.stats.maxCombo = Math.max(this.stats.maxCombo, combo);
    }
    this.stats.combo = combo;
    if (firstOpen < 0) this.pendingCombo = undefined;
    else if (firstOpen > 0) pending.attacks.splice(0, firstOpen);
  }

  tick(t: number) {
    const expiredBefore = t - this.maxInputDelay - this.windows[2]! - 1e-8;
    while (this.cursor < this.notes.length && this.notes[this.cursor]!.time < expiredBefore) {
      const n = this.notes[this.cursor++]!;
      if (!n.state) {
        n.state = 2;
        this.stats.miss++;
        if (this.isHold(n)) this.missedHolds++;
        if (this.pendingCombo?.attacks[0]?.note === n) this.reconcileCombo();
        else this.breakCombo();
        this.onJudge({ grade: "miss", note: n, delta: 0 }, t);
      }
    }
    for (const n of [...this.activeHolds]) {
      if (this.reachedTail(n, t, 0.065)) this.finishHold(n, true, t);
    }
  }

  // A positive offset describes a late event. Correct its judgment, never
  // the shared clock: an early device must not expire another player's notes.
  hit(rawTime: number, lane: number, token = "keyboard", inputPitch?: number, offsetMs = 0) {
    this.tick(rawTime);
    const offset = offsetMs * this.speed / 1000;
    const t = rawTime - offset;
    let closest: ChartNote | null = null;
    let best = Infinity;
    let voiced: ChartNote | null = null;
    let voicedDistance = Infinity;
    for (let i = this.cursor; i < this.notes.length; i++) {
      const n = this.notes[i]!;
      if (n.time > t + this.windows[2]! + 1e-8) break;
      if (n.lane !== lane) continue;
      const positioned = this.lanes[n.lane]?.guitarString !== undefined;
      if (positioned && inputPitch !== n.pitch) continue;
      const d = Math.abs(n.time - t);
      if (n.state) {
        const voicing = this.voicingInputs.get(n);
        // A real keyboard can play the source chord's octave doubles even
        // though they share one lane. Accept each additional source pitch
        // within 40 ms of its first strike, without another score or penalty.
        // Repeated pitches and unrelated octaves are still extra presses.
        // The first strike retains ownership of the lane's sustain.
        if (
          !this.drums && !positioned && inputPitch != null && n.state === 1 && voicing &&
          Math.abs(t - voicing.time) <= 0.04 * this.speed + 1e-8 &&
          d <= this.windows[2]! + 1e-8 && d < voicedDistance &&
          n.pitches?.includes(inputPitch) && pc(inputPitch) === pc(n.pitch) &&
          new Set(n.pitches.filter((pitch) => pc(pitch) === pc(n.pitch))).size > 1 &&
          !voicing.pitches.has(inputPitch)
        ) {
          voiced = n;
          voicedDistance = d;
        }
        continue;
      }
      if (d <= this.windows[2]! + 1e-8 && d < best) {
        closest = n;
        best = d;
      }
    }
    if (voiced && voicedDistance <= best) {
      this.voicingInputs.get(voiced)!.pitches.add(inputPitch!);
      return voiced;
    }
    if (!closest) {
      this.stats.extra++;
      this.breakCombo();
      this.onJudge({ grade: "extra", lane, delta: 0 }, rawTime);
      return null;
    }
    const grade: Grade = best <= this.windows[0]! + 1e-8 ? "perfect" : best <= this.windows[1]! + 1e-8 ? "great" : "good";
    const weight = { perfect: 1, great: 0.75, good: 0.4 }[grade];
    closest.state = 1;
    closest.hitAt = rawTime;
    closest.grade = grade;
    this.holdOutcomes.delete(lane);
    this.voicingInputs.set(closest, { time: t, pitches: new Set([inputPitch ?? closest.pitch]) });
    this.stats[grade]++;
    this.stats.weight += weight;
    const multiplier = this.attackMultiplier(closest, weight, t);
    if (grade === "perfect" || grade === "great") {
      this.overdriveMeter = Math.min(100, this.overdriveMeter + (grade === "perfect" ? 3.5 : 2.0));
    }
    const gained = Math.round(100 * weight * multiplier);
    this.stats.score += gained;
    this.stats.offsets.push(((t - closest.time) / this.speed) * 1000);
    // Unconsumed per-hit timing data: keep only the most recent entries.
    if (this.stats.offsets.length > 200) this.stats.offsets.splice(0, this.stats.offsets.length - 200);
    if (inputPitch !== undefined && closest.pitchedDuration !== undefined) {
      closest.duration = closest.pitchedDuration;
    }
    if (this.isHold(closest)) {
      closest.hold = "held";
      closest.token = token;
      closest.holdMultiplier = multiplier;
      this.activeHolds.add(closest);
      if (offset) this.holdOffsets.set(closest, offset);
      if (!this.held.has(token)) this.held.set(token, new Set());
      this.held.get(token)!.add(closest);
    }
    this.onJudge({ grade, note: closest, delta: ((t - closest.time) / this.speed) * 1000, score: gained }, rawTime);
    return closest;
  }

  /** Pitch input can match an authored target, but cannot verify its physical string. */
  hitPitch(rawTime: number, pitch: number, token = "midi", offsetMs = 0): ChartNote | null {
    this.tick(rawTime);
    const t = rawTime - offsetMs * this.speed / 1000;
    let closest: ChartNote | null = null;
    let best = Infinity;
    for (let i = this.cursor; i < this.notes.length; i++) {
      const note = this.notes[i]!;
      if (note.time > t + this.windows[2]! + 1e-8) break;
      if (note.state || this.lanes[note.lane]?.guitarString === undefined || note.pitch !== pitch) continue;
      const distance = Math.abs(note.time - t);
      if (distance <= this.windows[2]! + 1e-8 && distance < best) {
        closest = note;
        best = distance;
      }
    }
    if (closest) return this.hit(rawTime, closest.lane, token, pitch, offsetMs);
    this.stats.extra++;
    this.breakCombo();
    this.onJudge({ grade: "extra", delta: 0 }, rawTime);
    return null;
  }

  /** Fret selection is silent; one strum must match one complete authored onset. */
  strum(rawTime: number, frets: readonly number[], tokenForLane: (lane: number) => string = (lane) => `strum:${lane}`, offsetMs = 0): ChartNote[] {
    this.tick(rawTime);
    const t = rawTime - offsetMs * this.speed / 1000;
    let closestStart = -1;
    let closestEnd = -1;
    let best = Infinity;
    for (let start = this.cursor; start < this.notes.length;) {
      const time = this.notes[start]!.time;
      if (time > t + this.windows[2]! + 1e-8) break;
      let end = start;
      let unresolved = false;
      while (end < this.notes.length && this.notes[end]!.time === time) {
        if (!this.notes[end]!.state) unresolved = true;
        end++;
      }
      const distance = Math.abs(time - t);
      // Earlier onsets win exact ties, matching hit's existing candidate order.
      if (unresolved && distance <= this.windows[2]! + 1e-8 && distance < best) {
        closestStart = start;
        closestEnd = end;
        best = distance;
      }
      start = end;
    }

    const group = closestStart < 0 ? [] : this.notes.slice(closestStart, closestEnd);
    const held = new Set(frets);
    const required = new Set(group.map((note) => note.lane));
    const validLane = (lane: number) => Number.isInteger(lane) && lane >= 0 && lane < this.lanes.length;
    if (!group.length || !held.size || held.size !== frets.length || ![...held].every(validLane)
      || held.size !== required.size || [...required].some((lane) => !held.has(lane))
      || group.some((note) => note.state !== 0 || this.lanes[note.lane]?.guitarString !== undefined)) {
      this.stats.extra++;
      this.breakCombo();
      this.onJudge({ grade: "extra", lane: frets.find(validLane), delta: 0 }, rawTime);
      return [];
    }

    // Every gem shares the globally closest unresolved onset, so hit cannot
    // choose a different group. Reuse its grading and stable per-lane holds.
    return group.map((note) => this.hit(rawTime, note.lane, tokenForLane(note.lane), undefined, offsetMs)!);
  }

  private finishHold(n: ChartNote, success: boolean, time: number) {
    if (n.hold !== "held") return;
    n.hold = success ? "complete" : "broken";
    this.activeHolds.delete(n);
    this.holdOffsets.delete(n);
    // Keep just the latest visual outcome per lane, in song time.
    this.holdOutcomes.set(n.lane, { time, completed: success });
    const set = this.held.get(n.token || "");
    if (set) {
      set.delete(n);
      if (!set.size) this.held.delete(n.token || "");
    }
    if (success) {
      this.stats.holds++;
      this.stats.score += 50 * (n.holdMultiplier || 1);
    } else {
      this.stats.holdBreaks++;
      this.breakCombo();
      this.onJudge({ grade: "release", note: n, delta: 0 }, time);
    }
  }

  release(token: string, t: number) {
    for (const n of [...(this.held.get(token) || [])]) {
      this.finishHold(n, this.reachedTail(n, t, 0.09), t);
    }
  }

  finish(t: number) {
    this.tick(t + this.windows[2]! + this.maxInputDelay + 0.001);
    return { ...this.stats, accuracy: this.accuracy, total: this.notes.length };
  }

  advanceDemo(t: number, playerId: Instrument) {
    const releaseThrough = (at: number) => {
      for (let k = this.demoReleases.length - 1; k >= 0; k--) {
        if (this.demoReleases[k]!.at <= at) {
          const r = this.demoReleases.splice(k, 1)[0]!;
          this.release(r.token, r.at);
        }
      }
    };
    while (this.demoCursor < this.notes.length && this.notes[this.demoCursor]!.time <= t) {
      const n = this.notes[this.demoCursor++]!;
      releaseThrough(n.time);
      const token = `demo:${playerId}:${n.id}`;
      this.hit(n.time, n.lane, token, this.lanes[n.lane]?.guitarString !== undefined ? n.pitch : undefined);
      this.demoReleases.push({ token, at: n.time + n.duration });
    }
    releaseThrough(t);
  }
}

export function formatTime(t: number) {
  t = Math.max(0, Math.floor(t));
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

// A held bass note may start thousands of piano attacks before the playhead.
// Index the latest release per block, then per pair of blocks, so a single
// long sustain doesn't force a scan of every note that followed it. The
// immutable score and each practice slice own their own sorted note arrays.
const PIANO_BLOCK = 32;
const pianoTails = new WeakMap<readonly Note[], Float64Array>();
const releaseTime = (note: Note) => note.time + Math.max(note.duration, 0.12);

function releaseIndex(notes: readonly Note[]) {
  const cached = pianoTails.get(notes);
  if (cached) return cached;
  let leaves = 1;
  while (leaves * PIANO_BLOCK < notes.length) leaves *= 2;
  const tails = new Float64Array(2 * leaves).fill(-Infinity);
  for (let i = 0; i < notes.length; i++) {
    const leaf = leaves + Math.floor(i / PIANO_BLOCK);
    tails[leaf] = Math.max(tails[leaf]!, releaseTime(notes[i]!));
  }
  for (let i = leaves - 1; i > 0; i--) tails[i] = Math.max(tails[2 * i]!, tails[2 * i + 1]!);
  pianoTails.set(notes, tails);
  return tails;
}

export function expectedPitches(song: Song, t: number, player: Player): number[] {
  if (song.matching === "rhythm") return [];
  const { notes } = sourceFor(song, player);
  const tails = releaseIndex(notes);
  const pitches: number[] = [];
  function visit(node: number, start: number, size: number) {
    if (start >= notes.length || t > tails[node]! || t < notes[start]!.time - 0.04) return;
    if (size > PIANO_BLOCK) {
      visit(2 * node, start, size / 2);
      visit(2 * node + 1, start + size / 2, size / 2);
      return;
    }
    const end = Math.min(notes.length, start + size);
    for (let i = start; i < end; i++) {
      const note = notes[i]!;
      if (t < note.time - 0.04) break;
      if (t <= releaseTime(note)) pitches.push(note.pitch);
    }
  }
  visit(1, 0, tails.length / 2 * PIANO_BLOCK);
  return pitches;
}

export function approachingPitches(song: Song, t: number, player: Player, look = 0.55): number[] {
  if (song.matching === "rhythm") return [];
  const { notes } = sourceFor(song, player);
  const pitches: number[] = [];
  for (let i = preceding(notes, t + 0.04) + 1; i < notes.length && notes[i]!.time <= t + look; i++) {
    pitches.push(notes[i]!.pitch);
  }
  return pitches;
}

export function currentHarmony(song: Song, t: number) {
  const harmony = song.harmony;
  return harmony?.[preceding(harmony, t)] ?? null;
}

export function stars(accuracy: number) {
  if (accuracy >= 97) return 5;
  if (accuracy >= 90) return 4;
  if (accuracy >= 75) return 3;
  if (accuracy >= 55) return 2;
  if (accuracy >= 30) return 1;
  return 0;
}

export { LABELS };
