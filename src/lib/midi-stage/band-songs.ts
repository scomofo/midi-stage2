import { scoreBandSong, type Bar, type Chord } from "./song-score";
import type { Difficulty, Song } from "./types";

// Replace the first cymbal with a crash on lifts. Leave the last beat free
// for a fill so a drummer never needs a third hand to keep the hats going.
function cymbals({ drum }: Bar, step: number, ride: boolean, crash: boolean, fill: boolean) {
  for (let t = 0; t < (fill ? 3 : 4); t += step) {
    if (!t && crash) drum(t, 49, 94);
    else drum(t, ride ? 51 : 42, t % 1 ? 55 : 71);
  }
}

function toms({ drum }: Bar, expert: boolean) {
  drum(3, 48, 83);
  if (expert) drum(3.25, 47, 87);
  drum(3.5, 43, 99);
}

function ringOut({ drum, bass, guitar, keys, root }: Bar, pitches: number | number[]) {
  drum(0, 36, 112);
  drum(0, 49, 99);
  bass(0, root, 3.5, 102);
  guitar(0, [root + 12, root + 19], 3.45, 79);
  keys(0, pitches, 3.5, 94);
}

export function makePaperPlanes(difficulty: Difficulty): Song {
  const C: Chord = ["C", "I", 36], F: Chord = ["F", "IV", 29], G: Chord = ["G", "V", 31];
  const Am: Chord = ["Am", "vi", 33], Em: Chord = ["Em", "iii", 28];
  const chorus = [F, C, Am, G, F, Em, F, G];
  const easy = difficulty === "chill", expert = difficulty === "expert";

  return scoreBandSong({
    id: "paper-planes", name: "Paper Planes", bpm: 88, key: "C major", art: "open",
    tag: "INDIE POP", subtitle: "Two notes take flight. Trade a little tune with the guitar.",
  }, difficulty, {
    chill: "Just E and G. Start with long notes, then answer the guitar in short pairs.",
    standard: "Carry a five-note melody from a quiet opening into the high chorus.",
    expert: "Harmonize the hook and slip passing notes between the guitar answers.",
  }, [
    ["TWO NOTES", [C, Am, C, G]],
    ["GUITAR ANSWERS", [C, Em, F, G, Am, Em, F, G]],
    ["TAKE FLIGHT", chorus],
    ["PAPER WINGS", [Am, Em, F, C]],
    ["THE UPDRAFT", [Am, G, F, G]],
    ["LAST FLIGHT", chorus],
    ["LANDING", [F, G, C, C]],
  ], (bar) => {
    const { keys, drum, bass, guitar, root, section, index: i, last } = bar;
    const opening = section === "TWO NOTES", quiet = section === "PAPER WINGS";
    const lift = section === "TAKE FLIGHT" || section === "LAST FLIGHT";
    const final = section === "LAST FLIGHT", climb = section === "THE UPDRAFT";
    const landing = section === "LANDING";
    if (landing && last) return ringOut(bar, easy ? 64 : [60, 64, 67]);

    // E–G is the same reach as First Rehearsal. First hand the phrase to
    // guitar, then reverse its contour and compress the rhythm in the chorus.
    if (opening) {
      keys(0, i === 3 ? 67 : 64, i === 3 ? 3 : 1.5, 81);
      if (i !== 3) keys(2, 67, 1.5, 88);
    } else if (quiet) {
      keys(0, [64, 67, 64, 64][i]!, 2.6, 72);
      if (!easy) keys(3, [60, 64, 67, 62][i]!, 0.65, 65);
    } else if (climb) {
      const step = easy ? [64, 67, 64, 67] : [60, 62, 64, 67];
      keys(0, step[i]!, 1.6, 76 + 5 * i);
      keys(2, step[i]!, last ? 0.65 : 1.4, 79 + 5 * i);
      if (expert) keys(3.5, [62, 64, 67, 69][i]!, 0.33, 85);
    } else if (lift) {
      const peak = easy ? (i % 4 === 2 ? 64 : 67) : i % 2 ? 67 : 69;
      const answer = easy ? (i % 4 >= 2 ? 67 : 64) : [67, 64, 64, 62][i % 4]!;
      keys(0, expert ? [[60, 69], [64, 67], [64, 69], [62, 67]][i % 4]! : peak, 0.72, 98);
      keys(1, peak, 0.7, 82);
      keys(2, answer, easy && !final ? 1.6 : 0.77, 90);
      if (final || !easy) keys(3, last ? 67 : (easy ? 67 : [64, 60, 67, 67][i % 4]!), 0.65, 81);
      if (expert && i % 2) keys(3.75, 62, 0.16, 73);
    } else {
      const reply = i % 2 === 1;
      keys(0, reply || landing ? 67 : 64, reply ? 1.5 : 0.8, 86);
      if (!reply) keys(1, easy ? 67 : 69, 0.7, 93);
      keys(2, reply && i % 4 === 3 ? 67 : 64, easy ? 1.5 : 0.72, 85);
      if (!easy) keys(3, [60, 64, 60, 62][i % 4]!, 0.65, 78);
      if (expert && !reply) keys(1.75, 67, 0.17, 65);
    }

    const fill = last && !quiet && !opening;
    drum(0, 36, quiet ? 73 : 96);
    if (quiet || opening) {
      drum(2, 38, 69);
      if (opening && i >= 2) cymbals(bar, 1, false, false, false);
    } else {
      drum(1, 38, 88);
      drum(2, 36, 90);
      if (!easy && (lift || climb)) drum(2.5, 36, 77);
      if (fill) toms(bar, expert);
      else drum(3, 38, 97);
      cymbals(bar, easy || !lift ? 1 : 0.5, lift, lift && !i, fill);
    }
    bass(0, root, quiet ? 3.3 : 1.7, 90);
    if (!quiet) bass(2, lift ? root + 7 : root, lift ? 0.8 : 1.55, 84);
    if (lift) bass(3, root, expert ? 0.36 : 0.72, 87);
    if (lift && expert) bass(3.5, root + 12, 0.36, 72);
    const third = root + (root === 33 || root === 28 ? 15 : 16);
    if (lift || climb) {
      guitar(0.5, [third, root + 19], 0.8, 77);
      guitar(2.5, root + 19, 0.69, 82);
      if (!easy) guitar(3.5, third, 0.35, 69);
    } else {
      guitar(1, root + 19, 0.65, quiet ? 66 : 79);
      guitar(2.5, third, 0.37, 76);
      guitar(3, root + 12, 0.74, 86);
    }
  });
}

export function makeCopperWire(difficulty: Difficulty): Song {
  const Dm: Chord = ["Dm7", "i7", 38], Gm: Chord = ["Gm7", "iv7", 31];
  const Bb: Chord = ["B♭", "VI", 34], C: Chord = ["C", "VII", 36], A: Chord = ["A7", "V7", 33];
  const hook = [Bb, C, Dm, Dm, Gm, Bb, C, A];
  const easy = difficulty === "chill", expert = difficulty === "expert";
  const voicings: Record<number, [number, number, number]> = {
    38: [60, 65, 69], 31: [58, 62, 65], 34: [58, 62, 65], 36: [60, 64, 67], 33: [61, 64, 67],
  };

  return scoreBandSong({
    id: "copper-wire", name: "Copper Wire", bpm: 108, key: "D minor", art: "hours",
    tag: "FUNK", subtitle: "Follow the bass. Leave space for the guitar to cut in.",
  }, difficulty, {
    chill: "Short single notes and a stop on beat three. Hear the bass answer.",
    standard: "Play two-note stabs, then shift the accent onto the offbeat.",
    expert: "Seventh-chord stabs and sixteenth-note pickups above an octave bass line.",
  }, [
    ["BASS LINE", [Dm, Dm, Gm, A]],
    ["CUT IN", [Dm, Dm, Gm, Dm, Bb, C, Dm, A]],
    ["LIVE WIRE", hook],
    ["STOP TIME", [Dm, Dm, Gm, A]],
    ["TRADE FOURS", [Gm, Dm, Gm, Dm, Bb, C, Bb, A]],
    ["DOUBLE TIME", hook],
    ["BREAK IT DOWN", [Gm, Gm, Bb, A]],
    ["HARD STOP", [Bb, C, A, Dm]],
  ], (bar) => {
    const { keys, drum, bass, guitar, root, section, index: i, last } = bar;
    const intro = section === "BASS LINE", stop = section === "STOP TIME" || section === "HARD STOP";
    const breakDown = section === "BREAK IT DOWN", trade = section === "TRADE FOURS";
    const double = section === "DOUBLE TIME", lift = section === "LIVE WIRE" || double;
    if (section === "HARD STOP" && last) {
      for (const t of [0, 0.5, 1.5]) {
        keys(t, easy ? 62 : [60, 65, 69], 0.27, 102);
        guitar(t, 53, 0.25, 94);
        bass(t, 38, 0.33, 110);
        drum(t, t === 0.5 ? 38 : 36, 112);
      }
      drum(1.5, 49, 93);
      return;
    }
    const voicing = voicings[root]!;
    const stab = easy ? voicing[2]! : expert ? voicing : voicing.slice(1);
    const fill = last && !stop && !breakDown;
    const answer = [69, 67, 65, 62][i % 4]!;
    if (stop || intro || breakDown) {
      keys(0, stab, breakDown ? 1.4 : 0.35, 94);
      keys(stop ? 2 : 2.5, stop ? stab : answer, 0.31, 88);
      if (!easy && !breakDown) keys(1.5, voicing[1]!, 0.26, 74);
    } else if (lift) {
      // Two clipped hits, a rest and a long answer over the bassist's pickup.
      keys(0, stab, 0.32, 96);
      keys(easy ? 1 : 0.75, voicing[2]!, 0.22, 84);
      keys(2, voicing[1]!, double ? 0.26 : 1.12, 91);
      if (double) keys(2.5, voicing[2]!, 0.34, 85);
      if (!easy) keys(3.5, answer, 0.3, 81);
      if (expert) keys(1.75, voicing[0]!, 0.16, 66);
    } else {
      const lead = trade && i < 4;
      keys(easy ? 0 : 0.5, lead ? answer : stab, 0.29, 93);
      keys(easy ? 2 : 1.5, lead ? [67, 65, 62, 60][i]! : voicing[2]!, 0.36, 83);
      if (!easy) keys(2.75, stab, 0.27, 92);
      if (expert) keys(3.5, voicing[0]!, 0.32, 76);
    }

    drum(0, 36, 105);
    if (stop) {
      drum(2, 38, 102);
      drum(2, 49, 78);
    } else {
      drum(1, 38, 99);
      drum(lift ? 1.5 : 2, 36, 91);
      if (!easy && !breakDown) drum(2.5, 36, 76);
      if (fill) toms(bar, expert);
      else drum(3, 38, 103);
      cymbals(bar, easy || breakDown ? 1 : 0.5, double, lift && !i, fill);
      if (expert && !breakDown && i % 2) drum(1.75, 38, 52);
    }
    bass(0, root, 0.72, 106);
    bass(1.5, root + 7, 0.34, 89);
    bass(2, stop ? root : root + 12, 0.33, 96);
    if (!stop) {
      if (expert) bass(2.75, root + 7, 0.19, 79);
      bass(3.25, root, 0.48, 90);
    }
    const middle = voicing[1];
    guitar(1, middle, 0.26, 82);
    if (!easy) guitar(1.75, voicing[0]!, 0.17, 66);
    guitar(stop ? 2 : 3, [middle, voicing[2]], 0.24, 83);
    if (expert && !stop) guitar(3.75, voicing[2]!, 0.18, 65);
  });
}

export function makeSatelliteHeart(difficulty: Difficulty): Song {
  const Fsm: Chord = ["F♯m", "i", 30], D: Chord = ["D", "VI", 38], A: Chord = ["A", "III", 33];
  const E: Chord = ["E", "VII", 28], Bm: Chord = ["Bm", "iv", 35], Csm: Chord = ["C♯m", "v", 37];
  const orbit = [Fsm, D, A, E, Fsm, D, E, Csm];
  const chorus = [A, E, Fsm, D, A, E, Bm, D];
  const easy = difficulty === "chill", expert = difficulty === "expert";
  // Close inversions keep each arpeggio under the right hand.
  const shapes: Record<number, [number, number, number]> = {
    30: [61, 66, 69], 38: [62, 66, 69], 33: [61, 64, 69],
    28: [59, 64, 68], 35: [59, 62, 66], 37: [61, 64, 68],
  };
  return scoreBandSong({
    id: "satellite-heart", name: "Satellite Heart", bpm: 126, key: "F♯ minor", art: "circuit",
    tag: "SYNTHWAVE", subtitle: "Chase a blinking signal through a half-time break and back.",
  }, difficulty, {
    chill: "Trace the top and bottom of each broken chord. Follow the slow snare in the break.",
    standard: "Reverse the arpeggio in the chorus, then carry the signal over a half-time beat.",
    expert: "Eighth-note arpeggios, accented offbeats and a harmonized chorus.",
  }, [
    ["FIRST SIGNAL", [Fsm, D, Fsm, E]],
    ["LOW ORBIT", orbit],
    ["ASCENT", [Bm, D, E, E]],
    ["HEARTBEAT", chorus],
    ["RADIO SILENCE", [Bm, Fsm, D, Csm]],
    ["SECOND SIGNAL", [Fsm, E, D, Csm, Bm, D, Fsm, E]],
    ["SLINGSHOT", [Bm, D, Csm, E]],
    ["HEARTBEAT RETURNS", chorus],
    ["RE-ENTRY", orbit],
    ["HOME", [D, E, Csm, Fsm]],
  ], (bar) => {
    const { keys, drum, bass, guitar, root, section, index: i, last } = bar;
    const half = section === "RADIO SILENCE", intro = section === "FIRST SIGNAL";
    const rise = section === "ASCENT" || section === "SLINGSHOT";
    const lift = section.startsWith("HEARTBEAT"), returning = section === "HEARTBEAT RETURNS";
    const falling = section === "RE-ENTRY" || section === "HOME";
    if (section === "HOME" && last) return ringOut(bar, easy ? 66 : [61, 66, 69]);
    const [low, mid, high] = shapes[root]!;
    if (half) {
      keys(0, easy ? high : [mid, high], 2.5, 79);
      keys(3, low, 0.65, 72);
    } else if (rise) {
      const step = [59, 62, 64, 68][i]!;
      keys(0, step, 1.55, 86 + i * 4);
      keys(2, high, easy ? 1.6 : 0.65, 87);
      if (!easy) keys(3, mid, 0.38, 80);
      if (expert) keys(3.5, high, 0.34, 89);
    } else {
      const direction = lift || falling ? [high, mid, low, mid] : [low, high, mid, low];
      const beats = easy ? [0, 2] : [0, 1, 2, 3];
      const pickup = difficulty === "standard" && (returning || i % 4 === 3);
      for (const beat of beats) {
        const pitch = direction[beat]!;
        const double = expert && lift && (beat === 0 || (returning && beat === 2));
        keys(beat, double ? [pitch, beat ? high : low] : pitch,
          easy ? 1.35 : expert || (pickup && beat === 3) ? 0.35 : 0.72, beat === 0 ? 96 : 85);
        if (expert && !intro) keys(beat + 0.5, [mid, high, mid, high][beat]!, 0.35, 69);
      }
      if (easy && returning) keys(3.5, mid, 0.36, 77);
      if (pickup) keys(3.5, high, 0.32, 77);
    }

    const fill = last && !half && !intro;
    for (const t of half || intro ? [0] : [0, 1, 2, 3]) drum(t, 36, t ? 92 : 106);
    if (half || intro) drum(2, 38, 89);
    else {
      drum(1, 38, 99);
      if (fill) toms(bar, expert);
      else drum(3, 38, 100);
    }
    if (!half) {
      if (lift && !i) drum(0, 49, 101);
      for (let t = 0.5; t < (fill ? 3 : 4); t += easy ? 2 : 1) drum(t, lift ? 46 : 42, 71);
      if (expert && rise) for (let t = 0; t < (fill ? 3 : 4); t++) drum(t, 42, 54 + i * 5);
    }
    if (half) {
      bass(0, root, 3.45, 93);
      guitar(0, low - 12, 1.42, 75);
      guitar(2, high - 12, 1.52, 79);
    } else {
      for (const t of easy || intro ? [0, 2] : [0, 1, 2, 3]) {
        bass(t, t === 3 && falling ? root + 7 : root, expert ? 0.34 : 0.77, 91);
        if (expert && !intro) bass(t + 0.5, root + 12, 0.34, 72);
      }
      guitar(0, root + 19, 1.3, 70);
      guitar(1.5, root + 12, 0.75, 85);
      guitar(2.5, lift ? high : mid, 0.73, 83);
      if (!easy && !intro) guitar(3.5, low, 0.34, 72);
    }
  });
}

export function makeVoltageRun(difficulty: Difficulty, legacy = false): Song {
  const Em: Chord = ["Em", "i", 28], C: Chord = ["C", "VI", 36], D: Chord = ["D", "VII", 38];
  const G: Chord = ["G", "III", 31], Am: Chord = ["Am", "iv", 33], B: Chord = ["B", "V", 35];
  const easy = difficulty === "chill", expert = difficulty === "expert";
  const song = scoreBandSong({
    id: "voltage-run", name: "Voltage Run", bpm: 144, key: "E minor", art: "voltage",
    tag: "HIGH ENERGY", subtitle: "Three, three, two. Ride the riff through the breakdown.",
  }, difficulty, {
    chill: "Play the first and last accents of the riff over a driving kick.",
    standard: "Group eight eighth notes into three, three and two. Watch for the half-time turn.",
    expert: "Power chords, fast pickups and a descending run into the last hit.",
  }, [
    ["INTRO", [Em, Em, C, D, Em, G, C, B]],
    ["IN THE POCKET", [Em, C, G, D, Em, Am, C, B]],
    ["TURN IT UP", [C, G, D, Em, Am, C, D, B]],
    ["BRING IT HOME", [Em, D, C, B, Em, G, B, Em]],
  ], legacy ? (bar) => {
    const { keys, drum, bass, guitar, root, section, index: i, last } = bar;
    const half = section === "TURN IT UP" && i < 4;
    const final = section === "BRING IT HOME";
    if (final && last) return ringOut(bar, easy ? 64 : [59, 64, 67]);
    const lead = root < 33 ? root + 36 : root + 24;
    const third = lead + (root === 28 || root === 33 ? 3 : 4);

    if (half) {
      keys(0, easy ? lead : [lead, third], 2.5, 97);
      keys(3, [64, 67, 66, 64][i]!, 0.65, 87);
      drum(0, 36, 100);
      drum(2, 38, 110);
      bass(0, root, 2.6, 97);
      guitar(0, [root + 12, root + 19], 2.7, 92);
      guitar(3, root + 12, 0.7, 85);
      return;
    }
    const turn = root === 35;
    keys(0, expert ? [lead, lead + 7] : lead, 0.8, 98);
    if (!easy) keys(1.5, turn ? 66 : third, 0.74, 89);
    keys(3, turn ? 63 : i % 2 ? lead : third, 0.66, 96);
    if (expert) {
      keys(1, turn ? 67 : lead + 7, 0.33, 77);
      keys(2.5, turn ? 64 : i % 2 ? third : lead, 0.33, 78);
    }
    for (const t of [0, 1.5, 3]) {
      drum(t, 36, 106);
      bass(t, root, 0.78, 99);
      guitar(t, !easy && t === 0 ? [root + 12, root + 19] : root + 12, 0.66, 98);
    }
    if (!easy) bass(2.5, root + 7, 0.36, 84);
    if (expert) guitar(2.5, root + 19, 0.32, 77);
    drum(1, 38, 101);
    if (turn) toms(bar, expert);
    else drum(3, 38, 102);
    cymbals(bar, easy ? 1 : 0.5, final, !i, turn);
  } : bar => voltageBar(bar, difficulty));
  if (!legacy) song.arrangementVersion = 2;
  return song;
}

// A three-note call descends from the high E. Pass it to guitar in the
// verse, hold the top line over half-time drums, then put both in unison.
function voltageBar(bar: Bar, difficulty: Difficulty) {
  const { keys, guitar, bass, drum, root, section, index: i, last } = bar;
  const easy = difficulty === "chill", expert = difficulty === "expert";
  const intro = section === "INTRO", verse = section === "IN THE POCKET";
  const half = section === "TURN IT UP" && i < 4;
  const final = section === "BRING IT HOME";
  const call: [number, number, number] = root === 35 ? [71, 69, 63] : root === 38 ? [74, 69, 66]
    : root === 36 ? [76, 74, 72] : root === 31 ? [79, 76, 71]
    : root === 33 ? [76, 72, 69] : [76, 74, 71];
  const [top, step, end] = call;
  const power = [root + 12, root + 19];
  if (final && last) return ringOut(bar, easy ? 64 : [59, 64, 67]);

  if (intro) {
    // Start with the keys exposed. Answer in the space they leave, then
    // lock the two phrases together before the first full backbeat.
    const soft = i < 4;
    keys(0, top, i % 2 ? 1.27 : .79, 82 + 3 * i);
    if (!easy && (!soft || !(i % 2))) keys(1.5, step, .61, 84);
    if (!(i % 2) || !soft) keys(3, end, .58, 86 + 2 * i);
    if (expert && i % 2) keys(2.5, step, .31, 74);
    if (i % 2) {
      guitar(1.5, step - 12, .89, soft ? 79 : 92);
      guitar(3, end - 12, .67, 95);
    } else if (!soft) {
      guitar(0, power, 1.1, 97);
      guitar(1.5, root + 12, .4, 76);
    }
    if (i < 2) return;
    bass(0, root, soft ? 2.73 : 1.21, soft ? 82 : 97);
    if (!soft) bass(1.5, root + 7, 1.1, 84);
    bass(3, root, .65, 90);
    drum(0, 36, soft ? 85 : 106);
    if (soft) {
      drum(2, 37, 74);
      if (i === 3) toms(bar, expert);
      return;
    }
    drum(1, 38, 94);
    drum(1.5, 36, 87);
    cymbals(bar, easy ? 1 : .5, false, i === 4, last);
    if (last) toms(bar, expert);
    else drum(3, 38, 97);
    return;
  }

  if (verse) {
    const answer = i % 2 === 1;
    const lead = top - 12;
    keys(0, answer ? end - 12 : lead, answer ? 1.87 : .68, 84);
    if (!easy && !answer) keys(1.5, step - 12, .65, 87);
    if (expert) keys(2.5, answer ? step : lead, .32, 71);
    keys(3, answer ? top : end - 12, .7, 94);
    guitar(.5, power[0]!, .39, 81);
    guitar(1.5, answer ? step - 12 : power[1]!, .66, 98);
    if (answer) guitar(2.5, end - 12, .4, 92);
    else if (expert) guitar(3.5, power, .33, 84);
    bass(0, root, 1.16, 99);
    bass(1.5, root + 7, .76, 86);
    bass(3, answer ? root + 12 : root, .68, 98);
    drum(0, 36, 105);
    drum(1, 38, 94);
    drum(1.5, 36, 93);
    if (answer && !easy) drum(2.5, 36, 84);
    if (last) toms(bar, expert);
    else drum(3, 38, 98);
    cymbals(bar, easy ? 1 : .5, false, !i, last);
    return;
  }

  if (half) {
    const melody = [76, 79, 78, 76][i]!;
    keys(0, easy ? melody : [[60, 59, 62, 59][i]!, melody], 2.55, 98);
    if (!i || i === 2) keys(3, step, .67, 86);
    if (expert) keys(2.75, end, .17, 74);
    bass(0, root, 3.16, 94);
    guitar(0, power, 2.61, 89);
    if (i % 2) guitar(3, end - 12, .71, 86);
    drum(0, 36, 108);
    if (!i) drum(0, 49, 95);
    drum(2, 38, 106);
    if (i === 3) toms(bar, expert);
    return;
  }

  // Cut the band on beat three before the last chorus. The final bar
  // of B tightens the accents to eighths and resolves on the next one.
  const breakBar = !final && last;
  const pickup = final && i === 6;
  keys(0, expert ? [end, top] : top, .81, 110);
  if (!easy) keys(1.5, step, .41, 99);
  if (expert && !breakBar) keys(1, top, .32, 77);
  guitar(0, power, 1.02, 107);
  guitar(1.5, root + 12, .42, 94);
  bass(0, root, 1.24, 110);
  bass(1.5, root, .42, 98);
  drum(0, 36, 114);
  drum(1, 38, 109);
  drum(1.5, 36, 103);
  if (breakBar) {
    drum(0, 49, 100);
    drum(1.5, 38, 108);
    return;
  }
  if (pickup) {
    keys(2, 67, .36, 99);
    if (!easy) keys(2.5, 66, .37, 92);
    keys(3, 63, .63, 108);
    for (const t of [2, 2.5, 3]) {
      bass(t, root, .36, 104);
      guitar(t, root + 12, .31, 98);
      drum(t, 36, 110);
    }
    toms(bar, expert);
    return;
  }
  if (expert) keys(2.5, step, .34, 79);
  keys(3, end, .68, 105);
  guitar(3, i % 2 ? end - 12 : power, .7, 99);
  if (!easy) bass(2.5, root + 7, .33, 89);
  bass(3, root + 12, .7, 99);
  drum(3, 36, 104);
  if (final && i === 3) toms(bar, expert);
  else drum(3, 38, 108);
  cymbals(bar, easy ? 1 : .5, true, i === 0 || i === 4, final && i === 3);
}
