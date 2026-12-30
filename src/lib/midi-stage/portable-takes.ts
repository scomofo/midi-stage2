import { makeBSides } from "./b-sides";
import { VENUES } from "./career";
import { archiveFilm, type ConcertFilmData } from "./concert-film";
import { makeEncoreSongs } from "./encore-songs";
import { defaultPlayers } from "./engine";
import { decodeRiff, LIVE_ID } from "./house-encore";
import { lineupForSong } from "./lineup";
import { bestKey, type Take } from "./performance-take";
import { isPracticeSpeed } from "./practice-tempo";
import { catalog } from "./songs";
import { parseStemMix } from "./stem-mix";
import { replayTransaction, validTake } from "./take-store";
import type { Difficulty, Instrument, Song } from "./types";

export type BestRecord = { key: string; score: number; take?: Take };

const PREFIX = "midi-stage-best/";
type Setup = { song: Song; speed: number; difficulty: Difficulty; parts: Instrument[] };

// Resolve each key against the actual playable lineup and serialize it again.
// A backup never gets to choose arbitrary localStorage keys or chart sources.
function setups(imports: readonly Song[]) {
  const builtins = new Map<Difficulty, Map<string, Song>>();
  const library = new Map(imports.filter(s => !s.original && s.id.startsWith("import:")).map(s => [s.id, s]));
  return (key: string): Setup | undefined => {
    if (!key.startsWith(PREFIX) || key.length > 150) return;
    const fields = key.slice(PREFIX.length).split("/");
    const id = fields.shift()!;
    const variation = id === LIVE_ID ? fields.shift() : undefined;
    if (fields.length !== 3 || (id === LIVE_ID && !decodeRiff(variation ?? null))) return;
    const [difficulty, tempo, lineup] = fields;
    if (difficulty !== "chill" && difficulty !== "standard" && difficulty !== "expert") return;
    const speed = Number(tempo);
    if (!isPracticeSpeed(speed)) return;
    let song = library.get(id);
    if (!id.startsWith("import:")) {
      let songs = builtins.get(difficulty);
      if (!songs) {
        const all = [...catalog(difficulty), ...makeEncoreSongs(difficulty), ...makeBSides(difficulty)];
        builtins.set(difficulty, songs = new Map(all.map(s => [s.id, s])));
      }
      song = songs.get(id);
      // House riffs change the key, but not the chart duration or available parts.
      if (song && variation) song = { ...song, variation };
    }
    if (!song) return;
    const requested = lineup.split(",");
    const players = lineupForSong(song, defaultPlayers().map(p => ({ ...p, enabled: requested.includes(p.id) })));
    const parts = players.filter(p => p.enabled).map(p => p.id);
    if (!parts.length || bestKey(song, difficulty, speed, players) !== key) return;
    return { song, speed, difficulty, parts };
  };
}

function matchingTake(record: BestRecord, { song, speed, parts, difficulty }: Setup, take: Take) {
  if (!validTake(take, record.key, song, speed, record.score)
    || !VENUES.some(v => v.id === take.venue)
    || take.notes.some(n => !parts.includes(n.id) || !Number.isFinite(n.velocity))
    || take.events.some(e => !parts.includes(e.id))
    || take.solos?.some(m => !parts.includes(m.view.id) || m.view.difficulty !== difficulty)
    || take.ovations?.some(c => !parts.includes(c.id))) return;
  return { ...take, mix: parseStemMix(take.mix) };
}

export function validateBests(raw: unknown, songs: readonly Song[]): BestRecord[] {
  if (!Array.isArray(raw)) throw new Error("This backup has no list of personal bests.");
  const resolve = setups(songs);
  const seen = new Set<string>();
  return Array.from(raw, item => {
    const { key, score, take } = item ?? {};
    const setup = typeof key === "string" && resolve(key);
    if (!setup || seen.has(key) || !Number.isSafeInteger(score) || score <= 0) {
      throw new Error("This backup contains an invalid or repeated personal best.");
    }
    seen.add(key);
    const record: BestRecord = { key, score };
    if (take !== undefined) {
      record.take = matchingTake(record, setup, take);
      if (!record.take) throw new Error("A saved performance does not match its song, parts or score.");
    }
    return record;
  });
}

export async function readBests(songs: readonly Song[], storage: Pick<Storage, "length" | "key" | "getItem">): Promise<BestRecord[]> {
  const resolve = setups(songs);
  const records: BestRecord[] = [];
  const setupsByKey = new Map<string, Setup>();
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key || setupsByKey.has(key)) continue;
    const setup = resolve(key);
    if (!setup) continue;
    const score = Number(storage.getItem(key));
    if (!Number.isSafeInteger(score) || score <= 0) continue;
    records.push({ key, score });
    setupsByKey.set(key, setup);
  }
  if (!records.length) return records;
  records.sort((a, b) => a.key.localeCompare(b.key, "en"));
  try {
    await replayTransaction<void>("readonly", store => {
      for (const record of records) {
        const request = store.get(record.key);
        request.onsuccess = () => {
          const take = matchingTake(record, setupsByKey.get(record.key)!, request.result);
          if (take) record.take = take;
        };
      }
    });
  } catch {
    // Scores predate replay storage. They remain useful as finish targets
    // when the browser blocks IndexedDB or a recording has been evicted.
  }
  return records;
}

export function planBests(local: readonly BestRecord[], incoming: readonly BestRecord[]): BestRecord[] {
  const current = new Map(local.map(record => [record.key, record]));
  return incoming.filter(({ key, score, take }) => {
    const best = current.get(key);
    return !best || score > best.score || (score === best.score && take && !best.take);
  });
}

// Only new or improved takes reach here. Keep all replay writes in one
// transaction, including the localStorage callback in its last request.
// The caller rolls back localStorage if the transaction itself fails later.
export async function writePerformances(bests: readonly BestRecord[], film: ConcertFilmData | null, commit: () => void): Promise<void> {
  const takes = bests.flatMap(b => b.take ? [b.take] : []);
  if (!takes.length && !film) return commit();
  let cause: unknown;
  try {
    await replayTransaction<void>("readwrite", store => {
      let pending = takes.length + Number(!!film);
      const abort = (error: unknown) => {
        cause = error;
        store.transaction.abort();
      };
      const ready = () => {
        if (--pending) return;
        try { commit(); } catch (error) { abort(error); }
      };
      if (film) {
        const archive = archiveFilm(film);
        const found = store.getKey(archive.key);
        found.onsuccess = () => {
          // A saved show may still be waiting for its audio to be reimported.
          if (found.result !== undefined) return ready();
          store.add(archive).onsuccess = ready;
        };
      }
      for (const take of takes) {
        const get = store.get(take.key);
        get.onsuccess = () => {
          if (get.result?.score > take.score) return abort(new Error("A newer performance was saved. Open the backup again."));
          store.put(take).onsuccess = ready;
        };
      }
    });
  } catch (error) {
    throw cause ?? error ?? new Error("Couldn’t save the performances.");
  }
}
