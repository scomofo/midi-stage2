import { scoreBandSong, type Bar, type Chord } from "./song-score";
import type { Difficulty, Song } from "./types";

// The opening two notes come back in the stadium, first at the new tempo
// and then stretched over the half-time break.
function sparks(keys: Bar["keys"], velocity: number) {
  keys(0, 64, 1.5, velocity);
  keys(2, 67, 1.5, velocity + 5);
}

function finish({ drum, bass, guitar, keys, root }: Bar, melody: number | number[], chord: number | number[]) {
  drum(0, 36, 112);
  drum(0, 49, 102);
  bass(0, root, 3.5, 106);
  guitar(0, chord, 3.4, 91);
  keys(0, melody, 3.5, 102);
}

function firstSparks(difficulty: Difficulty): Song {
  const Em: Chord = ["Em", "i", 28], C: Chord = ["C", "VI", 36];
  const G: Chord = ["G", "III", 31], Am: Chord = ["Am7", "iv7", 33];
  const easy = difficulty === "chill", expert = difficulty === "expert";
  return scoreBandSong({
    id: "encore-ignition", name: "First Sparks", key: "E minor", bpm: 96, art: "rehearsal",
    tag: "GARAGE POP", subtitle: "Start with E and G. Hear the guitar turn them around.",
  }, difficulty, {
    chill: "Play E with A and G with S. Try the same two notes backwards, then add a short tap.",
    standard: "Answer the opening pair with A and B. Listen for a pickup into the last four bars.",
    expert: "Fill the spaces between the guitar phrases and play the last answer in harmony.",
  }, [
    ["TWO SPARKS", [Em, C, Em, C]],
    ["TURN AROUND", [G, Em, C, Am]],
    ["HALF TIME", [Am, C, G, Em]],
    ["LIGHT IT UP", [C, Am, G, Em]],
  ], (bar) => {
    const { section, index, last, keys, guitar, bass, drum, root } = bar;
    const opening = section === "TWO SPARKS", half = section === "HALF TIME", lift = section === "LIGHT IT UP";
    const odd = index % 2 === 1;
    if (lift && last) return finish(bar, easy ? 64 : [59, 64, 67], easy ? 47 : [40, 47]);

    if (opening && (easy || !odd)) sparks(keys, 82);
    else if (half) {
      keys(0, index === 2 ? 67 : 64, 2.6, 74 + index * 4);
      keys(3, easy ? 67 : [69, 67, 71, 67][index], 0.65, 82);
    } else {
      const high = easy ? 67 : [71, 67, 67, 69][index];
      keys(0, expert && lift ? [index === 2 ? 62 : 64, high] : high, 0.68, lift ? 103 : 90);
      if (lift || !easy) keys(1, 67, 0.68, 83);
      keys(2, root === 31 ? 67 : 64, easy ? 1.5 : 0.72, 94);
      if (!easy) keys(3, odd ? 69 : 67, 0.36, 77);
      if (expert) keys(3.5, odd ? 67 : 69, 0.33, 70);
    }

    // The guitarist answers one beat later. Keep a compact E–G–B shape on Chill.
    if (half) {
      guitar(0, easy ? (root === 31 ? 55 : 52) : root + 12, 1.45, 74);
      guitar(2, easy ? (root === 31 || root === 28 ? 59 : 55) : root + 19, 0.74, 78);
    } else {
      guitar(1, lift && !easy ? [root + 12, root + 19] : 55, 0.7, 85);
      guitar(3, root === 31 ? 59 : 52, 0.72, 79);
      if (!easy) guitar(0, root + 12, 0.64, 73);
      if (expert) guitar(2.5, root + 19, 0.33, 69);
    }
    bass(0, root, half ? 2.6 : 1.35, half ? 85 : 100);
    bass(half ? 3 : 2, easy ? root : root + 7, 0.72, 87);
    if (!easy && !half) bass(3, root, 0.36, 81);
    if (expert && odd && !half) bass(3.5, root + 12, 0.32, 76);
    drum(0, 36, half ? 80 : 105);
    if (half) drum(2, 38, 76);
    else {
      drum(1, 38, 94);
      drum(2, 36, 90);
      drum(3, 38, lift ? 109 : 96);
    }
    if (!easy) for (let t = 0; t < 4; t += expert && !half ? 0.5 : 1) {
      drum(t, lift && !index && !t ? 49 : 42, t % 1 ? 54 : 69);
    }
    if (last && !easy) drum(3.5, 45, 91);
  });
}

function neonRelay(difficulty: Difficulty): Song {
  const Am: Chord = ["Am", "i", 33], F: Chord = ["Fmaj7", "VImaj7", 29];
  const C: Chord = ["C", "III", 36], G: Chord = ["G", "VII", 31];
  const easy = difficulty === "chill", expert = difficulty === "expert";
  const pulse = [Am, F, C, G];
  return scoreBandSong({
    id: "encore-afterglow", name: "Neon Relay", key: "A minor", bpm: 120, art: "circuit",
    tag: "DISCO", subtitle: "Pass the hook between keys and guitar over an octave bass line.",
  }, difficulty, {
    chill: "Use E, G and A. Leave room for the guitar to finish your phrase.",
    standard: "Catch the offbeats between the kicks. Trade the lead every two bars.",
    expert: "Double the hook in thirds and flick the last pickup into the next bar.",
  }, [
    ["PULSE", pulse], ["THE HANDOFF", pulse], ["BOTH WAYS", [F, G, Am, C]],
    ["POWER CUT", [F, F, G, G]], ["RECONNECT", pulse], ["LAST LAP", [F, G, Am, Am]],
  ], (bar) => {
    const { section, index, last, keys, guitar, bass, drum, root } = bar;
    const cut = section === "POWER CUT", lap = section === "LAST LAP";
    const together = section === "BOTH WAYS" || lap;
    const reply = (section === "THE HANDOFF" || section === "RECONNECT") && index >= 2;
    const third = root === 31 ? 71 : root === 36 ? 64 : root === 33 ? 72 : 69;
    const head = root === 31 || root === 36 ? 67 : 69;
    const tail = root === 31 ? 67 : 64;
    if (lap && last) {
      for (const t of [0, 1, 2.5]) {
        drum(t, t === 1 ? 38 : 36, 110);
        bass(t, t === 1 ? 45 : 33, 0.32, 108);
        keys(t, easy ? 69 : [64, 69, 72], 0.27, 100);
        guitar(t, easy ? 52 : [52, 60], 0.22, 89);
      }
      return;
    }
    if (cut) {
      keys(0, easy ? head : [head, root === 31 ? 71 : 72], 2.7, 68 + 6 * index);
      guitar(2, third - 12, 1.3, 79);
      bass(0, root, 2.8, 84);
      drum(0, 36, 86);
      drum(2, 38, 72 + 7 * index);
      if (last) for (const t of easy ? [3] : [3, 3.5]) drum(t, 45, 100);
      return;
    }
    // The rhythm section keeps its pulse as the lead and accompaniment swap places.
    const hook = (play: Bar["keys"], shift: number) => {
      const harmony = root === 29 ? 65 : root === 31 ? 71 : root === 33 ? 72 : 64;
      play(0, expert && together ? [harmony + shift, head + shift] : head + shift, 0.65, 97);
      play(easy ? 1 : 1.5, tail + shift, 0.33, 85);
      play(2, head + shift, 0.7, 99);
      if (!easy) play(3.5, tail + shift, 0.32, 82);
      if (expert) play(3.25, head + shift, 0.14, 74);
    };
    const chop = (play: Bar["keys"], shift: number) => {
      for (const t of easy ? [0.5, 2.5] : [0.5, 1.5, 2.5, 3.5]) {
        play(t, easy ? head + shift : [third + shift, root + 31 + shift], 0.23, t < 2 ? 78 : 87);
      }
      if (expert) play(2.25, third + shift, 0.14, 65);
    };
    if (reply) chop(keys, 0);
    else hook(keys, 0);
    if (reply || together) hook(guitar, -12);
    else chop(guitar, -12);
    for (let t = 0; t < 4; t++) {
      drum(t, 36, t ? 94 : 109);
      if (t % 2) drum(t, 38, 94);
      if (!easy) drum(t + 0.5, together ? 46 : 42, 73);
      if (expert) drum(t, 42, 54);
      if (!easy || t % 2 === 0) bass(t, root, 0.33, 97);
      if (expert || t % 2 === 1) bass(t + 0.5, root + 12, 0.3, 81);
    }
  });
}

function velvetHour(difficulty: Difficulty): Song {
  const F: Chord = ["Fmaj7", "Imaj7", 29], Dm: Chord = ["Dm7", "vi7", 38];
  const Gm: Chord = ["Gm7", "ii7", 31], C: Chord = ["C7", "V7", 36], Bb: Chord = ["B♭maj7", "IVmaj7", 34];
  const easy = difficulty === "chill", expert = difficulty === "expert";
  // Close third/seventh shells under a melody that never leaves the octave.
  const shells: Record<number, [number, number]> = {
    29: [52, 57], 38: [53, 60], 31: [53, 58], 36: [52, 58], 34: [50, 57],
  };
  const swing = 2 / 3;
  return scoreBandSong({
    id: "encore-velvet", name: "Velvet Hour", key: "F major", bpm: 80, art: "hours",
    tag: "SWING SOUL", subtitle: "Lean into the late eighths while the bass walks under you.",
  }, difficulty, {
    chill: "Let the notes ring over the swung beat. Land on F, G or A.",
    standard: "Listen to the ride cymbal and answer on the last third of the beat.",
    expert: "Play the tune over close seventh chords. Let the little turnaround breathe.",
  }, [
    ["THEME", [F, Dm, Gm, C]], ["LATE ANSWER", [F, Bb, Gm, C]],
    ["GUITAR SOLO", [Dm, Gm, Dm, C]], ["BACK TO THEME", [F, Dm, Gm, C]], ["GOODNIGHT", [Bb, Gm, C, F]],
  ], (bar) => {
    const { section, last, index, root, guitar, keys, drum, bass } = bar;
    const solo = section === "GUITAR SOLO", reprise = section === "BACK TO THEME", end = section === "GOODNIGHT";
    if (end && last) return finish(bar, easy ? 65 : [60, 65, 69], easy ? 52 : [52, 57]);
    const [low, high] = shells[root];
    const line = root === 31 || root === 36 ? [67, 65, 67] : [69, 67, 65];
    const soft = solo || end;
    const response = section === "LATE ANSWER" || reprise;
    const voicing = root === 38 ? [65, 69, 72] : [low + 12, high + 12, root === 36 ? 74 : 72];
    keys(0, expert ? voicing : line[0], solo ? 2.5 : 1.25, soft ? 71 : 92);
    if (!solo) {
      if (!easy) keys(1 + swing, line[1], 0.22, 76);
      keys(2, response ? line[0] : line[2], easy ? 1.35 : 0.8, 84);
      if (!easy) keys(3 + swing, root === 36 ? 64 : 67, 0.23, 70);
      if (expert) keys(3, 69, 0.46, 80);
    } else keys(3, line[2], 0.66, 68);
    if (solo) {
      guitar(0, high, 1.4, 91);
      guitar(1 + swing, low, 0.23, 78);
      guitar(2, root + 19, 0.75, 102);
      if (!easy) guitar(3, high, 0.42, 88);
      if (expert) guitar(3 + swing, low, 0.23, 77);
    } else {
      guitar(1, easy ? low : [low, high], 0.45, 68);
      guitar(2 + swing, easy ? high : [low, high], 0.5, 76);
      if (expert && response) guitar(swing, high, 0.22, 65);
    }
    bass(0, root, easy ? 1.7 : 0.82, 92);
    if (!easy) bass(1, root + (root === 31 || root === 38 ? 3 : 4), 0.84, 80);
    bass(2, root + 7, easy ? 1.55 : 0.82, 88);
    if (!easy) bass(3, root + (root === 29 || root === 34 ? 11 : 10), expert ? 0.44 : 0.79, 78);
    if (expert) bass(3 + swing, root + 7, 0.21, 70);
    drum(0, 36, soft ? 68 : 82);
    for (const t of [1, 3]) {
      drum(t, 38, soft ? 61 : 77);
      if (!easy) drum(t + swing, 51, 54);
    }
    for (const t of easy ? [2] : [0, 1, 2, 3]) drum(t, 51, 64 + index * 3);
    if (expert && !soft) drum(2 + swing, 38, 45);
  });
}

function daybreak(difficulty: Difficulty): Song {
  const D: Chord = ["D", "I", 38], G: Chord = ["G", "IV", 31];
  const A: Chord = ["A", "V", 33], Bm: Chord = ["Bm", "vi", 35];
  const easy = difficulty === "chill", expert = difficulty === "expert";
  const chorus = [D, A, Bm, G, D, G, A, A];
  // Open A and D strings ring through changes of harmony.
  const picking: Record<number, number[]> = {
    38: [50, 57, 62, 66], 31: [43, 55, 59, 62], 33: [45, 57, 61, 64], 35: [47, 54, 59, 62],
  };
  return scoreBandSong({
    id: "encore-sundown", name: "Daybreak", key: "D major", bpm: 108, art: "open",
    tag: "FOLK ROCK", subtitle: "Follow a picked guitar from the first foot stomp to the festival chorus.",
  }, difficulty, {
    chill: "Start with long notes. Trace the rising chorus with D, E, F♯ and A.",
    standard: "Echo the guitar in the verse, then carry the high line through the chorus.",
    expert: "Hold a harmony under the opening melody. Catch the rolling eighths in the last chorus.",
  }, [
    ["FOOTSTEPS", [D, G, D, A]], ["UP THE HILL", [Bm, G, D, A]], ["SUNRISE", chorus],
    ["IN THE SHADE", [Bm, A, G, G]], ["FESTIVAL CHORUS", chorus], ["OPEN SKY", [Bm, G, A, D]],
  ], (bar) => {
    const { section, last, index, root, drum, keys, guitar, bass } = bar;
    const opening = section === "FOOTSTEPS", quiet = section === "IN THE SHADE";
    const final = section === "FESTIVAL CHORUS", lift = section === "SUNRISE" || final;
    if (section === "OPEN SKY" && last) return finish(bar, easy ? 62 : [62, 66, 69], easy ? 57 : [50, 57, 66]);
    const [low, thumb, middle, top] = picking[root];
    const peak = root === 31 ? 62 : root === 33 ? 64 : 66;
    if (lift) {
      // The second answer reaches up instead of back down.
      const phrase = [
        [66, 69, 69], [69, 66, 64], [62, 66, 69], [69, 66, 62],
        [66, 69, 69], [69, 66, 62], [64, 66, 69], [69, 66, 64],
      ][index];
      keys(0, expert ? [phrase[0], root === 35 ? 59 : root === 33 ? 61 : 62] : phrase[0], 0.7, 100);
      keys(1, phrase[1], 0.71, 86);
      keys(2, phrase[2], easy && !final ? 1.5 : 0.68, 95);
      if (final || !easy) keys(3, index < 4 ? peak : 69, 0.36, 88);
      if (expert) keys(3.5, top + 12, 0.34, 72);
    } else {
      keys(0, expert ? [peak, peak === 62 ? 59 : 57] : peak, quiet ? 2.6 : 1.57, quiet ? 69 : 82);
      if (!quiet) keys(2, root === 31 ? 62 : 69, easy ? 1.45 : 0.64, 79);
      if (!easy) keys(3, middle + 12, 0.62, 75);
    }
    const roll = [low, thumb, middle, top, thumb, middle, top, middle];
    for (const step of easy ? [0, 4] : expert && !quiet ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 2, 4, 6]) {
      guitar(step / 2, easy && step ? top : roll[step], easy ? 1.57 : expert ? 0.39 : 0.74,
        (step % 4 ? 64 : 83) + (lift ? 12 : 0));
    }
    bass(0, root, quiet ? 3.35 : 1.47, opening ? 84 : 100);
    if (!quiet) {
      bass(2, lift ? root + 7 : root, easy ? 1.4 : 0.7, 88);
      if (!easy) bass(3, root, 0.38, 81);
      if (expert) bass(3.5, root + 7, 0.32, 73);
    }
    drum(0, 36, quiet ? 75 : 108);
    if (opening || quiet) drum(2, 38, 72);
    else {
      drum(1, 38, 95);
      drum(2, 36, 93);
      drum(3, 38, 104);
      if (lift && !easy) drum(1.5, 36, 82);
    }
    if (lift && !index) drum(0, 49, 102);
    if (!easy && !quiet) for (let t = 0.5; t < 4; t += 1) drum(t, lift ? 51 : 42, 68);
    if (expert && !opening) for (const t of [1, 2, 3]) drum(t, 42, 56);
  });
}

function lastLight(difficulty: Difficulty): Song {
  const Em: Chord = ["Em", "i", 28], C: Chord = ["C", "VI", 36], G: Chord = ["G", "III", 31];
  const D: Chord = ["D", "VII", 38], Am: Chord = ["Am", "iv", 33], B: Chord = ["B7", "V7", 35];
  const E: Chord = ["E", "I", 40];
  const easy = difficulty === "chill", expert = difficulty === "expert";
  const refrain = [C, G, D, Em, C, Am, D, B];
  return scoreBandSong({
    id: "encore-headliner", name: "Last Light", key: "E minor", bpm: 132, art: "voltage",
    tag: "ARENA ROCK", subtitle: "Bring the garage riff to the stadium. Listen for the final change to major.",
  }, difficulty, {
    chill: "Start with E and G. Reach up to A and B, then follow the drummer through the last chorus.",
    standard: "Answer the opening riff with a descending line. Rejoin the band after the half-time break.",
    expert: "Play the stadium hook in harmony and catch the pickups into the final major chord.",
  }, [
    ["FIRST SPARKS", [Em, C, Em, C]], ["RUNWAY", [Em, G, D, C, Em, G, Am, B]],
    ["LIGHTS UP", refrain], ["HALF TIME", [Em, C, G, Am]], ["BUILD", [C, D, Em, B]],
    ["ALL VOICES", refrain], ["LAST LIGHT", [C, D, B, E]],
  ], (bar) => {
    const { section, index, last, keys, guitar, bass, drum, root } = bar;
    const intro = section === "FIRST SPARKS", half = section === "HALF TIME", build = section === "BUILD";
    const final = section === "ALL VOICES", lift = section === "LIGHTS UP" || final;
    const ending = section === "LAST LIGHT";
    // A raised third in the guitar turns the very last E minor into E major.
    if (ending && last) return finish(bar, easy ? 64 : [64, 68, 71], easy ? 56 : [52, 56, 59]);
    const fifth = root + 19;
    const intensity = build ? 71 + index * 10 : half ? 72 : lift || ending ? 105 : 91;
    const high = root === 38 || root === 33 ? 69 : root === 36 ? 67 : 71;
    const low = root === 35 || root === 38 ? 69 : root === 31 ? 67 : 64;
    if (intro) sparks(keys, 81 + index * 3);
    else if (half) {
      keys(0, index % 2 ? 67 : 64, 3.46, 76);
      guitar(0, 52, 1.5, 79);
      guitar(2, 55, 1.5, 84);
      bass(0, root, 3.4, 85);
      drum(0, 36, 87);
      drum(2, 38, 83);
      return;
    } else if (lift) {
      // G–B–A–G over the first four chords. The whole stadium can answer
      // in quarters on the reprise while the drums keep their eighths.
      const hook = [67, 71, 69, 67, 67, 69, 69, 71][index];
      const harmony = [64, 67, 66, 64, 64, 64, 66, 63][index];
      keys(0, expert ? [harmony, hook] : hook, 0.7, 107);
      keys(1, hook, 0.65, 90);
      keys(2, low, easy && !final ? 1.4 : 0.69, 99);
      if (final || !easy) keys(3, easy ? high : harmony, 0.35, 87);
      if (expert) keys(3.5, high, 0.35, 93);
    } else {
      const call = build ? [64, 67, 69, 71][index] : high;
      keys(0, call, 0.75, intensity);
      keys(1, low, 0.66, intensity - 7);
      keys(2, call, easy ? 1.42 : 0.72, intensity);
      if (!easy) keys(3, root === 35 ? 63 : low, 0.37, 84);
      if (expert) keys(3.5, root === 35 ? 66 : high, 0.33, 77);
    }

    const accents = ending ? [0, 2] : lift ? [0, 1, 2, 3] : [0, 1.5, 2];
    for (const t of accents) {
      const stab = t === 0 || (final && t === 2);
      guitar(t, !easy && stab ? [root + 12, fifth] : t % 2 ? fifth : root + 12, 0.34, intensity - (stab ? 0 : 14));
      bass(t, t === 3 ? root + 7 : root, 0.38, intensity + (stab ? 5 : -6));
      if (!easy && (lift || t === 2)) bass(t + 0.5, root + 12, 0.32, intensity - 19);
      if (expert && lift) guitar(t + 0.5, fifth, 0.32, intensity - 24);
    }
    if (expert && !lift) bass(3.5, root + 7, 0.33, 86);
    drum(0, 36, intensity + 7);
    drum(1, 38, intensity);
    drum(2, 36, intensity);
    if (lift && !easy) drum(2.5, 36, 88);
    if (last || (ending && index === 2)) {
      drum(3, 48, 94);
      if (expert) drum(3.25, 45, 99);
      drum(3.5, 43, 112);
    } else drum(3, 38, intensity + 4);
    if (lift && !index) drum(0, 49, 112);
    if (!easy) for (let t = 0.5; t < 4; t++) drum(t, lift ? 51 : 42, 71);
    if (expert && !last) for (const t of [1, 2, 3]) drum(t, 42, 61);
  });
}

export function makeEncoreSongs(difficulty: Difficulty): Song[] {
  return [firstSparks, neonRelay, velvetHour, daybreak, lastLight].map((arrange) => arrange(difficulty));
}
