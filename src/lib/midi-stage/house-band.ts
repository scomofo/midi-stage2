import { TOTAL_STEPS, type HouseNote } from "./house-lights";

/**
 * House Lights • Original score in 4/4 at 100 bpm, synthesized on the audio clock.
 * step() queues the parts for one eighth note. Keyboard monitoring is immediate.
 * A deterministic noise source keeps the drums and room consistent across takes.
 */
export function createHouseBand(ctx: AudioContext) {
  const send = <T extends AudioNode>(src: T, out: AudioNode | AudioParam) => {
    if (out instanceof AudioParam) src.connect(out);
    else src.connect(out);
    return src;
  };
  const gain = (value: number, out: AudioNode | AudioParam) => {
    const g = send(ctx.createGain(), out);
    g.gain.value = value;
    return g;
  };
  const pan = (x: number, out: AudioNode) => {
    const p = send(ctx.createStereoPanner(), out);
    p.pan.value = x;
    return p;
  };
  const filter = (type: BiquadFilterType, hz: number, q: number, out: AudioNode) => {
    const f = send(ctx.createBiquadFilter(), out);
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    return f;
  };
  const sat = (k: number, out: AudioNode) => {
    const w = send(ctx.createWaveShaper(), out);
    w.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh(k * (i / 1024 - 1)));
    w.oversample = "2x";
    return w;
  };
  const master = gain(0.66, ctx.destination);
  const mix = sat(1.7, master);
  let seed = 46391;
  const rand = () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296;
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = 2 * rand() - 1;
  const room = send(ctx.createConvolver(), gain(0.42, mix));
  const ir = ctx.createBuffer(2, Math.floor(0.84 * ctx.sampleRate), ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const x = i / ctx.sampleRate;
      d[i] = x > 0.018 ? (rand() * 2 - 1) * Math.exp(-6.4 * x) : 0;
    }
  }
  room.buffer = ir;
  const wet = filter("highpass", 275, 0.65, filter("lowpass", 4500, 0.65, room));
  const bus = (position: number, depth: number) => {
    const node = pan(position, mix);
    if (depth) send(node, gain(depth, wet));
    return node;
  };
  const kit = bus(0, 0.22),
    hats = bus(0.32, 0.17),
    sn = bus(-0.075, 0.72);
  const keys = bus(-0.04, 0.74),
    rhythm = [bus(-0.57, 0.32), bus(0.54, 0.46)];
  const front = bus(0.06, 0.55),
    solo = sat(3.5, filter("lowpass", 3900, 0.65, front));
  const lift = bus(-0.05, 0.62);
  const pad = [bus(-0.76, 0.66), bus(0.75, 0.66)];
  const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
  function env(
    dest: AudioNode | AudioParam,
    t: number,
    level: number,
    attack: number,
    decay: number,
    hold = 0,
  ) {
    const e = gain(0, dest);
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(level, t + attack);
    e.gain.exponentialRampToValueAtTime(level * (hold ? 0.68 : 0.001), t + attack + decay);
    if (hold) e.gain.exponentialRampToValueAtTime(0.00001, t + attack + decay + hold);
    return e;
  }
  function osc(
    dest: AudioNode,
    t: number,
    frequency: number,
    len: number,
    type: OscillatorType = "sine",
    endFreq = 0,
    slide = 0.05,
  ) {
    const o = send(ctx.createOscillator(), dest);
    o.type = type;
    o.frequency.setValueAtTime(frequency, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + slide);
    o.start(t);
    o.stop(t + len);
    return o;
  }
  function air(
    dest: AudioNode,
    t: number,
    level: number,
    freq: number,
    width: number,
    len: number,
    attack = 0.001,
    type: BiquadFilterType = "bandpass",
  ) {
    const source = send(
      ctx.createBufferSource(),
      filter(type, freq, width, env(dest, t, level, attack, len)),
    );
    source.buffer = noise;
    source.start(t, rand() * 0.22, len + attack + 0.001);
  }
  function kick(t: number, v: number) {
    osc(env(mix, t, 0.48 * v, 0.0015, 0.51), t, 155, 0.52, "sine", 49, 0.052);
    osc(env(mix, t, 0.115 * v, 0.001, 0.066), t, 670, 0.08, "triangle", 110, 0.022);
    air(kit, t, 0.21 * v, 3700, 1.1, 0.031);
  }
  function snare(t: number, v: number, clap: boolean) {
    osc(env(sn, t, 0.23 * v, 0.001, 0.235), t, 273, 0.246, "triangle", 178, 0.04);
    air(sn, t, 0.45 * v, 2350, 0.58, 0.245);
    air(sn, t, 0.18 * v, 6600, 1.9, 0.16);
    if (clap) {
      for (let n = 0; n < 3; n++)
        air(
          rhythm[n % 2],
          t + 0.008 + n * 0.012,
          0.235 * v,
          1590 + n * 173,
          0.9,
          n === 2 ? 0.29 : 0.045,
        );
    }
  }
  function crash(t: number, v: number) {
    air(rhythm[0], t, 0.22 * v, 6800, 0.8, 1.6);
    air(rhythm[1], t, 0.12 * v, 9500, 1.05, 1.45, 0.018);
  }
  function bass(t: number, midi: number, duration: number, v: number) {
    const f = hz(midi);
    const tail = 0.088;
    const color = filter("lowpass", 900, 1.05, env(mix, t, 0.244 * v, 0.004, duration, tail));
    color.frequency.setValueAtTime(1620, t);
    color.frequency.exponentialRampToValueAtTime(205, t + 0.132);
    const len = duration + tail + 0.008;
    osc(color, t, f * 1.045, len, "triangle", f, 0.017);
    osc(gain(0.43, color), t, f * 2.004, len, "sawtooth");
    osc(gain(0.33, color), t, f, len);
    air(kit, t, 0.12 * v, 920, 1.4, 0.039);
  }
  function piano(t: number, midi: number, v: number) {
    const f = hz(midi);
    const dst = env(keys, t, v * 0.248, 0.004, 0.225, 0.195);
    const carrier = osc(dst, t, f, 0.43);
    osc(env(carrier.frequency, t, f * 1.62, 0.001, 0.228), t, f * 2.004, 0.24);
    osc(gain(0.27, dst), t, f * 2.005, 0.43, "triangle");
    osc(env(keys, t, 0.043 * v, 0.0015, 0.104), t, f * 5.96, 0.109);
  }
  function answer(t: number, midi: number, big: boolean) {
    const f = hz(midi);
    // A short bent attack, then a bright unison pair through a soft amp.
    const d = env(solo, t, big ? 0.123 : 0.118, 0.005, 0.192, 0.12);
    const tone = filter("lowpass", 3350, 0.82, d);
    tone.frequency.setValueAtTime(3300, t);
    tone.frequency.exponentialRampToValueAtTime(1290, t + 0.185);
    osc(tone, t, f * 0.923, 0.324, "sawtooth", f * 0.997, 0.024);
    osc(gain(0.64, tone), t, f * 0.948, 0.324, "square", f * 1.004, 0.021);
    osc(gain(0.45, tone), t, f, 0.324, "triangle");
    air(front, t, 0.083, 1850, 1.55, 0.062);
    if (big) {
      const upper = env(lift, t, 0.102, 0.009, 0.195, 0.15);
      osc(upper, t, f * 2, 0.366);
      osc(gain(0.44, upper), t, f * 2.013, 0.366, "triangle");
    }
  }
  function chop(t: number, notes: number[], level: number, side: number) {
    const out = filter(
      "highpass",
      310,
      0.8,
      env(rhythm[side], t, 0.054 * level, 0.002, 0.06, 0.096),
    );
    const p = filter("lowpass", 2900, 1.2, out);
    p.frequency.setValueAtTime(2800, t);
    p.frequency.exponentialRampToValueAtTime(840, t + 0.1);
    notes.forEach((n, i) => osc(p, t + i * 0.004, hz(n), 0.165, "sawtooth"));
    air(out, t, 1.3, 2550, 0.7, 0.056);
  }
  function bloom(t: number, notes: number[], level: number, duration: number) {
    for (let s = 0; s < 2; s++) {
      const d = env(pad[s], t, 0.038 * level, 0.105, duration, 0.52);
      const p = filter("lowpass", 2200, 0.85, d);
      notes.forEach((n) => osc(p, t, hz(n) * (s ? 1.004 : 0.996), duration + 0.64, "sawtooth"));
    }
  }
  const Em = [52, 59, 62, 67],
    C = [52, 55, 59, 62],
    Am = [48, 55, 59, 64];
  const D = [50, 57, 60, 64],
    G = [50, 55, 59, 64];
  const chords = [Em, C, Am, D, Em, Am, C, Em, G, C, D, G];
  const roots = [40, 36, 33, 38, 40, 33, 36, 40, 31, 36, 38, 31];
  let stopped = false;
  function step(i: number, v: HouseNote, t: number) {
    if (stopped || i < 0 || i >= TOTAL_STEPS) return;
    const b = i >> 3,
      j = i % 8,
      big = b === 9 || b === 10;
    const chord = b === 6 && j >= 4 ? D : chords[b];
    const root = roots[b];
    const off = j % 2 ? 0.009 : 0;
    if (b < 6 && v) piano(t, v === 1 ? 64 : 67, 0.98);
    if (b >= 7 && b <= 10 && v) answer(t, v === 1 ? 64 : 67, big);
    if (b === 11) {
      if (!j) {
        kick(t, 1);
        bass(t, root, 1.2, 1);
        bloom(t, chord, 1.45, 1.15);
        crash(t, 0.86);
        [55, 62, 64, 71, 79].forEach((n, k) => piano(t + k * 0.024, n, 0.48));
      }
      return;
    }
    if (b === 6) {
      if (j === 0 || j === 4) {
        kick(t, 0.89);
        bass(t, j ? 38 : root, 0.32, 0.89);
        chop(t, chord, 1, j ? 1 : 0);
      }
      if (!j) bloom(t, chord, 0.9, 0.68);
      if (j === 2 || j === 3 || j === 5) {
        snare(t, j === 2 ? 0.84 : 0.64, false);
        if (j !== 2) snare(t + 0.15, 0.36, false);
      }
      if (j === 4) air(lift, t, 0.15, 5800, 0.8, 0.075, 0.57);
      return;
    }
    const intro = b < 2;
    if (
      j === 0 ||
      (big && j % 2 === 0) ||
      (!big && (j === 4 || (!intro && j === 3 && b % 2 === 0))) ||
      (j === 7 && b % 2 && b > 0)
    )
      kick(t, j % 2 ? 0.67 : intro ? 0.77 : 1);
    if (j === 2 || j === 6)
      snare(t + 0.009, intro ? 0.53 : big ? 1 : 0.86, big || b >= 7 || b === 3);
    if (j === 5 && [2, 3, 5, 8].includes(b)) snare(t + 0.149, 0.22, false);
    const open = (j === 7 && b % 2 === 1) || (big && j % 2 === 1);
    air(
      hats,
      t + off,
      (j % 2 ? 0.108 : 0.066) * (big ? 1.26 : intro ? 0.62 : 1),
      7800,
      0.82,
      open ? 0.42 : 0.115,
      0.002,
      "highpass",
    );
    if (!intro && [1, 4, 5].includes(j)) air(rhythm[0], t + 0.156, 0.057, 8600, 0.9, 0.085);
    if (!j) {
      bass(t, root, intro ? 0.67 : 0.37, 1);
      if ([2, 7, 9].includes(b)) crash(t, big ? 0.93 : 0.58);
      if (big || intro || b === 8) bloom(t, chord, big ? 1.18 : 0.67, 1.66);
    }
    if (j === 4 && intro) bass(t, root + 7, 0.29, 0.78);
    if (!intro) {
      if (j === 3) bass(t + off, root + (b % 2 ? 7 : 12), 0.17, 0.84);
      if (j === 4 && !big) bass(t, root, 0.32, 0.91);
      if (j === 5 && big) bass(t + off, root + 12, 0.16, 0.87);
      if (j === 6) bass(t + 0.135, root + 7, 0.092, 0.7);
      if (j === 7) bass(t + off, roots[b + 1] - 1, 0.157, 0.73);
      if (j === 1 || j === 5 || (big && j === 3))
        chop(t + off, chord, big ? 1.31 : 0.91, j === 1 ? 0 : 1);
      if (j === 2 && [2, 4, 8, 10].includes(b)) chop(t + 0.161, chord, 0.49, 1);
    }
    if (b === 8 && j === 4) air(lift, t, 0.18, 5000, 0.82, 0.084, 1.18);
    if (b === 8 && j >= 6) snare(t + 0.15, j === 6 ? 0.4 : 0.71, false);
    if (b === 10 && j === 7) snare(t + 0.15, 0.63, true);
  }
  return {
    step,
    tap(v: HouseNote) {
      if (!stopped && (v === 1 || v === 2)) piano(ctx.currentTime, v === 1 ? 64 : 67, 1);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.008);
      setTimeout(() => master.disconnect(), 120);
    },
  };
}
