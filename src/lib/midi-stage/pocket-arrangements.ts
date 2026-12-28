import { scoreBandSong, type Bar, type Chord } from "./song-score";
import type { Song } from "./types";

export const POCKET_SONGS = [
  {
    id: "neon-circuit", name: "Neon Circuit", bpm: 112, bars: 32, tag: "SYNTH ROCK", art: "circuit",
    subtitle: "A driving pocket. A little electricity.",
  },
  {
    id: "after-hours", name: "After Hours", bpm: 88, bars: 24, tag: "DOWNTEMPO", art: "hours",
    subtitle: "Room to breathe. Space to find your groove.",
  },
] as const;

export const POCKET_DESCRIPTION = "Difficulty changes timing windows. The arrangement stays the same.";

// Keep the eight-bar rehearsal markers and a single score at every difficulty.
export function arrangePocketSong(id: 0 | 1): Song {
  const song = scoreBandSong(
    { ...POCKET_SONGS[id], key: id === 0 ? "C major" : "A minor" },
    "standard", { chill: POCKET_DESCRIPTION, standard: POCKET_DESCRIPTION, expert: POCKET_DESCRIPTION },
    id === 0 ? neonForm : hoursForm,
    id === 0 ? neon : hours,
  );
  delete song.arrangement;
  return song;
}

const C: Chord = ["C", "I", 36], G: Chord = ["G", "V", 31], Am: Chord = ["Am", "vi", 33];
const F: Chord = ["F", "IV", 29], Dm: Chord = ["Dm", "ii", 38], Em: Chord = ["Em", "iii", 40];
const neonForm: [string, Chord[]][] = [
  ["INTRO", [C, C, Am, G, C, Em, F, G]],
  ["IN THE POCKET", [Am, Em, F, C, Am, Em, Dm, G]],
  ["TURN IT UP", [C, G, Am, F, C, Em, F, G]],
  ["BRING IT HOME", [Dm, Am, F, G, C, G, F, C]],
];

function neon({ section, index: i, root, last, keys, guitar, drum, bass }: Bar) {
  const opening = section === "INTRO", verse = section === "IN THE POCKET";
  const home = section === "BRING IT HOME", cut = home && i < 4;
  const chorus = section === "TURN IT UP" || (home && !cut);
  const turn = i % 4 === 3;
  const fifth = root + 7;

  if (home && last) {
    // The 3+3+2 bass accents become two short punches and a final chord.
    for (const t of [0, 1.5, 3]) {
      const length = t === 3 ? .83 : .29;
      drum(t, 36, 112);
      drum(t, t === 3 ? 49 : 38, 101);
      bass(t, root, length, 109);
      guitar(t, [48, 55], length, 91);
      keys(t, t === 3 ? [64, 72] : t === 0 ? 69 : 67, length, 104);
    }
    return;
  }

  if (opening && i < 4) {
    // State the C–E–A–E figure, then leave a bar for the answer.
    // E5 rings over E4 on a piano. Laptop players re-strike the same lane.
    if (i % 2 === 0) {
      keys(0, i === 0 ? 60 : 76, i === 0 ? .68 : 1.65, 87);
      keys(1, 64, .65, 78);
      keys(2, 69, .66, 94);
      keys(3, 64, .77, 82);
    } else {
      guitar(0, turn ? 55 : 60, .67, 83);
      guitar(1.5, turn ? 59 : 64, .35, 80);
      guitar(2, turn ? 62 : 69, .84, 92);
      keys(3, turn ? 62 : 67, .73, 72);
    }
    bass(0, root, 2.85, 85);
    drum(0, 36, 93);
    if (i > 0) drum(2, 37, 75);
    if (i >= 2) for (const t of [.5, 1.5, 2.5, 3.5]) drum(t, turn && t === 3.5 ? 46 : 42, 63);
    return;
  }

  if (cut) {
    // One hit and a rest. The guitar gets the hook while the kit counts back in.
    keys(0, [69, 64, 60, 62][i], 1.34, 86);
    bass(0, root, .82, 98);
    drum(0, 36, 103);
    guitar(1.5, [57, 52, 53, 55][i], .34, 78);
    guitar(2, [62, 57, 57, 59][i], .71, 86);
    guitar(3, [64, 60, 60, 62][i], .65, 95);
    if (turn) for (let n = 0; n < 5; n++) drum(1.5 + n / 2, [38, 38, 48, 45, 41][n], 72 + 9 * n);
    return;
  }

  if (chorus) {
    const top = [72, 74, 76, 72, 72, 76, 72, 74][i];
    const low = [64, 67, 69, 69, 64, 67, 69, 67][i];
    keys(0, [low, top], 1.17, home ? 104 : 96);
    keys(1.5, top, .31, 83);
    keys(2, [69, 67, 72, 69, 69, 74, 69, 67][i], .72, 94);
    keys(3, turn ? 67 : low, .73, 86);
    guitar(0, [root + 12, fifth + 12], 1.15, 90);
    guitar(1.5, root + 12, .27, 81);
    guitar(2.5, fifth + 12, .29, 75);
    guitar(3, root + 12, .63, 91);
  } else {
    const line = verse ? [69, 67, 64, 60, 69, 67, 62, 67] : [60, 64, 69, 67];
    const lead = line[verse ? i : i - 4];
    keys(0, lead, i % 2 ? 1.65 : .71, 85);
    if (i % 2 === 0) keys(1, 64, .35, 71);
    keys(2, turn ? 62 : i % 2 ? 67 : 69, turn ? .68 : 1.31, 81);
    if (turn) keys(3, 67, .31, 76);
    guitar(.5, fifth + 12, .38, 80);
    guitar(1.5, root + 12, .33, 71);
    if (!turn) guitar(3.5, fifth + 12, .29, 76);
  }

  bass(0, root, 1.12, chorus ? 106 : 97);
  bass(1.5, chorus ? root + 12 : fifth, .74, chorus ? 95 : 88);
  if (!last) bass(3, root, .69, chorus ? 102 : 93);
  drum(0, 36, 105);
  drum(1, 38, chorus ? 99 : 87);
  drum(1.5, 36, 86);
  if (chorus) drum(2.5, 36, 83);
  for (let t = 0; t < (last ? 3 : 4); t += .5) {
    if (chorus && i % 4 === 0 && !t) drum(t, 49, 96);
    else if (chorus && t === 2 && i % 2) drum(t, 53, 79);
    else if (verse && turn && t === 3.5) drum(t, 46, 74);
    else drum(t, chorus ? 51 : 42, t % 1 ? 55 : 72);
  }
  if (last) {
    drum(3, 48, 85);
    drum(3.5, 43, 102);
  } else drum(3, 38, 98);
}

const Am9: Chord = ["Am9", "i9", 33], Em7: Chord = ["Em7", "v7", 40], Dm9: Chord = ["Dm9", "iv9", 38];
const Fmaj7: Chord = ["Fmaj7", "VImaj7", 29], G6: Chord = ["G6", "VII6", 31], Cmaj7: Chord = ["Cmaj7", "IIImaj7", 36];
const hoursForm: [string, Chord[]][] = [
  ["INTRO", [Am9, Em7, Fmaj7, G6, Am9, Em7, Dm9, Em7]],
  ["IN THE POCKET", [Fmaj7, Em7, Dm9, Am9, Fmaj7, Em7, Dm9, Em7]],
  ["TURN IT UP", [Cmaj7, G6, Am9, Em7, Fmaj7, Dm9, Em7, Am9]],
];

function hours({ section, index: i, root, last, keys, guitar, drum, bass }: Bar) {
  const opening = section === "INTRO", lift = section === "TURN IT UP";
  const swing = 2 / 3;
  if (lift && last) {
    // Let the pulse disappear. Guitar finishes the piano's descent into Am9.
    drum(0, 36, 85);
    drum(0, 51, 66);
    bass(0, root, 3.72, 92);
    keys(0, [60, 64], 3.62, 81);
    guitar(1, 59, .51, 70);
    guitar(1 + swing, 55, 1.86, 61);
    return;
  }

  // E–C–A on the electric piano. The answer lands on the last triplet
  // of the beat. In the middle eight the guitarist takes the high line.
  const third = root === 38 || root === 33 || root === 40 ? 3 : 4;
  const middle = root + third + 12;
  if (opening) {
    if (i % 2 === 0) {
      keys(0, i === 6 ? 74 : 76, 1.37, 82);
      keys(1 + swing, 72, .76, 73);
      keys(2 + swing, 69, 1.12, 78);
    } else {
      keys(0, [62, 67], 2.14, 64);
      guitar(1 + swing, 59, .64, 70);
      guitar(2 + swing, 55, .87, 79);
    }
    if (i >= 4 && i % 2 === 0) guitar(1, middle, 1.18, 64);
  } else if (!lift) {
    keys(0, root === 40 ? [62, 67] : [60, 64], 1.24, 73);
    keys(2 + swing, i % 2 ? 67 : 69, .7, 66);
    guitar(swing, [64, 62, 60, 59][i % 4], .81, 85);
    guitar(1 + swing, [60, 59, 57, 55][i % 4], .72, 77);
    if (i % 2 === 0) guitar(3, 57, .65, 70);
  } else {
    const high = [76, 74, 76, 74, 72, 74, 71][i];
    keys(0, [i % 2 ? 67 : 69, high], 1.34, 91);
    keys(1 + swing, i % 2 ? 71 : 72, .8, 84);
    keys(2 + swing, i % 2 ? 67 : 69, .98, 88);
    guitar(swing, middle, .76, 79);
    guitar(2, [middle, root + 19], 1.26, 82);
  }

  bass(0, root, opening ? 2.58 : 1.37, opening ? 80 : 91);
  if (!opening) bass(1 + swing, root + 7, .87, 79);
  if (i % 2 && !last) bass(3, root + 12, .61, 72);
  if (opening && i < 2) return;
  drum(0, 36, lift ? 98 : 79);
  if (!opening) drum(1 + swing, 36, 73);
  drum(2, lift ? 38 : 37, lift ? 94 : 74);
  if (opening && i < 4) return;
  for (let t = 0; t < (last ? 3 : 4); t++) {
    drum(t, lift ? (t === 0 && !i ? 49 : 51) : 42, t % 2 ? 51 : 64);
    if (lift && t % 2) drum(t + swing, 51, 53);
  }
  if (last) {
    drum(3, 47, 73);
    drum(3 + swing, 41, 89);
  }
}
