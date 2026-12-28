import { VENUES } from "./career";
import { makeBSides } from "./b-sides";
import { makeEncoreSongs } from "./encore-songs";
import { defaultPlayers } from "./engine";
import { parseFeel, type Feel } from "./feel";
import { decodeRiff, LIVE_ID } from "./house-encore";
import { INTERVAL_SECONDS, rallyEnergy, type ConcertBreak, type Performance } from "./live-performance";
import type { LiveBill, LiveResult } from "./live-set";
import { bestKey, type Take } from "./performance-take";
import { isPracticeSpeed } from "./practice-tempo";
import { catalog, replayArrangement } from "./songs";
import { parseStemMix } from "./stem-mix";
import { replayTransaction, validTake } from "./take-store";
import { INSTRUMENTS, type Difficulty, type Instrument, type Player, type Song } from "./types";

export type ConcertFilmData = {
  bill: LiveBill;
  results: LiveResult[];
  chapters: { song: Song; take: Take }[];
  breaks: ConcertBreak[];
  players: Player[];
  feel: Feel;
  difficulty: Difficulty;
};

export function finishFilm(show: Performance, { players, feel, difficulty }: Pick<ConcertFilmData, "players" | "feel" | "difficulty">): ConcertFilmData | null {
  const { bill, results, takes, charts, breaks } = show;
  if (show.phase !== "bow" || results.length !== charts.length || breaks.length !== charts.length - 1) return null;
  const chapters: ConcertFilmData["chapters"] = [];
  for (const [i, song] of charts.entries()) {
    const take = takes[i];
    if (!take || take.songId !== song.id) return null;
    chapters.push({ song, take });
  }
  return { bill, results, chapters, breaks, difficulty, players: players.map(p => ({ ...p })), feel: { ...feel } };
}

// One complete night in a single transaction, independent of the per-song
// bests. No songId index entry, copied charts, raw audio or device IDs.
const KEY = "midi-stage-film/latest-v1";
type Archive = {
  key: string;
  difficulty: Difficulty;
  enabled: Instrument[];
  riff: string | null;
  feel: Feel;
  takes: Take[];
  // Content IDs only. An import can gain or lose its local recording while
  // retaining the exact same chart ID.
  recordings?: string[];
  results: LiveResult[];
  breaks: ConcertBreak[];
};

export function archiveFilm(film: ConcertFilmData): Archive {
  return {
    key: KEY, difficulty: film.difficulty, enabled: film.players.filter(p => p.enabled).map(p => p.id),
    recordings: film.chapters.flatMap(({ song }) => song.audioAssetId ? [song.audioAssetId] : []),
    riff: film.bill.riff, feel: film.feel, takes: film.chapters.map(c => c.take), results: film.results, breaks: film.breaks,
  };
}

const unit = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1;
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;

function validBreak(b: ConcertBreak, after: number) {
  return !!b && unit(b.energy) && Number.isFinite(b.duration) && b.duration >= 0 && b.duration <= INTERVAL_SECONDS &&
    Array.isArray(b.taps) && b.taps.length <= 4 && rallyEnergy(b.energy, b.taps.length) === after &&
    b.taps.every((tap, i) => tap && Number.isFinite(tap.time) && tap.time >= 0 && tap.time <= b.duration &&
      (!i || tap.time >= b.taps[i - 1].time) && Number.isFinite(tap.velocity) && tap.velocity > 0 && tap.velocity <= 127);
}

// Rebuild the original charts from the show's own setup, even if the Studio
// arrangement, venue or available encores have since changed.
export function restoreFilm(raw: unknown, imports: readonly Song[] = []): ConcertFilmData | null {
  if (!raw || typeof raw !== "object") return null;
  const { key, takes, difficulty, enabled, results, breaks, riff, feel, recordings = [] } = raw as Archive;
  if (key !== KEY || !Array.isArray(takes) || !Array.isArray(results) || !Array.isArray(breaks) ||
      !Array.isArray(recordings) || recordings.length > 3 ||
      new Set(recordings).size !== recordings.length || !recordings.every(id => typeof id === "string" &&
        id.startsWith("import:") && takes.some(t => t?.songId === id)) ||
      !Array.isArray(enabled) || !enabled.length || new Set(enabled).size !== enabled.length || !enabled.every(id => INSTRUMENTS.includes(id)) ||
      !["chill", "standard", "expert"].includes(difficulty) || !feel || typeof feel !== "object") return null;
  const first = takes[0], venue = VENUES.find(v => v.id === first?.venue);
  if (!venue || !first || !isPracticeSpeed(first.speed)) return null;
  const stadium = venue.id === "world-arena";
  if (takes.length !== (stadium ? 4 : 3) || results.length !== takes.length || breaks.length !== takes.length - 1 ||
      new Set(takes.map(t => t?.songId)).size !== takes.length ||
      (riff !== null && (!stadium || typeof riff !== "string" || !decodeRiff(riff)))) return null;

  const charts = [...catalog(difficulty, decodeRiff(riff) ?? undefined), ...makeEncoreSongs(difficulty)];
  if (takes.some(t => typeof t?.songId === "string" && t.songId.startsWith("b-side-"))) charts.push(...makeBSides(difficulty));
  const players = defaultPlayers().map(p => ({ ...p, enabled: enabled.includes(p.id) }));
  const chapters: ConcertFilmData["chapters"] = [];
  for (const [i, take] of takes.entries()) {
    const song = charts.find(s => s.id === take?.songId) ??
      imports.find(s => !s.original && s.id.startsWith("import:") && s.id === take?.songId);
    const result = results[i];
    if (!song || (song.original ? song.guitarMode : song.guitarMode === "fret-strum") || (song.id === LIVE_ID) !== (i === 3) ||
        song.audioAssetId !== (recordings.includes(song.id) ? song.id : undefined) ||
        !enabled.every(id => song.parts.some(part => part.type === id && part.notes.length)) ||
        !result || !count(result.score) || !count(result.combo) || !count(result.stars) || result.stars > 5 ||
        !unit(result.accuracy) || !unit(result.energy) || (i > 0 && !validBreak(breaks[i - 1], results[i - 1].energy)) ||
        take.venue !== venue.id || take.partner !== first.partner || take.crowd?.energy !== (i ? results[i - 1].energy : .4) ||
        !validTake(take, bestKey(song, difficulty, first.speed, players), song, first.speed, result.score, true)) return null;
    chapters.push({ song: replayArrangement(song, take.arrangementVersion), take: { ...take, mix: parseStemMix(take.mix) } });
  }
  const tracks = chapters.map(({ song: { id, name, bpm, duration } }) => ({ id, name, bpm, duration }));
  const bill = { venueId: venue.id, venueName: venue.name, partner: first.partner, riff, tracks };
  return { bill, players, difficulty, results, breaks, chapters, feel: parseFeel(feel) };
}

export async function saveFilm(film: ConcertFilmData): Promise<boolean> {
  try {
    return await replayTransaction<boolean>("readwrite", (store, done) => {
      store.put(archiveFilm(film));
      done(true);
    });
  } catch { return false; }
}

export async function loadFilm(imports: readonly Song[] = []): Promise<ConcertFilmData | null> {
  try {
    const raw = await replayTransaction<unknown>("readonly", (store, done) => {
      const request = store.get(KEY);
      request.onsuccess = () => done(request.result);
    });
    return restoreFilm(raw, imports);
  } catch { return null; }
}
