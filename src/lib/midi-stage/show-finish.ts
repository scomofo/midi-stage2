import { VENUES, getTourProgress, type CareerData, type TourResult } from "./career";
import type { Song } from "./types";

export type Finish = "retry" | "clear" | "tour" | "platinum";

// Celebrate milestones on the performance that earned them. A returning
// player can still miss the target after completing the tour.
export function showFinish(tour?: TourResult): Finish | undefined {
  if (!tour) return;
  if (tour.stars < 3) return "retry";
  if (tour.platinum) return "platinum";
  if (tour.cleared && tour.venueId === VENUES.at(-1)!.id) return "tour";
  return "clear";
}

// Use the first-clear passes, never the current personal best. Older
// careers can include a stamp with no surviving record of that set.
export function tourHighlights(career: CareerData, songs: readonly Pick<Song, "id" | "name">[]) {
  const progress = getTourProgress(career);
  if (!progress.complete) return null;
  const stops = VENUES.map(venue => {
    const pass = career.tourPasses?.[venue.id];
    const title = pass && songs.find(s => s.id === pass.songId)?.name;
    return { venue, pass, title };
  });
  return {
    stops,
    platinum: career.finaleCleared,
    stars: progress.totalStars,
    score: career.totalScore,
    encores: career.encoreSongIds.length,
  };
}
