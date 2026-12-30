import type { AudioAsset } from "./audio-assets.ts";
import { MAX_AUDIO_IMPORT_BYTES } from "./audio-import.ts";
import { MAX_SAVED_CHARTS } from "./song-library.ts";
import { INSTRUMENTS, type Instrument } from "./types.ts";

// .midistage v1: magic, uint32 JSON length, UTF-8 { manifest, tracks },
// concatenated track bytes, uint32 CRC-32 of everything before it. Both
// integers are little-endian. No file paths or base64 copies of recordings.
const MAGIC = new TextEncoder().encode("MSTAGE01");
const PREFIX = MAGIC.length + 4;
const MAX_JSON = 64 * 1024 * 1024;
const MAX_TRACKS = MAX_SAVED_CHARTS * (INSTRUMENTS.length + 1);
const MAX_BYTES = PREFIX + MAX_JSON + MAX_TRACKS * MAX_AUDIO_IMPORT_BYTES + 4;
const BAD_FILE = "This backup is incomplete or damaged. Choose another copy.";
const BAD_AUDIO = "Check the recordings and stems. Each file must contain audio and fit within 50 MB.";

type Track = { id: string; part: "original" | Instrument; size: number; type: string };
type Progress = (done: number, total: number) => void;

function uint32(value: number) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, true);
  return bytes;
}

function validTrack(track: Track) {
  return !!track && typeof track.id === "string" && /^import:[0-9a-f]{16}$/.test(track.id) &&
    (track.part === "original" || INSTRUMENTS.includes(track.part)) &&
    Number.isSafeInteger(track.size) && track.size > 0 && track.size <= MAX_AUDIO_IMPORT_BYTES &&
    typeof track.type === "string" && /^[ -~]{0,255}$/.test(track.type);
}

// Standard CRC-32 detects accidental changes. Untrusted data still needs
// structural validation, even when the checksum matches.
const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

async function checksum(body: Blob, progress?: Progress) {
  let crc = -1;
  progress?.(0, body.size);
  for (let start = 0; start < body.size;) {
    const end = Math.min(body.size, start + 2 * 1024 * 1024);
    const chunk = new Uint8Array(await body.slice(start, end).arrayBuffer());
    for (let i = 0; i < chunk.length; i++) crc = (crc >>> 8) ^ table[(crc ^ chunk[i]) & 255];
    start = end;
    progress?.(end, body.size);
  }
  return ~crc >>> 0;
}

export async function packBackup(manifest: unknown, audio: Map<string, AudioAsset>, progress?: Progress): Promise<Blob> {
  if (audio.size > MAX_SAVED_CHARTS) throw new Error("This backup has too many recordings.");
  const tracks: Track[] = [];
  const parts: Blob[] = [];
  function add(id: string, part: Track["part"], blob: Blob) {
    if (!(blob instanceof Blob)) throw new Error(BAD_AUDIO);
    const track = { id, part, size: blob.size, type: blob.type };
    if (!validTrack(track)) throw new Error(BAD_AUDIO);
    tracks.push(track);
    parts.push(blob);
  }
  for (const [id, asset] of audio) {
    if (asset?.version !== 1 || !asset.stems || typeof asset.stems !== "object" || Array.isArray(asset.stems)) {
      throw new Error(BAD_AUDIO);
    }
    add(id, "original", asset.original);
    for (const [kind, blob] of Object.entries(asset.stems)) {
      if (!INSTRUMENTS.includes(kind as Instrument)) throw new Error(BAD_AUDIO);
      add(id, kind as Instrument, blob);
    }
  }

  if (manifest === undefined) throw new Error("The backup has no game data.");
  const json = new Blob([JSON.stringify({ manifest, tracks })]);
  if (json.size > MAX_JSON) throw new Error("This tour exceeds the 64 MB limit for game data, excluding audio.");
  const body = new Blob([MAGIC, uint32(json.size), json, ...parts]);
  return new Blob([body, uint32(await checksum(body, progress))], { type: "application/octet-stream" });
}

export async function unpackBackup(file: Blob, progress?: Progress): Promise<{ manifest: unknown; audio: Map<string, AudioAsset> }> {
  if (file.size < PREFIX + 4 || file.size > MAX_BYTES) throw new Error(BAD_FILE);
  const prefix = new Uint8Array(await file.slice(0, PREFIX).arrayBuffer());
  if (!MAGIC.every((value, i) => prefix[i] === value)) {
    throw new Error("Choose a .midistage backup from a compatible version of MIDI Stage.");
  }
  const length = new DataView(prefix.buffer).getUint32(MAGIC.length, true);
  const end = file.size - 4;
  if (!length || length > MAX_JSON || PREFIX + length > end) throw new Error(BAD_FILE);
  const expected = new DataView(await file.slice(end).arrayBuffer()).getUint32(0, true);
  if (await checksum(file.slice(0, end), progress) !== expected) throw new Error(BAD_FILE);

  let data: { manifest: unknown; tracks: Track[] };
  try {
    const bytes = await file.slice(PREFIX, PREFIX + length).arrayBuffer();
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Error(BAD_FILE);
  }
  if (!data || data.manifest === undefined || !Array.isArray(data.tracks) || data.tracks.length > MAX_TRACKS) {
    throw new Error(BAD_FILE);
  }

  let cursor = PREFIX + length;
  const audio = new Map<string, AudioAsset>();
  for (const track of data.tracks) {
    if (!validTrack(track) || cursor + track.size > end) throw new Error(BAD_FILE);
    const blob = file.slice(cursor, cursor + track.size, track.type);
    const asset = audio.get(track.id);
    if (track.part === "original") {
      if (asset || audio.size >= MAX_SAVED_CHARTS) throw new Error(BAD_FILE);
      audio.set(track.id, { version: 1, original: blob, stems: {} });
    } else {
      if (!asset || asset.stems[track.part]) throw new Error(BAD_FILE);
      asset.stems[track.part] = blob;
    }
    cursor += track.size;
  }
  if (cursor !== end) throw new Error(BAD_FILE);
  return { manifest: data.manifest, audio };
}
