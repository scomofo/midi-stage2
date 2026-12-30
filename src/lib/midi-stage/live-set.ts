import { FINALE_ID, getTourProgress, type CareerData } from "./career";
import { decodeRiff, LIVE_ID } from "./house-encore";
import { hasScoredGuitar } from "./lineup";
import { INSTRUMENTS, type Instrument, type Player, type Song } from "./types";

export type LiveTrack = Pick<Song, "id" | "name" | "bpm" | "duration"> & {
  imported?: string;
  blocked?: string;
};
export type LiveBill = {
  venueId: string;
  venueName: string;
  tracks: LiveTrack[];
  partner?: Instrument;
  riff: string | null;
  chase?: "band" | "best" | "off";
  notice?: string;
};
export type ChaseResult = { name: string; target: number };
export type LiveResult = {
  chase?: ChaseResult;
  score: number;
  stars: number;
  combo: number;
  accuracy: number; // 0–1, like energy
  energy: number;
};

// One list of choices per slot. The previous room’s bonus song can open the
// next show. Lock the running order before the first count, even if the
// player unlocks another encore halfway through the set.
const bills: Record<string, string[][]> = {
  garage: [["first-rehearsal"], ["paper-planes"], ["copper-wire"]],
  "neon-club": [["encore-ignition", "after-hours"], ["neon-circuit"], ["encore-afterglow", "satellite-heart"]],
  "music-hall": [["encore-afterglow", "copper-wire"], ["encore-velvet", "after-hours"], ["open-stage"]],
  amphitheater: [["encore-velvet", "open-stage"], ["encore-sundown", "neon-circuit"], ["satellite-heart"]],
  "world-arena": [["encore-sundown", "satellite-heart"], ["voltage-run"], [FINALE_ID, "overdrive-horizon"], [LIVE_ID]],
};

function playable(career: CareerData, song: Song) {
  return song.original && !song.guitarMode && !song.audioAssetId && song.matching !== "rhythm" &&
    (!song.id.startsWith("encore-") || career.encoreSongIds.includes(song.id)) &&
    (!song.id.startsWith("b-side-") || career.bSideSongIds?.includes(song.id)) &&
    INSTRUMENTS.every(type => song.parts.some(part => part.type === type && part.notes.length));
}

function track({ id, name, bpm, duration }: Song): LiveTrack {
  return { id, name, bpm, duration };
}

export function setlistChoices(career: CareerData, songs: readonly Song[], players?: readonly Player[], guitarReady = false): LiveTrack[] {
  if (!getTourProgress(career).unlocked.some(v => v.id === career.selectedVenueId)) return [];
  const choices = songs.filter(song => song.id !== LIVE_ID && playable(career, song)).map(track);
  // Keep incompatible imports visible. Never silently switch off an
  // instrument or let the engine fall back to a different part mid-show.
  if (players) {
    const lineup = players.filter(p => p.enabled);
    for (const song of songs) {
      if (song.original || !song.id.startsWith("import:") || song.guitarMode === "fret-strum") continue;
      const available = players.filter(p => song.parts.some(part => part.type === p.type && part.notes.length));
      const imported = song.audioAssetId ? "Recording" : song.matching === "rhythm" ? "Rhythm"
        : /\.midi?$/i.test(song.subtitle) ? "MIDI" : "Chart";
      const blocked = !available.length ? "No playable parts"
        : !lineup.length || !lineup.every(p => available.includes(p)) ? "Parts available · " + available.map(p => p.label).join(", ")
        : hasScoredGuitar(song, players) && !guitarReady ? "Connect guitar MIDI" : undefined;
      choices.push({ ...track(song), imported, blocked });
    }
  }
  return choices.sort((a, b) => a.name.localeCompare(b.name, "en"));
}

export function liveBill(career: CareerData, songs: readonly Song[], riff: string | null): LiveBill | null {
  const venue = getTourProgress(career).unlocked.find(v => v.id === career.selectedVenueId);
  if (!venue || !bills[venue.id]) return null;
  const tracks: LiveTrack[] = [];
  const available = (id: string) => songs.find(song => song.id === id && playable(career, song));
  for (const choices of bills[venue.id]) {
    const song = choices.map(available).find(Boolean);
    if (!song) return null;
    tracks.push(track(song));
  }
  return {
    venueId: venue.id, venueName: venue.name, tracks, partner: career.band?.partner,
    riff: venue.id === "world-arena" && decodeRiff(riff) ? riff : null,
  };
}

// Picking a song already on the ticket trades places with it. The final
// stadium slot is always reserved for the first riff, even on a custom bill.
export function placeTrack(bill: LiveBill, slot: number, song: LiveTrack): LiveBill {
  const current = bill.tracks[slot];
  if (!current || song.blocked || current.id === song.id || current.id === LIVE_ID || song.id === LIVE_ID) return bill;
  const tracks = bill.tracks.slice();
  const from = tracks.findIndex(t => t.id === song.id);
  if (from !== -1) tracks[from] = current;
  tracks[slot] = song;
  return { ...bill, tracks };
}

export const setlistKey = (venueId: string) => "midi-stage/setlist-v1/" + venueId;

// Save the main song IDs and optional race setting. Venue access, unlocks, charts, stage partner
// and the personalized encore always come from the current career.
export function savedBill(bill: LiveBill, choices: readonly LiveTrack[], storage?: Pick<Storage, "getItem">): LiveBill {
  try {
    const raw = (storage ?? window.localStorage).getItem(setlistKey(bill.venueId));
    if (!raw) return bill;
    const saved = JSON.parse(raw);
    const ids: unknown = Array.isArray(saved) ? saved : saved?.tracks;
    if (!Array.isArray(ids) || ids.length !== 3 || new Set(ids).size !== 3) return bill;
    const tracks: LiveTrack[] = [];
    for (const id of ids) {
      const song = choices.find(t => t.id === id);
      if (typeof id === "string" && id.startsWith("import:") && (!song || song.blocked)) {
        const reason = song ? song.name + " · " + song.blocked : "An imported song is missing";
        return { ...bill, notice: reason + ". Showing the venue setlist. Your saved order is unchanged." };
      }
      if (!song || id === LIVE_ID) return bill;
      tracks.push(song);
    }
    const chase = saved.chase === "best" || saved.chase === "off" ? saved.chase : undefined;
    return { ...bill, tracks: [...tracks, ...bill.tracks.slice(3)], ...(chase && { chase }) };
  } catch {
    return bill;
  }
}

export function saveBill(bill: LiveBill, standard: LiveBill, storage?: Pick<Storage, "setItem" | "removeItem">): boolean {
  try {
    const target = storage ?? window.localStorage;
    const key = setlistKey(bill.venueId);
    const ids = bill.tracks.slice(0, 3).map(t => t.id);
    // An unmodified lineup should keep adapting when an encore unlocks.
    if (ids.every((id, i) => id === standard.tracks[i].id)) target.removeItem(key);
    else if (bill.chase && bill.chase !== "band" && bill.tracks.some(t => t.imported)) {
      target.setItem(key, JSON.stringify({ tracks: ids, chase: bill.chase }));
    } else target.setItem(key, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}

type Line = { id: Instrument; line: string };

const roomSounds: Record<string, string> = {
  garage: "Hear that? Someone’s knocking on the garage door.",
  "neon-club": "Even the arcade machines went quiet. Hear that?",
  "music-hall": "Hear that echo from the top balcony?",
  amphitheater: "Can you hear the kids up on the hill?",
  "world-arena": "Hear that? It takes a beat to reach the cheap seats.",
};

/** A short exchange between musicians while the next part loads. */
export function stageBanter(bill: LiveBill, completed: readonly LiveResult[]): Line[] {
  const n = completed.length;
  const last = completed[n - 1];
  if (!last || n > bill.tracks.length) return [];
  const next = bill.tracks[n];
  const previous = bill.tracks[n - 1].name;
  const encore = next?.id === LIVE_ID;
  const stadiumBow = !next && bill.tracks[n - 1].id === LIVE_ID;

  if (encore || stadiumBow) {
    const id = bill.partner ?? "guitar";
    const call = encore
      ? bill.riff ? "I found your first riff on the green tape." : "Remember the house riff from soundcheck?"
      : bill.riff ? "That was your riff. All the way up in the stands." : "Hear them humming the house riff on the way out?";
    const reply = encore ? {
      keys: "I’ll take the first pass. Guitar, answer me.",
      drums: "Eight steps. Same count as the garage.",
      bass: "Play it again. I’ll bring the floor in underneath.",
      guitar: "Play it once. I’ll send it back an octave higher.",
    } : {
      keys: "I’m keeping both takes on the same tape.",
      drums: "Can we fit eighty thousand people in the van?",
      bass: "That last note’s still in the floor. Feel it?",
      guitar: "One more bow. They need to see who played it.",
    };
    return [{ id: id === "keys" ? "bass" : "keys", line: call }, { id, line: reply[id] }];
  }

  if (!next) {
    const id = bill.partner ?? "keys";
    const best = completed.reduce((top, result, i) => result.score > completed[top].score ? i : top, 0);
    const line = completed[best].score
      ? `Biggest score of the night on ${bill.tracks[best].name}!`
      : "We made it through all three. Take a bow.";
    const reply = {
      keys: "I left the tape running. Listen to that applause.",
      drums: "Three songs and both sticks still in one piece!",
      bass: "Give me a hand with the amp on the way out?",
      guitar: "You get the last pick. Catch!",
    };
    return [{ id: id === "drums" ? "guitar" : "drums", line }, { id, line: reply[id] }];
  }

  if (n === 1) {
    const id = bill.partner ?? "drums";
    const tight = last.stars >= 3;
    const call = {
      keys: tight ? `I’m keeping that take of ${previous}.` : "Leave the tape rolling. We’ve got time.",
      drums: last.combo >= 8 ? `${last.combo} in a row! I ran out of fingers.` : "Watch my sticks. We’ll find the beat together.",
      bass: tight ? "I felt that one through the soles of my boots." : "Breathe. Follow the low end back in.",
      guitar: last.accuracy >= .9 ? `You tore through ${previous}!` : "I’ll come over to your side for this one.",
    };
    return [
      { id, line: call[id] },
      id === "keys" ? { id: "guitar", line: `Good. I’ve got a new pick for ${next.name}.` }
        : { id: "keys", line: `Tape’s still running. Let’s cut ${next.name}.` },
    ];
  }

  const id = bill.partner ?? "bass";
  const loud = last.energy >= .6;
  const reply = {
    keys: loud ? "They’re louder than us on the tape!" : "Hold it. I want to get that on tape.",
    drums: loud ? "They’re counting us in!" : "I’ll give them four on the rim.",
    bass: loud ? "It’s coming right through the stage." : "Leave a little space. Let them come to us.",
    guitar: loud ? "Turn me up! I can barely hear my amp!" : "I’ll play a little softer. Let’s hear them.",
  };
  return [{ id: id === "guitar" ? "bass" : "guitar", line: roomSounds[bill.venueId] }, { id, line: reply[id] }];
}
