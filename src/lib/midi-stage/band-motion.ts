import { SIGNATURE_DURATION } from "./band-cues";
import { lowerBound } from "./engine";
import type { DrawState } from "./renderer";
import { suggestedStrum } from "./strum-guide";
import type { Instrument } from "./types";

type Frame = Pick<DrawState, "t" | "now" | "status" | "speed" | "song" | "demo" | "players" |
  "judges" | "reduced" | "feel" | "flashes" | "feature" | "strikes" | "replayHolds" | "signature">;

// Smooth endpoints let a wrist come to rest between notes. All ages are in
// playback seconds, so a slower practice tempo spaces the strokes farther apart.
function ease(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

const phase = { keys: 0.4, drums: 1.5, guitar: 2.8, bass: 4.4 };
const sway = { keys: 0.022, drums: 0.025, guitar: 0.047, bass: 0.04 };
const approach = 0.085;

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
  return { light, lean: lean * strength, nod: nod * strength, dip, left, right, cross, sweep };
}

/** The song clock freezes every joint on pause. The only wall-time gesture
 * is the key check before a song starts, when there is no running clock. */
export function bandMotion(state: Frame, id: Instrument, beat: number) {
  if (state.reduced || state.feel.preset === "calm" || state.t < 0) return null;
  const live = state.status === "playing" || state.status === "paused";
  const player = state.players.find(p => p.enabled && p.id === id);
  const feature = live && state.feature?.id === id ? state.feature.amount : 0;
  let left = 0, right = 0, snare = 0, kick = 0, pick = 0, impact = 0, held = 0, follow = 0;
  let reboundL = 0, reboundR = 0;

  function sustain(pitch: number, amount: number) {
    held = Math.max(held, amount);
    if (id === "keys") {
      if (pitch <= 60) left = Math.max(left, amount * 0.8);
      else right = Math.max(right, amount * 0.8);
    }
  }

  function stroke(time: number, pitch: number, count: number, force: number, chartTime = time) {
    const age = (state.t - time) / state.speed;
    if (age < -approach || age > 0.34) return;
    // The house band can prepare a stroke before its charted downbeat.
    // A human gesture starts only when the judge confirms the attack.
    const contact = ease(1 + age / approach);
    const accent = force * contact * (1 - ease(age / 0.21));
    if (age >= 0) impact = Math.max(impact, accent);
    // The shoulders follow the attack after the wrist, then settle.
    const settle = force * ease(age / 0.075) * (1 - ease((age - 0.075) / 0.265));
    follow = Math.max(follow, settle);
    if (id === "keys") {
      if (pitch <= 60) left = Math.max(left, accent);
      else right = Math.max(right, accent);
    } else if (id === "drums") {
      // Kick uses the pedal. The other voices have separate contact points
      // so a snare and a closed hat can land together on a backbeat.
      const drop = contact * (1 - ease(age / 0.135)) * (live ? 1 : force);
      if (pitch === 35 || pitch === 36) {
        if (age >= 0) kick = Math.max(kick, accent);
      } else if (pitch === 42 || pitch === 44 || pitch === 46) {
        left = Math.max(left, drop);
        reboundL = Math.max(reboundL, settle);
      } else {
        if (pitch < 49 || pitch === 50) snare = Math.max(snare, drop);
        else right = Math.max(right, drop);
        reboundR = Math.max(reboundR, settle);
      }
    } else if (accent > Math.abs(pick)) {
      const down = id === "guitar" ? suggestedStrum(state.song, chartTime) === "down" : count % 2 === 1;
      pick = down ? accent : -accent;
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
    const hit = state.strikes?.[id];
    if (hit && state.t >= hit.time) {
      const force = hit.grade === "perfect" ? 1 : hit.grade === "great" ? 0.93 : 0.85;
      for (const pitch of hit.pitches ?? [hit.pitch]) stroke(hit.time, pitch, hit.count, force, hit.chartTime);
    }
    for (const note of state.replayHolds ?? []) {
      if (note.id === id) sustain(note.pitch, 1 - ease((state.t - note.end) / (0.16 * state.speed)));
    }
    const judge = state.judges.get(id);
    if (judge) {
      for (const note of judge.activeHolds) sustain(note.pitch, 1);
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
      const end = lowerBound(part.notes, state.t + approach * state.speed);
      for (let i = end - 1; i >= Math.max(0, end - 12); i--) {
        const note = part.notes[i];
        stroke(note.time, note.pitch, i + 1, 0.76 + 0.24 * note.velocity / 127);
        const tail = (state.t - note.time - note.duration) / state.speed;
        if (id !== "drums" && note.time <= state.t && note.duration / state.speed >= 0.35 && tail < 0.16) {
          sustain(note.pitch, 1 - ease(tail / 0.16));
        }
      }
    }
  }

  const phrase = live ? Math.sin(beat * Math.PI / 2 + phase[id]) : 0;
  const pulse = live ? Math.cos(beat * Math.PI * 2 - 0.65) : 0;
  const drive = 1 + feature * 0.4;
  const move = live && !state.demo ? signaturePose(id, state.signature, state.t, state.speed, state.song.bpm) : null;
  const lean = sway[id] * drive * (phrase * 0.64 + follow * 0.53 - held * 0.21) + (move?.lean ?? 0);
  const nod = drive * (pulse * 0.036 + follow * 0.087 - phrase * 0.024 - held * 0.035) + (move?.nod ?? 0);
  return { lean, nod, left, right, snare, kick, reboundL, reboundR, pick, impact, held, follow, feature, move };
}

export type BandMotion = NonNullable<ReturnType<typeof bandMotion>>;
