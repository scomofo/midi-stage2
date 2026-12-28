import type { SongAudioSamples } from "./audio-import.ts";
import type { SharedNote } from "./chart-format.ts";

// Detect a distinct rise in each 20 ms window. Keep its 2 ms energy trace
// so we can put the hit at the attack, even if it crossed a window boundary.
const STEPS_PER_SECOND = 500;
const WINDOW = 10;
const HOP = WINDOW / 2;
const MIN_GAP = 0.16 * STEPS_PER_SECOND;
const CHUNK_SAMPLES = 131072;

type Attack = { step: number; strength: number };

function* measure(buffer: SongAudioSamples) {
  const { sampleRate, length, numberOfChannels, duration } = buffer;
  if (Math.abs(length - duration * sampleRate) > 1) {
    throw new Error("The decoded audio length does not match the song duration.");
  }
  const channels = Math.min(2, numberOfChannels);
  const steps = Math.ceil(length * STEPS_PER_SECOND / sampleRate);
  const energy = Array.from({ length: 3 }, () => new Float64Array(steps));
  const lowCoefficient = 1 - Math.exp(-2 * Math.PI * 300 / sampleRate);
  const midCoefficient = 1 - Math.exp(-2 * Math.PI * 2500 / sampleRate);
  for (let channel = 0; channel < channels; channel++) {
    const samples = buffer.getChannelData(channel);
    if (samples.length !== length) throw new Error("The decoded audio is incomplete. Please choose a different file.");
    let low = 0;
    let smooth = 0;
    let start = 0;
    let lastYield = 0;
    for (let step = 0; step < steps; step++) {
      // Round absolute positions. A fixed rounded hop drifts at 44.1 kHz.
      const end = Math.min(length, Math.round((step + 1) * sampleRate / STEPS_PER_SECOND));
      let bass = 0;
      let mid = 0;
      let treble = 0;
      for (let i = start; i < end; i++) {
        const value = Number.isFinite(samples[i]) ? samples[i]! : 0;
        low += lowCoefficient * (value - low);
        smooth += midCoefficient * (value - smooth);
        bass += low * low;
        mid += (smooth - low) ** 2;
        treble += (value - smooth) ** 2;
      }
      // Combine channel powers so that opposite stereo phases cannot cancel.
      const scale = 1 / (channels * Math.max(1, end - start));
      energy[0]![step] += bass * scale;
      energy[1]![step] += mid * scale;
      energy[2]![step] += treble * scale;
      start = end;
      if (end - lastYield >= CHUNK_SAMPLES || end === length) {
        lastYield = end;
        yield 0.8 * (channel + end / length) / channels;
      }
    }
  }
  return energy;
}

function windowLevels(energy: Float64Array) {
  const rms = new Float64Array(Math.ceil(energy.length / HOP));
  let peak = 0;
  for (let i = 0; i < rms.length; i++) {
    const end = Math.min(i * HOP + WINDOW, energy.length);
    let sum = 0;
    for (let j = i * HOP; j < end; j++) sum += energy[j]!;
    rms[i] = Math.sqrt(sum / (end - i * HOP));
    peak = Math.max(peak, rms[i]!);
  }
  return { energy, rms, peak };
}

function attackStep({ energy, rms }: ReturnType<typeof windowLevels>, frame: number) {
  const start = frame * HOP;
  // Allow the initial transient to have started just before the strongest rise.
  const from = Math.max(0, start - HOP);
  const end = Math.min(energy.length, start + WINDOW);
  let threshold = (rms[frame]! * 0.7) ** 2;
  for (let i = Math.max(0, from - WINDOW); i < from; i++) threshold = Math.max(threshold, energy[i]! * 1.2);
  for (let i = from; i < end; i++) if (energy[i]! > threshold) return i;
  return start;
}

function detectAttacks(bands: ReturnType<typeof windowLevels>[], duration: number) {
  const peak = Math.max(...bands.map((band) => band.peak));
  if (peak < 0.0001) throw new Error("This song is silent or too quiet to analyze. Choose a recording with audible beats.");
  const frames = bands[0]!.rms.length;
  const flux = new Float64Array(frames);
  const strongestBand = new Uint8Array(frames);
  const prefix = new Float64Array(frames + 1);
  for (let i = 0; i < frames; i++) {
    let strongest = 0;
    for (let index = 0; index < bands.length; index++) {
      const { rms, peak: bandPeak } = bands[index]!;
      // Test the opening against the next few windows, so a sustained tone
      // already present at the start doesn't count as a strike.
      const prior = i < 2 ? Math.max(rms[4]!, rms[6]!)
        : Math.max(rms[i - 2]!, rms[i - 3] ?? 0, rms[i - 4] ?? 0, rms[i - 5] ?? 0, rms[i - 6] ?? 0);
      // A quiet passage can contain distinct attacks even after a loud chorus.
      // Normalize to recent sound in this band, with a floor for background hiss.
      const rise = Math.max(0, rms[i]! - prior * 1.15);
      const strength = Math.log1p(rise / (prior + 0.025 * Math.max(bandPeak, peak * 0.04)));
      if (strength > strongest) {
        strongest = strength;
        strongestBand[i] = index;
      }
      flux[i] += strength;
    }
    prefix[i + 1] = prefix[i]! + flux[i]!;
  }

  const candidates: Attack[] = [];
  const radius = MIN_GAP / HOP - 1;
  for (let i = 0; i < frames; i++) {
    const start = Math.max(0, i - radius);
    const end = Math.min(frames, i + radius + 1);
    const background = (prefix[end]! - prefix[start]!) / (end - start);
    const strength = flux[i]!;
    if (strength < Math.max(0.35, background * 1.3) ||
        strength < (flux[i - 1] ?? 0) || strength <= (flux[i + 1] ?? 0)) continue;
    const step = attackStep(bands[strongestBand[i]!]!, i);
    if (step / STEPS_PER_SECOND + 0.02 <= duration) candidates.push({ step, strength });
  }

  // Suppress close pairs by their refined times, strongest first. At most
  // 2,250 attacks fit in six minutes, regardless of the source sample rate.
  candidates.sort((a, b) => b.strength - a.strength || a.step - b.step);
  const blocked = new Uint8Array(frames * HOP);
  const hits: Attack[] = [];
  for (const candidate of candidates) {
    if (blocked[candidate.step]) continue;
    hits.push(candidate);
    blocked.fill(1, Math.max(0, candidate.step - MIN_GAP + 1), candidate.step + MIN_GAP);
  }
  if (hits.length < 3) throw new Error("There are not enough clear attacks to make a highway. Try a song with a stronger drum beat or more distinct notes.");
  return hits;
}

/** Estimate the count-in from repeated intervals, allowing missing beats and
 * subdivisions. The result never moves a hit or inserts a synthetic beat. */
function estimateTempo(notes: SharedNote[]) {
  if (notes.length < 6) return null;
  const counts = new Uint16Array(STEPS_PER_SECOND);
  const weights = new Float64Array(counts.length);
  for (let i = 0; i < notes.length; i++) {
    for (let j = i + 1; j < notes.length; j++) {
      const gap = Math.round((notes[j]!.time - notes[i]!.time) * STEPS_PER_SECOND);
      if (gap >= counts.length) break;
      // In a syncopated passage the distance across two strikes can
      // recur more often than the underlying beat. Keep those longer
      // intervals as evidence, discounting each intervening attack.
      counts[gap]++;
      weights[gap] += 2 / (1 + j - i);
    }
  }
  // Require enough intervals to support a pulse, even if many come
  // from subdivisions. Loud and quiet attacks count equally.
  let bestScore = 0;
  let bpm: number | null = null;
  for (let candidate = 70; candidate <= 180; candidate++) {
    const period = 60 * STEPS_PER_SECOND / candidate;
    const tolerance = period * 0.05;
    let score = 0;
    let support = 0;
    for (let step = Math.ceil(period - tolerance); step <= period + tolerance; step++) {
      const fit = 1 - ((step - period) / tolerance) ** 2;
      score += weights[step]! * fit;
      support += counts[step]! * fit;
    }
    if (support < (notes.length - 1) * 0.45) continue;
    score *= 1 - Math.abs(candidate - 120) / 1200;
    if (score > bestScore) {
      bestScore = score;
      bpm = candidate;
    }
  }
  return bpm;
}

export function* detectRhythm(buffer: SongAudioSamples) {
  const energy = yield* measure(buffer);
  const bands = energy.map(windowLevels);
  yield 0.85;
  const hits = detectAttacks(bands, buffer.duration);
  yield 0.95;
  const peak = hits[0]!.strength;
  hits.sort((a, b) => a.step - b.step);
  const notes = hits.map(({ step, strength }) => {
    const time = step / STEPS_PER_SECOND;
    return { time, duration: Math.min(0.06, buffer.duration - time), pitch: 60, velocity: Math.round(70 + 57 * strength / peak) };
  });
  return { notes, estimatedTempo: estimateTempo(notes) };
}
