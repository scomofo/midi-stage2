import { CHART_SCHEMA, validateSharedChart, type SharedChart } from "./chart-format.ts";
import { INSTRUMENTS } from "./types.ts";
import { detectDrumAttacks } from "./audio-drum-analysis.ts";
import { detectRhythm } from "./rhythm-analysis.ts";
import { isSupportedAudioFile, type AudioImportMode } from "./audio-file-types.ts";
import type { ShortChordCandidate } from "./guitar-short-chord-audit.ts";
export { AUDIO_IMPORT_ACCEPT, isSupportedAudioFile } from "./audio-file-types.ts";

export const MAX_AUDIO_IMPORT_BYTES = 50 * 1024 * 1024;
export const MAX_AUDIO_SECONDS = 360;
export type SongAudioSamples = Pick<AudioBuffer, "sampleRate" | "length" | "duration" | "numberOfChannels" | "getChannelData">;
export type AudioAnalysis = { chart: SharedChart; warnings: string[]; guitarCandidates?: ShortChordCandidate[] };
export type AudioImportProgress = { phase: "checking" | "decoding" | "analyzing" | "model"; progress?: number; source?: "stem" };
export type AudioImportOptions = {
  mode?: AudioImportMode;
  /** Optional isolated audio for analysis; sample 0 remains song time 0. A shorter stem ends early. */
  analysisBuffer?: SongAudioSamples;
  /** File handoff from the SparkSuite Stem Lab / Demucs workflow. The original file remains the backing recording. */
  analysisFile?: File;
  signal?: AbortSignal;
  onProgress?: (progress: AudioImportProgress) => void;
};

function throwIfCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("Song import was cancelled.", "AbortError");
}

/** A task boundary lets the browser paint progress and handle Close/Escape. */
function yieldToBrowser(signal?: AbortSignal): Promise<void> {
  throwIfCancelled(signal);
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(new DOMException("Song import was cancelled.", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, 0);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function checkAudioSize(size: number) {
  if (!size) throw new Error("This audio file is empty. Choose a song with audible beats.");
  if (size > MAX_AUDIO_IMPORT_BYTES) throw new Error("Choose an audio file smaller than 50 MB.");
}

/** Read container metadata before allocating a full decoded PCM recording. */
async function checkAudioMetadata(file: File, signal?: AbortSignal): Promise<void> {
  throwIfCancelled(signal);
  if (typeof Audio === "undefined") throw new Error("Audio import is not available in this browser.");
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    const url = URL.createObjectURL(file);
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      signal?.removeEventListener("abort", onAbort);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.removeAttribute("src");
      audio.load();
      URL.revokeObjectURL(url);
      if (error) reject(error);
      else resolve();
    };
    const onAbort = () => finish(new DOMException("Song import was cancelled.", "AbortError"));
    const timeout = setTimeout(() => finish(new Error("The song's length could not be read. Try exporting it as WAV or MP3.")), 15000);
    signal?.addEventListener("abort", onAbort, { once: true });
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      if (!Number.isFinite(audio.duration) || audio.duration < 1 || audio.duration > MAX_AUDIO_SECONDS + 0.15) {
        finish(new Error("Choose a song between 1 second and 6 minutes long."));
      } else finish();
    };
    audio.onerror = () => finish(new Error("This browser could not read the song. The file may be damaged or use an unsupported codec; try exporting it as WAV or MP3."));
    audio.src = url;
    audio.load();
  });
}

/** Decode locally, without opening an output device or needing an autoplay gesture. */
export async function decodeSongAudio(data: ArrayBuffer): Promise<AudioBuffer> {
  checkAudioSize(data.byteLength);
  if (typeof OfflineAudioContext === "undefined") {
    throw new Error("Audio import is not available in this browser. Try a current browser with Web Audio support.");
  }
  try {
    // decodeAudioData resamples to this context's rate. A one-frame offline
    // context does not allocate a second full-length render or play any audio.
    const decoder = new OfflineAudioContext(2, 1, 44100);
    return await decoder.decodeAudioData(data);
  } catch {
    throw new Error("This browser could not decode the song. The file may be damaged or use an unsupported codec; try exporting it as WAV or MP3.");
  }
}

function tempoFromOnsets(flux: Float64Array, hop: number, onsetCount: number): number | null {
  if (onsetCount < 6 || flux.length * hop < 2) return null;
  const minLag = Math.ceil(60 / 180 / hop);
  const maxLag = Math.min(Math.floor(60 / 70 / hop), flux.length - 2);
  let bestLag = 0;
  let bestScore = 0;
  const scores = new Map<number, number>();
  for (let lag = minLag; lag <= maxLag; lag++) {
    let product = 0;
    let energyA = 0;
    let energyB = 0;
    for (let i = lag; i < flux.length; i++) {
      product += flux[i]! * flux[i - lag]!;
      energyA += flux[i]! ** 2;
      energyB += flux[i - lag]! ** 2;
    }
    const score = product / (Math.sqrt(energyA * energyB) || 1);
    scores.set(lag, score);
    // A tiny preference breaks octave ties toward the middle of the usual
    // rehearsal range; it never moves the actual detected highway events.
    const weighted = score * (1 - Math.abs(60 / (lag * hop) - 120) / 1200);
    if (weighted > bestScore) {
      bestScore = weighted;
      bestLag = lag;
    }
  }
  if (bestScore < 0.22 || !bestLag) return null;
  const before = scores.get(bestLag - 1) ?? 0;
  const center = scores.get(bestLag)!;
  const after = scores.get(bestLag + 1) ?? 0;
  const denominator = before - 2 * center + after;
  const correction = denominator < -1e-8 ? Math.max(-0.5, Math.min(0.5, (before - after) / (2 * denominator))) : 0;
  return Math.round(60 / ((bestLag + correction) * hop));
}

/**
 * A conservative onset chart, not pitch transcription. Three energy bands
 * retain drum/high-frequency attacks over a sustained bass. Stereo powers are
 * averaged rather than waveforms, so out-of-phase channels cannot cancel.
 * All highway notes come from local increases in the recording's energy;
 * estimating the count-in tempo never adds or snaps notes onto a fake grid.
 */
function* analyzeSongAudioSteps(buffer: SongAudioSamples, filename: string, fingerprint: string, mode: "rhythm" | "drums" = "rhythm"): Generator<number, AudioAnalysis> {
  const { duration, sampleRate, length, numberOfChannels } = buffer;
  if (!Number.isFinite(duration) || duration < 1 || duration > MAX_AUDIO_SECONDS) {
    throw new Error("Choose a song between 1 second and 6 minutes long.");
  }
  if (!Number.isFinite(sampleRate) || sampleRate < 8000 || sampleRate > 192000 ||
      !Number.isInteger(length) || length <= 0 || !Number.isInteger(numberOfChannels) || numberOfChannels < 1) {
    throw new Error("The decoded audio is not valid. Try exporting the song as WAV or MP3.");
  }
  if (!/^[a-z0-9_-]{1,96}$/i.test(fingerprint)) throw new Error("The audio fingerprint is invalid. Please import the file again.");

  if (mode === "drums") {
    const { notes, flux, hop, limited } = yield* detectDrumAttacks(buffer);
    const estimated = tempoFromOnsets(flux, hop, notes.length);
    const chart = validateSharedChart({
      schema: CHART_SCHEMA, version: 1, id: `chart-audio-drums-${fingerprint}`,
      title: filename.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim().slice(0, 160) || "Drum draft",
      bpm: estimated ?? 120, duration, firstBeat: notes[0]!.time, audioOffset: 0,
      audioName: filename.slice(0, 256), origin: "audio-drums-draft",
      parts: INSTRUMENTS.map((type) => ({ type, notes: type === "drums" ? notes : [] })),
    });
    return { chart, warnings: [
      "Drum draft: kick, snare and hi-hat are estimated from frequency-band attacks. Other instruments can create false hits; review timing and drum types before adding. A clean drum track gives better results than a full mix.",
      estimated === null ? "No steady tempo was found. Review the count-in tempo; hit times still follow the recording."
        : "Review the estimated count-in tempo. Hit times follow the recording and are not snapped to a beat grid.",
      ...(limited ? ["This draft reached 6,000 hits; only the strongest detected attacks were retained."] : []),
      ...(numberOfChannels > 2 ? ["Analysis uses the first two audio channels."] : []),
    ] };
  }

  const { notes, estimatedTempo } = yield* detectRhythm(buffer);
  const bpm = estimatedTempo ?? 120;
  const title = filename.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim().slice(0, 160) || "Imported song";
  const chart = validateSharedChart({
    schema: CHART_SCHEMA,
    version: 2,
    matching: "rhythm",
    id: `chart-audio-${fingerprint}`,
    title,
    bpm,
    duration,
    firstBeat: notes[0]!.time,
    audioOffset: 0,
    audioName: filename.slice(0, 256),
    origin: "audio-rhythm",
    parts: INSTRUMENTS.map((type) => ({ type, notes: type === "keys" ? notes : [] })),
    tempoMap: [],
    beats: [],
  });
  const warnings = [
    "This rhythm highway follows detected attacks, not individual instrument pitches. Dense mixes and vocals may produce extra or missing hits.",
    estimatedTempo === null
      ? "No steady tempo was found. The initial count-in is 120 BPM. Adjust it in Edit rhythm."
      : `The initial count-in is estimated at ${bpm} BPM. Change it in Edit rhythm without moving the hits.`,
  ];
  if (numberOfChannels > 2) warnings.push("Highway analysis uses the first two audio channels of this recording.");
  return { chart, warnings };
}

/** The synchronous analysis API uses exactly the same steps as browser imports. */
export function analyzeSongAudio(buffer: SongAudioSamples, filename: string, fingerprint: string, mode: "rhythm" | "drums" = "rhythm"): AudioAnalysis {
  const steps = analyzeSongAudioSteps(buffer, filename, fingerprint, mode);
  let next = steps.next();
  while (!next.done) next = steps.next();
  return next.value;
}

/** Read and decode either source locally, hashing before native decoding can detach the bytes. */
async function readAudioSource(file: File, options: Pick<AudioImportOptions, "signal" | "onProgress">) {
  const { signal, onProgress } = options;
  throwIfCancelled(signal);
  checkAudioSize(file.size);
  if (!isSupportedAudioFile(file)) {
    throw new Error("Choose MP3, WAV, FLAC, M4A, OGG, or another browser-supported audio file.");
  }
  onProgress?.({ phase: "checking" });
  await checkAudioMetadata(file, signal);
  throwIfCancelled(signal);
  const data = await file.arrayBuffer();
  throwIfCancelled(signal);
  if (!globalThis.crypto?.subtle) throw new Error("Audio import needs a secure browser connection. Reload the game over HTTPS.");
  // Hash before decodeAudioData, which is permitted to detach its input buffer.
  const hash = await globalThis.crypto.subtle.digest("SHA-256", data);
  throwIfCancelled(signal);
  const fingerprint = Array.from(new Uint8Array(hash), (value) => value.toString(16).padStart(2, "0")).join("");
  onProgress?.({ phase: "decoding" });
  throwIfCancelled(signal);
  const buffer = await decodeSongAudio(data);
  // Native decoding cannot be aborted, but a dismissed import must never start
  // the expensive sample analysis when that outstanding decode completes.
  throwIfCancelled(signal);
  if (!Number.isFinite(buffer.duration) || buffer.duration < 1 || buffer.duration > MAX_AUDIO_SECONDS) {
    throw new Error("Choose a song between 1 second and 6 minutes long.");
  }
  return { buffer, fingerprint };
}

/** Read, fingerprint, decode, and analyze user-selected files entirely locally. */
export async function importAudioFile(file: File, options: AudioImportOptions = {}): Promise<AudioAnalysis & { buffer: AudioBuffer }> {
  const { signal, onProgress, analysisFile } = options;
  throwIfCancelled(signal);
  if (analysisFile && options.analysisBuffer) throw new Error("Choose one analysis source: a stem file or a decoded stem.");
  if (analysisFile) {
    checkAudioSize(analysisFile.size);
    if (!isSupportedAudioFile(analysisFile)) throw new Error("Choose a browser-supported audio file for the instrument stem.");
  }
  const { buffer, fingerprint: backingFingerprint } = await readAudioSource(file, options);
  let fingerprint = backingFingerprint;
  let analysisBuffer = options.analysisBuffer ?? buffer;
  const stemProgress = (progress: AudioImportProgress) => onProgress?.({ ...progress, source: "stem" });
  if (analysisFile) {
    const stem = await readAudioSource(analysisFile, { signal, onProgress: stemProgress });
    analysisBuffer = stem.buffer;
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${backingFingerprint}:${stem.fingerprint}`));
    fingerprint = Array.from(new Uint8Array(hash), (value) => value.toString(16).padStart(2, "0")).join("");
    throwIfCancelled(signal);
  }
  // Stem Lab's timeline rule: keep every decoded sample at its original time.
  // A shorter stem ends naturally; do not pad, stretch or trim either input.
  if (analysisBuffer.duration > buffer.duration) {
    throw new Error("The instrument stem is longer than the original recording. Choose matching files from the same song; keep leading silence and do not shift or trim the stem.");
  }
  const hasStem = Boolean(analysisFile || options.analysisBuffer);
  const analysis = await analyzeDecodedSongAudio(analysisBuffer, file.name, fingerprint, {
    ...options, onProgress: hasStem ? stemProgress : onProgress,
  });
  if (hasStem) {
    analysis.chart = validateSharedChart({ ...analysis.chart, duration: buffer.duration });
    analysis.warnings.push(`The chart was analyzed from an aligned stem${analysisFile ? ` (${analysisFile.name})` : ""}; playback uses the original selected recording. Leading silence is kept. A shorter stem ends early without moving its hits.`);
  }
  return { ...analysis, buffer };
}

/** Stem handoff: return only chart data; analysis audio is never made the backing source here. */
export async function analyzeDecodedSongAudio(
  buffer: SongAudioSamples, filename: string, fingerprint: string,
  { signal, onProgress, mode }: Pick<AudioImportOptions, "signal" | "onProgress" | "mode"> = {},
): Promise<AudioAnalysis> {
  throwIfCancelled(signal);
  if (mode === "keys") {
    const { transcribeKeyboardAudio } = await import("./keyboard-transcription.ts");
    return transcribeKeyboardAudio(buffer, filename, fingerprint, { signal, onProgress });
  }
  if (mode === "guitar") {
    const { transcribeGuitarAudio } = await import("./guitar-transcription.ts");
    return transcribeGuitarAudio(buffer, filename, fingerprint, { signal, onProgress });
  }
  if (mode === "bass") {
    const { transcribeBassAudio } = await import("./bass-transcription.ts");
    return transcribeBassAudio(buffer, filename, fingerprint, { signal, onProgress });
  }
  if (mode === "vocals") {
    const { transcribeVocalPhrases } = await import("./vocal-phrase-transcription.ts");
    return transcribeVocalPhrases(buffer, filename, fingerprint, { signal, onProgress });
  }
  onProgress?.({ phase: "analyzing", progress: 0 });
  await yieldToBrowser(signal);
  const steps = analyzeSongAudioSteps(buffer, filename, fingerprint, mode);
  let reportedProgress = 0;
  for (;;) {
    throwIfCancelled(signal);
    const next = steps.next();
    if (next.done) {
      onProgress?.({ phase: "analyzing", progress: 1 });
      throwIfCancelled(signal);
      return next.value;
    }
    // Yield every bounded sample chunk, but avoid rerendering the panel for
    // tiny fractions on a long song. Five-percent steps keep feedback useful.
    const progress = Math.floor(next.value * 20) / 20;
    if (progress > reportedProgress) {
      reportedProgress = progress;
      onProgress?.({ phase: "analyzing", progress });
    }
    await yieldToBrowser(signal);
  }
}
