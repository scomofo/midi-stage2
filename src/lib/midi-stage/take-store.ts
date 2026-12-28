import { MAX_SCORE_SAMPLES, type Take } from "./performance-take";
import { validSoloMoment } from "./solo";
import { INSTRUMENTS } from "./types";
import { parseStemMix } from "./stem-mix";
import type { Song } from "./types";

const STORE = "performances";

function openStore() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("midi-stage-concert-replays", 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: "key" });
      store.createIndex("song", "songId");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Replay storage is busy"));
  });
}

export async function replayTransaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, done: (value: T) => void) => void) {
  const db = await openStore();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let result: T;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error);
      run(tx.objectStore(STORE), value => { result = value; });
    });
  } finally {
    db.close();
  }
}

function validScores({ scores, score, duration }: Take) {
  if (scores === undefined) return true;
  if (!Array.isArray(scores) || !scores.length || scores.length > MAX_SCORE_SAMPLES) return false;
  let previousTime = -1, previousScore = 0;
  for (const sample of scores) {
    if (!sample || !Number.isFinite(sample.time) || sample.time < 0 || sample.time > duration ||
      sample.time <= previousTime || !Number.isSafeInteger(sample.score) || sample.score <= previousScore) return false;
    previousTime = sample.time;
    previousScore = sample.score;
  }
  return previousScore === score;
}

// Best scores predate replays. Only pair an exact matching saved take with
// the current score, chart and tempo. Keep files and MIDI device IDs out.
export function validTake(t: Take, key: string, song: Song, speed: number, score: number, concert = false) {
  const silent = concert && score === 0;
  const sorted = (items: { time: number }[]) => Array.isArray(items) && items.length <= 50000 &&
    items.every((item, i) => item && Number.isFinite(item.time) && item.time >= -1 && item.time <= song.duration + 2 &&
      (!i || item.time >= items[i - 1].time));
  const pitch = (p: number) => Number.isInteger(p) && p >= 0 && p <= 127;
  return !!t && t.version === 1 && t.songId === song.id && t.key === key && t.speed === speed && t.duration === song.duration &&
    (t.arrangementVersion === undefined || t.arrangementVersion === song.arrangementVersion) &&
    t.score === score && (score > 0 || silent) && validScores(t) && typeof t.venue === "string" &&
    (t.partner === undefined || INSTRUMENTS.includes(t.partner)) &&
    (t.solos === undefined || (sorted(t.solos) && t.solos.every(validSoloMoment))) &&
    (t.crowd === undefined || (!!t.crowd && Number.isFinite(t.crowd.energy) && t.crowd.energy >= 0 &&
      t.crowd.energy <= 1 && Number.isSafeInteger(t.crowd.targets) && t.crowd.targets > 0)) &&
    sorted(t.events) && (silent || t.events.length > 0) && t.events.every(e => INSTRUMENTS.includes(e.id) && pitch(e.pitch) &&
      Number.isInteger(e.lane) && Number.isInteger(e.combo) && Number.isFinite(e.points) &&
      (e.chartTime === undefined || Number.isFinite(e.chartTime)) &&
      ["perfect", "great", "good", "extra", "miss", "release"].includes(e.grade)) &&
    sorted(t.notes) && (silent || t.notes.length > 0) && t.notes.every(n => INSTRUMENTS.includes(n.id) && pitch(n.pitch) &&
      (n.instrument === undefined || INSTRUMENTS.includes(n.instrument)) &&
      n.velocity >= 0 && n.velocity <= 127 && Number.isFinite(n.velocity) && Number.isFinite(n.duration) && n.duration >= 0) &&
    sorted(t.cheers) && t.cheers.every(c => Number.isFinite(c.duration) && c.duration > 0 && Number.isFinite(c.intensity)) &&
    (t.ovations === undefined || (sorted(t.ovations) && t.ovations.every((cue, i, all) =>
      INSTRUMENTS.includes(cue.id) && cue.time >= 0 && (!i || cue.time > all[i - 1]!.beats[3]!) &&
      Array.isArray(cue.beats) && cue.beats.length === 4 && Array.from(cue.beats).every((beat, j) =>
        Number.isFinite(beat) && beat < song.duration && beat > (j ? cue.beats[j - 1]! : cue.time))))) &&
    sorted(t.boosts) && t.boosts.every(b => Number.isFinite(b.end) && b.end >= b.time);
}

export async function loadTake(key: string, song: Song, speed: number, score: number) {
  if (!score) return null;
  try {
    const take = await replayTransaction<Take>("readonly", (store, done) => {
      const get = store.get(key);
      get.onsuccess = () => done(get.result);
    });
    return validTake(take, key, song, speed, score) ? { ...take, mix: parseStemMix(take.mix) } : null;
  } catch { return null; }
}

export async function saveTake(take: Take) {
  try {
    return await replayTransaction<boolean>("readwrite", (store, done) => {
      const get = store.get(take.key);
      get.onsuccess = () => {
        if (get.result?.score > take.score) return done(false);
        store.put(take);
        done(true);
      };
    });
  } catch { return false; }
}

export async function removeTakes(songId: string) {
  await replayTransaction<void>("readwrite", (store, done) => {
    const request = store.index("song").openKeyCursor(songId);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return done();
      store.delete(cursor.primaryKey);
      cursor.continue();
    };
  });
}
