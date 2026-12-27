import { ENCORES, FINALE_ID, getTourProgress, suggestedSet, type CareerData } from "./career";
import type { Song } from "./types";

export type TourSet = {
  songId: string;
  title: string;
  venueId: string;
  reason: string;
  kind: "clear" | "stars" | "encore" | "finale" | "complete";
};

// Only songs that work for the whole band. Leave imports, the live riff
// and the dedicated guitar arrangements to the player's own setlist.
const bandSets = [
  "first-rehearsal", "paper-planes", "neon-circuit", "after-hours", "copper-wire",
  "open-stage", "satellite-heart", "overdrive-horizon", "voltage-run",
];

/** Follow the furthest open room even when an older stage is selected. */
export function nextTourSet(data: CareerData, songs: readonly Pick<Song, "id" | "name">[]): TourSet | null {
  const { current, next, cleared, needed } = getTourProgress(data);
  const titles = new Map(songs.map(song => [song.id, song.name]));
  const earned = ENCORES.filter(track => data.encoreSongIds.includes(track.songId)).map(track => track.songId);
  const available = [...earned.reverse(), ...bandSets].filter(id => titles.has(id));
  const best = (id: string) => data.songStars[id] ?? 0;
  // Stable ties favor the newest room's encore, then the shorter band sets.
  const fresh = available.sort((a, b) => best(a) - best(b))[0];
  const offer = (kind: TourSet["kind"], venueId: string, id: string | undefined, reason: string): TourSet | null =>
    id && titles.has(id) ? { kind, venueId, songId: id, title: titles.get(id)!, reason } : null;

  if (!cleared) {
    const handoff = suggestedSet(data, current.id).songId;
    const preferred = current.id === "garage" || handoff !== "first-rehearsal" || !best(handoff);
    const song = preferred && titles.has(handoff) ? handoff : fresh;
    return offer("clear", current.id, song, `Earn 3 stars at ${current.name}.`);
  }
  if (next) {
    if (!fresh || best(fresh) >= 5) return null;
    const previous = best(fresh);
    const gap = `${needed} more ${needed === 1 ? "star" : "stars"}`;
    const reason = previous + needed > 5
      ? `Earn ${gap} across multiple songs to open ${next.name}.`
      : previous
        ? `Earn ${gap} for ${next.name} by raising your best from ${previous} to ${previous + needed}.`
        : `Earn ${gap} to open ${next.name}.`;
    return offer("stars", current.id, fresh, reason);
  }

  // Platinum doesn't require the four earlier optional encores. Give the
  // stadium finale priority, then send collectors back for any they missed.
  if (!data.finaleCleared && data.encoreSongIds.includes(FINALE_ID)) {
    return offer("finale", current.id, FINALE_ID, `Earn 3 stars on Last Light at ${current.name} for platinum.`);
  }
  const missing = ENCORES.filter(track => !data.encoreSongIds.includes(track.songId));
  const challenge = missing.find(track => track.songId === FINALE_ID) ?? missing[0];
  if (challenge) {
    const handoff = suggestedSet(data, challenge.venueId).songId;
    const goal = challenge.goal[0].toLowerCase() + challenge.goal.slice(1);
    return offer("encore", challenge.venueId, titles.has(handoff) ? handoff : fresh,
      `For ${challenge.title}, ${goal.slice(0, -1)} in a 3-star show.`);
  }
  return offer("complete", current.id, FINALE_ID, "You earned platinum and collected all five encores.");
}
