import type { CareerData } from "./career";

export type ReturnShow = {
  venueId: string;
  songId: string;
  title: string;
  rewardId: string;
  rewardTitle: string;
  goal: string;
};

export const RETURN_SHOWS: readonly ReturnShow[] = [
  {
    venueId: "garage", songId: "first-rehearsal", title: "First Rehearsal",
    rewardId: "b-side-garage", rewardTitle: "Basement Tapes", goal: "Land 6 Perfect hits.",
  },
  {
    venueId: "neon-club", songId: "neon-circuit", title: "Neon Circuit",
    rewardId: "b-side-neon-club", rewardTitle: "Night Shift", goal: "Reach a 16-note streak.",
  },
  {
    venueId: "music-hall", songId: "after-hours", title: "After Hours",
    rewardId: "b-side-music-hall", rewardTitle: "Velvet Echo", goal: "Reach 92% attack accuracy.",
  },
  {
    venueId: "amphitheater", songId: "overdrive-horizon", title: "Overdrive Horizon",
    rewardId: "b-side-amphitheater", rewardTitle: "Open Skies", goal: "Activate Overdrive.",
  },
  {
    venueId: "world-arena", songId: "voltage-run", title: "Voltage Run",
    rewardId: "b-side-world-arena", rewardTitle: "Victory Lap", goal: "Earn 5 stars.",
  },
];

export function activeReturnShow(data: Pick<CareerData, "clearedVenueIds" | "bSideSongIds">, venueId: string, songId: string) {
  if (!data.clearedVenueIds.includes(venueId)) return;
  return RETURN_SHOWS.find(show => show.venueId === venueId && show.songId === songId
    && !data.bSideSongIds?.includes(show.rewardId));
}

// The sleeve keeps its tour order, regardless of which stop the player revisits first.
// A legacy best alone can't tell us which room the song was played in.
export function collectedBSides(data: Pick<CareerData, "clearedVenueIds" | "songStars">, ids: readonly unknown[]) {
  return RETURN_SHOWS.filter(({ venueId, songId, rewardId }) => ids.includes(rewardId)
    && data.clearedVenueIds.includes(venueId) && data.songStars[songId] >= (venueId === "world-arena" ? 5 : 3))
    .map(({ rewardId }) => rewardId);
}

type ReturnStats = {
  perfect: number;
  maxCombo: number;
  accuracy: number;
  overdriveActivated: boolean;
  stars: number;
};

/** Live progress and the result use the same goal, separate from the three-star minimum. */
export function returnProgress(venueId: string, stats: ReturnStats) {
  switch (venueId) {
    case "garage":
      return { met: stats.perfect >= 6, label: "Perfect goal", value: `${Math.min(stats.perfect, 6)}/6`, detail: `${stats.perfect} Perfect hits` };
    case "neon-club":
      return { met: stats.maxCombo >= 16, label: "Streak goal", value: `${Math.min(stats.maxCombo, 16)}/16`, detail: `Best streak · ${stats.maxCombo} notes` };
    case "music-hall":
      return { met: stats.accuracy >= 92, label: "Attack goal", value: "92%", detail: `${Math.floor(stats.accuracy * 10) / 10}% attack accuracy` };
    case "amphitheater":
      return { met: stats.overdriveActivated, label: "Boost goal", value: stats.overdriveActivated ? "1/1" : "0/1",
        detail: stats.overdriveActivated ? "Overdrive activated" : "Overdrive unused" };
    case "world-arena":
      return { met: stats.stars >= 5, label: "Star goal", value: `${stats.stars}/5`, detail: `${stats.stars} ${stats.stars === 1 ? "star" : "stars"}` };
  }
}
