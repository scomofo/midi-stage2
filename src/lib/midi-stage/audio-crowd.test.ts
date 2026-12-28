import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AudioEngine } from "./audio.ts";

function parameter() {
  const targets: number[] = [];
  return {
    value: 0, targets,
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
    linearRampToValueAtTime() {},
    cancelScheduledValues() {},
    setTargetAtTime(value: number) { targets.push(value); },
  };
}

class TestNode {
  destinations: TestNode[] = [];
  connect(destination: TestNode) { this.destinations.push(destination); }
  disconnect() { this.destinations.length = 0; }
}

class TestGain extends TestNode {
  gain = parameter();
}

class TestSource extends TestNode {
  buffer: AudioBuffer | null = null;
  loop = false;
  offset = 0;
  playbackRate = parameter();
  onended: ((event: Event) => void) | null = null;
  stops: number[] = [];
  started = 0;
  start(when: number, offset = 0) { this.started = when; this.offset = offset; }
  stop(time: number) { this.stops.push(time); }
}

function fixture() {
  const crowd = new TestGain();
  const backing = new TestGain();
  const master = new TestGain();
  const sources: TestSource[] = [];
  const gains: TestGain[] = [];
  const context = {
    state: "running",
    currentTime: 10,
    sampleRate: 24000,
    createBuffer(count: number, size: number, sampleRate: number) {
      const channels = Array.from({ length: count }, () => new Float32Array(size));
      return { sampleRate, getChannelData: (n: number) => channels[n] };
    },
    createOscillator() {
      const node = Object.assign(new TestSource(), { frequency: parameter() });
      sources.push(node);
      return node;
    },
    createBufferSource() {
      const node = new TestSource();
      sources.push(node);
      return node;
    },
    createBiquadFilter() {
      return Object.assign(new TestNode(), { frequency: parameter(), Q: parameter() });
    },
    createGain() {
      const node = new TestGain();
      gains.push(node);
      return node;
    },
  };
  const engine = new AudioEngine();
  engine.ctx = context as unknown as AudioContext;
  engine.master = master as unknown as GainNode;
  engine.buses.crowd = crowd as unknown as GainNode;
  engine.buses.backing = backing as unknown as GainNode;
  engine.noise = {} as AudioBuffer;
  return { engine, context, crowd, master, sources, gains };
}

describe("crowd audio", () => {
  it("queues only future claps at the scaled tempo, routes through the crowd bus and cancels on pause", () => {
    const { engine, sources, context, crowd, gains } = fixture();
    engine.running = true;
    engine.speed = .5;
    engine.origin = 4;
    const beats = [2.5, 3.2, 3.5, 3.8];
    engine.clapAlong(beats);
    assert.equal(sources.length, 0);
    engine.setCrowdLevel(.7);
    engine.clapAlong(beats, 3);
    assert.deepEqual(sources.map(s => s.started), [10.4, 11, 11.6]);
    assert.ok(gains.every(g => g.destinations[0] === crowd));
    assert.equal(sources[0]!.buffer, sources[2]!.buffer);
    assert.notEqual(sources[0]!.buffer, sources[1]!.buffer);
    const wave = sources[0]!.buffer!;
    for (const channel of [0, 1]) {
      const samples = wave.getChannelData(channel);
      assert.ok(samples.some(sample => sample > .1));
      assert.ok(samples.every(sample => Math.abs(sample) < 1));
      assert.ok(Math.abs(samples.at(-1)!) < 1e-5);
    }
    assert.notDeepEqual(wave.getChannelData(0), wave.getChannelData(1));
    engine.stop();
    assert.ok(sources.every(source => source.stops[0] === context.currentTime + .05));
    engine.clapAlong(beats, 3.4);
    assert.equal(sources.length, 3);
  });

  it("keeps rally taps on the crowd bus, changes rooms and cuts sound on pause", () => {
    const { engine, context, sources, crowd, gains } = fixture();
    engine.crowdStomp("garage", 82);
    engine.setCrowdLevel(.9);
    engine.setVolume(0);
    engine.crowdStomp("garage", 82);
    engine.setVolume(.55);
    engine.crowdStomp("garage", NaN);
    assert.equal(sources.length, 0);
    engine.crowdStomp("garage", 82);
    engine.crowdStomp("garage", 121);
    engine.crowdStomp("world-arena", 110);
    assert.equal(sources.length, 3);
    assert.equal(sources[0].buffer, sources[1].buffer);
    assert.notEqual(sources[1].buffer, sources[2].buffer);
    assert.ok(gains[1].gain.value > gains[0].gain.value);
    assert.ok(gains.every(gain => gain.destinations[0] === crowd));
    engine.stop();
    assert.ok(sources.every(source => source.stops[0] === context.currentTime + .05));
  });

  it("uses the stereo tail, swell and attack for progressively larger reactions", () => {
    const { engine, sources, crowd, gains } = fixture();
    const audience = { duration: 4.4 } as AudioBuffer;
    Object.assign(engine, { audience });
    engine.setCrowdLevel(1);
    engine.crowdCheer(0.88, 0.2);
    engine.crowdCheer(0.75, 0.32);
    engine.crowdCheer(1.5, 0.78);
    assert.deepEqual(sources.map(source => source.offset), [2.08, 0.47, 0]);
    assert.ok(sources.every(source => source.buffer === audience && !source.loop));
    assert.ok(gains.every(gain => gain.destinations[0] === crowd));
    assert.equal(sources[0].stops.at(-1), 10.05);
    assert.ok(sources[2].stops[0] > 13 && sources[2].stops[0] < 14.4);
    engine.stop();
    assert.equal(sources[2].stops.at(-1), 10.05);
  });

  it("routes unlock and platinum cues through the audience bus and silences them on restart", () => {
    for (const platinum of [false, true]) {
      const { engine, crowd, context, sources, gains } = fixture();
      engine.encoreSting(platinum);
      engine.setCrowdLevel(0.8);
      engine.setVolume(0);
      engine.encoreSting(platinum);
      assert.equal(sources.length, 0);
      engine.setVolume(0.5);
      engine.encoreSting(platinum);
      assert.equal(sources.length, platinum ? 8 : 4);
      assert.ok(gains.every((gain) => gain.destinations[0] === crowd));
      engine.stop();
      assert.ok(sources.every((node) => node.stops.at(-1) === context.currentTime + 0.05));
    }
  });

  it("honors the independent crowd level and master mute", () => {
    const { engine, crowd, master, sources, gains } = fixture();
    engine.crowdCheer(1, 0.5);
    assert.equal(sources.length, 0);
    engine.setCrowdLevel(0.7);
    engine.setVolume(0);
    engine.crowdCheer(1, 0.5);
    assert.equal(sources.length, 0);
    engine.setVolume(0.5);
    engine.crowdCheer(1, 0.5);
    assert.equal(sources.length, 1);
    assert.deepEqual(gains[0]!.destinations, [crowd], "cheer stays off the backing and monitor buses");
    engine.setCrowdLevel(0);
    assert.deepEqual(crowd.gain.targets, [0.7, 0]);
    assert.deepEqual(master.gain.targets, [0, 0.25]);
  });

  it("lets a stronger cue replace a shared-band cheer and cancels the voice on stop", () => {
    const { engine, context, sources, gains } = fixture();
    engine.setCrowdLevel(1);
    engine.crowdCheer(0.75, 0.32);
    engine.crowdCheer(0.75, 0.32);
    assert.equal(sources.length, 1);
    engine.crowdCheer(1.5, 0.78);
    assert.equal(sources.length, 2);
    assert.equal(sources[0]!.stops.at(-1), context.currentTime + 0.05);
    sources[0]!.onended?.(new Event("ended"));
    engine.crowdCheer(1.15, 0.54);
    assert.equal(sources.length, 2, "older voice cleanup must not release the current cue");
    engine.stop();
    assert.equal(sources[1]!.stops.at(-1), context.currentTime + 0.05);
    assert.equal(gains[1]!.gain.targets.at(-1), 0.0001);
    sources[1]!.onended?.(new Event("ended"));
    assert.equal(engine.nodes.size, 0);
    engine.crowdCheer(1, 0.32);
    assert.equal(sources.length, 3);
  });
});
