import { SIGNATURE_DURATION } from "./band-cues";
import { preceding } from "./concert-cues";
import { beatsBetween, tempoAt } from "./tempo-clock.ts";
import type { Strike } from "./concert-direction";
import { clamp, lowerBound } from "./engine";
import { PlayingBody } from "./playing-body";
import { phraseLead } from "./phrasing";
import { finaleGesture } from "./concert-finale";
import { acknowledge } from "./front-portrait";
import { DrumFootwork } from "./drum-footwork";
import { DrumPerformance, drumLead } from "./drum-performance";
import { KeyboardArticulation } from "./keyboard-articulation";
import { StringPerformance } from "./string-performance";
import { PlayingHand } from "./playing-hand";
import { exchangeAt, recognition } from "./stage-exchange";
import type { DrawState } from "./renderer";
import { suggestedStrum } from "./strum-guide";
import type { GuitarPosition, Instrument, Note } from "./types";

type Frame = Pick<DrawState, "t" | "now" | "status" | "speed" | "song" | "demo" | "players" |
  "judges" | "reduced" | "feel" | "flashes" | "feature" | "strikes" | "replayApproach" | "replayHolds" | "signature" |
  "crowdReaction" | "recovery" | "ovation" | "finale">;

// Smooth endpoints let a wrist come to rest between notes. All ages are in
// playback seconds, so a slower practice tempo spaces the strokes farther apart.
function ease(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

function authoredPosition(notes: Note[] | undefined, time: number | undefined, pitch: number) {
  if (!notes || time === undefined) return;
  const start = lowerBound(notes, time);
  for (let i = start; i < start + 6 && notes[i]?.time === time; i++) {
    if (notes[i].pitch === pitch) return notes[i].guitarPosition;
  }
}

const approach = 0.105;

type Arrival = { time: number; force: number };
const arrivals = new WeakMap<Frame["song"], Arrival[]>();

// Index score accents once per arrangement or practice slice. The band
// takes a breath for a real entrance, never for an empty bar of count-off.
// Preserve section cues ahead of nearby bar lines on densely marked imports.
function scoreAccents(song: Frame["song"]) {
  const cached = arrivals.get(song);
  if (cached) return cached;
  const accents: Arrival[] = [];
  let section = 0;
  function mark(time: number, change: boolean) {
    if (time < 0 || time >= song.duration || time - (accents.at(-1)?.time ?? -Infinity) < 1.9) return;
    if (!change && (song.sections[section]?.time ?? Infinity) - time < 1.9) return;
    let voices = 0;
    let anchor = time;
    for (const part of song.parts) {
      const note = part.notes[lowerBound(part.notes, time - 0.06)];
      if (!note || note.time > time + 0.14) continue;
      // A tap lane has an estimated count-in. Stay on its real attacks.
      if (song.matching === "rhythm") anchor = note.time;
      voices++;
    }
    if (voices && anchor - (accents.at(-1)?.time ?? -Infinity) >= 1.9) {
      accents.push({ time: anchor, force: change ? 1 : Math.min(0.8, 0.34 + voices * 0.12) });
    }
  }
  for (const beat of song.beats) {
    if (!beat.bar) continue;
    while (song.sections[section]?.time <= beat.time) mark(song.sections[section++].time, true);
    mark(beat.time, false);
  }
  for (; section < song.sections.length; section++) mark(song.sections[section].time, true);
  arrivals.set(song, accents);
  return accents;
}

// Pick one cue for all four rigs. Bound the motion at extreme tempos,
// while keeping the entrance itself on the exact authored downbeat.
export function bandAccent(state: Frame) {
  if (state.reduced || state.feel.preset === "calm" || state.t < 0 || !(state.speed > 0)
    || (state.status !== "playing" && state.status !== "paused")) return null;
  const accents = scoreAccents(state.song);
  const cue = accents[preceding(accents, state.t + 0.65 * state.speed)];
  if (!cue) return null;
  const age = (state.t - cue.time) / state.speed;
  if (age > 0.82) return null;
  const beats = Math.abs(beatsBetween(state.song, cue.time, state.t));
  const phase = Math.sign(age) * clamp(beats, Math.abs(age) / 0.72, Math.abs(age) / 0.36);
  if (phase < -0.9 || phase > 1.12) return null;
  return { phase, force: cue.force * ease(state.t / (0.1 * state.speed)) };
}

const stageOrder = { keys: 0, drums: 1, guitar: 2, bass: 3 };
const shoulder = { keys: 0.054, drums: 0.035, guitar: 0.14, bass: 0.114 };

// Dex cues the others with his head. The strings wind back, drop together
// and lift their necks on the rebound. Keep the planted rigs at zero dip.
function downbeat(state: Frame, id: Instrument, accent: ReturnType<typeof bandAccent>) {
  let lean = 0, nod = 0, dip = 0;
  const strings = id === "guitar" || id === "bass";
  if (accent) {
    const { phase: p, force } = accent;
    const prepare = ease((p + (id === "drums" ? 0.9 : 0.56)) / (id === "drums" ? 0.52 : 0.33))
      * ease(-p / 0.23);
    const drop = ease((p + 0.22) / 0.29) * ease((0.53 - p) / 0.46);
    const release = ease((p - 0.14) / 0.43) * ease((1.12 - p) / 0.55);
    const lag = id === "drums" ? 0 : id === "bass" ? 0.13 : 0.08;
    const snap = ease((p + 0.18 - lag) / 0.25) * ease((0.47 - p + lag) / 0.4);
    lean = force * shoulder[id] * (drop - 0.46 * prepare - 0.7 * release);
    nod = force * (0.24 * snap - (id === "drums" ? 0.32 : 0.16) * prepare - 0.14 * release);
    if (strings) dip = (id === "bass" ? 22 : 12) * force * drop;
  }
  // The player takes the first clap. On the second, the band leans in
  // towards their side of the stage. Follow the recorded clap positions.
  const cue = state.ovation;
  if (cue && !state.demo && state.t >= cue.time) {
    const lead = cue.id === id;
    const i = lead ? 0 : 1;
    const peak = cue.beats[i];
    const start = Math.max(lead ? cue.time : cue.beats[0], peak - 0.24 * state.speed);
    const end = Math.min(cue.beats[i + 1], peak + 0.47 * state.speed);
    if (state.t >= start && state.t < end && peak > start) {
      const answer = ease((state.t - start) / (peak - start)) * ease((end - state.t) / (end - peak));
      const side = lead ? (stageOrder[id] < 2 ? 1 : -1) : Math.sign(stageOrder[cue.id] - stageOrder[id]);
      lean = lean * (1 - answer) + side * shoulder[id] * answer;
      nod = nod * (1 - answer) + (lead ? -0.28 : 0.26) * answer;
      if (strings && !lead) dip = Math.max(dip, 15 * answer);
    }
  }
  return { lean, nod, dip };
}

// A quick nod from the player who regained the beat, answered by the
// rhythm section and then the rest of the band. Streaks and Overdrive
// bring everyone down together, with the strings lifting on the release.
function ensemble(state: Frame, id: Instrument) {
  const { t, speed, recovery, crowdReaction } = state;
  const arc = (age: number, peak: number, end: number) =>
    ease(age / peak) * ease((end - age) / (end - peak));
  let nod = 0, lean = 0;
  if (recovery) {
    const delay = recovery.id === id ? 0 : id === "drums" || id === "bass" ? 0.14 : 0.23;
    const age = (t - recovery.time) / speed - delay;
    nod = -0.19 * arc(age, 0.19, 0.4) + 0.15 * arc(age - 0.23, 0.18, 0.52);
  }
  if (crowdReaction) {
    const age = (t - crowdReaction.time) / speed;
    const force = 0.5 + crowdReaction.strength * 0.5;
    const dip = arc(age, 0.17, 0.38);
    const throwBack = arc(age - 0.17, 0.34, 0.95);
    nod += (0.15 * dip - 0.24 * throwBack) * force;
    lean = (0.07 * dip - 0.1 * throwBack) * force * (id === "guitar" || id === "bass" ? 1 : 0.24);
  }
  return { nod, lean };
}

// A pose is sampled from the recorded attack, never from the previous frame.
// Leave time to settle even when a slow count would put the reply offstage.
export function signaturePose(id: Instrument, cue: Frame["signature"], t: number, speed: number, bpm: number) {
  if (!cue || !(speed > 0) || (cue.id !== id && cue.partner !== id)) return null;
  const reply = cue.id !== id;
  const delay = reply ? Math.min(0.6, 30 / ((bpm > 0 ? bpm : 100) * speed)) : 0;
  const p = ((t - cue.time) / speed - delay) / (SIGNATURE_DURATION - delay);
  if (!(p > 0 && p < 1)) return null;
  const arc = (start: number, peak: number, end: number) =>
    ease((p - start) / (peak - start)) * ease((end - p) / (end - peak));
  const strength = reply ? 0.78 : 1;
  const light = ease(p / 0.18) * ease((1 - p) / 0.45) * strength;
  const windup = arc(0, 0.1, 0.25);
  const lift = arc(0.1, 0.39, 0.91);
  const release = arc(0.54, 0.77, 1);
  let lean = 0, nod = 0, dip = 0, left = 0, right = 0, cross = 0, sweep = 0;
  switch (id) {
    case "keys": {
      // The answering player reverses the order of the two hands.
      const first = arc(0.08, 0.27, 0.52), second = arc(0.2, 0.4, 0.66);
      left = (reply ? second : first) * strength;
      right = (reply ? first : second) * strength;
      lean = 0.035 * windup - 0.065 * lift;
      nod = 0.12 * windup - 0.32 * lift + 0.11 * release;
      break;
    }
    case "drums":
      cross = ease((p - 0.09) / 0.23) * ease((0.76 - p) / 0.22);
      lean = -0.035 * lift;
      nod = -0.15 * lift + 0.15 * release;
      break;
    case "guitar":
      // One complete turn, finishing the downstroke before the neck settles.
      sweep = ease((p - 0.09) / 0.59);
      lean = 0.055 * windup - 0.23 * lift + 0.043 * release;
      nod = 0.16 * lift + 0.09 * release;
      break;
    case "bass": {
      const nods = arc(0.12, 0.31, 0.47) + arc(0.48, 0.64, 0.82);
      dip = (26 * lift + 21 * nods) * strength;
      lean = 0.13 * lift - 0.046 * release;
      nod = 0.26 * nods - 0.072 * lift;
      break;
    }
  }
  const shift = (id === "bass" ? -14 : id === "guitar" ? 16 : 0) * light;
  return { light, lean: lean * strength, nod: nod * strength, dip, shift, left, right, cross, sweep };
}

/** The song clock freezes every joint on pause. The only wall-time gesture
 * is the key check before a song starts, when there is no running clock. */
export function bandMotion(state: Frame, id: Instrument, beat: number, accent = bandAccent(state)) {
  if (state.reduced || state.feel.preset === "calm" || state.t < 0) return null;
  const live = state.status === "playing" || state.status === "paused";
  const player = state.players.find(p => p.enabled && p.id === id);
  const feature = live && state.feature?.id === id ? state.feature.amount : 0;
  let left = 0, right = 0, snare = 0, kick = 0, pick = 0, impact = 0, held = 0, follow = 0;
  let reboundL = 0, reboundR = 0, ringL = 0, ringR = 0, tom = 0, floorTom = 0, swing = 0;
  const handL = new PlayingHand(), handR = new PlayingHand();
  const body = new PlayingBody(id);
  const drums = id === "drums" ? new DrumPerformance() : undefined;
  const keys = id === "keys" ? new KeyboardArticulation() : undefined;
  const strings = id === "guitar" || id === "bass" ? new StringPerformance(id) : undefined;
  const hand = (pitch: number) => id === "keys" && pitch > 60 ? handR : handL;
  const prepare = live && (!player || state.demo || !!state.replayApproach);

  const pedals = drums && live ? new DrumFootwork(prepare) : undefined;

  function sustain(pitch: number, amount: number, position?: GuitarPosition) {
    held = Math.max(held, amount);
    body.hold(pitch, amount);
    hand(pitch).hold(id, pitch, amount, position?.fret);
    keys?.hold(pitch, amount);
    strings?.hold(pitch, amount, position?.fret, position?.string);
    if (id === "keys") {
      if (pitch <= 60) left = Math.max(left, amount * 0.8);
      else right = Math.max(right, amount * 0.8);
    }
  }

  function stroke(time: number, pitch: number, count: number, force: number, chartTime = time, position?: GuitarPosition, strength = force) {
    const age = (state.t - time) / state.speed;
    if (live) body.phrase.note(age, pitch, strength, prepare);
    // Only the backing part and recorded strikes can anticipate a key.
    // The longer approach stays outside the short contact window below.
    if (live && (prepare || age >= 0)) keys?.prepare(age, pitch, force);
    drums?.note(age, pitch, count, force, strength);
    pedals?.note(age, pitch, strength);
    if (age < -approach || age > 1) return;
    body.attack(age, pitch, time, strength, prepare ? approach : 0);
    if (id !== "drums") {
      const reach = prepare ? ease(1 + age / approach) : live ? ease(age / 0.078) : force;
      hand(pitch).attack(id, pitch, time, reach, ease((age - 0.57) / 0.43), position?.fret);
    } else if (age >= 0 && age < 0.6) {
      const hat = pitch === 42 || pitch === 46;
      if (hat || (pitch >= 49 && pitch !== 50)) {
        // The right plate keeps tipping after the bead lands. Its pivot
        // is closer to the contact point than the hi-hat's.
        const decay = force * Math.exp(-age * (hat ? 12 : 7)) * ease((0.6 - age) / 0.12);
        if (hat) ringL = decay * Math.cos(age * 64);
        else ringR = decay * (Math.cos(age * 49) + 2 * Math.sin(age * 49));
      }
    }
    if (age > 0.34) return;
    keys?.note(age, pitch, force);
    const strum = id === "guitar" ? suggestedStrum(state.song, chartTime) : undefined;
    strings?.note(age, pitch, count, force, position?.fret, position?.string, strum);
    // A preparatory reach never rings a cymbal or registers an impact.
    const contact = ease(1 + age / approach);
    const accent = force * contact * (1 - ease(age / 0.21));
    if (age >= 0) impact = Math.max(impact, accent);
    // The shoulders follow the attack after the wrist, then settle.
    const settle = force * ease(age / 0.075) * (1 - ease((age - 0.075) / 0.265));
    follow = Math.max(follow, settle);
    if (id === "keys") {
      // Let each wrist spring back on a short chord. A held key keeps
      // the fingertips seated and cancels its own hand's lift in reach().
      const lift = force * ease((age - 0.04) / 0.14) * (1 - ease((age - 0.18) / 0.16));
      if (pitch <= 60) {
        left = Math.max(left, accent);
        reboundL = Math.max(reboundL, lift);
      } else {
        right = Math.max(right, accent);
        reboundR = Math.max(reboundR, lift);
      }
    } else if (id === "drums") {
      // Kick uses the pedal. The other voices have separate contact points
      // so a snare and a closed hat can land together on a backbeat.
      const drop = contact * (1 - ease(age / 0.135)) * (live ? 1 : force);
      if (pitch === 35 || pitch === 36) {
        if (age >= 0) kick = Math.max(kick, accent);
      } else if (pitch === 44) {
        // The foot closes the plates without occupying either hand.
        return;
      } else if (pitch === 42 || pitch === 46) {
        left = Math.max(left, drop);
        reboundL = Math.max(reboundL, settle);
      } else if (pitch === 41 || pitch === 43) {
        floorTom = Math.max(floorTom, drop);
        reboundL = Math.max(reboundL, settle);
      } else {
        if ([45, 47, 48, 50].includes(pitch)) tom = Math.max(tom, drop);
        else if (pitch < 49) snare = Math.max(snare, drop);
        else right = Math.max(right, drop);
        reboundR = Math.max(reboundR, settle);
      }
    } else if (accent > Math.abs(pick)) {
      const down = id === "guitar" ? strum === "down" : count % 2 === 1;
      pick = down ? accent : -accent;
      // Pass the strings on the beat. A prepared stroke starts on the
      // other side of the strings and the pick carries through the note.
      const through = age < 0 ? -Math.sin(Math.PI * contact) : ease(age / 0.052);
      swing = pick * (live ? through : 1);
    }
  }

  if (!live) {
    if (state.status !== "ready" || !player) return null;
    let press;
    for (let i = state.flashes.length - 1; i >= 0; i--) {
      const flash = state.flashes[i];
      if (flash.player === id && flash.kind === "press" && flash.until > state.now) {
        press = flash;
        break;
      }
    }
    if (!press) return null;
    const pitch = state.judges.get(id)?.lanes[press.lane]?.pitch ?? 60;
    stroke(state.t, pitch, 1, ease((press.until - state.now) / 0.1));
  } else if (player && !state.demo) {
    const guitar = id === "guitar" && state.song.guitarMode
      ? (state.song.parts.find(p => p.id === player.source) ?? state.song.parts.find(p => p.type === id))?.notes
      : undefined;
    const playHit = (hit: Omit<Strike, "recent">) => {
      if ((!prepare && state.t < hit.time) || state.t - hit.time > state.speed) return;
      const force = hit.grade === "perfect" ? 1 : hit.grade === "great" ? 0.93 : 0.85;
      for (const pitch of hit.pitches ?? [hit.pitch]) {
        stroke(hit.time, pitch, hit.count, force, hit.chartTime, authoredPosition(guitar, hit.chartTime, pitch));
      }
    };
    const hit = state.strikes?.[id];
    const upcoming = state.replayApproach?.[id];
    if (hit) {
      if (hit.recent) for (const previous of hit.recent) playHit(previous);
      // One rolled chord can straddle the playback cursor.
      if (upcoming?.[0]?.count !== hit.count) playHit(hit);
    }
    if (upcoming) for (const stroke of upcoming) playHit(stroke);
    for (const note of state.replayHolds ?? []) {
      if (note.id === id) sustain(note.pitch, 1 - ease((state.t - note.end) / (0.16 * state.speed)),
        authoredPosition(guitar, hit?.chartTime, note.pitch));
    }
    const judge = state.judges.get(id);
    if (judge) {
      for (const note of judge.activeHolds) sustain(note.pitch, 1, note.guitarPosition);
      for (const [lane, release] of judge.holdOutcomes) {
        const age = (state.t - release.time) / state.speed;
        if (age >= 0 && age < 0.16) sustain(judge.lanes[lane].pitch, 1 - ease(age / 0.16));
      }
    }
  } else {
    const part = state.song.parts.find(p => p.id === (player?.source ?? id))
      ?? state.song.parts.find(p => p.type === id);
    if (part) {
      // A bounded look-back catches both hands on a chord and overlapping
      // drum voices without scanning an imported track on every frame.
      const end = lowerBound(part.notes, state.t + (drums ? drumLead : phraseLead) * state.speed);
      // Reserve the original contact window even on dense MIDI runs.
      const contactEnd = drums ? end : lowerBound(part.notes, state.t + approach * state.speed);
      const endOfPhrase = Math.min(end, contactEnd + 12);
      for (let i = Math.max(0, contactEnd - 24); i < endOfPhrase; i++) {
        const note = part.notes[i];
        const strength = note.velocity / 127;
        stroke(note.time, note.pitch, i + 1, 0.76 + 0.24 * strength, note.time, note.guitarPosition, strength);
        const tail = (state.t - note.time - note.duration) / state.speed;
        if (id !== "drums" && note.time <= state.t && note.duration / state.speed >= 0.35 && tail < 0.16) {
          sustain(note.pitch, 1 - ease(tail / 0.16), note.guitarPosition);
        }
      }
    }
  }

  const rhythm = body.pose(beat);
  const footwork = pedals?.pose();
  const move = live && !state.demo && state.signature
    ? signaturePose(id, state.signature, state.t, state.speed, tempoAt(state.song, state.signature.time)) : null;
  const response = live && !state.demo ? ensemble(state, id) : { lean: 0, nod: 0 };
  const free = 1 - (move?.light ?? 0);
  const ending = state.finale && finaleGesture(state.finale, id);
  const drive = live ? (1 + feature * 0.32) * free * (1 - .84 * (ending?.settle ?? 0)) : 0;
  const cuePartner = live ? exchangeAt(state.song, state.t, state.speed, id) : undefined;
  // Keep the pair together through a charted cue. A recovery outside
  // that window is driven by a successful judgment, never a forecast.
  const exchange = cuePartner ?? (live && !state.demo && state.recovery && !state.ovation
    ? recognition(state.song, state.t, state.speed, id, state.recovery) : undefined);
  const bend = (exchange?.bend ?? 0) * free;
  const partner = state.signature?.id === id ? state.signature.partner : state.signature?.id;
  const glance = partner ? Math.sign(stageOrder[partner] - stageOrder[id]) : 0;
  // Only the musician who earned the claps looks out to the audience.
  // Let the first clap land before looking up and return on the fourth.
  const claps = live && !state.demo && state.ovation?.id === id ? state.ovation.beats : null;
  const audience = ending?.turn ?? (claps ? ease((state.t - claps[0]) / Math.max(.01, claps[1] - claps[0]))
    * ease((claps[3] - state.t) / Math.max(.01, claps[3] - claps[2])) : 0);
  const signature = glance && move ? Math.min(1, move.light / (state.signature?.partner === id ? .78 : 1)) : 0;
  const turn = ((exchange?.turn ?? 0) * (1 - audience) - .5 * audience) * (1 - signature) + glance * signature;
  const twist = clamp(rhythm.twist * drive + .82 * (exchange?.twist ?? 0) * free * (1 - audience)
    + .63 * glance * (move?.light ?? 0) - .32 * audience * free, -1, 1);
  // Section changes and the opening count keep their ensemble cue.
  // Let the individual player's phrasing shape the quieter bar lines.
  const cue = accent && accent.force <= .8 ? {
    phase: accent.phase, force: accent.force * (1 - (1 - rhythm.accent) * ease((state.t / state.speed - .1) / .4)),
  } : accent;
  const pose = live && !ending ? downbeat(state, id, cue) : { lean: 0, nod: 0, dip: 0 };
  const limit = id === "keys" || id === "drums" ? 0.075 : 0.2;
  // Transfer the seat through the torso before solving the arms against
  // the fixed kit. The whole rig stays planted on the riser.
  const wrists = keys?.wrists;
  const travelL = handL.travel(), travelR = handR.travel();
  // Tip toward the lower shoulder. At the outer keys the torso already
  // follows the register, so leave most of the recovery in the wrist.
  const pianoTilt = wrists ? .0026 * (wrists.left.shoulder * (1 + .8 * Math.min(0, travelL))
    - wrists.right.shoulder * (1 - .8 * Math.max(0, travelR))) : 0;
  const lean = clamp((rhythm.lean + .002 * (footwork?.seatX ?? 0) + pianoTilt) * drive + (response.lean + pose.lean) * free
    + (strings ? .096 : .052) * bend, -limit, limit) + (move?.lean ?? 0);
  const dip = (move?.dip ?? 0) + pose.dip * free + (strings ? ending?.dip ?? 0 : 0);
  const shift = clamp(rhythm.shift * drive + (strings ? 19 * bend : 0), -30, 30) + (move?.shift ?? 0);
  const sink = rhythm.sink * drive + (strings ? (exchange?.sink ?? 0) * free : 0);
  const thanks = ending?.thanks ?? (claps ? acknowledge(id, state.t, claps, audience * free) : null);
  const headY = clamp(rhythm.headY * drive - 3.8 * Math.abs(turn) + (thanks?.drop ?? 0), -4, 7);
  const chest = clamp(rhythm.chest + .65 * (footwork?.seatY ?? 0), -6, 14) * drive + (strings ? 0 : ending?.dip ?? 0);
  // The same dip into a note rotates in the opposite direction when
  // the musician is facing left. Keep roll out of the front view.
  const nod = (thanks?.roll ?? 0) + (1 - 2 * ease(-turn)) * clamp(drive * rhythm.nod
    + (response.nod + pose.nod + (exchange?.nod ?? 0)) * free + (move?.nod ?? 0), -0.41, 0.35);
  // A signature temporarily takes precedence over a charted exchange.
  const attention = free * (1 - audience) * (1 - Math.abs(exchange?.look ?? 0));
  const portrait = live ? {
    time: beat * 60 / clamp(state.song.bpm, 70, 170), beat,
    look: (exchange?.look ?? 0) * (1 - audience) * free + glance * (move?.light ?? 0),
    audience: audience * free, thanks,
    focus: rhythm.focus * attention,
    gaze: rhythm.gaze * attention,
    exhale: rhythm.exhale * attention,
    expression: clamp(((exchange?.expression ?? 0) + .74 * audience) * free + .74 * (move?.light ?? 0) + .42 * feature, 0, 1),
    lag: clamp((rhythm.lag + (exchange?.lag ?? 0) + 1.7 * (pose.nod + response.nod)) * free
      + (move?.nod ?? 0) * 2.4, -1, 1),
  } : null;
  return { lean, nod, headY, chest, dip, shift, sink, left, right, snare, kick, tom, floorTom, reboundL, reboundR, ringL, ringR, pick, swing,
    travelL, travelR, drumPose: drums?.pose(lean, feature, move?.cross, chest, twist, nod, headY, ending?.rest),
    ...(footwork && { footwork }), ...(wrists && { wrists }), portrait, turn, twist, strings, keysL: keys?.left, keysR: keys?.right,
    ...(keys && { keyPreparation: keys.preparation }), impact, held, follow, feature, move };
}

export type BandMotion = NonNullable<ReturnType<typeof bandMotion>>;
