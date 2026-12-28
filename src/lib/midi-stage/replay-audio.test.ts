import assert from "node:assert/strict";
import { describe, it, type TestContext } from "node:test";
import type { AudioEngine } from "./audio.ts";
import { concertCut, type FilmBacking } from "./concert-cut.ts";
import { defaultPlayers } from "./engine.ts";
import { TakeRecorder } from "./performance-take.ts";
import { practiceSong } from "./practice.ts";
import { ReplayAudio, type ReplayAudioOptions } from "./replay-audio.ts";
import { defaultStemMix } from "./stem-mix.ts";
import type { Song } from "./types.ts";

const song: Song = {
  id: "test", name: "Test", subtitle: "", tag: "", art: "open", bpm: 120, duration: 6,
  original: true, sections: [], beats: [{ time: 0, bar: true }],
  parts: [
    { id: "keys", type: "keys", name: "Keys", channel: 0, notes: [{ time: 1, pitch: 60, velocity: 72, duration: 1 }] },
    { id: "bass", type: "bass", name: "Bass", channel: 1, notes: [{ time: 1, pitch: 42, velocity: 80, duration: 2 }] },
    { id: "drums", type: "drums", name: "Drums", channel: 9, notes: [{ time: 1, pitch: 36, velocity: 90, duration: 1 }] },
  ],
};
const attack = { id: "keys" as const, time: 1.125, duration: 0.75, pitch: 72, velocity: 111 };

function mixedFilm(load: FilmBacking) {
  const charts: Song[] = [
    { ...song, id: "import:a", original: false, matching: "rhythm", audioAssetId: "import:a", audioOffset: .5 },
    song,
    { ...song, id: "import:b", original: false, audioAssetId: "import:b", audioOffset: -.25 },
  ];
  const chapters = charts.map(chart => {
    const recorder = new TakeRecorder();
    recorder.attack("key", "keys", 1, 72, 111, .75);
    const mix = defaultStemMix();
    if (chart.id === "import:b") {
      mix.mode = "stems";
      mix.channels.bass.muted = true;
    }
    const take = recorder.finish(chart.id, chart, "garage", chart === song ? .5 : 1, 100, mix)!;
    return { song: chart, take };
  });
  const breaks = [
    { duration: 1, energy: .4, taps: [{ time: .5, velocity: 100 }] },
    { duration: 2, energy: .6, taps: [{ time: 1.5, velocity: 90 }] },
  ];
  return concertCut({ chapters, breaks }, load).soundtrack;
}

function session(t: TestContext, options: Partial<ReplayAudioOptions> = {}) {
  const replay = new ReplayAudio({
    song, players: defaultPlayers(), speed: 1, volume: 0.8, crowd: 0.5, notes: [attack], ...options,
  });
  t.after(() => replay.dispose());
  // Keep the real scheduler and its stop/seek logic, but drive Web Audio time by hand.
  const engine = (replay as unknown as { engine: AudioEngine }).engine;
  const starts: number[][] = [];
  const gains: { value: number }[] = [];
  let closes = 0;
  const clock = {
    state: "running", currentTime: 10, close: async () => { closes++; },
    createBufferSource: () => ({
      playbackRate: { value: 1 }, start: (...args: number[]) => starts.push(args), stop() {}, connect() {},
    }),
    createGain: () => {
      const gain = { value: 1, cancelScheduledValues() {}, setTargetAtTime() {} };
      gains.push(gain);
      return { gain, connect() {} };
    },
  };
  engine.ctx = clock as unknown as AudioContext;
  engine.contextAt = () => clock.currentTime;
  engine.buses = { monitor: {} as GainNode, backing: {} as GainNode };
  const tones = t.mock.method(engine, "tone", () => {});
  const cheers = t.mock.method(engine, "crowdCheer", () => {});
  return { replay, engine, clock, cheers, tones, starts, gains, closes: () => closes };
}

describe("replay soundtrack", () => {
  it("switches from rhythm audio to a slowed house song to stems at precise cuts, including on rewind", async t => {
    const calls: string[] = [];
    const buffer = { duration: 10 } as AudioBuffer;
    const soundtrack = mixedFilm(async (selected, take) => {
      calls.push(selected.id);
      return take.mix.mode === "stems" ? { stemBuffers: { bass: buffer } } : { backingBuffer: buffer };
    });
    const { replay, clock, engine, gains, starts } = session(t, soundtrack);
    await replay.play(0);
    assert.deepEqual(calls, ["import:a"]);
    assert.deepEqual(starts[0].slice(1), [0, 5.5]);
    assert.deepEqual(engine.events.filter(e => e.type).map(e => [e.type, e.pitch]), [["drums", 42]]);
    assert.equal(engine.events.find(e => e.stomp)!.time, 6.5);
    clock.currentTime = engine.origin + 7.1;
    assert.equal(replay.position(), 7);
    assert.equal(replay.segmentEnd, 7);
    await replay.play();
    assert.equal(engine.song, song);
    assert.equal(engine.speed, .5);
    assert.deepEqual(engine.events.filter(e => e.type).map(e => e.pitch), [42, 36, 72]);
    assert.equal(engine.events.find(e => e.stomp)!.time, 6.75);
    clock.currentTime = engine.origin + 11;
    assert.equal(replay.position(), 18);
    clock.currentTime = engine.origin + 14.5;
    assert.equal(replay.position(), 21);
    await replay.play();
    assert.deepEqual(calls, ["import:a", "import:b"]);
    assert.deepEqual(starts[1].slice(1), [.25, 6]);
    assert.equal(gains.at(-1)!.value, 0);
    assert.deepEqual(engine.events.map(e => e.pitch), [72]);
    await replay.play(6.25);
    assert.deepEqual(calls, ["import:a", "import:b"], "seeking into the break needs no recording");
    assert.deepEqual(engine.events.map(e => e.time), [6.5]);
    await replay.play(2);
    assert.deepEqual(calls, ["import:a", "import:b", "import:a"]);
    assert.deepEqual(starts[2].slice(1), [1.5, 4]);
  });

  it("cancels a stale film decode and recovers from missing audio at the requested position", async t => {
    let finish!: (value: { backingBuffer: AudioBuffer }) => void;
    const pending = new Promise<{ backingBuffer: AudioBuffer }>(resolve => { finish = resolve; });
    const buffer = { duration: 8 } as AudioBuffer;
    let current!: () => boolean;
    let missing = true;
    const soundtrack = mixedFilm(async (selected, _take, isCurrent) => {
      if (selected.id === "import:a") { current = isCurrent; return pending; }
      return missing ? {} : { stemBuffers: { bass: buffer } };
    });
    const { replay, engine, starts } = session(t, soundtrack);
    const first = replay.play();
    await Promise.resolve();
    assert.ok(current());
    await assert.rejects(replay.play(23), /backing track is missing/);
    assert.equal(current(), false);
    assert.equal(engine.running, false);
    assert.equal(replay.position(), 23);
    missing = false;
    await replay.play();
    finish({ backingBuffer: buffer });
    await first;
    assert.deepEqual(starts.map(s => s.slice(1)), [[2.25, 4]]);
    assert.equal(engine.song?.id, "import:b");
  });

  it("preserves the fourth clap accent and schedules only contacts after the seek", async t => {
    const { engine, replay, clock } = session(t, { speed: .5, claps: [1, 1.5, 2, 2.5] });
    const claps = t.mock.method(engine, "crowdClap", () => {});
    await replay.play(1.75);
    assert.deepEqual(engine.events.filter(e => e.clap != null).map(e => e.clap), [2, 3]);
    clock.currentTime = 10.6;
    engine.schedule();
    clock.currentTime = 11.6;
    engine.schedule();
    assert.deepEqual(claps.mock.calls.map(c => c.arguments), [[2, 10.62], [3, 11.62]]);
  });

  it("uses the current tempo for count-in, keeps mapped clicks and resumes inside a sustained backing note", async t => {
    const mapped = { ...song, tempoMap: [{ time: 0, bpm: 120 }, { time: 1, bpm: 60 }, { time: 2, bpm: 150 }],
      beats: [0, .5, 1, 2, 2.4, 2.8].map(time => ({ time, bar: time === 2.4 })) };
    const { engine, replay } = session(t, { song: mapped, speed: .5 });
    t.mock.method(engine, "click", () => undefined);
    const slice = practiceSong(mapped, { id: "test", name: "Test", start: 1, end: 3 });
    await engine.begin({ song: slice, players: [], speed: .5, metronome: true });
    const clicks = () => engine.events.filter(e => e.click).map(e => Math.round(e.time * 1000));
    assert.deepEqual(clicks(), [-4000, -3000, -2000, -1000, 0, 1000, 1400, 1800]);
    await engine.begin({ song: slice, players: [], speed: .5, metronome: true, countIn: false, seek: -.8 });
    assert.deepEqual(clicks(), [0, 1000, 1400, 1800], "context beat before the practice window stays silent");
    await replay.play(2.25);
    const bass = engine.events.find(event => event.pitch === 42)!;
    assert.equal(bass.time, 2.25);
    assert.equal(bass.age, 2.5);
    assert.equal(bass.duration, 1.5);
  });

  it("plays only the captured keyboard line, alongside house parts and applause on one clock", async t => {
    const { replay, engine, clock, tones, cheers } = session(t, {
      speed: 0.5, cheers: [{ time: 1.125, duration: 0.88, intensity: 0.2 }],
    });
    await replay.play(0);
    assert.equal(replay.position(), 0);
    assert.equal(engine.volume, 0.8);
    assert.deepEqual(engine.events.map(e => e.pitch), [42, 36, 72, undefined]);
    assert.ok(engine.events.slice(0, 2).every(e => e.destination === engine.buses.backing));
    clock.currentTime = engine.origin + 2.16;
    engine.schedule();
    const when = engine.origin + 2.25;
    assert.deepEqual(tones.mock.calls.at(-1)?.arguments, ["keys", 72, 111, when, 1.5, 0.85, engine.buses.monitor]);
    assert.deepEqual(cheers.mock.calls[0]?.arguments, [0.88, 0.2, when]);
    engine.schedule();
    assert.equal(cheers.mock.callCount(), 1);
  });

  it("schedules recorded floor stomps on the audio clock and drops old taps when seeking", async t => {
    const { replay, engine, clock } = session(t, {
      stomps: [{ time: 2, room: "garage", velocity: 72 }, { time: 2.5, room: "garage", velocity: 120 }],
    });
    const taps = t.mock.method(engine, "crowdStomp", () => {});
    await replay.play(2.25);
    assert.equal(taps.mock.callCount(), 0);
    clock.currentTime = engine.origin + 2.42;
    engine.schedule();
    assert.deepEqual(taps.mock.calls[0].arguments, ["garage", 120, engine.origin + 2.5]);
    await replay.play(2);
    clock.currentTime = engine.origin + 2;
    engine.schedule();
    assert.deepEqual(taps.mock.calls[1].arguments, ["garage", 72, engine.origin + 2]);
    assert.equal(taps.mock.callCount(), 2);
  });

  it("freezes the transport and resumes sustained voices without repeated drums or cheers", async t => {
    const { replay, engine, clock } = session(t, {
      cheers: [{ time: 1, duration: 1, intensity: 0.5 }],
    });
    await replay.play(0);
    clock.currentTime = engine.origin + 1.5;
    assert.equal(replay.pause(), 1.5);
    assert.equal(engine.timer, null);
    clock.currentTime += 1;
    assert.equal(replay.position(), 1.5);
    await replay.play();
    assert.deepEqual(engine.events.map(e => [e.time, e.pitch, e.duration]), [[1.5, 42, 1.5], [1.5, 72, 0.375]]);
    clock.currentTime = engine.origin + 7;
    assert.equal(replay.position(), 6);
    assert.equal(engine.timer, null);
    await replay.play(0);
    assert.equal(replay.position(), 0);
  });

  it("resumes both the backing and the player's note at their elapsed audio time", async t => {
    const { replay, engine, clock, tones } = session(t, { speed: .5 });
    await replay.play(1.5);
    clock.currentTime = engine.origin + 3;
    engine.schedule();
    const resumed = tones.mock.calls.map(({ arguments: args }) => [args[1], args[4], args[7]]);
    assert.deepEqual(resumed, [[42, 3, 1], [72, .75, .75]]);
  });

  it("clips early and extremely short attacks safely, preserving muted guitar strums", async t => {
    const { replay, engine } = session(t, {
      players: defaultPlayers().map(p => ({ ...p, enabled: p.id === "guitar" })),
      notes: [
        attack, { ...attack, id: "guitar", duration: 0.01, time: -0.08 },
        { ...attack, id: "guitar", instrument: "drums", pitch: 37, duration: 0 },
        { ...attack, id: "guitar", time: 5.99999, duration: 0.3 },
      ],
    });
    await replay.play(-2);
    const played = () => engine.events.filter(e => e.destination === engine.buses.monitor);
    assert.deepEqual(played().map(e => [e.type, e.time, e.pitch]), [["guitar", 0, 72], ["drums", 1.125, 37], ["guitar", 5.99999, 72]]);
    await replay.play(5.999995);
    assert.equal(played().length, 1);
    assert.ok(played()[0].duration! > 0);
  });

  it("shares one backing load across seeks and uses original offsets without synthetic guide notes", async t => {
    let loads = 0;
    const { replay, engine, starts } = session(t, {
      song: { ...song, audioAssetId: "mix", audioOffset: 0.5, matching: "rhythm" },
      loadBacking: async () => { loads++; return { backingBuffer: { duration: 6 } as AudioBuffer }; },
    });
    await replay.play(0);
    assert.deepEqual(engine.events.map(e => [e.type, e.pitch]), [["drums", 42]]);
    await replay.play(2);
    assert.equal(loads, 1);
    assert.deepEqual(starts.map(args => args.slice(1)), [[0, 5.5], [1.5, 4]]);
    assert.equal(engine.events.length, 0);
  });

  it("honours stem mutes and levels without mixing in the original or extra backing voices", async t => {
    const mix = defaultStemMix();
    mix.mode = "stems";
    mix.channels.keys.muted = true;
    mix.channels.bass.level = 50;
    const buffer = { duration: 6 } as AudioBuffer;
    const { replay, engine, starts, gains } = session(t, {
      backingBuffer: buffer, stemBuffers: { keys: buffer, bass: buffer }, stemMix: mix,
    });
    await replay.play();
    assert.equal(starts.length, 2);
    assert.deepEqual(gains.map(g => g.value), [0, 0.25]);
    assert.deepEqual(engine.events.map(e => e.pitch), [72]);
  });

  it("leaves a missing recording silent and can retry without losing the playhead", async t => {
    let attempt = 0;
    const { replay, engine, starts } = session(t, {
      song: { ...song, audioAssetId: "mix" },
      loadBacking: async () => ++attempt === 1 ? {} : { backingBuffer: { duration: 6 } as AudioBuffer },
    });
    await assert.rejects(replay.play(3), /backing track is missing/);
    assert.equal(replay.position(), 3);
    assert.equal(engine.timer, null);
    assert.deepEqual(engine.events, []);
    await replay.play();
    assert.deepEqual(starts[0].slice(1), [3, 3]);
  });

  it("never restarts after closing during a shared decode", async t => {
    let finish!: (value: { backingBuffer: AudioBuffer }) => void;
    const pending = new Promise<{ backingBuffer: AudioBuffer }>(resolve => { finish = resolve; });
    let loads = 0;
    const { replay, engine, starts, closes } = session(t, {
      song: { ...song, audioAssetId: "mix" },
      loadBacking: () => { loads++; return pending; },
    });
    const first = replay.play(0);
    await Promise.resolve();
    const second = replay.play(4);
    await Promise.resolve();
    replay.dispose();
    finish({ backingBuffer: { duration: 6 } as AudioBuffer });
    await Promise.all([first, second]);
    await replay.play(0);
    assert.deepEqual([loads, closes(), starts.length], [1, 1, 0]);
    assert.equal(engine.timer, null);
    assert.equal(engine.running, false);
  });
});
