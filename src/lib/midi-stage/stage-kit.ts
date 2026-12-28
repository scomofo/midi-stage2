type Hit = { key: string; pan: number; level: number; rate: number; hat?: "open" | "closed" };

// All six toms share a shell. The rate changes its pitch and lets the
// smaller heads decay faster. Pan follows Dex's kit from the audience.
const toms = [41, 43, 45, 47, 48, 50];

export function kitHit(pitch: number, velocity: number): Hit {
  const force = Number.isFinite(velocity) ? Math.max(0, Math.min(127, velocity)) / 127 : 0;
  const hard = force >= 0.7;
  const hit = (key: string, peak: number, pan: number, rate = 1, hat?: Hit["hat"]): Hit => ({
    key, pan, level: peak * force ** 1.12, rate: rate * (0.98 + 0.04 * force), hat,
  });
  switch (pitch) {
    case 35: case 36: return hit(hard ? "kick" : "felt", 0.64, 0, pitch === 35 ? 0.91 : 1);
    case 37: return hit("rim", 0.37, 0.08);
    case 38: case 40: return hit(hard ? "snare" : "ghost", 0.47, 0.08, pitch === 40 ? 1.1 : 1);
    case 39: return hit("clap", 0.4, 0.1);
    case 42: return hit(hard ? "edge" : "tip", 0.18, -0.31, 1, "closed");
    case 44: return hit("tip", 0.15, -0.31, 0.89, "closed");
    case 46: return hit("open", 0.23, -0.31, 1, "open");
    case 49: case 52: case 55: case 57:
      return hit("crash", 0.32, 0.35, pitch === 55 ? 1.32 : pitch === 57 ? 0.9 : 1);
    case 51: case 53: case 59:
      return hit(pitch === 53 ? "bell" : "ride", 0.24, 0.26, pitch === 59 ? 0.94 : 1);
  }
  const index = toms.indexOf(pitch);
  if (index >= 0) return hit("tom", 0.42, -0.26 + index * 0.104, 2 ** ((pitch - 45) / 12));
  return hit("tip", 0.16, 0);
}

const lengths = new Map([
  ["kick", 0.44], ["felt", 0.44], ["tom", 0.63], ["snare", 0.42], ["ghost", 0.36],
  ["rim", 0.19], ["clap", 0.35], ["tip", 0.115], ["edge", 0.16], ["open", 0.57],
  ["ride", 1.12], ["bell", 1.04], ["crash", 1.65],
]);

/** Render once per articulation, in the output context's sample clock.
 * The same dry hit survives a seek. The room return belongs to the mixer. */
export function renderKit(key: string, sampleRate: number): Float32Array<ArrayBuffer> {
  const length = lengths.get(key);
  if (!length || !Number.isFinite(sampleRate) || sampleRate < 3000 || sampleRate > 384000) {
    throw new RangeError("Invalid drum sample");
  }
  const data = new Float32Array(Math.ceil(length * sampleRate));
  const step = Math.PI * 2 / sampleRate;
  // Different skins and cymbals shouldn't share phase-coherent noise
  // when they land on the same sample.
  let seed = 11927 + data.length;

  // Damped modes of the membrane, shell and cymbal. The second order
  // recurrence keeps sin/cos out of the inner loop for long metal tails.
  function mode(hz: number, decay: number, level: number) {
    if (hz >= sampleRate * 0.48) return;
    const damp = Math.exp(-1 / (sampleRate * decay));
    const a = 2 * damp * Math.cos(step * hz), b = damp * damp;
    const end = Math.min(data.length, Math.ceil(decay * sampleRate * 8));
    let last = 0, next = level * Math.sin(step * hz);
    for (let i = 1; i < end; i++) {
      data[i] += next;
      const value = a * next - b * last;
      last = next;
      next = value;
    }
  }

  // Noise between two one-pole cutoffs. Separate the stick impact from
  // the slower response of snare wires or flexing brass.
  function grain(low: number, high: number, decay: number, level: number, rise = 0.00035, delay = 0) {
    const lo = 1 - Math.exp(-low * step), hi = 1 - Math.exp(-high * step);
    const damp = Math.exp(-1 / (sampleRate * decay));
    const onset = Math.exp(-1 / (sampleRate * rise));
    const start = Math.round(delay * sampleRate);
    const end = Math.min(data.length, start + Math.ceil(decay * sampleRate * 8));
    let lower = 0, upper = 0, attack = 1;
    let amp = level * Math.sqrt(sampleRate / 48000);
    for (let i = start; i < end; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const x = seed / 2147483648;
      upper += hi * (x - upper);
      lower += lo * (x - lower);
      data[i] += amp * (1 - attack) * (upper - lower);
      attack *= onset;
      amp *= damp;
    }
  }

  if (key === "kick" || key === "felt" || key === "tom") {
    // The tension spike drops away quickly. Leave a steady note under
    // the beater so fast doubles have a solid centre.
    const tom = key === "tom";
    const relax = Math.exp(-1 / (sampleRate * (tom ? 0.043 : 0.014)));
    const damp = Math.exp(-1 / (sampleRate * (tom ? 0.119 : 0.077)));
    const base = step * (tom ? 131 : 54);
    let bend = step * (tom ? 32 : 103), phase = 0, amp = 1;
    for (let i = 0; i < data.length; i++) {
      data[i] = amp * Math.sin(phase);
      phase += base + bend;
      bend *= relax;
      amp *= damp;
    }
    mode(tom ? 217 : 103, 0.047, 0.38);
    mode(tom ? 323 : 183, 0.022, 0.24);
    mode(tom ? 504 : 712, 0.007, 0.12);
    grain(900, key === "felt" ? 3100 : 7900, 0.006, key === "felt" ? 0.41 : 1.05);
    grain(230, 1470, 0.024, 0.73);
  } else if (key === "snare" || key === "ghost") {
    const rim = key === "snare";
    mode(186, 0.056, 0.92);
    mode(315, 0.039, 0.51);
    mode(453, 0.032, 0.36);
    mode(821, 0.052, rim ? 0.22 : 0.07);
    mode(1156, 0.017, rim ? 0.24 : 0.09);
    grain(1150, 13500, 0.009, rim ? 1.65 : 0.6);
    grain(520, 8600, 0.049, 1.93, 0.003, 0.001);
    grain(2550, 14900, 0.078, 0.87, 0.009);
    // The loose wires resonate just after the initial impact.
    const wire = Math.round(0.00235 * sampleRate);
    for (let i = wire; i < data.length; i++) data[i] += 0.34 * data[i - wire];
  } else if (key === "rim") {
    mode(584, 0.022, 0.69);
    mode(891, 0.035, 0.88);
    mode(1950, 0.009, 0.51);
    grain(840, 9700, 0.012, 0.96);
  } else if (key === "clap") {
    for (const delay of [0, 0.008, 0.016, 0.025]) grain(550, 3550, 0.005, 1.53, 0.00019, delay);
    grain(760, 5900, 0.056, 0.7, 0.003, 0.023);
  } else {
    const ride = key === "ride" || key === "bell";
    const crash = key === "crash";
    const decay = length / 5.6;
    // Bell ping, edge splash and two plates closing have different
    // attacks. Upper bands lose energy first as the cymbal rings out.
    if (ride) {
      mode(976, 0.159, key === "bell" ? 0.84 : 0.14);
      mode(1774, 0.12, 0.17);
      mode(2997, 0.041, 0.27);
    }
    const spread = ride ? 0.65 : crash ? 0.86 : 1.32;
    for (const hz of [2353, 3173, 3849, 4267, 5131, 5787, 6211, 7837]) {
      mode(hz * spread, decay * (3150 / hz), ride ? 0.083 : 0.064);
    }
    grain(2650, 16000, key === "tip" ? 0.009 : 0.016, 1.36);
    grain(crash ? 850 : ride ? 1540 : 3900, 12000, decay, ride ? 0.76 : 1.2, crash ? 0.026 : 0.003);
    grain(5100, 17400, decay * 0.62, crash ? 1.35 : 0.89, crash ? 0.012 : 0.001);
    // Short, unequal paths across the plate colour the noise with
    // inharmonic peaks. Slightly larger cymbals ring at lower frequencies.
    for (const path of [0.000567, 0.00085, 0.00127]) {
      const delay = Math.max(1, Math.round(path * sampleRate / spread));
      for (let i = delay; i < data.length; i++) data[i] += 0.49 * data[i - delay];
    }
  }

  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    const fade = Math.min(1, i / (sampleRate * 0.0004), (data.length - 1 - i) / (sampleRate * 0.012));
    const x = data[i];
    data[i] = fade * x / (1 + 0.46 * Math.abs(x));
    peak = Math.max(peak, Math.abs(data[i]));
  }
  if (peak) for (let i = 0; i < data.length; i++) data[i] /= peak;
  return data;
}
