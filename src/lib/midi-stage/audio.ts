import type { Instrument, Song, Player, Grade } from "./types";
import { tempoAt } from "./tempo-clock.ts";
import { sourceForSafe } from "./audio-helpers";
import type { MusicEnergy } from "./concert-cues";
import { defaultStemMix, stemGain, type StemMix } from "./stem-mix";
import { PitchStretch } from "./pitch-stretch";
import { knockBuffer } from "./door-knock";
import { handclapBuffer } from "./handclap";
import { BandTone, stagePan } from "./band-tone";
import { StageMix } from "./stage-mix";
import { kitHit, renderKit } from "./stage-kit";
import { inputStamp, type InputTime } from "./input-clock";

type Voice = { source: AudioScheduledSourceNode; gain: GainNode; stopped: boolean; stop: () => void };

type Event = {
  time: number;
  cheer?: { duration: number; intensity: number };
  stomp?: { room: string; velocity: number };
  clap?: number;
  click?: boolean;
  accent?: boolean;
  type?: Instrument;
  pitch?: number;
  velocity?: number;
  duration?: number;
  age?: number;
  level?: number;
  destination?: AudioNode;
};

export class AudioEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  buses: Record<string, GainNode> = {};
  nodes = new Set<Voice>();
  origin = 0;
  speed = 1;
  running = false;
  private acceptingInputSince = 0;
  events: Event[] = [];
  cursor = 0;
  timer: ReturnType<typeof setInterval> | null = null;
  volume = 0.55;
  monitorVoices = new Map<string, Voice>();
  private tones?: BandTone;
  private readonly mix = new StageMix();
  private readonly drums = new Map<string, AudioBuffer>();
  private readonly hats = new Map<AudioNode, Voice>();
  private guideTap = false;
  noise: AudioBuffer | null = null;
  generation = 0;
  song: Song | null = null;
  backingSource: AudioBufferSourceNode | null = null;
  private crowdLevel = 0;
  private audience?: AudioBuffer;
  private audienceRequested = false;
  private stomp?: { room: string; buffer: AudioBuffer };
  private readonly hands: AudioBuffer[] = [];
  private activeCrowd: { voice: Voice; until: number; strength: number } | null = null;
  private stemGains = new Map<Instrument, GainNode>();
  private stemTracks: Instrument[] = [];
  private stretched: { processor: PitchStretch; start: number; gains: GainNode[] } | null = null;

  setStemMix(mix: StemMix) {
    if (!this.ctx) return;
    for (const [kind, node] of this.stemGains) {
      node.gain.setTargetAtTime(stemGain(mix, kind, this.stemTracks), this.ctx.currentTime, 0.02);
    }
  }
  stageAnalyser: AnalyserNode | null = null;
  private stageWaveform = new Uint8Array(0);
  private stageSpectrum = new Uint8Array(0);
  private stageEnergy: MusicEnergy = { level: 0, bass: 0 };

  async init() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) throw new Error("Web Audio is unavailable in this browser.");
      this.ctx = new AC({ latencyHint: "interactive" });
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume * 0.5;
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -12;
      limiter.knee.value = 8;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.15;
      this.master.connect(limiter);
      limiter.connect(this.ctx.destination);
      // Side-chain analysis only: the existing audible route stays untouched.
      // It reads backing audio, never the microphone, monitor, or metronome.
      this.stageAnalyser = this.ctx.createAnalyser();
      this.stageAnalyser.fftSize = 1024;
      this.stageAnalyser.smoothingTimeConstant = 0.65;
      this.stageWaveform = new Uint8Array(this.stageAnalyser.fftSize);
      this.stageSpectrum = new Uint8Array(this.stageAnalyser.frequencyBinCount);
      for (const name of ["backing", "monitor", "guide", "crowd"]) {
        const bus = this.ctx.createGain();
        bus.gain.value = name === "monitor" ? 0.9 : name === "crowd" ? this.crowdLevel : 1;
        bus.connect(this.master);
        if (name === "backing") bus.connect(this.stageAnalyser);
        this.buses[name] = bus;
      }
      this.tones = new BandTone(this.ctx);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const a = this.noise.getChannelData(0);
      let seed = 12553;
      for (let i = 0; i < a.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        a[i] = (seed >>> 0) / 2147483648 - 1;
      }
    }
    if (this.ctx.state === "suspended") await this.ctx.resume();
    if (this.ctx.state !== "running") throw new Error("Audio could not start. Click Start again.");
    void this.loadAudience();
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v * 0.5, this.ctx.currentTime, 0.02);
  }

  setCrowdLevel(level: number) {
    this.crowdLevel = Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 0;
    if (this.ctx && this.buses.crowd) {
      this.buses.crowd.gain.setTargetAtTime(this.crowdLevel, this.ctx.currentTime, 0.02);
      void this.loadAudience();
    }
  }

  // Optional stage sound. Never wait for a network request or decoding
  // before starting a count-in. A late load cannot start a delayed cheer.
  private async loadAudience() {
    const ctx = this.ctx;
    if (!this.crowdLevel || !ctx?.decodeAudioData || this.audienceRequested) return;
    this.audienceRequested = true;
    try {
      const response = await fetch("/audio/tour-audience.mp3");
      if (!response.ok) return;
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      if (ctx === this.ctx && buffer.duration >= 4) this.audience = buffer;
    } catch {
      // Offline or unsupported codec. The local filtered noise cue stays available.
    }
  }

  /** Reuses FFT buffers and the result object. Level is pre-master-volume. */
  readStageEnergy(): MusicEnergy {
    const result = this.stageEnergy;
    result.level = 0;
    result.bass = 0;
    if (!this.running || this.ctx?.state !== "running" || !this.stageAnalyser) return result;
    this.stageAnalyser.getByteTimeDomainData(this.stageWaveform);
    this.stageAnalyser.getByteFrequencyData(this.stageSpectrum);
    let sum = 0;
    for (const sample of this.stageWaveform) sum += ((sample - 128) / 128) ** 2;
    result.level = Math.min(1, Math.sqrt(sum / this.stageWaveform.length) * 4);
    // 40–250 Hz, using the actual context sample rate rather than fixed bins.
    const binHz = this.ctx.sampleRate / this.stageAnalyser.fftSize;
    const first = Math.max(1, Math.ceil(40 / binHz));
    const last = Math.min(this.stageSpectrum.length - 1, Math.floor(250 / binHz));
    for (let i = first; i <= last; i++) result.bass += this.stageSpectrum[i]! / 255;
    result.bass = last >= first ? result.bass / (last - first + 1) * result.level : 0;
    return result;
  }

  contextAt(stamp = performance.now()) {
    if (!this.ctx) return 0;
    const ts = this.ctx.getOutputTimestamp?.();
    if (ts && typeof ts.contextTime === "number" && ts.contextTime > 0 && typeof ts.performanceTime === "number" && ts.performanceTime > 0) {
      return ts.contextTime + (stamp - ts.performanceTime) / 1000;
    }
    return this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0) + (stamp - performance.now()) / 1000;
  }

  songAt(stamp = performance.now()) {
    return (this.contextAt(stamp) - this.origin) * this.speed;
  }

  // Project the original contact into audible song time exactly once.
  // Device offsets belong to Judge. The monitor still plays immediately.
  inputAt(event?: InputTime) {
    const stamp = inputStamp(event, this.acceptingInputSince);
    return stamp === null ? null : this.songAt(stamp);
  }

  track(source: AudioScheduledSourceNode, gain: GainNode, start = 0,
    links: AudioNode[] = [], layers: AudioScheduledSourceNode[] = []) {
    const voice: Voice = {
      source,
      gain,
      stopped: false,
      stop: () => {
        if (voice.stopped || !this.ctx) return;
        voice.stopped = true;
        try {
          const now = this.ctx.currentTime;
          if (gain.gain.cancelAndHoldAtTime) gain.gain.cancelAndHoldAtTime(now);
          else gain.gain.cancelScheduledValues(now);
          // Do not let the scheduler's upcoming hits leak through a stop fade.
          if (start > now) gain.gain.setValueAtTime(0, now);
          else gain.gain.setTargetAtTime(0.0001, now, 0.012);
          source.stop(now + 0.05);
          for (const node of layers) node.stop(now + 0.05);
        } catch {
          /* already stopped */
        }
      },
    };
    this.nodes.add(voice);
    source.onended = () => {
      this.nodes.delete(voice);
      try {
        source.disconnect();
        gain.disconnect();
        for (const node of layers) node.disconnect();
        for (const node of links) node.disconnect();
      } catch {
        /* noop */
      }
    };
    return voice;
  }

  tone(
    type: Instrument,
    pitch: number,
    velocity = 90,
    at?: number,
    duration = 0.3,
    level = 1,
    destination?: AudioNode,
    age = 0,
  ) {
    const ctx = this.ctx!;
    const start = Math.max(ctx.currentTime, at ?? ctx.currentTime);
    const dest = destination || this.buses.backing || this.master!;
    if (type === "drums") return this.drum(pitch, velocity, start, level, dest);

    // Isolated pitch review and reward cues keep one clean oscillator.
    // An on-stage guide, including autoplay, uses the musician's full tone.
    const stage = dest !== this.buses.crowd && (this.running || dest !== this.buses.guide);
    this.tones ??= new BandTone(ctx);
    const note = this.tones.note(ctx, type, pitch, velocity, start, duration, level, age, stage ? this.noise : null);
    if (stage) this.mix.route(ctx, note.gain, dest, stagePan[type]);
    else note.gain.connect(dest);
    const voice = this.track(note.source, note.gain, start, note.links, note.layers);
    note.source.start(start);
    note.source.stop(note.end + .01);
    return voice;
  }

  private kitSample(key: string) {
    const ctx = this.ctx!;
    let sample = this.drums.get(key);
    if (!sample) {
      const pcm = renderKit(key, ctx.sampleRate);
      sample = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
      sample.getChannelData(0).set(pcm);
      this.drums.set(key, sample);
    }
    return sample;
  }

  private drum(pitch: number, velocity: number, start: number, level: number, destination: AudioNode) {
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    // A guide over a recording is a short timing cue, never a second kit.
    if (this.guideTap && destination === this.buses.guide) {
      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 8000;
      filter.Q.value = .55;
      source.buffer = this.noise;
      gain.gain.setValueAtTime(.18 * level * velocity / 127, start);
      gain.gain.exponentialRampToValueAtTime(.0001, start + .075);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(destination);
      const voice = this.track(source, gain, start, [filter]);
      source.start(start);
      source.stop(start + .085);
      return voice;
    }

    const hit = kitHit(pitch, velocity);
    source.buffer = this.kitSample(hit.key);
    source.playbackRate.value = hit.rate;
    gain.gain.value = hit.level * level;
    source.connect(gain);
    this.mix.route(ctx, gain, destination, hit.pan);
    const voice = this.track(source, gain, start);
    // The scheduler can run 120 ms ahead. Close the old hat at the new
    // strike, keeping the monitor and accompaniment independent.
    if (hit.hat) {
      const open = this.hats.get(destination);
      if (open) {
        open.gain.gain.setTargetAtTime(0, start, .008);
        open.source.stop(start + .04);
        this.hats.delete(destination);
      }
      if (hit.hat === "open") {
        this.hats.set(destination, voice);
        const ended = source.onended;
        source.onended = event => {
          if (this.hats.get(destination) === voice) this.hats.delete(destination);
          ended?.call(source, event);
        };
      }
    }
    source.start(start);
    return voice;
  }

  click(at: number, accent = false) {
    if (!this.ctx || !this.master) return;
    const start = Math.max(at, this.ctx.currentTime);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = accent ? 1400 : 1000;
    gain.gain.setValueAtTime(0.15, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.045);
    osc.connect(gain);
    gain.connect(this.master);
    const voice = this.track(osc, gain, start);
    osc.start(start);
    osc.stop(start + 0.05);
    return voice;
  }

  hitSfx(grade: Grade) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const ctx = this.ctx;
    const start = ctx.currentTime;
    if (grade === "perfect" || grade === "great") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = grade === "perfect" ? 1800 : 1400;
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.035);
      osc.connect(gain);
      gain.connect(this.buses.monitor || this.master!);
      this.track(osc, gain);
      osc.start(start);
      osc.stop(start + 0.04);
    } else if (grade === "miss" || grade === "extra" || grade === "release") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(120, start);
      osc.frequency.exponentialRampToValueAtTime(50, start + 0.08);
      gain.gain.setValueAtTime(0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
      osc.connect(gain);
      gain.connect(this.buses.monitor || this.master!);
      this.track(osc, gain);
      osc.start(start);
      osc.stop(start + 0.1);
    }
  }

  // The same floorboards heard backstage, now under the audience. Keep
  // them on the live engine so pause, mute and the count-in cut the tail.
  crowdStomp(room: string, velocity: number, at?: number) {
    const ctx = this.ctx;
    const bus = this.buses.crowd;
    if (!ctx || ctx.state !== "running" || !bus || !this.crowdLevel || !this.volume || !Number.isFinite(velocity)) return;
    if (this.stomp?.room !== room || this.stomp.buffer.sampleRate !== ctx.sampleRate) {
      this.stomp = { room, buffer: knockBuffer(ctx, room, true) };
    }
    const src = ctx.createBufferSource();
    src.buffer = this.stomp.buffer;
    const gain = ctx.createGain();
    gain.gain.value = .6 + .7 * Math.max(0, Math.min(127, velocity)) / 127;
    src.connect(gain);
    gain.connect(bus);
    const start = Math.max(ctx.currentTime, at ?? ctx.currentTime);
    this.track(src, gain, start);
    src.start(start);
  }

  // Only four contacts per response. Schedule the entire reply against
  // the transport so a slow frame cannot shift the audible beat.
  clapAlong(beats: readonly number[], seek = 0) {
    if (!this.running) return;
    beats.forEach((time, i) => {
      if (time >= seek) this.crowdClap(i, this.origin + time / this.speed);
    });
  }

  crowdClap(index: number, at: number) {
    const ctx = this.ctx, bus = this.buses.crowd;
    if (!ctx || ctx.state !== "running" || !bus || !this.crowdLevel || !this.volume ||
        !Number.isFinite(at) || at < ctx.currentTime - .07) return;
    const src = ctx.createBufferSource();
    const variant = index % 2;
    src.buffer = this.hands[variant] ??= handclapBuffer(ctx, variant);
    const gain = ctx.createGain();
    gain.gain.value = index === 3 ? .65 : .52;
    src.connect(gain);
    gain.connect(bus);
    this.track(src, gain, at);
    src.start(at);
  }

  crowdCheer(duration: number, intensity: number, at?: number) {
    const bus = this.buses.crowd;
    if (!this.ctx || this.ctx.state !== "running" || !this.noise || !bus || this.crowdLevel === 0 || this.volume === 0
      || !Number.isFinite(duration) || !Number.isFinite(intensity) || intensity <= 0) return;
    const ctx = this.ctx;
    const start = Math.max(ctx.currentTime, at ?? ctx.currentTime);
    let span = Math.min(2.25, Math.max(0.45, duration));
    const strength = Math.min(1, intensity);
    if (this.activeCrowd && start < this.activeCrowd.until) {
      if (this.activeCrowd.strength >= strength) return;
      // Several players can earn milestones together. Let the strongest
      // audience reaction take over, with a short fade on the existing voice.
      this.activeCrowd.voice.stop();
    }

    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    let offset = 0;
    let filter: BiquadFilterNode | undefined;
    if (this.audience) {
      // A good phrase gets the scattered clapping near the tail. A streak
      // gets the swell, and Overdrive gets the full attack and a longer tail.
      offset = strength < 0.3 ? 2.08 : strength < 0.7 ? 0.47 : 0;
      span = Math.min(this.audience.duration - offset, span * (strength >= 0.7 ? 2.3 : 1.65));
      src.buffer = this.audience;
      const amp = 0.64 * strength;
      gain.gain.linearRampToValueAtTime(amp, start + 0.07);
      gain.gain.setValueAtTime(amp, start + span * 0.58);
      gain.gain.linearRampToValueAtTime(0, start + span);
      src.connect(gain);
    } else {
      src.buffer = this.noise;
      src.loop = true;
      src.playbackRate.value = 0.88 + strength * 0.14;
      filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(620, start);
      filter.frequency.exponentialRampToValueAtTime(1260, start + span * 0.26);
      filter.frequency.exponentialRampToValueAtTime(560, start + span);
      filter.Q.value = 0.85;
      const amp = 0.15 * strength;
      gain.gain.exponentialRampToValueAtTime(amp, start + span * 0.16);
      gain.gain.exponentialRampToValueAtTime(amp * 0.53, start + span * 0.32);
      gain.gain.exponentialRampToValueAtTime(amp * 0.78, start + span * 0.43);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + span);
      src.connect(filter);
      filter.connect(gain);
    }
    gain.connect(bus);

    const voice = this.track(src, gain, start, filter ? [filter] : []);
    const until = start + span + 0.05;
    this.activeCrowd = { voice, until, strength };
    const ended = src.onended;
    src.onended = (event) => {
      if (this.activeCrowd?.voice === voice) this.activeCrowd = null;
      ended?.call(src, event);
    };
    src.start(start, offset);
    src.stop(until);
  }

  // Echo the first rehearsal's E–G hook. The stadium ending lifts the
  // third to G♯, as in the closing chord of Last Light. Use the audience
  // bus so Calm, crowd level and the normal stop envelopes all apply.
  encoreSting(platinum: boolean) {
    const bus = this.buses.crowd;
    if (!this.ctx || this.ctx.state !== "running" || !bus || !this.crowdLevel || !this.volume) return;
    const start = this.ctx.currentTime + 0.12;
    const pitches = platinum ? [64, 67, 71, 76, 80, 83, 88] : [64, 67, 71, 76];
    pitches.forEach((pitch, i) => {
      const resolution = i === pitches.length - 1;
      this.tone("keys", pitch, resolution ? 97 : 84, start + i * 0.12, resolution ? 0.73 : 0.23, 0.6, bus);
    });
    if (platinum) this.tone("bass", 40, 92, start + 0.48, 1, 0.55, bus);
  }

  overdriveSting() {
    if (!this.ctx || this.ctx.state !== "running") return;
    const ctx = this.ctx;
    const start = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220, start);
    osc.frequency.exponentialRampToValueAtTime(880, start + 0.4);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1200, start);
    filter.frequency.exponentialRampToValueAtTime(5000, start + 0.4);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.25, start + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master!);

    this.track(osc, gain, start, [filter]);
    osc.start(start);
    osc.stop(start + 0.6);
  }

  async begin(opts: {
    song: Song;
    players: Player[];
    speed: number;
    seek?: number;
    end?: number;
    countIn?: boolean;
    guide?: boolean;
    demo?: boolean;
    metronome?: boolean;
    backingBuffer?: AudioBuffer;
    stemBuffers?: Partial<Record<Instrument, AudioBuffer>>;
    stemMix?: StemMix;
    venueId?: string;
    /** Captured monitor and audience events, on the same clock as the band. */
    replayEvents?: readonly Event[];
  }) {
    this.stop();
    const ticket = this.generation;
    await this.init();
    if (ticket !== this.generation) return;
    const { song, players, speed } = opts;
    if (!Number.isFinite(speed) || speed < 0.5 || speed > 1.25) throw new Error("Choose a tempo from 50% to 125%.");
    const seek = opts.seek ?? 0;
    const end = opts.end ?? song.duration;
    const countIn = opts.countIn !== false;
    this.speed = speed;
    this.song = song;
    this.guideTap = !!(opts.backingBuffer || Object.keys(opts.stemBuffers ?? {}).length || song.matching === "rhythm");
    if (opts.venueId && !this.guideTap) this.mix.open(this.ctx!, this.master!, opts.venueId);
    const beat = 60 / tempoAt(song, seek);
    const pre = countIn ? (4 * beat) / speed : opts.replayEvents ? 0 : 0.12;
    this.origin = this.ctx!.currentTime + 0.12 + pre - seek / speed;
    this.events = [];
    if (countIn) for (let i = 4; i > 0; i--) this.events.push({ time: seek - i * beat, click: true, accent: i === 4 });
    else if (seek < 0) {
      // A pause can freeze the opening count-in. Resume its remaining beats on
      // the same song timeline, without inserting another four-beat lead-in.
      for (let i = 4; i > 0; i--) {
        const time = -i * beat;
        if (time >= seek - 1e-6) this.events.push({ time, click: true, accent: i === 4 });
      }
    }
    if (opts.metronome) {
      for (const b of song.beats) if (b.time >= Math.max(0, seek) && b.time < end) this.events.push({ time: b.time, click: true, accent: b.bar });
    }
    const stems = Object.entries(opts.stemBuffers ?? {}) as [Instrument, AudioBuffer][];
    this.stemTracks = stems.map(([kind]) => kind);
    // Stem and original modes are mutually exclusive, even for a partial set.
    const recordings: [Instrument | null, AudioBuffer][] = stems.length ? stems : opts.backingBuffer ? [[null, opts.backingBuffer]] : [];
    if (recordings.length && speed !== 1) {
      const audioOffset = song.audioOffset ?? 0;
      const chartStart = Math.max(0, seek, audioOffset);
      const rate = recordings[0]![1].sampleRate;
      if (recordings.some(([, buffer]) => buffer.sampleRate !== rate)) throw new Error("Recording sample rates must match. Reimport the song to prepare aligned audio.");
      const processor = new PitchStretch(recordings.map(([, buffer]) =>
        Array.from({ length: buffer.numberOfChannels }, (_, channel) => buffer.getChannelData(channel))),
      rate, speed, chartStart - audioOffset, Math.max(0, end - chartStart));
      const gains = recordings.map(([kind]) => {
        const gain = this.ctx!.createGain();
        gain.gain.value = kind ? stemGain(opts.stemMix ?? defaultStemMix(), kind, this.stemTracks) : 1;
        gain.connect(this.buses.backing!);
        if (kind) this.stemGains.set(kind, gain);
        return gain;
      });
      this.stretched = { processor, gains, start: this.origin + chartStart / speed };
    }
    for (const [kind, buffer] of speed === 1 ? recordings : []) {
      // audioOffset is where buffer sample zero sits on the chart timeline.
      // Buffer offsets/durations stay in source seconds; playbackRate handles speed.
      const audioOffset = song.audioOffset ?? 0;
      const chartStart = Math.max(0, seek, audioOffset);
      const offset = chartStart - audioOffset;
      const duration = Math.min(buffer.duration - offset, end - chartStart);
      if (duration > 0) {
        const source = this.ctx!.createBufferSource();
        const gain = this.ctx!.createGain();
        source.buffer = buffer;
        source.playbackRate.value = speed;
        gain.gain.value = kind ? stemGain(opts.stemMix ?? defaultStemMix(), kind, stems.map(([track]) => track)) : 1;
        if (kind) this.stemGains.set(kind, gain);
        source.connect(gain);
        gain.connect(this.buses.backing!);
        this.track(source, gain, this.origin + chartStart / speed);
        this.backingSource = source;
        const ended = source.onended;
        source.onended = (event) => {
          if (this.backingSource === source) this.backingSource = null;
          if (kind && this.stemGains.get(kind) === gain) this.stemGains.delete(kind);
          ended?.call(source, event);
        };
        source.start(this.origin + chartStart / speed, offset, duration);
      }
    }
    const enabled = new Set(players.filter((p) => p.enabled).map((p) => sourceForSafe(song, p).id));
    const guideOnsets = new Set<number>();
    for (const part of song.parts) {
      const selected = enabled.has(part.id);
      if (recordings.length || song.matching === "rhythm") {
        // A recording already contains the full arrangement. Rhythm placeholder
        // pitches must never become a synthesized melody over that recording.
        if (selected && (opts.guide || opts.demo)) {
          for (const n of part.notes) {
            if (n.time >= seek - 1e-6 && n.time < end && !guideOnsets.has(n.time)) {
              guideOnsets.add(n.time);
              this.events.push({ time: n.time, type: "drums", pitch: 42, velocity: 65, duration: 0.06,
                level: 0.24, destination: this.buses.guide });
            }
          }
        }
        continue;
      }
      if (selected && !opts.guide && !opts.demo) continue;
      const player = players.find((p) => p.enabled && sourceForSafe(song, p).id === part.id);
      const type = (player?.type || part.type) as Instrument;
      const destination = selected ? this.buses.guide : this.buses.backing;
      for (const n of part.notes) {
        // A replay can jump into the middle of a sustained backing chord.
        const time = opts.replayEvents && type !== "drums" && n.time + n.duration > seek
          ? Math.max(n.time, seek) : n.time;
        if (time >= seek - 1e-6 && time < end) {
          this.events.push({
            ...n,
            time,
            age: (time - n.time) / speed,
            type,
            destination,
            level: selected ? 0.42 : 0.65,
            duration: Math.min(n.duration - (time - n.time), end - time) / speed,
          });
        }
      }
    }
    if (opts.replayEvents) for (const event of opts.replayEvents) this.events.push(event);
    this.events.sort((a, b) => a.time - b.time);
    this.cursor = 0;
    this.acceptingInputSince = performance.now();
    this.running = true;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), 25);
  }

  schedule() {
    if (!this.running || !this.ctx) return;
    this.scheduleRecording();
    const until = (this.ctx.currentTime + 0.12 - this.origin) * this.speed;
    while (this.cursor < this.events.length && this.events[this.cursor]!.time <= until) {
      const e = this.events[this.cursor++]!;
      const at = this.origin + e.time / this.speed;
      if (at < this.ctx.currentTime - 0.07) continue;
      if (e.cheer) this.crowdCheer(e.cheer.duration, e.cheer.intensity, at);
      else if (e.clap != null) this.crowdClap(e.clap, at);
      else if (e.stomp) this.crowdStomp(e.stomp.room, e.stomp.velocity, at);
      else if (e.click) this.click(at, e.accent);
      else if (e.type != null && e.pitch != null) {
        if (e.age) this.tone(e.type, e.pitch, e.velocity, at, e.duration, e.level, e.destination, e.age);
        else this.tone(e.type, e.pitch, e.velocity, at, e.duration, e.level, e.destination);
      }
    }
  }

  private scheduleRecording() {
    const playback = this.stretched, ctx = this.ctx;
    if (!playback || !ctx) return;
    const { processor, start, gains } = playback;
    // A background/main-thread stall must not replay old audio late.
    if (start + processor.cursor / processor.sampleRate < ctx.currentTime - 0.05) {
      processor.skipTo((ctx.currentTime + 0.025 - start) * processor.sampleRate);
    }
    // Queue one block immediately, even during count-in, then keep a short
    // lookahead. No song-sized stretched copy or per-song processing cache.
    while (processor.cursor === 0 || start + processor.cursor / processor.sampleRate < ctx.currentTime + 0.35) {
      const block = processor.render();
      if (!block) break;
      for (let t = 0; t < block.tracks.length; t++) {
        const channels = block.tracks[t]!;
        if (!channels[0]?.length) continue;
        const buffer = ctx.createBuffer(channels.length, channels[0].length, processor.sampleRate);
        channels.forEach((data, channel) => buffer.copyToChannel(data as Float32Array<ArrayBuffer>, channel));
        const source = ctx.createBufferSource(), envelope = ctx.createGain();
        source.buffer = buffer;
        // Natural playback rate preserves the frequencies in each grain.
        source.connect(envelope);
        envelope.connect(gains[t]!);
        this.track(source, envelope, start + block.start / processor.sampleRate);
        this.backingSource = source;
        const ended = source.onended;
        source.onended = event => {
          if (this.backingSource === source) this.backingSource = null;
          ended?.call(source, event);
        };
        source.start(start + block.start / processor.sampleRate);
      }
    }
  }

  stop(ringOut = false) {
    this.generation++;
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.ctx) this.mix.close(this.ctx, ringOut);
    this.hats.clear();
    this.guideTap = false;
    for (const n of [...this.nodes]) n.stop();
    this.activeCrowd = null;
    const oldGains = this.stretched?.gains;
    this.stretched = null;
    // Let the existing stop envelopes finish before disconnecting shared buses.
    if (oldGains) setTimeout(() => oldGains.forEach(gain => gain.disconnect()), 70);
    this.backingSource = null;
    this.stemGains.clear();
    this.stemTracks = [];
    this.monitorVoices.clear();
  }

  monitor(token: string, type: Instrument, pitch: number, velocity: number, duration = 1) {
    if (!this.ctx || this.ctx.state !== "running") return;
    this.release(token);
    const v = this.tone(type, pitch, velocity, this.ctx.currentTime, duration, 0.85, this.buses.monitor);
    if (type !== "drums") {
      this.monitorVoices.set(token, v);
      // Evict the token when the voice ends naturally, not only on release().
      const ended = v.source.onended;
      v.source.onended = (ev) => {
        if (this.monitorVoices.get(token) === v) this.monitorVoices.delete(token);
        ended?.call(v.source, ev);
      };
    }
  }

  release(token: string) {
    const v = this.monitorVoices.get(token);
    if (v) {
      v.stop();
      this.monitorVoices.delete(token);
    }
  }
}
