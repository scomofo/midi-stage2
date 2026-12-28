import { Judge, makeChart } from "./engine";
import type { ScoreSample, Take } from "./performance-take";
import type { ChartNote, Difficulty, Player, Song } from "./types";

export type Pace = { events: ScoreSample[]; score: number };

// Chart seconds throughout. Combine simultaneous awards before the binary
// lookup used by the live scoreboard, including awards from different parts.
function accumulate(changes: ScoreSample[]): Pace {
  const events: ScoreSample[] = [];
  let score = 0;
  for (const change of changes.sort((a, b) => a.time - b.time)) {
    score += change.score;
    const last = events.at(-1);
    if (last && last.time === change.time) last.score = score;
    else events.push({ time: change.time, score });
  }
  return { events, score };
}

export function bestPace(take: Take): Pace | undefined {
  if (!Number.isSafeInteger(take.score) || take.score <= 0) return;
  if (take.scores) return { events: take.scores, score: take.score };

  // Older films only recorded attack points. If anything is unaccounted
  // for, offer the finish target without inventing a lead during the song.
  const target = { events: [], score: take.score };
  const changes: ScoreSample[] = [];
  for (const cue of take.events) {
    if (!cue.points) continue;
    if (!Number.isSafeInteger(cue.points) || cue.points < 0) return target;
    changes.push({ time: Math.min(take.duration, Math.max(0, cue.time)), score: cue.points });
  }
  const pace = accumulate(changes);
  return pace.score === take.score ? pace : target;
}

// Fixed timing relative to the selected Great window. The phrase drifts
// across bar lines, occasionally losing a whole onset and its streak.
const feel = [.76, -.15, .32, -.81, .52, .18, 1.12, -.38, .7, .21, -.24, .39, -.92];
const restEvery = { keys: 53, drums: 67, bass: 47, guitar: 59 };

function playPart(song: Song, player: Player, difficulty: Difficulty, speed: number, changes: ScoreSample[]) {
  const chart = makeChart(song, player);
  const judge = new Judge(chart, { difficulty, speed, drums: player.type === "drums", onJudge: () => {} });
  const guitar = player.type === "guitar" && song.guitarMode;
  const inputs: { time: number; chord?: ChartNote[] }[] = [];
  const notes = chart.notes;
  let previous = -Infinity;
  for (let i = 0, onset = 0; i < notes.length; onset++) {
    const start = i;
    const beat = notes[i++]!.time;
    while (notes[i]?.time === beat) i++;
    const next = notes[i]?.time ?? Infinity;
    // Keep timing inside this onset's half of a fast trill. Leave a
    // beatable final Great even on a single-tap or very dense import.
    const offset = (i === notes.length ? feel[0]! : feel[onset % feel.length]!) * judge.windows[1]!;
    const time = Math.max(0, beat + Math.max(-.45 * (beat - previous), Math.min(.45 * (next - beat), offset)));
    previous = beat;
    if ((onset + 1) % restEvery[player.type] === 0) continue;
    const chord = notes.slice(start, i);
    inputs.push({ time, chord });
    for (const note of chord) {
      if (judge.isHold(note)) inputs.push({ time: note.time + note.duration });
    }
  }

  let total = 0;
  for (const { time, chord } of inputs.sort((a, b) => a.time - b.time)) {
    if (!chord) judge.tick(time);
    else if (guitar === "fret-strum") judge.strum(time, chord.map(note => note.lane));
    else for (const note of chord) {
      judge.hit(time, note.lane, String(note.id), guitar === "strings" ? note.pitch : undefined);
    }
    if (judge.stats.score !== total) {
      changes.push({ time: Math.min(time, song.duration), score: judge.stats.score - total });
      total = judge.stats.score;
    }
  }
}

/** Build once per setup, using the same playable lanes, clock and scoring as
 * the player. The house leaves optional solo and Overdrive points on the table. */
export function housePace(song: Song, players: Player[], difficulty: Difficulty, speed: number): Pace | undefined {
  if (!song.parts.length || !Number.isFinite(speed) || speed <= 0) return;
  const changes: ScoreSample[] = [];
  for (const player of players) {
    if (player.enabled) playPart(song, player, difficulty, speed, changes);
  }
  return changes.length ? accumulate(changes) : undefined;
}
