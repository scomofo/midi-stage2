export const INSTRUMENTS = ["drums", "keys", "guitar", "bass"] as const;
export type Instrument = (typeof INSTRUMENTS)[number];

export type Grade = "perfect" | "great" | "good" | "miss" | "extra" | "release";

/** Arcade button index, not a physical guitar string or fret position. */
export type ArcadeFret = 0 | 1 | 2 | 3 | 4;

export type GuitarPosition = { string: 1 | 2 | 3 | 4 | 5 | 6; fret: number };

export type Note = {
  time: number;
  duration: number;
  pitch: number;
  velocity: number;
  /** Optional 0–1 model confidence retained for generated/imported drafts. */
  confidence?: number;
  arcadeFret?: ArcadeFret;
  /** Authored physical string and fret, never inferred from pitch alone. */
  guitarPosition?: GuitarPosition;
};

export type Part = {
  id: string;
  name: string;
  type: Instrument;
  channel: number;
  notes: Note[];
};

export type Harmony = {
  time: number;
  duration: number;
  name: string;
  roman: string;
};

export type Song = {
  id: string;
  name: string;
  subtitle: string;
  tag: string;
  bpm: number;
  duration: number;
  original: boolean;
  parts: Part[];
  beats: { time: number; bar: boolean }[];
  sections: { time: number; name: string }[];
  harmony?: Harmony[];
  /** Disambiguates best scores and rehearsals without multiplying tour credit. */
  variation?: string;
  /** Omitted on the original edition of a score. */
  arrangementVersion?: 2;
  arrangement?: string;
  arrangementDescription?: string;
  key?: string;
  /** Rhythm charts accept any MIDI pitch on a single tap lane. Omitted means pitch matching. */
  matching?: "pitch" | "rhythm";
  /** Explicitly authored guitar gameplay; never inferred from MIDI pitch. */
  guitarMode?: "strings" | "fret-strum";
  /** Open-string MIDI pitches from low string 6 to high string 1. Defaults to standard tuning. */
  guitarTuning?: readonly number[];
  /** Browser-local audio asset to decode before starting this song. */
  audioAssetId?: string;
  /** Backing-track start time on the chart timeline, in seconds. */
  audioOffset?: number;
  /** Original backing audio file name (shared chart imports). */
  audioName?: string;
  /** Normalized tempo map (shared chart imports). Always constant in v1; the engine plays `bpm`. */
  tempoMap?: { time: number; bpm: number }[];
  art: "open" | "circuit" | "hours" | "voltage" | "rehearsal";
};

export type Lane = {
  name: string;
  short: string;
  pitch: number;
  pc: number;
  color: string;
  notes?: number[];
  any?: boolean;
  guitarString?: GuitarPosition["string"];
};

export type ChartNote = Note & {
  id: number;
  lane: number;
  /** Longer tail available to separate physical pitches sharing one lane. */
  pitchedDuration?: number;
  chord?: boolean;
  name?: string;
  roman?: string;
  lanes?: number[];
  pitches?: number[];
  state: 0 | 1 | 2;
  hold: "held" | "complete" | "broken" | "paused" | null;
  grade?: Grade;
  hitAt?: number;
  token?: string;
  holdMultiplier?: number;
};

export type Chart = {
  lanes: Lane[];
  notes: ChartNote[];
};

export type Player = {
  id: Instrument;
  type: Instrument;
  label: string;
  enabled: boolean;
  source: Instrument;
};

export type JudgeStats = {
  score: number;
  combo: number;
  maxCombo: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  extra: number;
  holdBreaks: number;
  holds: number;
  weight: number;
  offsets: number[];
};

export type JudgeResult = {
  grade: Grade;
  note?: ChartNote;
  lane?: number;
  delta: number;
  score?: number;
};

export type Status = "ready" | "starting" | "playing" | "paused";

export type Difficulty = "chill" | "standard" | "expert";

export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  kind: "spark" | "impact" | "float";
  player: Instrument;
  lane?: number;
  text?: string;
};

export type Flash = {
  player: Instrument;
  lane: number;
  until: number;
  kind?: "hit" | "press" | "miss" | "extra";
};

export type Callout = {
  player: Instrument;
  grade: Grade;
  delta: number;
  until: number;
  text: string;
};
