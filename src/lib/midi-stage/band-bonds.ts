import type { Instrument } from "./types";

export const BAND_ORDER: readonly Instrument[] = ["keys", "drums", "bass", "guitar"];
const memoryLimit = 5;

export type BandBonds = {
  songs: Partial<Record<Instrument, string[]>>;
  partner?: Instrument;
};

export type BandStats = {
  perfect: number;
  maxCombo: number;
  holds: number;
  overdriveActivated: boolean;
};

// Everyone listens to the whole performance. The alternate bass goal lets a
// drummer build the same friendship on charts without sustain targets.
export function bandGoals(stats: BandStats): Instrument[] {
  return BAND_ORDER.filter(id => {
    switch (id) {
      case "keys": return stats.perfect >= 4;
      case "drums": return stats.maxCombo >= 8;
      case "bass": return stats.holds >= 4 || stats.maxCombo >= 12;
      case "guitar": return stats.overdriveActivated;
    }
  });
}

/** Apply only to a full show earning at least one star. Meeting a goal again
 * earns a response, but a bandmate keeps just the first five different songs. */
export function updateBonds(previous: BandBonds | undefined, songId: string, stats: BandStats) {
  const met = bandGoals(stats);
  const earned = met.filter(id => {
    const songs = previous?.songs[id] ?? [];
    return songId.length > 0 && songs.length < memoryLimit && !songs.includes(songId);
  });
  if (!earned.length) return { bonds: previous, earned, met };

  const songs = { ...previous?.songs };
  for (const id of earned) songs[id] = [...(songs[id] ?? []), songId];
  return { bonds: { ...previous, songs }, earned, met };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** A recorded best establishes that the song was played. It cannot tell us
 * which goals were met, so older careers begin with no inferred memories. */
export function parseBonds(raw: unknown, songStars: Record<string, number>): BandBonds | undefined {
  if (!isRecord(raw) || !Object.hasOwn(raw, "songs") || !isRecord(raw.songs)) return;
  const songs: BandBonds["songs"] = {};
  for (const id of BAND_ORDER) {
    const list = raw.songs[id];
    if (!Object.hasOwn(raw.songs, id) || !Array.isArray(list)) continue;
    const known: string[] = [];
    for (const song of list) {
      if (typeof song !== "string" || !song || !Object.hasOwn(songStars, song) || known.includes(song)) continue;
      const best = songStars[song];
      if (!Number.isInteger(best) || best < 1 || best > 5) continue;
      known.push(song);
      if (known.length === memoryLimit) break;
    }
    if (known.length) songs[id] = known;
  }
  if (!Object.keys(songs).length) return;
  const partner = BAND_ORDER.find(id => id === raw.partner && songs[id]);
  return partner && Object.hasOwn(raw, "partner") ? { songs, partner } : { songs };
}
