import { addBackupAudio, loadAudioBundle, type AudioAsset } from "./audio-assets";
import { makeBSides } from "./b-sides";
import { CAREER_STORAGE_KEY, VENUES, type CareerData } from "./career";
import { archiveFilm, loadFilm, restoreFilm, type ConcertFilmData } from "./concert-film";
import { makeEncoreSongs } from "./encore-songs";
import { decodeRiff, FIRST_RIFF_STORAGE, firstHouseRiff, LIVE_ID, RIFF_STORAGE } from "./house-encore";
import { setlistKey } from "./live-set";
import { packBackup, unpackBackup } from "./portable-file";
import { planBests, readBests, validateBests, writePerformances, type BestRecord } from "./portable-takes";
import type { Take } from "./performance-take";
import {
  addLibraryEntry, loadSongLibrary, saveSongLibrary, SONG_LIBRARY_KEY, songFromSavedChart,
  visibleSongLibrary, withSongLibraryLock, type SavedChart,
} from "./song-library";
import { catalog } from "./songs";
import { loadStemMixes, parseStemMix, STEM_MIX_KEY, type SongMixes } from "./stem-mix";
import { exportTour, mergeTour, readTour } from "./tour-save";

export type PortableSession = {
  career: () => CareerData;
  edits: ReadonlyMap<string, SavedChart | null>;
  audio: ReadonlyMap<string, AudioAsset>;
  mixes: SongMixes;
  film: ConcertFilmData | null;
  take: Take | null;
};
type Setlist = string[] | { tracks: string[]; chase: "off" | "best" };
export type Backup = {
  createdAt: number;
  career: CareerData;
  entries: SavedChart[];
  audio: Map<string, AudioAsset>;
  mixes: SongMixes;
  setlists: Record<string, Setlist>;
  riff: string | null;
  firstRiff: string | null;
  bests: BestRecord[];
  film: ConcertFilmData | null;
};
export type RestoredTour = Pick<Backup, "entries" | "career" | "mixes" | "riff" | "film">;
type Progress = (done: number, total: number) => void;
const damaged = "This backup contains an invalid tour, song or setlist.";
const changed = "Another tab saved changes. Open the backup again to review them.";
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function encodeLibrary(entries: SavedChart[]) {
  let raw = "";
  if (!saveSongLibrary(entries, { setItem: (_, value) => { raw = value; } }).saved) {
    throw new Error("These charts exceed the 12-song or 3 MB library limit. Make room and try again.");
  }
  return raw;
}

function decodeLibrary(raw: string | null) {
  const library = loadSongLibrary({ getItem: () => raw });
  if (library.warning || (raw !== null && library.entries.length !== JSON.parse(raw).entries.length)) {
    throw new Error("A chart library is damaged or contains duplicate songs. Check the original files.");
  }
  return library.entries;
}

function setlistsFrom(value: unknown) {
  if (!record(value)) throw new Error(damaged);
  const result: Record<string, Setlist> = {};
  if (!Object.keys(value).length) return result;
  const songs = new Set([...catalog("standard"), ...makeEncoreSongs("standard"), ...makeBSides("standard")]
    .filter(s => s.id !== LIVE_ID && !s.guitarMode).map(s => s.id));
  for (const [id, list] of Object.entries(value)) {
    const tracks = record(list) ? list.tracks : list;
    if (!VENUES.some(v => v.id === id) || !Array.isArray(tracks) || tracks.length !== 3 || new Set(tracks).size !== 3
      || tracks.some(t => typeof t !== "string" || (!songs.has(t) && !/^import:[a-f0-9]{16}$/.test(t)))) throw new Error(damaged);
    if (record(list)) {
      if (list.chase !== "off" && list.chase !== "best") throw new Error(damaged);
      result[id] = { tracks, chase: list.chase };
    } else result[id] = tracks;
  }
  return result;
}

// Rebuild all storage keys from known venues and validated song identities.
// Opening a file only reads and validates. Nothing is staged in browser storage.
export function validateBackup(raw: unknown, audio: Map<string, AudioAsset>): Backup {
  if (!record(raw) || !record(raw.tour) || !record(raw.library) || !record(raw.mixes)
    || typeof raw.createdAt !== "number" || !Number.isSafeInteger(raw.createdAt)
    || raw.createdAt <= 0 || raw.createdAt > 8.64e15) throw new Error(damaged);
  const career = readTour(JSON.stringify(raw.tour));
  if (!career) throw new Error(damaged);
  const entries = decodeLibrary(JSON.stringify(raw.library));
  if (entries.filter(e => e.audio).length !== audio.size || entries.some(e => !!e.audio !== audio.has(e.id))) {
    throw new Error("The recordings and charts in this backup don’t match.");
  }
  const songs = entries.map(songFromSavedChart);
  const mixes: SongMixes = {};
  for (const [id, mix] of Object.entries(raw.mixes)) {
    if (!audio.has(id) || !record(mix)) throw new Error(damaged);
    mixes[id] = parseStemMix(mix);
  }
  const riff = (value: unknown) => {
    if (value === null) return null;
    if (typeof value !== "string" || !decodeRiff(value)) throw new Error(damaged);
    return value;
  };
  const film = raw.film === null ? null : restoreFilm(raw.film, songs);
  if (!film && raw.film !== null) throw new Error("This concert replay doesn’t match the songs in the backup.");
  return { createdAt: raw.createdAt, career, entries, audio, mixes, setlists: setlistsFrom(raw.setlists),
    riff: riff(raw.riff), firstRiff: riff(raw.firstRiff), bests: validateBests(raw.bests, songs), film };
}

export async function openBackup(file: Blob, progress?: Progress) {
  const { manifest, audio } = await unpackBackup(file, progress);
  return validateBackup(manifest, audio);
}

export async function saveBackup(session: PortableSession, progress?: Progress) {
  // Release the lock before processing large files. Blobs are immutable snapshots.
  const { manifest, audio } = await withSongLibraryLock(async () => {
    const storage = window.localStorage;
    const entries = visibleSongLibrary(decodeLibrary(storage.getItem(SONG_LIBRARY_KEY)), session.edits);
    const songs = entries.map(songFromSavedChart);
    const audio = new Map<string, AudioAsset>();
    const mixes: SongMixes = {};
    const stored = loadStemMixes(entries.map(e => e.id), storage);
    for (const entry of entries) {
      if (!entry.audio) continue;
      const bundle = session.audio.get(entry.id) ?? await loadAudioBundle(entry.id);
      if (!bundle) throw new Error("Reimport the missing recording for “" + entry.chart.title + "” before saving a full backup.");
      audio.set(entry.id, bundle);
      const mix = session.mixes[entry.id] ?? stored[entry.id];
      if (mix) mixes[entry.id] = mix;
    }
    const setlists: Record<string, unknown> = {};
    for (const { id } of VENUES) {
      const raw = storage.getItem(setlistKey(id));
      if (raw) setlists[id] = JSON.parse(raw);
    }
    const bests = await readBests(songs, storage);
    if (session.take) {
      const { key, score } = session.take;
      const match = bests.find(r => r.key === key && r.score === score);
      if (match && !match.take) match.take = session.take;
    }
    const film = session.film ?? await loadFilm(songs);
    const manifest = { createdAt: Date.now(), tour: JSON.parse(exportTour(session.career())),
      library: JSON.parse(encodeLibrary(entries)), mixes, setlists, film: film && archiveFilm(film), bests,
      firstRiff: firstHouseRiff()?.join("") ?? null, riff: decodeRiff(storage.getItem(RIFF_STORAGE))?.join("") ?? null };
    validateBackup(manifest, audio);
    return { manifest, audio };
  });
  return packBackup(manifest, audio, progress);
}

export function inspectBackup(backup: Backup, session: PortableSession) {
  const storage = window.localStorage;
  const entries = visibleSongLibrary(decodeLibrary(storage.getItem(SONG_LIBRARY_KEY)), session.edits);
  const ids = new Set(entries.map(e => e.id));
  const added = backup.entries.filter(e => !ids.has(e.id)).length;
  const conflicts = Object.entries(backup.setlists).flatMap(([id, list]) => {
    const existing = storage.getItem(setlistKey(id));
    return existing && existing !== JSON.stringify(list) ? [{ id, existing }] : [];
  });
  return { added, conflicts };
}

// Commit metadata in the final replay request. Compensate completed writes
// in reverse order if quota, a competing tab or a late database abort intervenes.
export async function commitBackup(storage: Storage, originals: Map<string, string | null>, writes: Map<string, string>,
  audio: Map<string, AudioAsset>, bests: BestRecord[], film: ConcertFilmData | null) {
  const undo = await addBackupAudio(audio);
  const applied: string[] = [];
  try {
    await writePerformances(bests, film, () => {
      for (const [key, old] of originals) if (storage.getItem(key) !== old) throw new Error(changed);
      for (const [key, value] of writes) {
        if (originals.get(key) === value) continue;
        storage.setItem(key, value);
        applied.push(key);
      }
    });
  } catch (error) {
    let failed = false;
    for (const key of applied.reverse()) {
      try {
        if (storage.getItem(key) !== writes.get(key)) { failed = true; continue; }
        const old = originals.get(key);
        if (old == null) storage.removeItem(key);
        else storage.setItem(key, old);
      } catch { failed = true; }
    }
    try { await undo(); } catch { failed = true; }
    if (failed) throw new Error("The restore was interrupted. Check your library and scores before trying again.");
    if (error instanceof DOMException) throw new Error("Restore failed. Check browser storage and free space, then try again.");
    throw error;
  }
}

export async function restoreBackup(backup: Backup, session: PortableSession,
  replace: readonly { id: string; existing: string }[]): Promise<RestoredTour> {
  return withSongLibraryLock(async () => {
    const storage = window.localStorage;
    const keys = [CAREER_STORAGE_KEY, SONG_LIBRARY_KEY, STEM_MIX_KEY, FIRST_RIFF_STORAGE, RIFF_STORAGE,
      ...Object.keys(backup.setlists).map(setlistKey), ...backup.bests.map(b => b.key)];
    const originals = new Map(keys.map(key => [key, storage.getItem(key)]));
    const writes = new Map<string, string>();
    const career = mergeTour(session.career(), backup.career);
    if (!readTour(exportTour(career))) throw new Error("The combined tour is too large to restore.");
    writes.set(CAREER_STORAGE_KEY, JSON.stringify(career));
    const local = decodeLibrary(originals.get(SONG_LIBRARY_KEY)!);
    const entries = backup.entries.reduce(addLibraryEntry, local);
    // Visit-only imports and removals stay in their separate overlay.
    // Count both views so a restore never hides or crowds out an unsaved song.
    if (session.edits.size) encodeLibrary(visibleSongLibrary(entries, session.edits));
    if (backup.entries.length) writes.set(SONG_LIBRARY_KEY, encodeLibrary(entries));
    const songs = entries.map(songFromSavedChart);
    const mixes = { ...backup.mixes, ...session.mixes, ...loadStemMixes(entries.map(e => e.id), storage) };
    if (Object.keys(backup.mixes).length) writes.set(STEM_MIX_KEY, JSON.stringify({ version: 1, songs: mixes }));
    for (const [id, list] of Object.entries(backup.setlists)) {
      const key = setlistKey(id);
      const approved = replace.find(item => item.id === id);
      if (approved && originals.get(key) !== approved.existing) throw new Error(changed);
      if (!originals.get(key) || approved) writes.set(key, JSON.stringify(list));
    }
    const riff = decodeRiff(originals.get(RIFF_STORAGE)!)?.join("") ?? backup.riff;
    if (riff) writes.set(RIFF_STORAGE, riff);
    if (backup.firstRiff && !firstHouseRiff()) writes.set(FIRST_RIFF_STORAGE, backup.firstRiff);

    const bests = planBests(await readBests(songs, storage), backup.bests);
    for (const { key, score } of bests) writes.set(key, String(score));
    const audio = new Map<string, AudioAsset>();
    for (const [id, bundle] of backup.audio) if (!await loadAudioBundle(id)) audio.set(id, bundle);
    await commitBackup(storage, originals, writes, audio, bests, session.film ? null : backup.film);
    return { career, entries, mixes, riff, film: session.film ?? await loadFilm(songs) };
  });
}
