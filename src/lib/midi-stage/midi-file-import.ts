import { parseMidi, type MidiEvent } from "midi-file";
import { CHART_SCHEMA, MAX_MAP_POINTS, validateSharedChart, type SharedChart, type SharedNote, type SharedSection } from "./chart-format";
import { DRUMS } from "./engine";
import { INSTRUMENTS, type Instrument } from "./types";

const MAX_BYTES = 4 * 1024 * 1024;
const MAX_EVENTS = 200000;
const MAX_NOTES = 60000;
const MAX_SECONDS = 3600;
const MAX_SECTIONS = 512;
const TIME_EPSILON = 1e-9;
const DRUM_PITCHES = new Set(DRUMS.flatMap((lane) => lane.notes ?? []));

export class MidiFileImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MidiFileImportError";
  }
}

function fail(message: string): never {
  throw new MidiFileImportError(message);
}

/** Bound the parser's work and reject truncated events before handing it bytes. */
function checkStructure(data: Uint8Array) {
  if (!(data instanceof Uint8Array) || data.length < 14) fail("This is not a complete MIDI file.");
  if (data.length > MAX_BYTES) fail("MIDI files must be 4 MB or smaller.");
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const tag = (offset: number) => String.fromCharCode(...data.subarray(offset, offset + 4));
  if (tag(0) !== "MThd") fail("Choose a Standard MIDI file (.mid or .midi).");
  const headerLength = view.getUint32(4);
  if (headerLength < 6 || headerLength > data.length - 8) fail("The MIDI header is incomplete.");
  const format = view.getUint16(8);
  if (format === 2) fail("MIDI format 2 contains independent sequences. Export a format 0 or 1 MIDI file instead.");
  if (format !== 0 && format !== 1) fail("Only MIDI format 0 and 1 files are supported.");
  const trackCount = view.getUint16(10);
  if (trackCount < 1 || trackCount > 256 || (format === 0 && trackCount !== 1)) fail("The MIDI file must contain 1–256 valid tracks.");
  const division = view.getUint16(12);
  if (division & 0x8000) fail("SMPTE-timed MIDI is not supported. Export with ticks per quarter note instead.");
  if (!division) fail("The MIDI file has an invalid timing resolution.");

  let offset = 8 + headerLength;
  let eventCount = 0;
  let noteCount = 0;
  for (let track = 0; track < trackCount; track++) {
    if (offset + 8 > data.length || tag(offset) !== "MTrk") fail("A MIDI track is missing or incomplete.");
    const length = view.getUint32(offset + 4);
    offset += 8;
    if (length > data.length - offset) fail("A MIDI track is truncated.");
    const end = offset + length;
    let runningStatus = 0;
    let ended = false;
    const byte = () => {
      if (offset >= end) fail("A MIDI event is truncated.");
      return data[offset++];
    };
    const variable = () => {
      let value = 0;
      for (let i = 0; i < 4; i++) {
        const next = byte();
        value = value * 128 + (next & 127);
        if (!(next & 128)) return value;
      }
      return fail("A MIDI event has an invalid variable-length value.");
    };
    while (offset < end) {
      if (++eventCount > MAX_EVENTS) fail("This MIDI file has too many events (maximum 200,000).");
      if (ended) fail("A MIDI track contains data after its end marker.");
      variable(); // Delta time; the library converts the checked event below.
      let status = byte();
      if (status < 0x80) {
        if (!runningStatus) fail("A MIDI event uses running status before a channel message.");
        status = runningStatus;
        offset--;
      }
      if (status < 0xf0) {
        runningStatus = status;
        const type = status >> 4;
        const first = byte();
        const second = type === 0xc || type === 0xd ? 0 : byte();
        if (first > 127 || second > 127) fail("A MIDI channel event contains invalid data.");
        if (type === 0x9 && second > 0 && ++noteCount > MAX_NOTES) fail("A MIDI file can contain at most 60,000 notes.");
      } else if (status === 0xff || status === 0xf0 || status === 0xf7) {
        const meta = status === 0xff ? byte() : -1;
        const size = variable();
        if (size > end - offset) fail("A MIDI metadata or system event is truncated.");
        // The upstream parser decodes text with String.fromCharCode.apply.
        if (meta >= 1 && meta <= 7 && size > 16384) fail("A MIDI text field is too large (maximum 16 KB).");
        if (meta === 0x2f) {
          if (size !== 0) fail("The MIDI end-of-track marker is invalid.");
          ended = true;
        }
        offset += size;
      } else {
        fail("The MIDI file contains an unsupported system event.");
      }
    }
    if (!ended) fail("A MIDI track is missing its end marker.");
  }
  if (offset !== data.length) fail("The MIDI file contains unexpected trailing data.");
}

function chartId(data: Uint8Array) {
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (const byte of data) {
    first = Math.imul(first ^ byte, 0x01000193);
    second = Math.imul(second ^ byte, 0x85ebca6b);
  }
  return `chart-midi-${(first >>> 0).toString(16).padStart(8, "0")}${(second >>> 0).toString(16).padStart(8, "0")}`;
}

function cleanTitle(value: string) {
  return Array.from(value, (character) => {
    const code = character.charCodeAt(0);
    return code < 32 || (code >= 127 && code <= 159) ? " " : character;
  }).join("").replace(/\s+/g, " ").trim().slice(0, 160);
}

function instrument(channel: number, program: number): Instrument {
  if (channel === 9) return "drums";
  if (program >= 24 && program <= 31) return "guitar";
  if (program >= 32 && program <= 39) return "bass";
  return "keys";
}

type TimedEvent = { event: MidiEvent; tick: number; track: number; order: number };
type HeldNote = { tick: number; pitch: number; velocity: number; type: Instrument };
type HeldQueue = { notes: HeldNote[]; released: number };

/** All tracks share one PPQ clock. Keep integer tick × microsecond totals
 * until conversion, so a dense tempo ramp can't accumulate rounding drift. */
function midiClock(events: TimedEvent[], ticksPerBeat: number, warnings: string[]) {
  const changes = new Map([[0, 500000]]);
  let firstTempo: number | undefined;
  for (const { event, tick } of events) {
    if (event.type !== "setTempo") continue;
    const micros = event.microsecondsPerBeat;
    if (micros < 150000 || micros > 3000000) fail("MIDI tempo must be between 20 and 400 BPM.");
    firstTempo ??= tick;
    // Stable track/event order. Only the last value at a tick lasts any time.
    changes.set(tick, micros);
  }
  if (firstTempo === undefined) warnings.push("No tempo marker was found. Imported at 120 BPM.");
  else if (firstTempo > 0) warnings.push("The song starts at 120 BPM until the first tempo marker.");

  const scale = ticksPerBeat * 1000000;
  const segments: { tick: number; micros: number; elapsed: number }[] = [];
  for (const [tick, micros] of changes) {
    const last = segments.at(-1);
    if (last?.micros === micros) continue;
    if (segments.length >= MAX_MAP_POINTS) fail("MIDI files can contain at most 20,000 distinct tempo points.");
    const elapsed = last ? last.elapsed + (tick - last.tick) * last.micros : 0;
    if (elapsed > MAX_SECONDS * scale) fail("MIDI songs must be one hour or shorter.");
    segments.push({ tick, micros, elapsed });
  }
  const tempoMap = segments.map(({ elapsed, micros }) => ({ time: elapsed / scale, bpm: 60000000 / micros }));
  // Preserve the exact floating-point values (and saved identities) of older
  // constant-tempo imports. Variable notes can start and end in different segments.
  const constantStep = segments.length === 1 ? segments[0]!.micros / 1000000 / ticksPerBeat : undefined;
  const secondsAt = (tick: number) => {
    if (constantStep !== undefined) return tick * constantStep;
    let lo = 0, hi = segments.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1;
      if (segments[mid]!.tick <= tick) lo = mid;
      else hi = mid;
    }
    const point = segments[lo]!;
    return (point.elapsed + (tick - point.tick) * point.micros) / scale;
  };
  return { tempoMap, secondsAt, constantStep };
}

/** Import a bounded Standard MIDI file into the shared chart contract. */
export function importMidiFile(data: Uint8Array, filename: string): { chart: SharedChart; warnings: string[] } {
  checkStructure(data);
  let midi;
  try {
    midi = parseMidi(data);
  } catch {
    return fail("This MIDI file contains a malformed event. Try exporting it again as format 0 or 1.");
  }
  const events: TimedEvent[] = [];
  const trackEnds: number[] = [];
  let title = "";
  midi.tracks.forEach((track, trackIndex) => {
    let tick = 0;
    track.forEach((event, order) => {
      tick += event.deltaTime;
      if (!Number.isSafeInteger(tick) || tick < 0) fail("The MIDI file has invalid event timing.");
      if (!title && event.type === "trackName") title = cleanTitle(event.text);
      events.push({ event, tick, track: trackIndex, order });
    });
    trackEnds.push(tick);
  });
  events.sort((a, b) => a.tick - b.tick || a.track - b.track || a.order - b.order);

  const warnings: string[] = [];
  const { tempoMap, secondsAt, constantStep } = midiClock(events, midi.header.ticksPerBeat!, warnings);
  if (trackEnds.some((tick) => secondsAt(tick) > MAX_SECONDS + TIME_EPSILON)) fail("MIDI songs must be one hour or shorter.");
  const markers: SharedSection[] = [];
  const parts = Object.fromEntries(INSTRUMENTS.map((type) => [type, [] as SharedNote[]])) as Record<Instrument, SharedNote[]>;
  const programs = Array<number>(16).fill(0);
  const held = new Map<string, HeldQueue>();
  let skippedDrums = 0;
  let unmatched = 0;
  let unmappedPrograms = false;
  let sustain = false;
  let pitchBend = false;
  let meter = false;
  let lastEnd = 0;
  const finish = (note: HeldNote, endTick: number) => {
    if (note.type === "drums" && !DRUM_PITCHES.has(note.pitch)) {
      skippedDrums++;
      return;
    }
    const time = secondsAt(note.tick);
    const length = constantStep !== undefined ? (endTick - note.tick) * constantStep : secondsAt(endTick) - time;
    // Track ends were checked above. Clamp an exact one-hour hold if the
    // division left its floating-point duration just over the chart limit.
    const duration = Math.min(MAX_SECONDS, Math.max(0.02, length));
    if (time + duration > MAX_SECONDS + TIME_EPSILON) fail("MIDI songs must be one hour or shorter.");
    parts[note.type].push({ time, duration, pitch: note.pitch, velocity: note.velocity });
    lastEnd = Math.max(lastEnd, time + duration);
  };

  for (const { event, tick, track } of events) {
    if (event.type === "marker" && markers.length <= MAX_SECTIONS) {
      const time = secondsAt(tick);
      const name = cleanTitle(event.text);
      if (name && markers.at(-1)?.time !== time) markers.push({ time, name });
    } else if (event.type === "programChange") {
      programs[event.channel] = event.programNumber;
    } else if (event.type === "noteOn") {
      const program = programs[event.channel];
      const type = instrument(event.channel, program);
      if (type === "keys" && program > 7) unmappedPrograms = true;
      const key = `${track}:${event.channel}:${event.noteNumber}`;
      const queue = held.get(key) ?? { notes: [], released: 0 };
      queue.notes.push({ tick, pitch: event.noteNumber, velocity: event.velocity, type });
      held.set(key, queue);
    } else if (event.type === "noteOff") {
      const key = `${track}:${event.channel}:${event.noteNumber}`;
      const queue = held.get(key);
      const note = queue ? queue.notes[queue.released++] : undefined;
      if (note) finish(note, tick);
      if (queue && queue.released >= queue.notes.length) held.delete(key);
    } else if (event.type === "controller" && event.controllerType === 64 && event.value >= 64) {
      sustain = true;
    } else if (event.type === "pitchBend" && event.value !== 0) {
      pitchBend = true;
    } else if (event.type === "timeSignature" && (event.numerator !== 4 || event.denominator !== 4)) {
      meter = true;
    }
  }
  for (const [key, queue] of held) {
    const track = Number(key.split(":")[0]);
    for (let i = queue.released; i < queue.notes.length; i++) {
      const note = queue.notes[i];
      finish(note, trackEnds[track]);
      unmatched++;
    }
  }
  if (!INSTRUMENTS.some((type) => parts[type].length)) fail("This MIDI file has no playable notes. Use melodic notes or supported drum-kit pitches.");
  if (skippedDrums) warnings.push(`${skippedDrums} percussion note${skippedDrums === 1 ? " was" : "s were"} skipped because the six drum lanes do not support those pitches.`);
  if (unmappedPrograms) warnings.push("Other General MIDI instruments were mapped to Keys; guitar and bass programs keep their own parts.");
  if (unmatched) warnings.push(`${unmatched} note${unmatched === 1 ? " had" : "s had"} no release and ${unmatched === 1 ? "was" : "were"} ended at the track boundary.`);
  if (sustain) warnings.push("Sustain pedal is not imported; note lengths follow key releases.");
  if (pitchBend) warnings.push("Pitch bends are not imported; notes keep their written pitches.");
  if (meter) warnings.push("The beat grid uses 4/4; the MIDI time signature does not change note timing.");
  title ||= cleanTitle(filename.split(/[\\/]/).pop()?.replace(/\.midi?$/i, "") ?? "") || "Imported MIDI";
  const duration = Math.min(MAX_SECONDS, Math.max(0.25, lastEnd + 0.5));
  const sections = markers.filter((marker) => marker.time < lastEnd - TIME_EPSILON);
  if (sections.length && sections[0]!.time > 0) sections.unshift({ time: 0, name: "Intro" });
  // Some exports label every beat. Keep the section picker usable in those
  // cases and let practice mode generate its normal eight-bar passages.
  if (sections.length > MAX_SECTIONS) warnings.push("This file has over 512 sections. Practice uses eight-bar passages instead.");
  const chart = validateSharedChart({
    schema: CHART_SCHEMA,
    version: 1,
    id: chartId(data),
    title,
    bpm: tempoMap[0]!.bpm,
    tempoMap: tempoMap.filter((point) => point.time < duration),
    sections: sections.length > MAX_SECTIONS ? undefined : sections,
    duration,
    firstBeat: 0,
    origin: "midi",
    parts: INSTRUMENTS.map((type) => ({ type, notes: parts[type] })),
  });
  const duplicates = INSTRUMENTS.reduce((sum, type) => sum + parts[type].length, 0)
    - chart.parts.reduce((sum, part) => sum + part.notes.length, 0);
  if (duplicates) warnings.push(`${duplicates} duplicate same-pitch strike${duplicates === 1 ? " was" : "s were"} combined at matching times.`);
  return { chart, warnings };
}
