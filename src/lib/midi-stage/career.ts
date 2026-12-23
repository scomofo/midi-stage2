import { stars } from "./engine";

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

export type CareerData = {
  version: 2;
  songStars: Record<string, number>; // songId -> best stars
  unlockedAchievements: string[]; // achievementIds
  clearedVenueIds: string[]; // sequential, one qualifying gig per room
  totalScore: number;
  selectedVenueId: string;
};

// Keep the original storage key so upgrades retain song bests and venue access.
const CAREER_STORAGE_KEY = "midi-stage-career-v1";

export function newCareer(): CareerData {
  return { version: 2, songStars: {}, unlockedAchievements: [], clearedVenueIds: [], totalScore: 0, selectedVenueId: VENUES[0]!.id };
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
  stars: number;
  gained: number;
  cleared: boolean;
  unlocked?: Venue;
  credited: boolean;
};

export function checkNewAchievements(
  currentData: CareerData,
  session: { mode: "practice" | "autoplay" } | {
    mode: "performance";
    songId: string;
    venueId: string;
    accuracy: number;
    hits: number;
    holds: number;
    holdTargets: number;
    score: number;
    maxCombo: number;
    overdriveActivated: boolean;
    isGuitar: boolean;
  },
): { updatedData: CareerData; newlyUnlocked: Achievement[]; tour?: TourResult } {
  if (session.mode !== "performance") {
    return { updatedData: currentData, newlyUnlocked: [] };
  }
  const tour: TourResult = { venueId: session.venueId, stars: 0, gained: 0, cleared: false, credited: false };
  if (session.hits <= 0 || session.score <= 0 || (session.holdTargets > 0 && session.holds === 0)) {
    return { updatedData: currentData, newlyUnlocked: [], tour };
  }
  // Score still rewards individual hits. Tour stars require both the attacks
  // and the sustains, including missed holds that never had a key-down.
  const sustain = session.holdTargets ? 100 * session.holds / session.holdTargets : 100;
  const mastery = Math.min(session.accuracy, sustain);
  const before = getTourProgress(currentData);
  tour.credited = true;
  tour.stars = stars(mastery);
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
