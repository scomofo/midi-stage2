import { AudioEngine } from "./audio";
import type { StemMix } from "./stem-mix";
import type { Instrument, Note, Player, Song } from "./types";

/** Note times and lengths are chart seconds. Crowd tails are wall-clock seconds. */
export type ReplayNote = Pick<Note, "time" | "duration" | "pitch" | "velocity"> & {
  id: Instrument;
  instrument?: Instrument;
};
export type ReplayCheer = { time: number; duration: number; intensity: number };

export type Backing = {
  backingBuffer?: AudioBuffer;
  stemBuffers?: Partial<Record<Instrument, AudioBuffer>>;
};

type ReplayTrack = {
  song: Song;
  speed: number;
  notes: readonly ReplayNote[];
  cheers?: readonly ReplayCheer[];
  claps?: readonly number[];
  stomps?: readonly { time: number; room: string; velocity: number }[];
  stemMix?: StemMix;
};

// Films with real recordings need each chapter's own tempo, mix and audio
// offset. The segment lasts through its intermission, in film seconds.
export type ReplaySegment = ReplayTrack & {
  start: number;
  end: number;
  loadBacking?: (isCurrent: () => boolean) => Promise<Backing>;
};

export type ReplayAudioOptions = ReplayTrack & Backing & {
  players: Player[];
  volume: number;
  venueId?: string;
  crowd: number;
  clapEnabled?: boolean;
  segments?: readonly ReplaySegment[];
  loadBacking?: () => Promise<Backing>;
};

function eventsForSeek(opts: ReplayTrack, { players, clapEnabled }: ReplayAudioOptions,
  seek: number, monitor: AudioNode, crowdEnd: number) {
  const events: AudioEngine["events"] = [];
  const end = opts.song.duration;
  const enabled = new Set(players.filter(p => p.enabled).map(p => p.id));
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
    if (cue.time >= seek && cue.time < crowdEnd) events.push({ time: cue.time, cheer: cue });
  }
  if (clapEnabled !== false) opts.claps?.forEach((time, index) => {
    if (time >= seek && time < end) events.push({ time, clap: index % 4 });
  });
  for (const tap of opts.stomps ?? []) {
    if (tap.time >= seek && tap.time < crowdEnd) events.push({ time: tap.time, stomp: tap });
  }
  return events;
}

/** Owns one private Web Audio transport for the lifetime of the viewer.
 * The captured monitor events and backing share its scheduler and clock. */
export class ReplayAudio {
  private readonly engine = new AudioEngine();
  private options: ReplayAudioOptions | null;
  private backing?: Promise<Backing>;
  private segment?: ReplaySegment;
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

  get segmentEnd() {
    return this.segment?.end ?? this.options?.song.duration ?? 0;
  }

  async play(from = this.offset) {
    const opts = this.options;
    if (!opts) return;
    const ticket = ++this.ticket;
    this.engine.stop();
    this.offset = Number.isFinite(from) ? Math.min(opts.song.duration, Math.max(0, from)) : 0;
    if (this.offset === opts.song.duration) return;
    const segment = opts.segments?.find(s => this.offset >= s.start && this.offset < s.end);
    this.segment = segment;
    const { song, speed, stemMix } = segment ?? opts;
    const seek = segment ? (this.offset - segment.start) * speed : this.offset;
    const crowdEnd = segment ? (segment.end - segment.start) * speed : song.duration;
    try {
      // Unlock synchronously in the play gesture before touching IndexedDB.
      await this.engine.init();
      if (ticket !== this.ticket) return;
      let { backingBuffer, stemBuffers }: Backing = segment ? {} : opts;
      const needsBacking = song.audioAssetId && seek < song.duration;
      if (needsBacking && segment?.loadBacking) {
        // The app caches only the current song. Never share a decode promise
        // with another chapter, or publish its buffers after a seek or close.
        ({ backingBuffer, stemBuffers } = await segment.loadBacking(() => ticket === this.ticket));
        if (ticket !== this.ticket) return;
      } else if (needsBacking && !segment && opts.loadBacking && !backingBuffer && !stemBuffers) {
        this.backing ??= opts.loadBacking().catch(error => {
          this.backing = undefined;
          throw error;
        });
        ({ backingBuffer, stemBuffers } = await this.backing);
        if (ticket !== this.ticket) return;
      }
      if (needsBacking && !backingBuffer && !Object.keys(stemBuffers ?? {}).length) {
        this.backing = undefined;
        throw new Error("The backing track is missing. Reimport this song to hear the replay.");
      }
      await this.engine.begin({
        song, players: opts.players, speed, backingBuffer, stemBuffers, stemMix, seek, countIn: false, venueId: opts.venueId,
        replayEvents: eventsForSeek(segment ?? opts, opts, seek, this.engine.buses.monitor, crowdEnd),
      });
    } catch (error) {
      if (ticket !== this.ticket) return;
      this.engine.stop();
      throw error;
    }
  }

  position() {
    if (!this.engine.running || !this.options) return this.offset;
    const local = this.engine.songAt();
    const t = this.segment ? this.segment.start + local / this.segment.speed : local;
    if (t < this.segmentEnd) return Math.max(this.offset, t);
    this.engine.stop();
    this.offset = this.segmentEnd;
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
    this.segment = undefined;
    this.backing = undefined;
    this.engine.events = [];
    this.engine.song = null;
    void this.engine.ctx?.close().catch(() => {});
  }
}
