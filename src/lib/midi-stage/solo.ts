import { preceding } from "./concert-cues";
import type { Judge } from "./engine";
import { INSTRUMENTS, type ChartNote, type Difficulty, type Instrument } from "./types";

export type SoloMark = "hit" | "great" | "perfect";
type Reason = "miss" | "release" | "timing" | "extra" | "end";
export type SoloView = {
  status: "ready" | "short" | "playing" | "won" | "lost";
  id: Instrument;
  partner: Instrument;
  difficulty: Difficulty;
  total: number;
  done: number;
  next: SoloMark | "hold";
  bonus: number;
  reason?: Reason;
  support?: boolean;
};
export type SoloMoment = { time: number; view: SoloView };
export type SoloFrame = SoloMoment & {
  id: Instrument;
  partner: Instrument;
  marked: ReadonlyMap<ChartNote, SoloMark>;
};
export type SoloReport = { attempts: number; wins: number; points: number; assists: number; paired: boolean; last: SoloView };

export const SOLO_COST = 30;
export const SOLOS = {
  chill: { marks: ["hit", "hit", "hit", "hit"], bonus: 600 },
  standard: { marks: ["hit", "hit", "hit", "hit", "perfect"], bonus: 1000 },
  expert: { marks: ["great", "perfect", "great", "perfect", "great", "perfect"], bonus: 1600 },
} as const;
const reply: Record<Instrument, Instrument> = { keys: "guitar", drums: "bass", guitar: "keys", bass: "drums" };
export const SOLO_GOALS: Record<Instrument, string> = {
  keys: "Land four Perfect targets in a solo.",
  drums: "Finish a solo on a streak of 12 or more.",
  bass: "Complete two holds in a solo.",
  guitar: "Take a solo below 45% charge and land it.",
};
const empty: ReadonlyMap<ChartNote, SoloMark> = new Map();

export function soloSignature(moment: SoloMoment | undefined, time: number, speed: number) {
  if (!moment || moment.view.status !== "won" || time - moment.time >= 1.6 * speed) return;
  const { id, partner } = moment.view;
  return { id: partner, time: moment.time, ...(id !== partner && { partner: id }) };
}

export function soloFrame(moment: SoloMoment | undefined, t: number, speed: number, marked = empty): SoloFrame | undefined {
  if (!moment || t < moment.time || (moment.view.status !== "playing" && t >= moment.time + 2 * speed)) return;
  const { id, partner } = moment.view;
  return { ...moment, id, partner, marked };
}

export function validSoloMoment(moment: SoloMoment) {
  const v = moment.view;
  if (!v || typeof v.difficulty !== "string" || !Object.hasOwn(SOLOS, v.difficulty) ||
    (v.support !== undefined && (v.support !== true || v.status !== "won"))) return false;
  const rule = SOLOS[v.difficulty];
  return INSTRUMENTS.includes(v.id) && INSTRUMENTS.includes(v.partner) &&
    ["playing", "won", "lost"].includes(v.status) && ["hit", "great", "perfect", "hold"].includes(v.next) &&
    v.total === rule.marks.length && v.bonus === rule.bonus && Number.isInteger(v.done) && v.done >= 0 &&
    (v.status === "won" ? v.done === v.total : v.done < v.total) &&
    (v.status === "lost" ? ["miss", "release", "timing", "extra", "end"].includes(v.reason ?? "") : !v.reason);
}

type Group = { notes: ChartNote[]; mark: SoloMark };

// Read the playable chart after lane reductions. Chord tones at one onset
// share a target, and every tone and its own sustain must qualify.
function phrase(notes: ChartNote[], start: number, marks: readonly SoloMark[]) {
  let cursor = preceding(notes, start - 1e-8) + 1;
  const groups: Group[] = [];
  for (const mark of marks) {
    const first = notes[cursor];
    if (!first) return;
    const group: Group = { notes: [], mark };
    while (cursor < notes.length && notes[cursor]!.time - first.time <= .001) {
      const note = notes[cursor++]!;
      if (note.state !== 0) return;
      group.notes.push(note);
    }
    groups.push(group);
  }
  return groups;
}

function meets(note: ChartNote, mark: SoloMark) {
  return note.grade === "perfect" || (mark !== "perfect" &&
    (note.grade === "great" || (mark === "hit" && note.grade === "good")));
}

// One shared call per stage. The highest charged part owns it, with the
// lineup breaking ties. Only that part spends charge or risks its phrase.
export class SoloRun {
  private groups: Group[] = [];
  private marks = empty;
  private last?: SoloMoment;
  readonly moments: SoloMoment[] = [];
  points = 0;
  private attempts = 0;
  private wins = 0;
  private assists = 0;
  private owner?: Judge;
  private openingCharge = 0;
  private calledAt = 0;
  private readonly difficulty: Difficulty;
  private readonly speed: number;
  private readonly partner?: Instrument;

  constructor(difficulty: Difficulty, speed: number, partner?: Instrument) {
    this.difficulty = difficulty;
    this.speed = speed;
    this.partner = partner;
  }

  get playing() { return this.last?.view.status === "playing"; }

  private candidate(judges: ReadonlyMap<Instrument, Judge>, t: number) {
    let selected: Instrument | undefined;
    for (const [id, judge] of judges) {
      if (!selected || judge.overdriveMeter > judges.get(selected)!.overdriveMeter) selected = id;
    }
    if (!selected) return;
    const judge = judges.get(selected)!;
    const difficulty = this.difficulty;
    const { marks, bonus } = SOLOS[difficulty];
    // Give the player a fixed lead in real seconds even at a different tempo.
    const groups = phrase(judge.notes, Math.max(0, t) + .45 * this.speed, marks);
    const view: SoloView = {
      id: selected, partner: this.partner ?? reply[selected], difficulty, bonus, next: marks[0],
      done: 0, total: marks.length, status: groups ? "ready" : "short",
    };
    return { judge, groups, view };
  }

  frame(t: number) {
    return soloFrame(this.last, t, this.speed, this.marks);
  }

  preview(judges: ReadonlyMap<Instrument, Judge>, t: number) {
    return this.frame(t)?.view ?? this.candidate(judges, t)?.view;
  }

  private publish(time: number, view: SoloView) {
    // A corrected input can arrive after the frame that preceded it.
    this.last = { time: Math.max(time, this.last?.time ?? 0), view };
    this.moments.push(this.last);
  }

  call(judges: ReadonlyMap<Instrument, Judge>, t: number) {
    if (!Number.isFinite(t) || t < 0 || this.playing || this.frame(t)) return false;
    for (const judge of judges.values()) if (judge.overdriveActive) return false;
    const choice = this.candidate(judges, t);
    if (!choice?.groups || choice.judge.overdriveMeter < SOLO_COST) return false;
    this.groups = choice.groups;
    const marks = new Map<ChartNote, SoloMark>();
    for (const group of this.groups) for (const n of group.notes) marks.set(n, group.mark);
    this.marks = marks;
    this.owner = choice.judge;
    this.openingCharge = choice.judge.overdriveMeter;
    this.calledAt = t;
    choice.judge.overdriveMeter -= SOLO_COST;
    this.attempts++;
    this.publish(t, { ...choice.view, status: "playing" });
    return true;
  }

  private earnedAssist(judge: Judge) {
    switch (this.partner) {
      case "keys": return this.groups.filter(g => g.notes.every(n => n.grade === "perfect")).length >= 4;
      case "drums": return judge.stats.combo >= 12;
      case "bass": return this.groups.flatMap(g => g.notes).filter(n => n.hold === "complete").length >= 2;
      case "guitar": return this.openingCharge < 45;
      default: return false;
    }
  }

  // Judge is the only authority on the timing windows, calibrated input
  // and sustain tails. Poll after its tick, including frames with no input.
  update(time: number, extra?: Instrument, ending = false): SoloView | undefined {
    if (!this.last || !this.playing) return;
    const { view } = this.last;
    let done = 0;
    let next: SoloView["next"] | undefined;
    let reason: Reason | undefined;
    for (const group of this.groups) {
      let complete = true;
      for (const note of group.notes) {
        if (note.state === 2) reason ??= "miss";
        else if (note.state === 0) { complete = false; next ??= group.mark; }
        else if (!meets(note, group.mark)) { reason ??= "timing"; next = group.mark; }
        else if (note.hold === "broken") reason ??= "release";
        else if (note.hold === "held" || note.hold === "paused") complete = false;
      }
      if (reason) break;
      if (complete) done++;
    }
    if (!reason && done < view.total) {
      if (extra === view.id && time >= this.calledAt) reason = "extra";
      else if (ending) reason = "end";
    }
    const target = next ?? (done < view.total ? "hold" : view.next);
    if (!reason && done < view.total) {
      if (done !== view.done || target !== view.next) this.publish(time, { ...view, done, next: target });
      return;
    }
    const support = !reason && this.earnedAssist(this.owner!);
    if (support) {
      this.assists++;
      this.owner!.overdriveMeter = Math.min(100, this.owner!.overdriveMeter + 10);
    }
    if (!reason) {
      this.wins++;
      this.points += view.bonus;
    }
    const result: SoloView = { ...view, status: reason ? "lost" : "won", done,
      next: reason === "timing" ? target : view.next, ...(reason && { reason }), ...(support && { support }) };
    this.owner = undefined;
    this.groups = [];
    this.marks = empty;
    this.publish(time, result);
    return result;
  }

  report(): SoloReport | undefined {
    return this.last && { attempts: this.attempts, wins: this.wins, points: this.points,
      assists: this.assists, paired: !!this.partner, last: this.last.view };
  }
}
