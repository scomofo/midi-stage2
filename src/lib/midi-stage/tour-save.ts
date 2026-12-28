import { BAND_ORDER } from "./band-bonds";
import { mergeRivals } from "./rivals";
import { parseCareer, type CareerData } from "./career";

const format = "midi-stage/world-tour/v1";
export const MAX_TOUR_BYTES = 4 * 1024 * 1024;

export function exportTour(data: CareerData) {
  return JSON.stringify({ format, career: data });
}

// The career reader normalizes the order of awards. Files copied straight
// after a show may still list them in the order in which they were earned.
function sameUnlocks(raw: unknown, expected: string[]) {
  return Array.isArray(raw) && raw.length === expected.length && expected.every(id => raw.includes(id));
}

function sameRecord(raw: unknown, expected: unknown): boolean {
  if (raw === expected) return true;
  if (!raw || !expected || typeof raw !== "object" || typeof expected !== "object"
    || Array.isArray(raw) !== Array.isArray(expected) || Object.keys(raw).length !== Object.keys(expected).length) return false;
  return Object.entries(expected).every(([key, value]) =>
    Object.hasOwn(raw, key) && sameRecord((raw as Record<string, unknown>)[key], value));
}

export function readTour(raw: string): CareerData | null {
  if (raw.length > MAX_TOUR_BYTES || new TextEncoder().encode(raw).length > MAX_TOUR_BYTES) return null;
  try {
    const file = JSON.parse(raw);
    if (file?.format !== format || file.career?.version !== 2 || !Array.isArray(file.career.clearedVenueIds)
      || !file.career.songStars || Array.isArray(file.career.songStars) || typeof file.career.songStars !== "object"
      || !Number.isSafeInteger(file.career.totalScore) || file.career.totalScore < 0) return null;
    const saved = file.career;
    const data = parseCareer(JSON.stringify(saved));
    // Never offer to apply a damaged file as an empty or partial career.
    if (!sameRecord(saved.songStars, data.songStars)
      || !sameRecord(saved.clearedVenueIds, data.clearedVenueIds)
      || !sameRecord(saved.tourPasses, data.tourPasses)
      || !sameRecord(saved.band, data.band)
      || !sameRecord(saved.rivals, data.rivals)
      || saved.finaleCleared !== data.finaleCleared || saved.selectedVenueId !== data.selectedVenueId
      || !sameUnlocks(saved.unlockedAchievements, data.unlockedAchievements)
      || !sameUnlocks(saved.encoreSongIds, data.encoreSongIds)
      || !sameUnlocks(saved.bSideSongIds === undefined ? [] : saved.bSideSongIds, data.bSideSongIds ?? [])) return null;
    return data;
  } catch {
    return null;
  }
}

// Backups from two machines can include the same performances. Never sum their
// scores. Preserve the local first-clear pass, band memories and chosen partner.
export function mergeTour(local: CareerData, incoming: CareerData): CareerData {
  const songStars = new Map(Object.entries(local.songStars));
  for (const [id, stars] of Object.entries(incoming.songStars)) {
    songStars.set(id, Math.max(stars, songStars.get(id) ?? 0));
  }
  const songs = Object.fromEntries(BAND_ORDER.map(id => [id,
    [...(local.band?.songs[id] ?? []), ...(incoming.band?.songs[id] ?? [])],
  ]));
  const merged = {
    ...local,
    songStars: Object.fromEntries(songStars),
    totalScore: Math.max(local.totalScore, incoming.totalScore),
    selectedVenueId: local.totalScore || local.clearedVenueIds.length ? local.selectedVenueId : incoming.selectedVenueId,
    clearedVenueIds: [...local.clearedVenueIds, ...incoming.clearedVenueIds],
    tourPasses: { ...incoming.tourPasses, ...local.tourPasses },
    encoreSongIds: [...local.encoreSongIds, ...incoming.encoreSongIds],
    bSideSongIds: [...(local.bSideSongIds ?? []), ...(incoming.bSideSongIds ?? [])],
    unlockedAchievements: [...local.unlockedAchievements, ...incoming.unlockedAchievements],
    finaleCleared: local.finaleCleared || incoming.finaleCleared,
    band: { songs, partner: local.band?.partner ?? incoming.band?.partner },
    rivals: mergeRivals(local.rivals, incoming.rivals),
  };
  // Apply the same sequencing, memory limits and unlock filters as a reload.
  return parseCareer(JSON.stringify(merged), local);
}
