import { BAND_ORDER } from "./band-bonds";
import type { CareerData } from "./career";
import { defaultPlayers, makeChart } from "./engine";
import { RETURN_SHOWS } from "./return-shows";
import { buildRivalTake, type RivalTake } from "./rival-take";
import { catalog } from "./songs";
import type { Difficulty, Instrument, Player, Song } from "./types";

export type Rival = { id: Instrument; signature: boolean };
export type RivalRecords = Partial<Record<Instrument, { duel: number; signature?: number }>>;
type Progress = Pick<CareerData, "band" | "clearedVenueIds" | "rivals">;
type Stats = { perfect: number; maxCombo: number; holds: number; solos: number };

// Use the same charts as the return shows. A single performance can earn
// the record and beat the bandmate, but neither unlock requires the other.
function stop(venue: string) {
  const { venueId, songId, title } = RETURN_SHOWS.find(show => show.venueId === venue)!;
  return { venueId, songId, title };
}

export const RIVALS = {
  keys: {
    ...stop("garage"), name: "Red Light", goal: "Land 12 Perfect hits.", target: 12, unit: "Perfect",
    invite: "Hear that clunk at the start? I put the recorder on the piano. See if you can beat my take.",
    dare: "I had a better one on the other side. Want to hear it?",
    win: "I wrote your name on the tape. Mine’s still on there, underneath.",
  },
  drums: {
    ...stop("neon-club"), name: "House Kit", goal: "Reach a 32-note streak.", target: 32, unit: "streak",
    invite: "The kick pedal squeaks. I’ve asked them to leave it. Helps me keep time.",
    dare: "All right. This one’s from before they took the second crash away.",
    win: "I was counting along. Somewhere around thirty I started cheering instead.",
  },
  bass: {
    ...stop("music-hall"), name: "Long Distance", goal: "Finish 44 holds.", target: 44, unit: "holds",
    invite: "Back row, seat thirteen. Best place in the hall to hear when a bass note ends.",
    dare: "Try the long take. I let the strings ring till the guy upstairs turned the lights out.",
    win: "My brother got up from seat thirteen and asked who was playing bass. I gave him your name.",
  },
  guitar: {
    ...stop("amphitheater"), name: "Last Pick", goal: "Land a solo.", target: 1, unit: "solo",
    invite: "You can have my guitar. Hang on. Let me take the good pick out of the strings.",
    dare: "All right, take the pick too. I want to hear what you do with the solo.",
    win: "Keep it. I’ve got about twenty more in the washing machine.",
  },
} as const;

export function rivalOpen(data: Progress, { id, signature }: Rival) {
  return !!data.band?.songs[id]?.length && data.clearedVenueIds.includes(RIVALS[id].venueId)
    && (!signature || !!data.rivals?.[id]?.duel);
}

export function rivalSetup({ id }: Rival, song: Song, venueId: string, difficulty: Difficulty, speed: number, players: Player[]) {
  const active = players.filter(player => player.enabled);
  return song.original && song.id === RIVALS[id].songId && venueId === RIVALS[id].venueId &&
    difficulty === "standard" && speed === 1 && active.length === 1 &&
    active[0]!.id === id && active[0]!.source === id;
}

export function signatureProgress(id: Instrument, stats: Stats) {
  const count = { keys: stats.perfect, drums: stats.maxCombo, bass: stats.holds, guitar: stats.solos }[id];
  const { target, unit } = RIVALS[id];
  return { count, target, met: count >= target, label: Math.min(count, target) + "/" + target + " " + unit };
}

const tapes = new Map<string, RivalTake>();
let originals: Song[] | undefined;
// Only simulate a take when its card or record is opened. The same immutable
// timeline drives the preview, score chase, win check and save validation.
export function rivalTake({ id, signature }: Rival) {
  const key = id + (signature ? "-signature" : "-duel");
  const existing = tapes.get(key);
  if (existing) return existing;
  const song = (originals ??= catalog("standard")).find(s => s.id === RIVALS[id].songId)!;
  const player = defaultPlayers().find(p => p.id === id)!;
  const take = buildRivalTake(makeChart(song, player), id, signature);
  tapes.set(key, take);
  return take;
}

export type RivalResult = Rival & {
  score: number; target: number; won: boolean; first: boolean; stars: number;
  goal: ReturnType<typeof signatureProgress>; best: number;
};

export function settleRival(data: Progress, rival: Rival, stats: Stats & { score: number; stars: number }) {
  const { id, signature } = rival;
  const prior = data.rivals?.[id];
  const previous = (signature ? prior?.signature : prior?.duel) ?? 0;
  const target = rivalTake(rival).score;
  const goal = signatureProgress(id, stats);
  const won = stats.score > target && stats.stars >= 3 && (!signature || goal.met);
  const best = won ? Math.max(previous, stats.score) : previous;
  const result: RivalResult = { id, signature, target, score: stats.score, stars: stats.stars, goal, best,
    won, first: won && !previous };
  const records = best > previous
    ? { ...data.rivals, [id]: { ...prior, [signature ? "signature" : "duel"]: best } }
    : data.rivals;
  return { records, result };
}

function validScore(score: unknown, rival: Rival) {
  return typeof score === "number" && Number.isSafeInteger(score) && score > rivalTake(rival).score;
}

export function parseRivals(raw: unknown, data: CareerData) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
  const records: RivalRecords = {};
  for (const id of BAND_ORDER) {
    const row = (raw as RivalRecords)[id];
    if (!row || !rivalOpen(data, { id, signature: false }) || !(data.songStars[RIVALS[id].songId] >= 3)
      || !validScore(row.duel, { id, signature: false }) || row.duel > data.totalScore) continue;
    records[id] = { duel: row.duel };
    if (row.signature && validScore(row.signature, { id, signature: true }) && row.signature <= data.totalScore)
      records[id]!.signature = row.signature;
  }
  return Object.keys(records).length ? records : undefined;
}

export function mergeRivals(a?: RivalRecords, b?: RivalRecords) {
  const records: RivalRecords = {};
  for (const id of BAND_ORDER) {
    const duel = Math.max(a?.[id]?.duel ?? 0, b?.[id]?.duel ?? 0);
    const signature = Math.max(a?.[id]?.signature ?? 0, b?.[id]?.signature ?? 0);
    if (duel) records[id] = signature ? { duel, signature } : { duel };
  }
  return records;
}
