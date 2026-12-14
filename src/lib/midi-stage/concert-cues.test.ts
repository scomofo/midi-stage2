import { it } from "node:test";
import assert from "node:assert/strict";
import { concertCue, crowdWave, nextCrowdReaction, overdriveCue, performerPose } from "./concert-cues.ts";

const song = {
  bpm: 120,
  beats: [0.2, 0.7, 1.2, 1.7, 2.2].map((time, i) => ({ time, bar: i % 4 === 0 })),
  sections: [{ time: 0, name: "Intro" }, { time: 1.2, name: "Verse" }],
};

it("responds to earned milestones and keeps the strongest nearby crowd cue", () => {
  assert.equal(nextCrowdReaction(null, "streak", 1, 1, 24), null);
  assert.equal(nextCrowdReaction(null, "streak", -0.2, 1, 25), null);
  const streak = nextCrowdReaction(null, "streak", 1, 0.75, 25)!;
  assert.equal(nextCrowdReaction(streak, "streak", 1.2, 0.75, 25), streak);
  const stronger = nextCrowdReaction(streak, "streak", 1.3, 0.75, 50)!;
  assert.ok(stronger.strength > streak.strength);
  const boost = nextCrowdReaction(stronger, "overdrive", 1.4, 0.75)!;
  assert.equal(boost.kind, "overdrive");
  assert.equal(nextCrowdReaction(boost, "streak", 1.7, 0.75, 100), boost);
  assert.equal(nextCrowdReaction(boost, "streak", 2.6, 0.75, 25)?.kind, "streak");
});

it("staggers the wave by row and settles it back to idle", () => {
  const reaction = nextCrowdReaction(null, "overdrive", 1, 1)!;
  assert.equal(crowdWave(reaction, 0.15, 0.3), 0);
  assert.ok(crowdWave(reaction, 0.15, 0) > 0);
  assert.ok(crowdWave(reaction, 0.725, 0.3) > crowdWave(reaction, 0.725, 0));
  assert.equal(crowdWave(reaction, 2.1, 0.3), 0);
});

it("pulses at authored beats, respects their offset, and accents bars", () => {
  assert.equal(concertCue(song, 0.1, false).pulse, 0);
  assert.equal(concertCue(song, 0.2, false).pulse, 1);
  assert.equal(concertCue(song, 0.7, false).pulse, 0.62);
  assert.ok(concertCue(song, 0.69, false).pulse < 0.01);
  assert.equal(concertCue(song, 2.2, false).pulse, 1);
});
it("returns the same choreography after a seek or resume", () => {
  const before = concertCue(song, 1.45, false);
  concertCue(song, 50, false);
  assert.deepEqual(concertCue(song, 1.45, false), before);
  assert.equal(before.beatPosition, 2.5);
});
it("fades section colors continuously and settles after two beats", () => {
  const before = concertCue(song, 1.199999, false);
  const boundary = concertCue(song, 1.2, false);
  assert.equal(boundary.primary, before.primary);
  assert.equal(concertCue(song, 2.2, false).primary, "#8aa4c4");
  assert.notEqual(concertCue(song, 1.7, false).primary, before.primary);
});

it("sweeps the stage trim only after an authored transition", () => {
  for (const time of [0.2, 1.199, 1.2, 2.2, 20]) {
    assert.equal(concertCue(song, time, false).sectionProgress, null);
  }
  assert.ok(Math.abs(concertCue(song, 1.7, false).sectionProgress! - 0.5) < 1e-10);
  assert.equal(concertCue(song, 1.7, true).sectionProgress, null);
  assert.equal(concertCue({ ...song, sections: [] }, 1.7, false).sectionProgress, null);
});

it("keeps a transition window fixed across tempo changes and separate from the next section", () => {
  const variable = {
    ...song,
    beats: [0.2, 0.7, 1.2, 1.7, 2.7].map((time) => ({ time, bar: false })),
  };
  assert.ok(Math.abs(concertCue(variable, 2, false).sectionProgress! - 0.8) < 1e-10);
  assert.equal(concertCue(variable, 2.25, false).sectionProgress, null);
  const crowded = { ...song, sections: [...song.sections, { time: 1.5, name: "Break" }] };
  assert.equal(concertCue(crowded, 1.35, false).sectionProgress, null);
  assert.equal(concertCue(crowded, 1.5, false).sectionProgress, null);
  assert.ok(concertCue(crowded, 1.7, false).sectionProgress! > 0);
});

it("quiet mode ignores music, section transitions and elapsed time", () => {
  assert.deepEqual(concertCue(song, 0.2, true), concertCue(song, 90, true, { level: 1, bass: 1 }));
  assert.equal(concertCue(song, -1, false, { level: 1, bass: 1 }).drive, 0);
});
it("audio raises bounded light energy without altering beat phase or colors", () => {
  const plain = concertCue(song, 0.3, false);
  const music = concertCue(song, 0.3, false, { level: 1, bass: 1 });
  assert.ok(music.drive > plain.drive && music.drive <= 1);
  assert.equal(music.primary, plain.primary);
  assert.equal(music.beatPosition, plain.beatPosition);
  assert.equal(concertCue(song, 0.3, false, { level: NaN, bass: -1 }).drive, plain.drive);
});
it("handles empty beat/section lists and stops pulsing beyond the grid", () => {
  const empty = concertCue({ bpm: 100, beats: [], sections: [] }, 3, false);
  assert.equal(empty.pulse, 0);
  assert.equal(empty.primary, "#8fd4c4");
  assert.equal(concertCue(song, 20, false).pulse, 0);
});

it("repeats Overdrive choreography every two beats and dims as charge is used", () => {
  const full = overdriveCue(0.4, 100, false, 0.8);
  assert.ok(Math.abs(full.phase! - 0.2) < 1e-10);
  assert.ok(Math.abs(overdriveCue(2.4, 100, false, 0.8).phase! - full.phase!) < 1e-10);
  assert.ok(overdriveCue(0.4, 30, false, 0.8).level < full.level);
  assert.equal(overdriveCue(0.4, 140, false, 0.8).level, full.level);
});

it("keeps quiet Overdrive steady and honors lights off", () => {
  const quiet = overdriveCue(0, 100, true, 0.8);
  assert.equal(quiet.phase, null);
  assert.ok(quiet.level > 0 && quiet.level < 0.4);
  assert.deepEqual(overdriveCue(12, 30, true, 0.8), quiet);
  assert.equal(overdriveCue(2, 100, false, 0).level, 0);
  assert.equal(overdriveCue(2, 100, true, 0).level, 0);
});

it("gives keys, drums, guitar and bass distinct hit poses at the same beat", () => {
  const instruments = ["keys", "drums", "guitar", "bass"] as const;
  const poses = instruments.map((instrument) => performerPose(instrument, 3.4, 1));
  assert.equal(new Set(poses.map((pose) => JSON.stringify(pose))).size, instruments.length);
  for (const instrument of instruments) {
    const rest = performerPose(instrument, 3.4, 0);
    const release = performerPose(instrument, 3.4, 0.5);
    const attack = performerPose(instrument, 3.4, 1);
    assert.notDeepEqual(performerPose(instrument, 3.3, 0), rest);
    assert.ok(Math.abs(release.scaleY - rest.scaleY) < Math.abs(attack.scaleY - rest.scaleY));
    assert.ok(Math.abs(attack.lean) < 0.06 && attack.scaleY > 0.94 && attack.scaleY < 1.03);
  }
});

it("opens the rig at a chorus and settles into the bridge on the song clock", () => {
  const show = { ...song, sections: [
    { name: "Verse", time: 0 }, { name: "Chorus", time: 1.2 }, { name: "Bridge", time: 3 },
  ] };
  const width = (t: number) => concertCue(show, t, false).lift;
  assert.equal(width(1.2), width(0.9));
  assert.ok(width(1.7) > width(1.2) && width(1.7) < width(2.2));
  assert.ok(width(4) < width(0.9));
  assert.equal(concertCue(show, 2, true).lift, concertCue(show, 4, true).lift);
  const imported = { ...song, sections: [] };
  assert.notEqual(concertCue(imported, 0.2, false).lift, concertCue(imported, 4.2, false).lift);
  const mix = concertCue(show, 1.7, false, { bass: 5, level: NaN });
  assert.equal(mix.bass, 1);
  assert.equal(mix.level, 0);
  assert.equal(mix.lift, width(1.7));
});
