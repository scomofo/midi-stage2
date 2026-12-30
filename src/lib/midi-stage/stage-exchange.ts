import { preceding } from "./concert-cues";
import { clamp, lowerBound } from "./engine";
import { beatsBetween, tempoAt } from "./tempo-clock";
import type { Instrument, Song } from "./types";

type Exchange = { time: number; from: Instrument; to: Instrument; section: boolean };
const cache = new WeakMap<Song, Exchange[]>();
const positions = { keys: 0, drums: 1, guitar: 2, bass: 3 };

// Mark the end of a phrase, never the top of every bar. The outgoing
// part has to be playing, and its partner needs an actual entrance.
// This also works on labelled MIDI sections and partial arrangements.
function exchanges(song: Song) {
  const known = cache.get(song);
  if (known) return known;
  const result: Exchange[] = [];
  cache.set(song, result);
  const parts = song.parts.filter(p => p.notes.length);
  if (parts.length < 2 || song.matching === "rhythm") return result;
  const partners: Partial<Record<Instrument, Instrument>> = {};

  function mark(time: number, section: boolean) {
    const last = result.at(-1);
    if (time < 1.6 || time + .65 > song.duration || (last && time - last.time < 4.6)) return;
    const step = clamp(60 / tempoAt(song, time), .28, .84);
    const incoming: Instrument[] = [], outgoing: Instrument[] = [];
    let strongest = 0, source: Instrument | undefined, rideAccent = false;
    for (const { notes, type } of parts) {
      const next = lowerBound(notes, time - .035);
      if (notes[next]?.time <= time + step * 1.1) incoming.push(type);
      if (type === "drums" && section) {
        for (let i = next; notes[i]?.time <= time + step * .6; i++) {
          if ([51, 53, 59].includes(notes[i].pitch)) rideAccent = true;
        }
      }
      // Sample a bounded number of attacks. A chord has one accent.
      let power = 0, previous = Infinity;
      for (let i = next - 1; i >= 0 && i >= next - 24 && notes[i].time > time - step * 2; i--) {
        const note = notes[i];
        if (previous - note.time < .055) continue;
        previous = note.time;
        const fill = type === "drums" && [41, 43, 45, 47, 48, 50].includes(note.pitch);
        power += note.velocity * (fill ? 2 : 1) * (1 - (time - note.time) / (step * 2));
      }
      if (power > 0) outgoing.push(type);
      if (power > strongest) { source = type; strongest = power; }
    }
    if (!source || !incoming.length) return;
    // Dex counts in a new passage. On the turnaround the last guitar
    // pickup passes the phrase to Sol on beat one.
    if (!section && outgoing.includes("guitar") && incoming.includes("bass")) source = "guitar";
    const order: Instrument[] = source === "drums" ? ["guitar", "keys", "bass"]
      : source === "guitar" ? ["bass", "drums", "keys"] : ["drums", "keys", "guitar", "bass"];
    const choices = order.filter(id => id !== source && incoming.includes(id));
    const previous = partners[source];
    // A ride accent opens toward the guitar side of the riser.
    const target = (source === "drums" && rideAccent && choices.includes("guitar") ? "guitar" : undefined)
      ?? choices.find(id => !outgoing.includes(id))
      ?? choices.find(id => !section || previous !== id) ?? choices[0];
    if (target) {
      partners[source] = target;
      result.push({ time, from: source, to: target, section });
    }
  }

  let section = 0, bars = 0;
  function sectionsThrough(t: number) {
    while (section < song.sections.length && song.sections[section].time <= t + .001) {
      mark(song.sections[section++].time, true);
      bars = 0;
    }
  }
  for (const beat of song.beats) {
    if (!beat.bar) continue;
    sectionsThrough(beat.time);
    if (bars > 0 && bars % 4 === 0 && (song.sections[section]?.time ?? Infinity) - beat.time >= 4.6) {
      mark(beat.time, false);
    }
    bars++;
  }
  sectionsThrough(Infinity);
  return result;
}

function ease(t: number) {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
}

// Eye contact leads the turn. The answering player moves later, then
// dips into the first note while the caller is already pulling back.
export function exchangeAt(song: Song, time: number, speed: number, id: Instrument) {
  const marks = exchanges(song);
  const cue = marks[preceding(marks, time + 1.42 * speed)];
  if (!cue || !(speed > 0) || (cue.from !== id && cue.to !== id)) return;
  const age = (time - cue.time) / speed;
  if (age < -1.42 || age > 1.37) return;
  const phase = Math.sign(age) * clamp(Math.abs(beatsBetween(song, cue.time, time)), Math.abs(age) / .64, Math.abs(age) / .4);
  const reply = id === cue.to;
  const other = reply ? cue.from : cue.to;
  const direction = Math.sign(positions[other] - positions[id]);
  const strength = cue.section ? 1 : .86;
  const arc = (a: number, b: number, c: number, d: number) =>
    ease((phase - a) / (b - a)) * ease((d - phase) / (d - c));
  const eyes = reply ? arc(-1.25, -.67, .2, 1.44) : arc(-2.17, -1.46, -.42, .64);
  // The gaze lands first. Give a turn across the stage enough time to
  // pass through the front view, then unwind the shoulders last.
  const face = reply ? arc(-1.18, -.43, .34, 1.43) : arc(-2.03, -1.22, -.24, .73);
  const chest = reply ? arc(-.85, -.03, .48, 1.78) : arc(-1.71, -.74, -.19, 1.14);
  const turn = reply ? arc(-1.04, -.32, .44, 1.82) : arc(-1.91, -.85, -.22, 1.06);
  const lift = reply ? arc(-.96, -.38, -.28, .19) : arc(-1.85, -1.06, -.72, -.08);
  const nod = reply ? arc(-.08, .36, .45, 1.06) : arc(-.72, -.28, -.2, .32);
  const settle = reply ? arc(.37, .97, 1.13, 2.11) : arc(-.05, .52, .62, 1.48);
  if (!eyes && !turn && !settle && !face && !chest) return;
  return { other, look: direction * eyes * strength, expression: (.73 * turn + .22 * settle) * strength,
    turn: direction * face, twist: direction * chest * strength,
    bend: direction * turn * strength, nod: strength * (-.29 * lift + .145 * nod - .09 * settle),
    lag: strength * (.81 * nod - .52 * lift - .36 * settle) };
}
