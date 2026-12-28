#!/usr/bin/env node
// Drive Soundcheck and the actual live judges. Only the incoming MIDI boundary
// and output clock are simulated. Note offsets, holds and saves come from play.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { installMidiInputs } from './fixtures/midi-inputs.mjs';

const url = new URL('/studio', process.argv[2] || 'http://127.0.0.1:8082').href;
const output = process.env.SESSION_SCREENSHOT_DIR ? resolve(process.env.SESSION_SCREENSHOT_DIR) : null;
if (output) {
  assert.ok(output === '/workspace/screenshots' || output.startsWith('/workspace/screenshots/'));
  await mkdir(output, { recursive: true });
}

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-accelerated-2d-canvas'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const source = msg.location().url;
    if (source === 'https://grok.com/grok-app-builder/extensions.js' && msg.text().startsWith('Failed to load resource:')) {
      console.warn('Platform extension unavailable:', msg.text());
    } else errors.push(`${source} · ${msg.text()}`);
  });
  await page.addInitScript(installMidiInputs);
  await page.addInitScript(() => performance.setResourceTimingBufferSize(2000));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const input = page.getByRole('combobox', { name: 'Timing input', exact: true });
  const offset = page.getByRole('spinbutton', { name: 'Timing offset in milliseconds', exact: true });
  const timing = page.getByRole('group', { name: 'Timing test' });
  const apply = button('Apply timing');
  const openTiming = async () => {
    await button('Soundcheck').click();
    await button('Calibrate timing').click();
    await input.waitFor();
  };
  const connect = async () => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('.pad').first().waitFor();
    await page.evaluate(async () => {
      const loaded = (path) => performance.getEntriesByType('resource')
        .find((entry) => entry.name.startsWith(location.origin + path))?.name ?? path;
      const { AudioEngine } = await import(loaded('/src/lib/midi-stage/audio.ts'));
      const { StageRenderer } = await import(loaded('/src/lib/midi-stage/renderer.ts'));
      const storage = await import(loaded('/src/lib/midi-stage/input-calibration.ts'));
      const probe = window.timingProbe = { storage, beats: [], at: null, songTime: null };
      const click = AudioEngine.prototype.click;
      AudioEngine.prototype.click = function (at, accent) {
        if (probe.songTime === null) probe.beats.push(at);
        return click.call(this, at, accent);
      };
      const clock = AudioEngine.prototype.contextAt;
      AudioEngine.prototype.contextAt = function (stamp) {
        if (this.running && probe.songTime !== null) return this.origin + probe.songTime / this.speed;
        return probe.at ?? clock.call(this, stamp);
      };
      const draw = StageRenderer.prototype.draw;
      StageRenderer.prototype.draw = function (state) {
        draw.call(this, state);
        if (this.canvas.matches('.stage-canvas')) probe.stage = state;
      };
    });
    await page.waitForFunction(() => window.timingProbe.stage?.status === 'ready');
    await button('Connect MIDI').click();
    await button('MIDI connected').waitFor();
    await openTiming();
  };
  const saved = () => page.evaluate(() => window.timingProbe.storage.loadInputOffsets());
  const startTest = async () => {
    await page.evaluate(() => {
      window.timingProbe.beats = [];
      window.timingProbe.at = null;
    });
    await button('Start timing test').click();
    await page.waitForFunction(() => window.timingProbe.beats.length >= 12);
    const beats = await page.evaluate(() => window.timingProbe.beats);
    assert.equal(beats.length, 12, 'four count-in clicks and eight targets');
    beats.forEach((time, i) => assert.ok(Math.abs(time - beats[0] - i * .6) < 1e-6));
  };
  const beatClock = (index, ms) => page.evaluate(([index, ms]) => {
    const p = window.timingProbe;
    p.at = p.beats[index] + ms / 1000;
  }, [index, ms]);

  await connect();
  await input.selectOption('keyboard');
  await startTest();
  await beatClock(4, 60);
  await page.keyboard.press('Space');
  await timing.getByText('1/8 taps', { exact: true }).waitFor();
  await button('Cancel test').click();
  await beatClock(11, 500);
  await timing.getByRole('status').filter({ hasText: /cancelled/ }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem(window.timingProbe.storage.INPUT_OFFSETS_KEY)), null);

  await startTest();
  for (let i = 4; i < 12; i++) {
    await beatClock(i, i % 2 ? -90 : 90);
    await page.keyboard.press('Space');
  }
  await beatClock(11, 500);
  await timing.getByRole('status').filter({ hasText: /varied too much/ }).waitFor();
  assert.ok(await apply.isDisabled(), 'inconsistent tapping must not produce a recommendation');
  const samples = timing.getByRole('listitem');
  assert.equal(await samples.count(), 8);
  assert.match(await samples.first().innerText(), /\+90/);
  assert.match(await samples.nth(1).innerText(), /-90/);
  const delivery = timing.getByRole('group', { name: 'Browser event delay' });
  assert.equal(await delivery.getByText('8/8', { exact: true }).count(), 1, 'measure trusted key events');

  await input.selectOption('midi:qa-keys');
  await startTest();
  await page.evaluate(() => {
    const p = window.timingProbe;
    const tap = (device, time) => {
      p.at = time;
      window.fakeMidi.send(device, 1, 64);
      window.fakeMidi.send(device, 1, 64, 0);
    };
    for (const [i, beat] of p.beats.entries()) {
      if (i < 4) tap('qa-keys', beat);
      else {
        // An exact hit on the other keyboard must not mask the 100 ms lag.
        tap('qa-spare', beat);
        tap('qa-keys', beat + .1);
      }
    }
    p.at = p.beats.at(-1) + .5;
  });
  await timing.getByRole('status').filter({ hasText: /100 ms late/ }).waitFor();
  assert.equal(await offset.inputValue(), '100');
  assert.equal(await delivery.getByText('0/8', { exact: true }).count(), 1, 'synthetic MIDI has no measured delay');
  assert.deepEqual(await saved(), {}, 'a recommendation needs explicit acceptance');
  if (output) await page.screenshot({ path: join(output, 'calibration-measured.png') });
  await apply.click();
  assert.deepEqual(await saved(), { 'midi:qa-keys': 100 });
  await input.selectOption('midi:qa-spare');
  assert.equal(await offset.inputValue(), '0');
  await offset.fill('-151');
  assert.ok(await apply.isDisabled(), 'out-of-range manual offsets must be rejected');
  await offset.fill('-25');
  await apply.click();
  const profiles = { 'midi:qa-keys': 100, 'midi:qa-spare': -25 };
  assert.deepEqual(await saved(), profiles);

  // A navigation discards all in-memory offsets and MIDI listeners.
  await connect();
  assert.deepEqual(await saved(), profiles);
  for (const [device, expected] of Object.entries({ ...profiles, keyboard: 0 })) {
    await input.selectOption(device);
    assert.equal(await offset.inputValue(), String(expected));
  }
  await button('Close soundcheck').click();
  await page.evaluate(() => { window.timingProbe.songTime = -1; });
  await button('Try beginner rehearsal').click();
  await page.waitForFunction(() => {
    const { stage } = window.timingProbe;
    return stage.status === 'playing' && !stage.demo && stage.song.id === 'first-rehearsal';
  });
  const notes = await page.evaluate(() => {
    const judge = window.timingProbe.stage.judges.get('keys');
    if (judge.speed !== .75) throw Error('Expected 75% tempo');
    return judge.notes.map(({ time, pitch, duration }) => ({ time, pitch, duration }));
  });
  const play = async (index, source, arrival, release = arrival) => {
    const { time, pitch, duration } = notes[index];
    const key = pitch === 64 ? 'a' : 's'; // E and G in First Rehearsal
    const clock = (t) => page.evaluate(t => { window.timingProbe.songTime = t; }, t);
    const midi = (velocity) => page.evaluate(([source, pitch, velocity]) => {
      window.fakeMidi.send(source, 1, pitch, velocity);
    }, [source, pitch, velocity]);
    await clock(time + .75 * arrival / 1000);
    if (source === 'keyboard') await page.keyboard.down(key);
    else await midi(100);
    await clock(time + duration + .75 * release / 1000);
    if (source === 'keyboard') await page.keyboard.up(key);
    else await midi(0);
  };
  await play(0, 'qa-keys', 100);
  await play(1, 'keyboard', 100);
  await play(2, 'qa-spare', -25);
  // Beyond Chill's raw 190 ms window, still playable after correction.
  // Releasing 10 ms before the visible end is now 110 ms early.
  await play(3, 'qa-keys', 225, -10);
  const stats = await page.evaluate(() => window.timingProbe.stage.judges.get('keys').stats);
  assert.deepEqual(stats.offsets.map(ms => Math.round(ms) || 0), [0, 100, 0, 125]);
  assert.deepEqual([stats.perfect, stats.great, stats.good, stats.miss, stats.extra], [2, 1, 1, 0, 0]);
  assert.deepEqual([stats.holds, stats.holdBreaks], [3, 1]);
  await button('Reset set').click();
  await openTiming();
  await input.selectOption('midi:qa-keys');
  await button('Reset timing').click();
  assert.equal(await offset.inputValue(), '0');
  assert.deepEqual(await saved(), { 'midi:qa-spare': -25 });
  await input.selectOption('midi:qa-spare');
  await button('Reset timing').click();
  assert.deepEqual(await saved(), {});

  await page.evaluate(() => { window.timingProbe.songTime = null; });
  await startTest();
  await page.evaluate(() => window.fakeMidi.disconnect('qa-spare'));
  await page.getByText(/MIDI disconnected\. Reconnect this device/).waitFor();
  assert.equal(await timing.count(), 0);
  await page.evaluate(() => window.fakeMidi.reconnect('qa-spare'));
  await button('Start timing test').waitFor();
  assert.deepEqual(await saved(), {});

  await input.selectOption('keyboard');
  await startTest();
  await page.keyboard.press('Escape');
  await timing.getByRole('status').filter({ hasText: /cancelled/ }).waitFor();
  await startTest();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await timing.getByRole('status').filter({ hasText: /cancelled/ }).waitFor();
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === window.timingProbe.storage.INPUT_OFFSETS_KEY) throw new Error('Storage unavailable');
      write.call(this, key, value);
    };
  });
  await offset.fill('-70');
  await apply.click();
  await timing.getByRole('status').filter({ hasText: /visit only/ }).waitFor();
  assert.deepEqual(await saved(), {});
  await button('Close soundcheck').click();
  await openTiming();
  assert.equal(await offset.inputValue(), '-70', 'blocked storage retains the keyboard correction for this visit');
  await button('Close soundcheck').click();
  await page.evaluate(() => { window.timingProbe.songTime = -1; });
  await button('Try beginner rehearsal').click();
  await page.waitForFunction(() => window.timingProbe.stage.status === 'playing');
  await play(0, 'keyboard', -70);
  const keyboardStats = await page.evaluate(() => window.timingProbe.stage.judges.get('keys').stats);
  assert.equal(keyboardStats.perfect, 1);
  assert.ok(Math.abs(keyboardStats.offsets[0]) < 1e-5);
  assert.deepEqual(errors, []);
  console.log('Calibration passed: cancel, count-in, MIDI isolation, manual edit, reload, live 75% timing, holds and per-input reset.');
} finally {
  await browser.close();
}
