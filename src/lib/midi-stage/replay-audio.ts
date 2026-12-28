import { AudioEngine } from "./audio";
import type { StemMix } from "./stem-mix";
import type { Instrument, Note, Player, Song } from "./types";

/** Note times and lengths are chart seconds. Crowd tails are wall-clock seconds. */
export type ReplayNote = Pick<Note, "time" | "duration" | "pitch" | "velocity"> & {
  id: Instrument;
  instrument?: Instrument;
};
export type ReplayCheer = { time: number; duration: number; intensity: number };

type Backing = {
  backingBuffer?: AudioBuffer;
  stemBuffers?: Partial<Record<Instrument, AudioBuffer>>;
};

export type ReplayAudioOptions = Backing & {
  song: Song;
  players: Player[];
  speed: number;
  notes: readonly ReplayNote[];
  cheers?: readonly ReplayCheer[];
  claps?: readonly number[];
  stomps?: readonly { time: number; room: string; velocity: number }[];
  volume: number;
  venueId?: string;
  crowd: number;
  stemMix?: StemMix;
  loadBacking?: () => Promise<Backing>;
};

function eventsForSeek(opts: ReplayAudioOptions, seek: number, monitor: AudioNode) {
  const events: AudioEngine["events"] = [];
  const end = opts.song.duration;
  const enabled = new Set(opts.players.filter(p => p.enabled).map(p => p.id));
  const rhythm = opts.song.matching === "rhythm";
  for (const note of opts.notes) {
    if (!enabled.has(note.id) || note.time >= end) continue;
    const type = rhythm ? "drums" : note.instrument ?? note.id;
    const onset = Math.max(0, note.time);
    const release = Math.min(end, note.time + note.duration);
    // Keep an early attack on beat one. Later seeks resume ringing notes
    // for only the time remaining, without retriggering past drum hits.
    if (onset < seek && (type === "drums" || release <= seek)) continue;
    const time = Math.max(seek, onset);
    events.push({
      time, type, pitch: rhythm ? 42 : note.pitch, velocity: note.velocity, age: (time - onset) / opts.speed,
      duration: Math.max(0.001, (release - time) / opts.speed),
      destination: monitor, level: 0.85,
    });
  }
  for (const cue of opts.cheers ?? []) {
    if (cue.time >= seek && cue.time < end) events.push({ time: cue.time, cheer: cue });
  }
  opts.claps?.forEach((time, index) => {
    if (time >= seek && time < end) events.push({ time, clap: index % 4 });
  });
  for (const tap of opts.stomps ?? []) {
    if (tap.time >= seek && tap.time < end) events.push({ time: tap.time, stomp: tap });
  }
  return events;
}

/** Owns one private Web Audio transport for the lifetime of the viewer.
 * The captured monitor events and backing share its scheduler and clock. */
export class ReplayAudio {
  private readonly engine = new AudioEngine();
  private options: ReplayAudioOptions | null;
  private backing?: Promise<Backing>;
  private offset = 0;
  private ticket = 0;

  constructor(options: ReplayAudioOptions) {
    this.options = options;
    this.setVolume(options.volume);
    this.setCrowdLevel(options.crowd);
  }

  setVolume(level: number) {
    this.engine.setVolume(level);
  }

  setCrowdLevel(level: number) {
    this.engine.setCrowdLevel(level);
  }

  readStageEnergy() {
    return this.engine.readStageEnergy();
  }

  async play(from = this.offset) {
    const opts = this.options;
    if (!opts) return;
    const ticket = ++this.ticket;
    const { song, players, speed, stemMix } = opts;
    this.engine.stop();
    this.offset = Number.isFinite(from) ? Math.min(song.duration, Math.max(0, from)) : 0;
    if (this.offset === song.duration) return;
    try {
      // Unlock synchronously in the play gesture before touching IndexedDB.
      await this.engine.init();
      if (ticket !== this.ticket) return;
      let { backingBuffer, stemBuffers } = opts;
      if (song.audioAssetId && opts.loadBacking && !backingBuffer && !stemBuffers) {
        this.backing ??= opts.loadBacking().catch(error => {
          this.backing = undefined;
          throw error;
        });
        ({ backingBuffer, stemBuffers } = await this.backing);
        if (ticket !== this.ticket) return;
      }
      if (song.audioAssetId && !backingBuffer && !Object.keys(stemBuffers ?? {}).length) {
        this.backing = undefined;
        throw new Error("The backing track is missing. Reimport this song to hear the replay.");
      }
      await this.engine.begin({
        song, players, speed, backingBuffer, stemBuffers, stemMix, seek: this.offset, countIn: false, venueId: opts.venueId,
        replayEvents: eventsForSeek(opts, this.offset, this.engine.buses.monitor),
      });
    } catch (error) {
      if (ticket !== this.ticket) return;
      this.engine.stop();
      throw error;
    }
  }

  position() {
    if (!this.engine.running || !this.options) return this.offset;
    const t = Math.max(this.offset, this.engine.songAt());
    if (t < this.options.song.duration) return t;
    this.engine.stop();
    this.offset = this.options.song.duration;
    return this.offset;
  }

  pause() {
    this.ticket++;
    this.offset = this.position();
    this.engine.stop();
    return this.offset;
  }

  dispose() {
    if (!this.options) return;
    this.pause();
    this.options = null;
    this.backing = undefined;
    this.engine.events = [];
    this.engine.song = null;
    void this.engine.ctx?.close().catch(() => {});
  }
}
