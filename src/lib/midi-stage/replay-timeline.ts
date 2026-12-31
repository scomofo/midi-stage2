import { BandCues } from "./band-cues";
import { soloFrame, soloSignature } from "./solo";
import { SetCrowd } from "./live-performance";
import { nextCrowdReaction, preceding, type CrowdReaction } from "./concert-cues";
import { drumLead } from "./drum-performance";
import { ConcertPerformance, nextStroke, type Stroke } from "./concert-direction";
import { activeOvation } from "./ovation";
import type { Take } from "./performance-take";
import type { Instrument } from "./types";

// Find the highest scoring passage up to eight seconds long. Deduct for
// breaks, and leave a short lead-in before the first attack. A queue of
// minimum prefix sums keeps the scan linear even on dense imported tracks.
export function highlightTime(take: Take) {
  const events = take.events;
  const starts: { time: number; before: number }[] = [];
  let first = 0, total = 0, best = 0, from = 0;
  for (const event of events) {
    while (first < starts.length && starts[first].time < event.time - 8 * take.speed) first++;
    if (!event.points) { total -= 60; continue; }
    while (starts.length > first && starts.at(-1)!.before >= total) starts.pop();
    starts.push({ time: event.time, before: total });
    total += event.points;
    const value = total - starts[first].before;
    if (value > best) {
      best = value;
      from = starts[first].time;
    }
  }
  return Math.max(0, Math.min(take.duration, from - 1.5 * take.speed));
}

// No judges, DOM events or wall clock. Forward frames consume each event
// once. Rolling back rebuilds the same poses and crowd from the beginning.
export class ReplayTimeline {
  private performance = new ConcertPerformance();
  private band: BandCues;
  private crowd?: SetCrowd;
  private wave: CrowdReaction | null = null;
  private event = 0;
  private note = 0;
  private boost = 0;
  private last = -Infinity;
  private holds: { id: Instrument; pitch: number; end: number }[] = [];
  private take: Take;

  constructor(take: Take) {
    this.take = take;
    this.band = new BandCues(take.partner);
    if (take.crowd) this.crowd = new SetCrowd(take.crowd.energy, take.crowd.targets);
  }

  // Only the player animation can see ahead in a recorded take. Keep the
  // score, audio, crowd and live input on the original event cursor.
  private approach(t: number) {
    const { events, speed } = this.take;
    const byPart: Partial<Record<Instrument, Stroke[]>> = {};
    const until = t + drumLead * speed;
    for (let i = this.event; i < this.event + 48 && i < events.length; i++) {
      const { id, time, grade, pitch, lane, chartTime } = events[i];
      if (time > until) break;
      if (grade !== "perfect" && grade !== "great" && grade !== "good") continue;
      const list = byPart[id] ??= [];
      const last = list.at(-1) ?? this.performance.strikes[id];
      const stroke = nextStroke(last, time, speed, grade, pitch, lane, chartTime);
      if (last === stroke) continue;
      if (list.length && last?.count === stroke.count) list[list.length - 1] = stroke;
      else list.push(stroke);
    }
    return byPart;
  }

  sample(t: number) {
    const { notes, events, boosts, speed } = this.take;
    if (t < this.last) {
      this.event = this.note = this.boost = 0;
      this.performance = new ConcertPerformance();
      this.band = new BandCues(this.take.partner);
      if (this.crowd) this.crowd.energy = this.crowd.opening.energy;
      this.wave = null;
      this.holds = [];
    }
    this.last = t;
    while (this.event < events.length || this.boost < boosts.length) {
      const cue = events[this.event], boost = boosts[this.boost];
      if (boost && (!cue || boost.time < cue.time)) {
        if (boost.time > t) break;
        this.band.boost(boost.time);
        this.wave = nextCrowdReaction(this.wave, "overdrive", boost.time, speed);
        this.boost++;
      } else {
        if (cue.time > t) break;
        this.band.judge(cue.time, cue.grade, cue.combo);
        this.crowd?.react(cue.grade);
        this.performance.play(cue.id, cue.time, speed, cue.grade, cue.pitch, cue.lane, false, cue.chartTime);
        if (cue.points) this.wave = nextCrowdReaction(this.wave, "streak", cue.time, speed, cue.combo);
        this.event++;
      }
    }
    while (this.note < notes.length && notes[this.note].time <= t) {
      const n = notes[this.note++];
      const end = n.time + n.duration;
      if (n.instrument !== "drums" && n.id !== "drums" && n.duration >= 0.3 * speed && end + 0.16 * speed > t) {
        this.holds.push({ id: n.id, pitch: n.pitch, end });
      }
    }
    this.holds = this.holds.filter(n => n.end + 0.16 * speed > t);
    const boost = boosts[this.boost - 1];
    const active = !!boost && boost.end > t;
    const applause = this.performance.sample(t, speed);
    const last = events[this.event - 1];
    const cues = this.take.ovations;
    const solos = this.take.solos;
    const solo = solos && soloFrame(solos[preceding(solos, t)], t, speed);
    return {
      ovation: cues && activeOvation(cues[preceding(cues, t)], t, speed),
      t, now: t / speed, strikes: this.performance.strikes, applause, crowdReaction: this.wave,
      recovery: this.performance.recovery,
      solo,
      signature: soloSignature(solo, t, speed) ?? this.band.sample(t, speed),
      concertEnergy: this.crowd?.energy,
      combo: last?.combo ?? 0, energy: 0.32 + applause.level * 0.55,
      bloom: last?.points ? Math.max(0, 0.32 - 4.6 * (t - last.time) / speed) : 0,
      overdriveActive: active, overdriveMeter: active ? Math.min(100, (boost.end - t) * 10 / speed) : 0,
      replayHolds: this.holds, replayApproach: this.approach(t),
    };
  }
}

export function chapterAt(song: { sections: { time: number; name: string }[] }, t: number) {
  return song.sections[preceding(song.sections, t)]?.name;
}
