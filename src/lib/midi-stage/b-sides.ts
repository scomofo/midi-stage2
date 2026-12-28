import { scoreBandSong, type Bar, type Chord } from "./song-score";
import type { Difficulty, Song } from "./types";

export const B_SIDE_SUBTITLES: Record<string, string> = {
  "b-side-garage": "First Rehearsal with a walking bass and a loose backbeat.",
  "b-side-neon-club": "Neon Circuit under a four-on-the-floor kick.",
  "b-side-music-hall": "After Hours in straight eighths. Follow the soft guitar echo.",
  "b-side-amphitheater": "Overdrive Horizon’s guitar solo takes flight on the piano.",
  "b-side-world-arena": "Voltage Run turns to major for a stadium parade.",
};

// Score the borrowed phrases in beats here so edits to a main-stage song
// cannot change the backing under an existing recording of its B-side.
function ringOut({ bass, drum, keys, guitar, root }: Bar, top: number | number[], chord: number | number[]) {
  drum(0, 36, 109);
  drum(0, 49, 95);
  bass(0, root, 3.5, 102);
  guitar(0, chord, 3.4, 89);
  keys(0, top, 3.6, 98);
}

function basementTapes(difficulty: Difficulty) {
  const easy = difficulty === "chill", expert = difficulty === "expert";
  const Em: Chord = ["Em", "i", 28], Am: Chord = ["Am", "iv", 33], C: Chord = ["C", "VI", 36];
  const swing = 2 / 3;
  return scoreBandSong({
    id: "b-side-garage", name: "Basement Tapes", key: "E minor", bpm: 104, art: "rehearsal",
    tag: "SHUFFLE", subtitle: B_SIDE_SUBTITLES["b-side-garage"],
  }, difficulty, {
    chill: "Use A and S. Reverse the two notes when the bass climbs.",
    standard: "Wait for the last triplet of the beat before answering the guitar.",
    expert: "Play the shuffled pickups, then double the accents on the last pass.",
  }, [
    ["TAPE ROLLING", [Em, Em, Em, Em]], ["WALK IT UP", [Am, Am, Em, Em]],
    ["STOP TIME", [C, Am, Em, Em]], ["LAST TAKE", [C, Am, Em, Em]],
  ], bar => {
    const { section, index, root, last, keys, guitar, bass, drum } = bar;
    const cut = section === "STOP TIME", push = section === "LAST TAKE";
    if (push && last) return ringOut(bar, easy ? 64 : [59, 64, 67], easy ? 40 : [40, 47]);
    const reverse = index % 2 === 1;
    const head = reverse ? 67 : 64, tail = reverse ? 64 : 67;
    keys(0, push && expert ? [head, 71] : head, cut ? .43 : 1.27, push ? 103 : 89);
    keys(2, tail, easy ? 1.4 : .51, 90);
    if (!easy) keys(2 + swing, reverse ? 69 : 64, .55, 77);
    if (expert) keys(3 + swing, reverse ? 67 : 69, .19, 73);
    // First Rehearsal's E–G–A–B walk moves to the low strings.
    const walk = root === 28 ? [28, 31, 33, 35] : root === 33 ? [33, 36, 38, 40] : [36, 40, 43, 40];
    for (const t of cut ? [0, 3] : easy ? [0, 2] : [0, 1, 2, 3]) {
      bass(t, walk[t], cut ? .38 : expert && t === 3 ? .45 : .76, t % 2 ? 83 : 97);
    }
    if (expert && !cut) bass(3 + swing, root + 7, .18, 70);
    guitar(1, root + 12, .47, 90);
    guitar(3, root + 19, .46, 86);
    if (!easy) guitar(swing, root + 19, .18, 73);
    if (expert) guitar(1 + swing, root + 12, .22, 67);
    drum(0, 36, 103);
    if (!cut) {
      drum(1, 38, 92);
      drum(2, 36, 94);
      if (!easy) for (let t = 0; t < 4; t++) {
        drum(t, push ? 51 : 42, 72);
        if (expert) drum(t + swing, push ? 51 : 42, 55);
      }
    }
    drum(3, last ? 45 : 38, 98);
    if (!easy && last) drum(3 + swing, 41, 95);
  });
}

function nightShift(difficulty: Difficulty) {
  const easy = difficulty === "chill", expert = difficulty === "expert";
  const C: Chord = ["C6", "I6", 36], Am: Chord = ["Am", "vi", 33], F: Chord = ["Fmaj7", "IVmaj7", 29];
  const G: Chord = ["G", "V", 31];
  const loop = [C, Am, F, G];
  return scoreBandSong({
    id: "b-side-neon-club", name: "Night Shift", bpm: 124, key: "C major", art: "circuit",
    tag: "HOUSE", subtitle: B_SIDE_SUBTITLES["b-side-neon-club"],
  }, difficulty, {
    chill: "Find the two long notes above the offbeat bass.",
    standard: "Fit four short notes between the kicks. Let the guitar lead the break.",
    expert: "Hit the paired accents after the drop. Listen for the open hat on the turn.",
  }, [
    ["ON THE FLOOR", loop], ["FILTER IN", loop], ["BLACKOUT", [Am, Am, F, G]],
    ["DROP", [...loop, ...loop]], ["LIGHTS UP", [F, G, Am, C]],
  ], bar => {
    const { section, index, last, keys, guitar, drum, bass, root } = bar;
    const drop = section === "DROP" || section === "LIGHTS UP";
    const cut = section === "BLACKOUT";
    if (section === "LIGHTS UP" && last) {
      for (const t of [0, 1, 2.5]) {
        drum(t, 36, 110);
        drum(t, t === 2.5 ? 49 : 38, 96);
        bass(t, 36, .31, 103);
        guitar(t, 55, .29, 91);
        keys(t, easy ? 60 : [60, 64, 69], t === 2.5 ? 1.25 : .3, 101);
      }
      return;
    }
    // The opening C–E–A–E of Neon Circuit pivots to G at the turnaround.
    const line = root === 31 ? [62, 67, 71, 67] : root === 29 ? [60, 64, 69, 72] : [60, 64, 69, 64];
    if (cut) {
      keys(0, line[2], 2.8, 75);
      for (const t of easy ? [0, 2] : [0, 1, 2, 3]) guitar(t, line[t] - 12, .67, 79 + t * 4);
      bass(0, root, 1.5, 91);
      drum(0, 36, 90);
      for (let t = 2; t < 4; t += last && !easy ? .5 : 1) drum(t, 38, 54 + index * 10 + t * 6);
      return;
    }
    keys(0, line[0], easy ? 1.41 : .31, 93);
    if (!easy) keys(.5, line[1], .61, 78);
    keys(easy ? 2 : 1.5, expert && drop ? [line[1], line[2]] : line[2], 1.19, drop ? 108 : 96);
    if (!easy) keys(3, line[3], .31, 88);
    if (expert) keys(3.5, line[1], .3, 71);
    guitar(1, root + 19, .31, 80);
    guitar(3, root + 12, .31, 86);
    if (!easy) guitar(2.5, root + 19, .27, 71);
    if (expert && drop) guitar(.5, [root + 12, root + 19], .26, 77);
    for (let t = 0; t < 4; t++) {
      drum(t, 36, drop ? 108 : 101);
      if (!easy) drum(t + .5, last && t === 3 ? 46 : 42, t % 2 ? 73 : 65);
      if (expert && t % 2) drum(t, 38, 90);
      if (!easy || !(t % 2)) bass(t + .5, root + (t % 2) * 12, .33, t % 2 ? 80 : 96);
    }
    if (expert && index % 2) bass(2, root + 7, .31, 76);
    if (drop && !index) drum(0, 49, 93);
  });
}

function velvetEcho(difficulty: Difficulty) {
  const easy = difficulty === "chill", expert = difficulty === "expert";
  const Am: Chord = ["Am9", "i9", 33], F: Chord = ["Fmaj7", "VImaj7", 29];
  const Dm: Chord = ["Dm9", "iv9", 38], Em: Chord = ["Em7", "v7", 40];
  return scoreBandSong({
    id: "b-side-music-hall", name: "Velvet Echo", key: "A minor", bpm: 92, art: "hours",
    tag: "BOSSA", subtitle: B_SIDE_SUBTITLES["b-side-music-hall"],
  }, difficulty, {
    chill: "Trace the descending line. The second note moves with the bass.",
    standard: "Pass the three-note phrase to the guitar and answer a half beat later.",
    expert: "Voice the melody in pairs and catch the pickup into each new chord.",
  }, [
    ["CLOSE MIC", [Am, Em, F, Em]], ["REPLY", [Dm, Em, Am, Am]],
    ["MIRROR", [F, Em, Dm, Am]], ["LONG FADE", [F, Dm, Em, Am]],
  ], bar => {
    const { keys, guitar, bass, drum, root, section, index, last } = bar;
    if (section === "LONG FADE" && last) {
      drum(0, 36, 81);
      bass(0, 33, 3.5, 85);
      keys(0, easy ? 69 : [60, 64, 69], 3.4, 73);
      guitar(.5, 64, .73, 62);
      guitar(1.5, 60, .73, 56);
      guitar(2.5, 57, 1.31, 49);
      return;
    }
    const echo = section === "MIRROR" || (section === "REPLY" && index % 2 === 0);
    const lead = echo ? guitar : keys, answer = echo ? keys : guitar;
    const line = root === 40 ? [74, 71, 67] : root === 38 ? [74, 69, 65] : [76, 72, 69];
    for (const i of easy ? [0, 2] : [0, 1, 2]) {
      const t = easy ? i : 1.5 * i;
      const p = line[i] - (echo ? 12 : 0);
      lead(t, expert && !i ? [p, p - (root === 40 ? 3 : root === 38 ? 5 : 4)] : p, i === 2 ? .33 : 1.12, 88 - 4 * i);
      answer(t + .5, line[i] - (echo ? 0 : 12), .32, 68 - 5 * i);
    }
    if (expert) {
      lead(3.5, line[1] - (echo ? 12 : 0), .3, 59);
      answer(1.5, line[0] - (echo ? 0 : 12), .27, 56);
    }
    bass(0, root, 1.26, 86);
    bass(2, root + 7, 1.17, 79);
    if (!easy) bass(3.5, root, .29, 62);
    if (expert) bass(1.5, root + 12, .26, 60);
    drum(0, 36, 86);
    drum(2, 36, 78);
    for (const t of index % 2 ? [1, 2.5] : [.5, 2, 3.5]) drum(t, 37, 72);
    if (!easy) for (let t = 0; t < 4; t += expert ? .5 : 1) drum(t, echo ? 51 : 42, t % 1 ? 43 : 54);
  });
}

function openSkies(difficulty: Difficulty) {
  const easy = difficulty === "chill", expert = difficulty === "expert";
  const Cm: Chord = ["Cm", "i", 36], Bb: Chord = ["B♭/D", "VII6", 38];
  const Eb: Chord = ["E♭", "III", 39], Fm: Chord = ["Fm", "iv", 41];
  const climb = [Cm, Bb, Eb, Fm];
  // Give Overdrive Horizon's four-bar guitar solo to the pianist.
  const solo = [
    [67, 70, 72, 75, 79, 75, 72, 67], [65, 67, 70, 74, 77, 74, 70, 65],
    [67, 70, 75, 79, 82, 79, 77, 75], [68, 72, 77, 75, 72, 68, 65, 63],
  ];
  return scoreBandSong({
    id: "b-side-amphitheater", name: "Open Skies", key: "C minor", bpm: 110, art: "voltage",
    tag: "HALF TIME", subtitle: B_SIDE_SUBTITLES["b-side-amphitheater"],
  }, difficulty, {
    chill: "Let the melody ring until the third beat. Follow the slow snare.",
    standard: "Climb the piano line in quarter notes, then leave room for guitar.",
    expert: "Take the full eight-note solo up the keyboard over sustained guitar chords.",
  }, [
    ["HORIZON", climb], ["FIRST ASCENT", climb], ["GUITAR ANSWER", climb],
    ["ABOVE THE CLOUDS", climb], ["TOUCHDOWN", [Eb, Fm, Bb, Cm]],
  ], bar => {
    const { section, root, index, last, drum, keys, guitar, bass } = bar;
    const reply = section === "GUITAR ANSWER", high = section === "ABOVE THE CLOUDS";
    if (section === "TOUCHDOWN" && last) return ringOut(bar, easy ? 67 : [60, 63, 67], easy ? 48 : [48, 55]);
    const line = solo[root === 36 ? 0 : root === 38 ? 1 : root === 39 ? 2 : 3];
    const low = root === 38 ? 46 : root + 12;
    const lift = section === "FIRST ASCENT" || high;
    if (lift || reply) {
      const play = reply ? guitar : keys;
      for (let i = 0; i < 8; i += easy ? 4 : expert ? 1 : 2) {
        play(i / 2, line[i] - (reply ? 12 : 0), easy ? 1.71 : expert ? .33 : .76, (high ? 100 : 87) - (i % 2) * 12);
      }
    }
    if (!lift) {
      keys(0, easy ? line[0] : [line[0] - 12, line[2]], 2.62, 77);
      keys(3, line[2], .67, 71);
    }
    if (!reply) {
      guitar(0, easy ? low : [low, low + 7], high ? 1.23 : 2.57, high ? 94 : 80);
      if (high) guitar(1.5, low + 7, 1.15, 83);
      guitar(3, low + 7, .69, 77);
      if (expert && high) guitar(2.5, low, .28, 73);
    }
    bass(0, root, 1.34, 95);
    bass(2, root + 12, .78, 88);
    if (!easy) bass(3, root, .34, 80);
    if (expert) bass(3.5, root + 12, .32, 77);
    drum(0, 36, 104);
    drum(2, 38, high ? 111 : 97);
    if (!easy) {
      drum(1.5, 36, 85);
      for (let t = 0; t < 4; t += expert ? .5 : 1) drum(t, high ? 51 : 42, t % 1 ? 55 : 68);
    }
    if (!index) drum(0, 49, 98);
    if (last) {
      drum(3, 48, 89);
      if (!easy) drum(3.5, 43, 103);
    }
  });
}

function victoryLap(difficulty: Difficulty) {
  const easy = difficulty === "chill", expert = difficulty === "expert";
  const G: Chord = ["G", "I", 31], Em: Chord = ["Em", "vi", 28], C: Chord = ["C", "IV", 36], D: Chord = ["D", "V", 38];
  return scoreBandSong({
    id: "b-side-world-arena", name: "Victory Lap", key: "G major", bpm: 152, art: "voltage",
    tag: "ROCK MARCH", subtitle: B_SIDE_SUBTITLES["b-side-world-arena"],
  }, difficulty, {
    chill: "Answer the opening descent with a climb to the last high G.",
    standard: "March in straight quarters, then land the three uneven accents together.",
    expert: "Answer the snare with offbeats and bring both hands down on the final chord.",
  }, [
    ["DRUM LINE", [Em, C, G, D]], ["PARADE", [G, D, Em, C, G, C, Em, D]],
    ["STAMP THE FLOOR", [Em, C, G, D]], ["LAP OF HONOUR", [G, D, Em, C, G, C, D, G]],
  ], bar => {
    const { root, section, index, last, keys, guitar, bass, drum } = bar;
    const march = section === "DRUM LINE" || section === "PARADE";
    const final = section === "LAP OF HONOUR";
    if (final && last) return ringOut(bar, easy ? 79 : [71, 74, 79], easy ? 43 : [43, 50]);
    const call = root === 28 ? [76, 74, 71] : root === 36 ? [76, 74, 72]
      : root === 38 ? [74, 69, 66] : [79, 74, 71];
    const answer = index % 2 || final ? [...call].reverse() : call;
    const accents = march ? [0, 1, 2] : [0, 1.5, 3];
    for (const i of easy ? [0, 2] : [0, 1, 2]) {
      const t = accents[i];
      keys(t, answer[i], easy && i === 0 ? 1.36 : .66, i === 2 ? 104 : 92);
      guitar(t, !easy && !i ? [root + 12, root + 19] : root + 12, .33, i ? 86 : 99);
      bass(t, root, .34, i ? 94 : 104);
    }
    if (march) {
      if (!easy) keys(3, answer[1], .32, 79);
      if (expert) keys(3.5, answer[2], .3, 74);
      guitar(3, root + 19, .33, 80);
      bass(3, root + 7, .33, 87);
      drum(0, 36, 106);
      drum(2, 36, 101);
      for (let t = 0; t < 4; t += expert ? .5 : 1) {
        if (!easy || t % 2) drum(t, 38, t % 2 === 1 ? 105 : t % 1 ? 59 : 77);
      }
    } else {
      for (const t of accents) {
        drum(t, 36, 110);
        if (!easy) drum(t, final ? 51 : 45, 91);
      }
      if (expert) {
        keys(2.5, answer[0], .3, 74);
        drum(1, 38, 99);
        drum(3, 38, 106);
      }
    }
    if (expert) {
      bass(3.5, root + 12, .31, 77);
      guitar(3.5, root + 19, .3, 79);
    }
    if (!index) drum(0, 49, 96);
  });
}

export function makeBSides(difficulty: Difficulty): Song[] {
  return [basementTapes, nightShift, velvetEcho, openSkies, victoryLap].map(score => score(difficulty));
}
