import { HOUSE_RIFF, type HouseNote, type Riff } from "./house-lights";
import type { HouseFrame } from "./house-session";
import { scoreBandSong, type Chord } from "./song-score";
import type { Difficulty, Song } from "./types";

export const LIVE_ID = "house-lights-live";
export const RIFF_STORAGE = "midi-stage/house-riff-v1";
export const FIRST_RIFF_STORAGE = "midi-stage/first-house-riff-v1";
let unsavedFirst: Riff | null = null;

export function decodeRiff(raw: string | null): Riff | null {
  if (!raw || !/^[012]{8}$/.test(raw) || raw === "00000000") return null;
  return Array.from(raw, (step) => Number(step) as HouseNote);
}

// An older first-gig handoff doesn't say who played it. Silence also uses the
// house riff, so only a newly witnessed live take can claim that exact pattern.
function playerHandoff(riff: Riff | null) {
  return riff?.join("") === HOUSE_RIFF.join("") ? null : riff;
}

export function firstHouseRiff(): Riff | null {
  try {
    return (
      decodeRiff(window.localStorage.getItem(FIRST_RIFF_STORAGE)) ??
      unsavedFirst ??
      playerHandoff(decodeRiff(window.localStorage.getItem(RIFF_STORAGE)))
    );
  } catch {
    return unsavedFirst;
  }
}

function keepFirst(riff: Riff | null) {
  if (!riff || typeof window === "undefined") return;
  try {
    if (!decodeRiff(window.localStorage.getItem(FIRST_RIFF_STORAGE))) {
      window.localStorage.setItem(FIRST_RIFF_STORAGE, riff.join(""));
    }
    unsavedFirst = null;
  } catch {
    // Still available when navigating between the opener and Studio in this tab.
    unsavedFirst ??= riff;
  }
}

export function rememberHouseTake({ status, take }: Pick<HouseFrame, "status" | "take">) {
  if (status === "complete" && take.mode === "live" && take.reply === "player") {
    keepFirst(firstHouseRiff() ?? take.riff);
  }
}

// A fragment carries the take across the route change without sending it to a server.
// Only an explicit handoff changes the player's most recent live arrangement.
export function loadGig(hash: string): { riff: Riff; enterGig: boolean } {
  const incoming = hash.startsWith("#gig-") ? decodeRiff(hash.slice(5)) : null;
  const first = incoming && (firstHouseRiff() ?? playerHandoff(incoming));
  let riff = incoming;
  try {
    if (incoming) window.localStorage.setItem(RIFF_STORAGE, incoming.join(""));
    else riff = decodeRiff(window.localStorage.getItem(RIFF_STORAGE));
  } catch {
    // Storage may be disabled. The band can still play this take.
  }
  keepFirst(first);
  return { riff: riff ?? HOUSE_RIFF, enterGig: !!incoming };
}

const Em: Chord = ["Em7", "vi7", 40];
const C: Chord = ["Cmaj7", "IV", 36];
const Am: Chord = ["Am7", "ii7", 33];
const D: Chord = ["D", "V", 38];
const G: Chord = ["G6", "I", 31];

export function makeHouseLive(difficulty: Difficulty, riff: Riff = HOUSE_RIFF): Song {
  const chill = difficulty === "chill";
  const expert = difficulty === "expert";
  const song = scoreBandSong(
    {
      id: LIVE_ID,
      name: "House Lights Live",
      tag: "SOUL POP",
      art: "hours",
      subtitle: "Keys and guitar trade your eight steps",
      key: "G major",
      bpm: 100,
    },
    difficulty,
    {
      chill:
        "Play E with A and G with S. Hold long notes to the end. Trade your riff with the guitar, then play it together.",
      standard:
        "Trade the riff with the guitar. Add A and B above the melody as the band comes back in.",
      expert:
        "Play the two-note hook in harmony and catch the sixteenth-note pickups into each refrain.",
    },
    [
      ["Soundcheck", [Em, C, Am, D]],
      ["Your riff", [Em, C, Am, G]],
      ["Guitar reply", [Em, Am, C, D]],
      ["Full band", [G, C, Em, C]],
      ["Breakdown", [Am, Em, C, D]],
      ["Last chorus", [G, C, Am, G]],
    ],
    ({ section, index, root, last, keys, guitar, bass, drum }) => {
      const intro = section === "Soundcheck";
      const solo = section === "Guitar reply";
      const drop = section === "Breakdown";
      const chorus = section === "Full band" || section === "Last chorus";
      const unison = chorus && !last;
      const odd = index % 2 === 1;
      const chord = [root + 12, root + (root === 40 || root === 33 ? 15 : 16), root + 19];
      if (section === "Last chorus" && last) {
        drum(0, 36, 118);
        drum(0, 49, 107);
        guitar(0, chord, 3.2, 106);
        bass(0, root, 3.3, 110);
        keys(0, chill ? 67 : [67, 71], 3, 108);
        return;
      }
      // Warm up with two slow heads. Leave space around the guitar's answer.
      if (intro || drop || solo || (chorus && last)) {
        const start = odd ? 67 : 64;
        keys(0, start, drop || solo ? 2.6 : 1.4, 96);
        if (!(drop || solo)) keys(2, odd ? 64 : 67, 0.9, 87);
        if (!chill && !solo) keys(3, odd ? 69 : 71, 0.42, 86);
        if ((last || expert) && !solo) keys(3.5, last ? 67 : 64, 0.35, 79);
        if (expert && last) keys(3.75, 69, 0.2, 72);
      }
      if (section === "Your riff" || solo || unison) {
        riff.forEach((value, i) => {
          if (!value) return;
          const pitch = value === 1 ? 64 : 67;
          if (solo || unison) guitar(i / 2, pitch + 12, 0.41, solo ? 108 : 87);
          if (!solo)
            keys(
              i / 2,
              expert && unison ? [pitch, pitch + (value === 1 ? 5 : 4)] : pitch,
              0.38,
              i % 2 ? 88 : 102,
            );
        });
      }
      // Muted upstrokes in the verse, wider syncopated chords in the chorus.
      if (!solo && !drop) {
        guitar(0.5, chord, 0.25, intro ? 63 : 79);
        guitar(2.5, chord, 0.32, 76);
        if (chorus) guitar(1.5, chord, 0.22, 84);
      } else if (drop) guitar(0, chord, 2.8, 68);
      bass(0, root, drop ? 2.4 : 1.08, 105);
      if (!drop) {
        if (!intro) bass(1.5, root + (odd ? 7 : 12), 0.33, 82);
        bass(2, root, 0.68, 93);
        if (odd || chorus) bass(3.5, root + 7, 0.34, 83);
      }

      drum(0, 36, 108);
      if (drop && !last) {
        drum(2, 38, 58);
        return;
      }
      for (let i = 0; i < 8; i++) {
        if (last && i >= 6) break;
        if (!i && chorus && !index) drum(0, 49, 96);
        else drum(i / 2, chorus && i % 2 ? 46 : 42, i % 2 ? 56 : 76);
      }
      drum(1, 38, 101);
      drum(2, 36, 98);
      if (chorus || (!intro && !odd)) drum(1.5, 36, 83);
      drum(3, 38, 106);
      if (last) {
        drum(3.5, 47, 92);
        drum(3.75, 45, 104);
      } else if (odd) drum(3.5, 36, 78);
    },
  );
  return { ...song, variation: riff.join("") };
}
