import { stars } from "./engine";
import { BAND_ORDER, parseBonds, updateBonds, type BandBonds } from "./band-bonds";
import { activeReturnShow, collectedBSides, returnProgress } from "./return-shows";
import { parseRivals, RIVALS, rivalOpen, settleRival, type Rival, type RivalRecords, type RivalResult } from "./rivals";
import type { Instrument } from "./types";

export type Venue = {
  id: string;
  name: string;
  location: string;
  capacity: string;
  starsRequired: number;
  description: string;
  badge: string;
  primaryColor: string;
  accentColor: string;
  pyroIntensity: number;
};

export const VENUES: Venue[] = [
  {
    id: "garage",
    name: "The Rehearsal Garage",
    location: "Suburban Underground",
    capacity: "50 fans",
    starsRequired: 0,
    description: "Where legends begin. Raw acoustics and concrete walls.",
    badge: "🏚️",
    primaryColor: "#8fd4c4",
    accentColor: "#c4a882",
    pyroIntensity: 1,
  },
  {
    id: "neon-club",
    name: "Neon Circuit Club",
    location: "Downtown Arcade District",
    capacity: "800 fans",
    starsRequired: 3,
    description: "Laser-lit club with pulsing bass and an energetic crowd.",
    badge: "🌆",
    primaryColor: "#e07a7a",
    accentColor: "#7ecfc0",
    pyroIntensity: 1.5,
  },
  {
    id: "music-hall",
    name: "Metropolis Music Hall",
    location: "City Center",
    capacity: "3,500 fans",
    starsRequired: 7,
    description: "Grand acoustics and brilliant spotlight rigs.",
    badge: "🏛️",
    primaryColor: "#8aa4c4",
    accentColor: "#e0b27a",
    pyroIntensity: 2,
  },
  {
    id: "amphitheater",
    name: "Sunburst Amphitheater",
    location: "Festival Grounds",
    capacity: "25,000 fans",
    starsRequired: 12,
    description: "Open-air festival stage under the stars.",
    badge: "🌅",
    primaryColor: "#ff9900",
    accentColor: "#ff0077",
    pyroIntensity: 3,
  },
  {
    id: "world-arena",
    name: "World Arena Stadium",
    location: "Global Tour Mainstage",
    capacity: "80,000 fans",
    starsRequired: 18,
    description: "The ultimate AAA stage with stadium pyrotechnics.",
    badge: "🏟️",
    primaryColor: "#00ffff",
    accentColor: "#ff00ff",
    pyroIntensity: 4,
  },
];

export type Achievement = {
  id: string;
  title: string;
  description: string;
  icon: string;
};

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: "first_gig",
    title: "First Gig",
    description: "Earn at least 3 stars on a full song.",
    icon: "🎸",
  },
  {
    id: "overdrive_master",
    title: "Stage Overdrive",
    description: "Activate Overdrive mode during a performance.",
    icon: "⚡",
  },
  {
    id: "flawless_virtuoso",
    title: "Virtuoso",
    description: "Reach 95% attack accuracy and finish at least 95% of holds.",
    icon: "⭐",
  },
  {
    id: "century_streak",
    title: "100 Note Streak",
    description: "Reach a 100-note streak during a performance.",
    icon: "🔥",
  },
  {
    id: "tour_legend",
    title: "Tour Legend",
    description: "Unlock all 5 World Tour venues.",
    icon: "🏆",
  },
  {
    id: "guitar_hero",
    title: "String Master",
    description: "Earn 3 stars on either Backline Drive guitar arrangement.",
    icon: "🎼",
  },
  {
    id: "world_arena_rockstar",
    title: "Stadium Rockstar",
    description: "Earn 3 stars at World Arena Stadium.",
    icon: "🏟️",
  },
];

export type TourPass = {
  songId: string;
  stars: number;
  score: number;
  maxCombo: number;
  accuracy: number;
  holds: number;
  holdTargets: number;
};

export type CareerData = {
  version: 2;
  songStars: Record<string, number>; // songId -> best stars
  unlockedAchievements: string[]; // achievementIds
  clearedVenueIds: string[]; // sequential, one qualifying gig per room
  tourPasses?: Record<string, TourPass>; // first clear by venue, absent on older saves
  band?: BandBonds;
  rivals?: RivalRecords;
  encoreSongIds: string[];
  bSideSongIds?: string[];
  finaleCleared: boolean;
  totalScore: number;
  selectedVenueId: string;
};

// Keep the original storage key so upgrades retain song bests and venue access.
export const CAREER_STORAGE_KEY = "midi-stage-career-v1";

export function newCareer(): CareerData {
  return {
    version: 2, songStars: {}, unlockedAchievements: [], clearedVenueIds: [],
    encoreSongIds: [], finaleCleared: false, totalScore: 0, selectedVenueId: VENUES[0]!.id,
  };
}

export const FINALE_ID = "encore-headliner";

// The ideal tour passes each new song on to the next room. Every challenge
// works independently, including when a player revisits an earlier stage.
export const ENCORES = [
  { venueId: "garage", songId: "encore-ignition", title: "First Sparks", goal: "Reach an 8-note streak.", suggestedSongId: "first-rehearsal" },
  { venueId: "neon-club", songId: "encore-afterglow", title: "Neon Relay", goal: "Land 12 Perfect hits.", suggestedSongId: "encore-ignition" },
  { venueId: "music-hall", songId: "encore-velvet", title: "Velvet Hour", goal: "Reach 90% attack accuracy.", suggestedSongId: "encore-afterglow" },
  { venueId: "amphitheater", songId: "encore-sundown", title: "Daybreak", goal: "Activate Overdrive with Shift + Enter at 30% charge.", suggestedSongId: "encore-velvet" },
  { venueId: "world-arena", songId: FINALE_ID, title: "Last Light", goal: "Hit every note and finish every hold.", suggestedSongId: "encore-sundown" },
];

export function suggestedSet(data: CareerData, venueId: string) {
  const preferred = ENCORES.find((track) => track.venueId === venueId)?.suggestedSongId;
  const previous = ENCORES.find((track) => track.songId === preferred && data.encoreSongIds.includes(track.songId));
  return previous ?? { songId: "first-rehearsal", title: "First Rehearsal" };
}

type PerformanceStats = {
  maxCombo: number;
  perfect: number;
  accuracy: number;
  overdriveActivated: boolean;
  miss: number;
};

export function encoreBlocker(venueId: string, noteCounts: number[], hasOverdrive: boolean) {
  const longest = Math.max(0, ...noteCounts);
  if (!longest) return "This lineup has no notes to play.";
  if (venueId === "garage" && longest < 8) return "The streak needs at least 8 notes on one part.";
  if (venueId === "neon-club" && noteCounts.reduce((a, b) => a + b, 0) < 12) return "This set has fewer than 12 notes.";
  if (venueId === "amphitheater") {
    if (!hasOverdrive) return "House Lights Live uses the riff guide in place of Overdrive.";
    // Each Perfect adds 3.5% to that player's meter. It takes 30% to activate.
    if (longest < 9) return "Overdrive needs at least 9 notes on one part.";
  }
}

export function encoreProgress(venueId: string, stats: PerformanceStats & { unfinished: number }) {
  switch (venueId) {
    case "garage":
      return { met: stats.maxCombo >= 8, label: "Streak goal", value: `${Math.min(stats.maxCombo, 8)}/8`, detail: `Best streak · ${stats.maxCombo} notes` };
    case "neon-club":
      return { met: stats.perfect >= 12, label: "Perfect goal", value: `${Math.min(stats.perfect, 12)}/12`, detail: `${stats.perfect} Perfect hits` };
    case "music-hall":
      return { met: stats.accuracy >= 90, label: "Attack goal", value: "90%", detail: `${Math.floor(stats.accuracy * 10) / 10}% attack accuracy` };
    case "amphitheater":
      return { met: stats.overdriveActivated, label: "Boost goal", value: stats.overdriveActivated ? "1/1" : "0/1",
        detail: stats.overdriveActivated ? "Overdrive activated" : "Overdrive unused" };
    case "world-arena":
      return {
        met: stats.miss === 0 && stats.unfinished === 0,
        label: "Notes lost", value: String(stats.miss + stats.unfinished),
        detail: `${stats.miss} missed · ${stats.unfinished} unfinished holds`,
      };
  }
}

export function getTotalStars(data: CareerData): number {
  return Object.values(data.songStars).reduce((sum, count) => sum + count, 0);
}

export function getTourProgress(data: CareerData) {
  const totalStars = getTotalStars(data);
  const unlocked = [VENUES[0]!];
  for (const venue of VENUES.slice(1)) {
    if (totalStars < venue.starsRequired || !data.clearedVenueIds.includes(unlocked.at(-1)!.id)) break;
    unlocked.push(venue);
  }
  const current = unlocked.at(-1)!;
  const next = VENUES[unlocked.length];
  const cleared = data.clearedVenueIds.includes(current.id);
  const needed = next ? Math.max(0, next.starsRequired - totalStars) : 0;
  return { totalStars, unlocked, current, next, needed, cleared, complete: !next && cleared };
}

export function tourMastery({ accuracy, holds, holdTargets }: Pick<TourPass, "accuracy" | "holds" | "holdTargets">) {
  return Math.min(accuracy, holdTargets ? 100 * holds / holdTargets : 100);
}

function parseTourPass(raw: unknown, data: CareerData): TourPass | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
  const { songId, stars: earned, score, maxCombo, accuracy, holds, holdTargets } = raw as Partial<TourPass>;
  const count = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  if (typeof songId !== "string" || !Object.hasOwn(data.songStars, songId) ||
      !count(earned) || earned < 3 || earned > data.songStars[songId] ||
      !count(score) || !score || score > data.totalScore || !count(maxCombo) || !maxCombo ||
      typeof accuracy !== "number" || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100 ||
      !count(holds) || !count(holdTargets) || holds > holdTargets ||
      stars(tourMastery({ accuracy, holds, holdTargets })) !== earned) return;
  return { songId, stars: earned, score, maxCombo, accuracy, holds, holdTargets };
}

export function parseCareer(raw: string | null, fallback = newCareer()): CareerData {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
      (parsed.version !== undefined && parsed.version !== 1 && parsed.version !== 2)) return fallback;
    const data = newCareer();
    if (parsed.songStars && typeof parsed.songStars === "object" && !Array.isArray(parsed.songStars)) {
      data.songStars = Object.fromEntries(Object.entries(parsed.songStars).filter((entry): entry is [string, number] => {
        const [id, value] = entry;
        return id.length > 0 && typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 5;
      }));
    }
    if (Array.isArray(parsed.unlockedAchievements)) {
      data.unlockedAchievements = ACHIEVEMENTS.filter(({ id }) => parsed.unlockedAchievements.includes(id)).map(({ id }) => id);
    }
    if (Number.isSafeInteger(parsed.totalScore) && parsed.totalScore >= 0) data.totalScore = parsed.totalScore;

    // Legacy careers unlocked rooms solely by stars. Credit exactly the stops
    // needed to keep them open, never infer another clear from a new save's stars.
    const total = getTotalStars(data);
    for (const [index, venue] of VENUES.entries()) {
      const next = VENUES[index + 1];
      const cleared = parsed.version === 2
        ? Array.isArray(parsed.clearedVenueIds) && parsed.clearedVenueIds.includes(venue.id)
        : next ? total >= next.starsRequired : data.unlockedAchievements.includes("world_arena_rockstar");
      if (total < venue.starsRequired || !cleared) break;
      data.clearedVenueIds.push(venue.id);
    }
    if (parsed.version === 2) {
      const band = parseBonds(parsed.band, data.songStars);
      if (band) data.band = band;
      const rivals = parseRivals(parsed.rivals, data);
      if (rivals) data.rivals = rivals;
    }
    // A pass describes an existing clear. It cannot unlock a venue, and a
    // legacy best does not tell us which show first cleared that room.
    if (parsed.version === 2 && parsed.tourPasses) {
      for (const id of data.clearedVenueIds) {
        const pass = parseTourPass(parsed.tourPasses[id], data);
        if (pass) (data.tourPasses ??= {})[id] = pass;
      }
    }
    if (parsed.version === 2 && Array.isArray(parsed.encoreSongIds)) {
      data.encoreSongIds = ENCORES.filter(({ venueId, songId }) =>
        data.clearedVenueIds.includes(venueId) && parsed.encoreSongIds.includes(songId)).map(({ songId }) => songId);
      data.finaleCleared = parsed.finaleCleared === true && data.encoreSongIds.includes(FINALE_ID)
        && data.songStars[FINALE_ID] >= 3;
    }
    if (parsed.version === 2 && Array.isArray(parsed.bSideSongIds)) {
      const records = collectedBSides(data, parsed.bSideSongIds);
      if (records.length) data.bSideSongIds = records;
    }
    if (getTourProgress(data).unlocked.some(({ id }) => id === parsed.selectedVenueId)) {
      data.selectedVenueId = parsed.selectedVenueId;
    }
    return data;
  } catch {
    return fallback;
  }
}

export function loadCareerData(fallback = newCareer()): CareerData {
  try {
    return parseCareer(localStorage.getItem(CAREER_STORAGE_KEY), fallback);
  } catch {
    return fallback;
  }
}

export function saveCareerData(data: CareerData): boolean {
  try {
    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export type TourResult = {
  venueId: string;
  band?: { earned: Instrument[]; met: Instrument[] };
  rival?: RivalResult;
  invitations?: Instrument[];
  stars: number;
  gained: number;
  cleared: boolean;
  unlocked?: Venue;
  credited: boolean;
  encore?: { met: boolean; detail: string; earned: boolean };
  returnShow?: { met: boolean; detail: string; earned: boolean };
  platinum?: boolean;
};

export function checkNewAchievements(
  currentData: CareerData,
  session: { mode: "practice" | "autoplay" } | PerformanceStats & {
    mode: "performance";
    returnAtStart?: boolean;
    rival?: Rival;
    solos?: number;
    songId: string;
    venueId: string;
    hits: number;
    holds: number;
    holdTargets: number;
    score: number;
    isGuitar: boolean;
  },
): { updatedData: CareerData; newlyUnlocked: Achievement[]; tour?: TourResult } {
  if (session.mode !== "performance") {
    return { updatedData: currentData, newlyUnlocked: [] };
  }
  const tour: TourResult = { venueId: session.venueId, stars: 0, gained: 0, cleared: false, credited: false };
  const before = getTourProgress(currentData);
  const challenge = ENCORES.find(({ venueId }) => venueId === session.venueId);
  const open = before.unlocked.some(({ id }) => id === session.venueId);
  if (challenge && open && !currentData.encoreSongIds.includes(challenge.songId)) {
    const progress = encoreProgress(session.venueId, { ...session, unfinished: session.holdTargets - session.holds });
    if (progress) tour.encore = { met: progress.met, detail: progress.detail, earned: false };
  }
  // Score still rewards individual hits. Tour stars require both the attacks
  // and the sustains, including missed holds that never had a key-down.
  const mastery = tourMastery(session);
  tour.credited = session.hits > 0 && session.score > 0 && (session.holdTargets === 0 || session.holds > 0);
  tour.stars = tour.credited ? stars(mastery) : 0;
  // Check the previous clears before granting this performance's pass.
  // A clear in another tab during the set cannot turn this gig into a return.
  const show = open && session.returnAtStart !== false && activeReturnShow(currentData, session.venueId, session.songId);
  if (show) {
    const progress = returnProgress(show.venueId, { ...session, stars: tour.stars });
    if (progress) tour.returnShow = { met: progress.met, detail: progress.detail, earned: progress.met && tour.stars >= 3 };
  }
  // Only a ticket accepted before the set can count. The same gig cannot
  // earn the invitation and win the duel, or unlock and win a rematch.
  const rival = session.rival;
  const match = rival && open && rivalOpen(currentData, rival)
    && RIVALS[rival.id].songId === session.songId && RIVALS[rival.id].venueId === session.venueId
    ? settleRival(currentData, rival, { ...session, stars: tour.stars, solos: session.solos ?? 0 }) : undefined;
  if (match) tour.rival = match.result;
  if (!tour.credited) return { updatedData: currentData, newlyUnlocked: [], tour };
  tour.gained = Math.max(0, tour.stars - (currentData.songStars[session.songId] ?? 0));
  tour.cleared = tour.stars >= 3 && !before.cleared && session.venueId === before.current.id;
  const nextData: CareerData = {
    ...currentData,
    songStars: { ...currentData.songStars },
    unlockedAchievements: [...currentData.unlockedAchievements],
    clearedVenueIds: tour.cleared ? [...currentData.clearedVenueIds, session.venueId] : currentData.clearedVenueIds,
    totalScore: currentData.totalScore + session.score,
  };
  if (tour.gained) nextData.songStars[session.songId] = tour.stars;
  if (match?.records) nextData.rivals = match.records;
  if (show && tour.returnShow?.earned) {
    nextData.bSideSongIds = collectedBSides(nextData, [...(currentData.bSideSongIds ?? []), show.rewardId]);
  }
  if (tour.stars >= 1) {
    const { bonds, earned, met } = updateBonds(currentData.band, session.songId, session);
    if (bonds) nextData.band = bonds;
    tour.band = { earned, met };
    const invitations = BAND_ORDER.filter(id => {
      const duel = { id, signature: false };
      return !rivalOpen(currentData, duel) && rivalOpen(nextData, duel);
    });
    if (invitations.length) tour.invitations = invitations;
  }
  if (tour.cleared) {
    const { songId, score, maxCombo, accuracy, holds, holdTargets } = session;
    nextData.tourPasses = {
      ...currentData.tourPasses,
      [session.venueId]: { songId, stars: tour.stars, score, maxCombo, accuracy, holds, holdTargets },
    };
  }
  if (tour.stars >= 3 && challenge) {
    if (tour.encore?.met) {
      tour.encore.earned = true;
      nextData.encoreSongIds = [...currentData.encoreSongIds, challenge.songId];
    }
    if (challenge.songId === FINALE_ID && session.songId === FINALE_ID
      && currentData.encoreSongIds.includes(FINALE_ID) && !currentData.finaleCleared) {
      tour.platinum = nextData.finaleCleared = true;
    }
  }
  const after = getTourProgress(nextData);
  if (after.current !== before.current) tour.unlocked = after.current;

  const newlyUnlocked: Achievement[] = [];

  const grant = (id: string) => {
    if (!nextData.unlockedAchievements.includes(id)) {
      nextData.unlockedAchievements.push(id);
      const ach = ACHIEVEMENTS.find((a) => a.id === id);
      if (ach) newlyUnlocked.push(ach);
    }
  };

  if (tour.stars >= 3) grant("first_gig");
  if (session.overdriveActivated) grant("overdrive_master");
  if (mastery >= 95) grant("flawless_virtuoso");
  if (session.maxCombo >= 100) grant("century_streak");
  if (session.isGuitar && tour.stars >= 3 && ["backline-drive", "backline-drive-arcade"].includes(session.songId)) grant("guitar_hero");
  if (!after.next) grant("tour_legend");
  if (after.complete) grant("world_arena_rockstar");

  return { updatedData: nextData, newlyUnlocked, tour };
}
