import assert from 'node:assert/strict';

// Exercise the real Web Audio graph without playing anything on the host.
export async function checkBandSound(page) {
  const sound = await page.evaluate(async () => {
    const { AudioEngine } = await import('/src/lib/midi-stage/audio.ts');
    const rate = 48000;
    async function render(type, pitch, { velocity = 110, venueId, recording, closeHat, stop } = {}) {
      const ctx = new OfflineAudioContext(2, rate, rate);
      const engine = new AudioEngine();
      const note = { pitch, velocity, time: 0, duration: .1 };
      const song = { bpm: 120, duration: 1, parts: [{ id: 'probe', type, notes: [note] }] };
      const pulse = recording ? ctx.createBuffer(1, rate / 100, rate) : undefined;
      pulse?.getChannelData(0).fill(.3);
      const source = recording === 'stem' ? { stemBuffers: { keys: pulse } } : { backingBuffer: pulse };

      // Offline contexts start suspended. Let begin() schedule the first
      // onset, then hand the clock to startRendering() with no live timer.
      const AudioContext = window.AudioContext;
      window.AudioContext = function () { return ctx; };
      Object.defineProperty(ctx, 'state', { value: 'running', configurable: true });
      try {
        await engine.begin({ song, players: [], speed: 1, countIn: false, replayEvents: [], venueId, ...source });
      } finally {
        clearInterval(engine.timer);
        delete ctx.state;
        window.AudioContext = AudioContext;
      }
      if (closeHat) engine.tone('drums', 42, 100, engine.origin + .09);
      if (stop) {
        // Inside the normal 50 ms stop fade, where queued attacks can leak.
        engine.tone('guitar', 60, 110, .015);
        engine.tone('drums', 38, 110, .02);
        engine.stop();
      }
      const audio = await ctx.startRendering();
      function rms(from, to, channel) {
        const samples = audio.getChannelData(channel);
        const start = Math.round(from * rate), end = Math.round(to * rate);
        let sum = 0;
        for (let i = start; i < end; i++) sum += samples[i] ** 2;
        return Math.sqrt(sum / (end - start));
      }
      const t = engine.origin;
      const stereo = (from, to) => Math.max(rms(from, to, 0), rms(from, to, 1));
      return {
        left: rms(t, t + .08, 0), right: rms(t, t + .08, 1),
        ring: stereo(t + .27, t + .4), tail: stereo(t + .58, t + .82),
        afterPulse: stereo(t + .025, 1), whole: stereo(0, 1),
      };
    }
    const arena = { venueId: 'world-arena' };
    return {
      soft: await render('keys', 60, { velocity: 35 }),
      keys: await render('keys', 60),
      guitar: await render('guitar', 60),
      bass: await render('bass', 40),
      garage: await render('keys', 60, { venueId: 'garage' }),
      arena: await render('keys', 60, arena),
      recording: await render('keys', 60, { ...arena, recording: 'backing' }),
      stem: await render('keys', 60, { ...arena, recording: 'stem' }),
      stopped: await render('keys', 60, { ...arena, stop: true }),
      open: await render('drums', 46),
      closed: await render('drums', 46, { closeHat: true }),
    };
  });

  const { soft, keys, guitar, bass, garage, arena, recording, stem, stopped, open, closed } = sound;
  assert.ok(soft.left > 1e-5 && keys.left > 2 * soft.left, 'Keys should respond to strike velocity');
  assert.ok(keys.left > 1.2 * keys.right && guitar.right > 1.2 * guitar.left, 'Keys left, guitar right');
  assert.ok(bass.left > 1e-4 && Math.abs(bass.right / bass.left - 1) < .2, 'Bass stays near center');
  assert.ok(garage.left > 1e-4 && arena.tail > Math.max(1e-5, 5 * garage.tail), 'Arena should ring longer than garage');
  for (const pulse of [recording, stem]) {
    assert.ok(pulse.left > 1e-4 && pulse.afterPulse < 1e-8, 'Imported pulse should stay dry and play alone');
  }
  assert.ok(stopped.whole < 1e-8, 'Stop must silence queued attacks and room returns');
  assert.ok(closed.left > open.left * .95, 'Open hat should ring until the scheduled strike');
  assert.ok(open.ring > 1e-6 && closed.ring < open.ring / 10, 'Closed hi-hat should choke the open hat');
}
