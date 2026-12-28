#!/usr/bin/env node
// Exercise the same browser paths in development, production and the portable build.
// Only the browser's controller state and the audio output clock are simulated.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const url = process.argv[2] || 'http://127.0.0.1:8082';
const offline = url.startsWith('file:');
const output = process.env.SESSION_SCREENSHOT_DIR && resolve(process.env.SESSION_SCREENSHOT_DIR);
if (output) {
  assert.ok(output.startsWith('/workspace/screenshots/'));
  await mkdir(output, { recursive: true });
}
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-accelerated-2d-canvas'] });
const page = await browser.newPage({ offline, viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(25000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('request', req => { if (offline && /^https?:/.test(req.url())) errors.push(req.url()); });
const button = name => page.getByRole('button', { name, exact: true });
const overlay = name => page.locator('[data-session-overlay="' + name + '"]');
const snap = async name => {
  if (!output) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(output, 'gamepad-' + name + '.png'), animations: 'disabled' });
};
const sample = (buttons = [], time) => page.evaluate(async ([buttons, time]) => {
  const p = window.padProbe;
  if (time != null) p.time = time;
  p.pad.buttons.forEach((b, i) => { b.touched = b.pressed = buttons.includes(i); b.value = Number(b.pressed); });
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
}, [buttons, time]);
const tap = async index => { await sample([index]); await sample(); };
const connected = value => page.evaluate(value => {
  window.padProbe.pad.connected = value;
  if (value) window.dispatchEvent(new Event('gamepadconnected'));
}, value);

try {
  await page.addInitScript(() => {
    const pad = { connected: true, mapping: 'standard', id: 'Virtual gamepad', index: 0,
      axes: [0, 0, 0, 0], buttons: Array.from({length: 17}, () => ({ pressed: false, value: 0, touched: false })) };
    const probe = window.padProbe = { pad, time: -1 };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad.connected ? pad : null] });
    // First Rehearsal starts with four 96 BPM count-in clicks.
    const start = OscillatorNode.prototype.start, stamp = AudioContext.prototype.getOutputTimestamp;
    OscillatorNode.prototype.start = function(when, ...args) {
      if (!probe.ctx && this.frequency.value === 1400) { probe.ctx = this.context; probe.origin = when + 2.5; }
      return start.call(this, when, ...args);
    };
    AudioContext.prototype.getOutputTimestamp = function() {
      if (this === probe.ctx) return { contextTime: probe.origin + probe.time, performanceTime: performance.now() };
      return stamp.call(this);
    };
  });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('.hl-go:enabled').waitFor();
  await page.locator('.midi-info').getByText(/Gamepad/).waitFor();
  assert.match(await page.locator('.hl-two').first().innerText(), /^B/);
  await snap('home');
  await button('Open Studio').click();
  await page.locator('.pad').first().waitFor();
  await button('Soundcheck').click();
  const card = page.locator('.pad-check');
  await card.getByText(/Connected · Playing/).waitFor();
  await page.getByLabel('Button labels').selectOption('symbols');
  await page.getByLabel('Gamepad part').selectOption('off');
  await tap(9);
  await card.getByText(/controls are off/).waitFor();
  await page.getByLabel('Gamepad part').selectOption('auto');
  await sample([0, 4, 7]);
  await card.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelectorAll('.pad-diagram [data-pressed=true]').length === 3);
  assert.equal(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
  await snap('soundcheck');
  await sample();
  await button('Calibrate timing').click();
  await page.getByLabel('Timing input').selectOption('gamepad');
  await page.locator('#timing-offset').fill('120');
  await button('Apply timing').click();
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('midi-stage/input-offsets/v1')).offsets), { gamepad: 120 });
  await button('Close soundcheck').click();
  console.log('PASS House Lights, live button diagram, disable, symbol layout and independent calibration');

  await button('The room').click();
  const highContrast = page.getByRole('checkbox', { name: 'High-contrast highway' });
  await highContrast.check();
  await page.getByRole('button', { name: /^Calm/ }).click();
  assert.ok(await highContrast.isChecked());
  await button('Close the room').click();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.pad').first().waitFor();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('midi-stage-feel')).highContrast), true);
  const setlist = page.getByRole('complementary', { name: 'Setlist and lineup' });
  await setlist.getByRole('button', { name: /^Backline Drive(?! · Arcade)/ }).first().click();
  const ready = overlay('ready');
  await ready.getByRole('button', { name: 'Connect guitar MIDI' }).waitFor();
  await tap(9);
  assert.equal(await ready.locator('[aria-label="Gamepad controls"]').count(), 0);
  await tap(11);
  await ready.getByText(/Gamepad · Guitar/i).waitFor();
  const held = () => page.locator('[aria-label^="Fret "][aria-pressed=true]').evaluateAll(items => items.map(item => item.getAttribute('aria-label')));
  await sample([4, 7, 13]);
  assert.deepEqual(await held(), ['Fret 1', 'Fret 4']);
  await sample([6, 12]);
  assert.deepEqual(await held(), ['Fret 2']);
  await sample();
  assert.deepEqual(await held(), []);
  await tap(10);
  await ready.getByRole('button', { name: 'Connect guitar MIDI' }).waitFor();
  console.log('PASS MIDI-only guitar guard, stick navigation and arcade fret changes');
  await button('World Tour Career').click();
  await page.getByRole('button', { name: /^Return shows/ }).click();
  await page.locator('.return-detail button').click();
  // Returning from a guitar song keeps the player's chosen instrument.
  await ready.getByText(/Gamepad · Guitar/i).waitFor();
  await page.locator('.lineup-switch').filter({ hasText: /Keys/ }).click();
  await page.locator('.lineup-switch').filter({ hasText: /Guitar/ }).click();
  await ready.getByText(/Gamepad · Keys/).waitFor();
  assert.match(await ready.innerText(), /Options/i);
  await snap('ready');
  await tap(9);
  await page.waitForFunction(() => !!window.padProbe.ctx);
  await ready.waitFor({state:'hidden'});
  // Hit late by exactly the saved gamepad offset. Two separate frames per
  // sample also exercise the held-button path without repeated attacks.
  for (let i = 0; i < 16; i++) {
    await sample([i % 2], i * 1.25 + .12);
    if (i === 4) await snap('play');
    await sample([], i * 1.25 + 1.12);
    if (i === 12) {
      await tap(8);
      await page.locator('.stage-overdrive[data-active=true]').waitFor();
    }
  }
  await sample([], 21.2);
  await overlay('results').waitFor();
  const career = await page.evaluate(() => JSON.parse(localStorage.getItem('midi-stage-career-v1')));
  assert.equal(career.songStars['first-rehearsal'], 5);
  assert.deepEqual(career.clearedVenueIds, ['garage']);
  await snap('results');
  console.log('PASS persistent contrast, 16 calibrated attacks and holds, five-star tour pass');

  await sample([], -1);
  await tap(9);
  await overlay('results').waitFor({ state: 'hidden' });
  await button('Pause').and(page.locator(':enabled')).waitFor();
  await tap(9);
  await overlay('paused').waitFor();
  await tap(9);
  await overlay('paused').waitFor({state:'hidden'});
  await sample([0]);
  await connected(false);
  await overlay('paused').waitFor();
  // A held Menu on reconnection must not resume a paused show.
  await sample([9]);
  await connected(true);
  await sample([9]);
  await overlay('paused').getByText(/Gamepad · Keys/).waitFor();
  await sample();
  await tap(9);
  await overlay('paused').waitFor({state:'hidden'});
  assert.deepEqual(errors, []);
  console.log('PASS replay, pause, resume, unplug and reconnect without phantom presses');
} catch (error) {
  await snap('failure');
  console.error(errors, (await page.locator('body').innerText()).slice(0, 860));
  throw error;
} finally {
  await browser.close();
}
