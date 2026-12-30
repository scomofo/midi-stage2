import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { crc32 } from "node:zlib";
import type { AudioAsset } from "./audio-assets.ts";
import { MAX_AUDIO_IMPORT_BYTES } from "./audio-import.ts";
import { packBackup, unpackBackup } from "./portable-file.ts";
import { MAX_SAVED_CHARTS } from "./song-library.ts";

const id = "import:0123456789abcdef";
const original = new File([new Uint8Array([0, 255, 128, 18, 97])], "private-name.wav", { type: "audio/wav" });
const asset: AudioAsset = { version: 1, original, stems: { bass: new Blob(["isolated"], { type: "audio/flac" }) } };
const manifest = { title: "Montréal 🎙", scores: [120, 480], backupVersion: 1 };

// Independently construct v1 bytes with Node's CRC to exercise reader
// validation even on malformed files with a correct checksum.
function fixture(tracks: unknown, payload: string) {
  const data = Buffer.from(JSON.stringify({ manifest, tracks }));
  const prefix = Buffer.alloc(12);
  prefix.write("MSTAGE01");
  prefix.writeUInt32LE(data.length, 8);
  const body = Buffer.concat([prefix, data, Buffer.from(payload)]);
  const trailer = Buffer.alloc(4);
  trailer.writeUInt32LE(crc32(body));
  return new Blob([body, trailer]);
}

describe("portable .midistage files", () => {
  it("round-trips UTF-8 data, typed binary originals and stems without raw file names", async () => {
    const other = "import:0000000000000000";
    const audio = new Map<string, AudioAsset>([[id, asset], [other, { version: 1, original: new Blob(["second"]), stems: {} }]]);
    const file = await packBackup(manifest, audio);
    assert.ok(!(await file.text()).includes(original.name));
    const result = await unpackBackup(file);
    assert.deepEqual(result.manifest, manifest);
    assert.deepEqual([...result.audio.keys()], [id, other]);
    const restored = result.audio.get(id)!;
    assert.equal(restored.original.type, "audio/wav");
    assert.deepEqual(await restored.original.arrayBuffer(), await original.arrayBuffer());
    assert.equal(restored.stems.bass!.type, "audio/flac");
    assert.equal(await restored.stems.bass!.text(), "isolated");
    assert.equal(await result.audio.get(other)!.original.text(), "second");
    assert.equal(result.audio.get(other)!.original.type, "");
    assert.deepEqual(await unpackBackup(await packBackup(manifest, new Map())), { manifest, audio: new Map() });
  });

  it("checks large recordings incrementally and detects errors after the first chunk", async () => {
    const bytes = new Uint8Array(4 * 1024 * 1024 + 91).fill(156);
    const source: AudioAsset = { ...asset, original: new Blob([bytes]) };
    const writing: number[] = [], reading: number[] = [];
    const file = await packBackup(manifest, new Map([[id, source]]), (n, total) => writing.push(n / total));
    assert.ok(file.size < bytes.length + 1024);
    const result = await unpackBackup(file, (n, total) => reading.push(n / total));
    assert.deepEqual(writing, reading);
    assert.equal(reading[0], 0);
    assert.equal(reading.at(-1), 1);
    assert.ok(reading.length >= 4 && reading.every((p, i) => !i || p > reading[i - 1]));
    assert.deepEqual(new Uint8Array(await result.audio.get(id)!.original.arrayBuffer()), bytes);
    const at = 3 * 1024 * 1024;
    await assert.rejects(unpackBackup(new Blob([file.slice(0, at), "x", file.slice(at + 1)])), /damaged/);
  });

  it("rejects corrupt metadata, stems, checksum, wrong versions, truncation and extra bytes", async () => {
    const file = await packBackup(manifest, new Map([[id, asset]]));
    const bytes = new Uint8Array(await file.arrayBuffer());
    for (const at of [0, 7, 8, 22, file.size - 6, file.size - 1]) {
      const changed = bytes.slice();
      changed[at] ^= 1;
      await assert.rejects(unpackBackup(new Blob([changed])));
    }
    for (const damaged of [new Blob([]), file.slice(0, 9), file.slice(0, -1), new Blob([file, "x"])]) {
      await assert.rejects(unpackBackup(damaged), /damaged/);
    }
  });

  it("rejects unknown IDs and parts, missing originals, repetitions and incorrect sizes with valid CRCs", async () => {
    const track = { id, part: "original", size: 1, type: "audio/wav" };
    const bass = { ...track, part: "bass" };
    assert.equal((await unpackBackup(fixture([track], "a"))).audio.size, 1);
    for (const bad of [
      fixture([track, track], "aa"), fixture([track, bass, bass], "aaa"), fixture([bass], "a"),
      fixture([{ ...track, id: "first-rehearsal" }], "a"), fixture([{ ...track, type: 1 }], "a"),
      fixture([track, { ...bass, part: "__proto__" }], "aa"), fixture([track, { ...bass, part: "voice" }], "aa"),
      fixture([{ ...track, size: 0 }], ""), fixture([{ ...track, size: 1.5 }], "aa"),
      fixture([track], "aa"), fixture([track], ""), fixture([], "a"),
    ]) await assert.rejects(unpackBackup(bad), /damaged/);
  });

  it("checks library and audio limits before writing", async () => {
    const audio = new Map<string, AudioAsset>();
    for (let i = 0; i < MAX_SAVED_CHARTS; i++) audio.set("import:" + i.toString(16).padStart(16, "0"), asset);
    assert.equal((await unpackBackup(await packBackup(manifest, audio))).audio.size, MAX_SAVED_CHARTS);
    audio.set(id, asset);
    await assert.rejects(packBackup(manifest, audio), /too many/);
    const huge = new Blob();
    Object.defineProperty(huge, "size", { value: MAX_AUDIO_IMPORT_BYTES + 1 });
    for (const bad of [{ ...asset, original: new Blob() }, { ...asset, stems: { bass: huge } },
      { ...asset, stems: { ...asset.stems, fake: original } }]) {
      await assert.rejects(packBackup(manifest, new Map([[id, bad]])), /50 MB/);
    }
    await assert.rejects(packBackup(manifest, new Map([["bad-id", asset]])));
  });
});
