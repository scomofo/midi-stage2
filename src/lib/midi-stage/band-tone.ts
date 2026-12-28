import type { Instrument } from "./types";

type Pitched = Exclude<Instrument, "drums">;

// The tine, bridge pickup and neck pickup have different harmonic series.
// Negative coefficients preserve the string's phase either side of a node.
const partials: Record<Pitched, number[]> = {
  keys: [0, 1, .19, .071, .004, .023, .035, .013],
  guitar: [0, 1, .84, .52, .15, -.21, -.37, -.22, -.06, .09, .16, .09, .02, -.04, -.06, -.03],
  bass: [0, 1, .53, .18, -.085, -.17, -.09, .025, .08, .04, -.01, -.03],
};

export const stagePan = { keys: -.34, guitar: .32, bass: .055 };

export function toneShape(type: Pitched, velocity: number, pitch: number) {
  const touch = Number.isFinite(velocity) ? Math.max(0, Math.min(velocity, 127)) / 127 : 0;
  const hz = 440 * 2 ** ((pitch - 69) / 12);
  const bright = touch * touch;
  switch (type) {
    case "keys":
      return { hz, touch, peak: .275 * touch ** 1.28, attack: .006 - .004 * touch,
        cutoff: 2100 + bright * 6700, dark: 1500, settle: .21, body: .54, decay: 1.7, tail: .32 };
    case "guitar":
      return { hz, touch, peak: .302 * touch ** 1.12, attack: .0035 - .002 * touch,
        cutoff: 1950 + bright * 4900, dark: 1010, settle: .145, body: .63, decay: 1.35, tail: .18 };
    case "bass":
      return { hz, touch, peak: .316 * touch ** 1.09, attack: .008 - .005 * touch,
        cutoff: 560 + bright * 2200, dark: 310, settle: .115, body: .73, decay: 1.95, tail: .14 };
  }
}

// Reuse band-limited wavetables and the amp transfer curve for the whole
// session. All note envelopes run on the audio clock, including live MIDI.
export class BandTone {
  private waves = new Map<Pitched, PeriodicWave>();
  private drive = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2.3) / 1.13);

  constructor(ctx: BaseAudioContext) {
    if (!ctx.createPeriodicWave) return;
    for (const type of ["keys", "guitar", "bass"] as const) {
      const p = partials[type];
      this.waves.set(type, ctx.createPeriodicWave(new Float32Array(p.length), Float32Array.from(p)));
    }
  }

  note(ctx: BaseAudioContext, type: Pitched, pitch: number, velocity: number, start: number,
    duration: number, level: number, age: number, noise: AudioBuffer | null) {
    const p = toneShape(type, velocity, pitch);
    const source = ctx.createOscillator();
    const wave = this.waves.get(type);
    if (wave) source.setPeriodicWave(wave);
    else source.type = type === "keys" ? "triangle" : "sawtooth";
    source.frequency.value = p.hz;
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = type === "guitar" ? 1.9 : .55;
    const body = Math.max(.025, Math.min(duration, 10));
    const end = start + body + p.tail;
    const layers: AudioScheduledSourceNode[] = [];
    const links: AudioNode[] = [filter];

    // A seek into a ringing chord starts on the decayed portion of the
    // envelope. The short fade avoids both a click and a second pick hit.
    const cutoff = (t: number) => Math.min(ctx.sampleRate * .46,
      Math.max(p.hz * 1.4, p.dark + (p.cutoff - p.dark) * Math.exp(-t * 3 / p.settle)));
    filter.frequency.setValueAtTime(cutoff(age), start);
    filter.frequency.exponentialRampToValueAtTime(cutoff(age + p.settle), start + p.settle);
    const peak = p.peak * level;
    const amplitude = (t: number) => peak * (p.body * Math.exp(-t / p.decay)
      + (1 - p.body) * Math.exp(-t * 3 / p.settle));
    const settle = Math.min(body, p.settle);
    gain.gain.setValueAtTime(0, start);
    if (peak > 0) {
      gain.gain.linearRampToValueAtTime(amplitude(age), start + p.attack);
      gain.gain.linearRampToValueAtTime(amplitude(age + settle), start + settle);
      if (body > settle) gain.gain.exponentialRampToValueAtTime(Math.max(1e-7, amplitude(age + body)), start + body);
      gain.gain.exponentialRampToValueAtTime(1e-7, end);
    }
    source.connect(filter);

    if (noise && type === "keys") {
      // A hard hammer strike excites a bell-like tine. The upper partials
      // die before the warm fundamental, even if the key stays down.
      const tine = ctx.createOscillator();
      const depth = ctx.createGain();
      tine.frequency.value = p.hz * 2.005;
      const index = p.hz * (.29 + 2.5 * p.touch ** 2) * Math.exp(-age * 6);
      depth.gain.setValueAtTime(index, start);
      depth.gain.exponentialRampToValueAtTime(Math.max(1e-7, index * .07), start + .42);
      tine.connect(depth);
      depth.connect(source.frequency);
      layers.push(tine);
      links.push(depth);
    } else if (noise) {
      // String tension peaks on contact. Bass settles more slowly than
      // guitar. Use cents so the glide distance tracks the played register.
      const bass = type === "bass";
      source.detune.setValueAtTime((bass ? 32 : 16) * p.touch * Math.exp(-age * 52), start);
      source.detune.linearRampToValueAtTime(0, start + (bass ? .058 : .034));
      if (age === 0) {
        const pick = ctx.createBufferSource();
        const contact = ctx.createGain();
        const band = ctx.createBiquadFilter();
        pick.buffer = noise;
        band.type = "bandpass";
        band.frequency.value = bass ? 1150 : 3100;
        band.Q.value = .8;
        contact.gain.setValueAtTime((bass ? .5 : .73) * p.touch, start);
        contact.gain.exponentialRampToValueAtTime(.0001, start + (bass ? .042 : .065));
        pick.connect(band);
        band.connect(contact);
        contact.connect(filter);
        layers.push(pick);
        links.push(band, contact);
      }
    }

    if (noise && type === "guitar") {
      // Drive falls away as the pick leaves the string. A small speaker
      // rolls off the new upper harmonics after the nonlinearity.
      const input = ctx.createGain();
      const amp = ctx.createWaveShaper();
      const presence = ctx.createBiquadFilter();
      const cabinet = ctx.createBiquadFilter();
      input.gain.setValueAtTime(.44 + p.touch * Math.exp(-age * 5), start);
      input.gain.linearRampToValueAtTime(.45, start + .38);
      amp.curve = this.drive;
      amp.oversample = "2x";
      presence.type = "peaking";
      presence.frequency.value = 1620;
      presence.Q.value = .8;
      presence.gain.value = 4;
      cabinet.type = "lowpass";
      cabinet.frequency.value = 3650;
      cabinet.Q.value = .3;
      filter.connect(input);
      input.connect(amp);
      amp.connect(presence);
      presence.connect(cabinet);
      cabinet.connect(gain);
      links.push(input, amp, presence, cabinet);
    } else filter.connect(gain);

    for (const node of layers) {
      node.start(start);
      node.stop(type === "keys" ? end : start + .07);
    }
    return { source, gain, end, layers, links };
  }
}
