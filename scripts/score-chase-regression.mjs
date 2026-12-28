#!/usr/bin/env node
// Run against npm run dev. Use the real file picker, chart, keyboard, Judge,
// storage and results. Move only the Web Audio clock between observations.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { checkedUrl } from './browser-guard.mjs';

const base = new URL(process.argv[2] || 'http://127.0.0.1:8082');
const url = checkedUrl(base.hash === '#studio' ? base.href : new URL('/studio', base).href);
const title = 'Chase Check';
function midiFile() {
  // Format 0, 96 ticks per beat, 120 bpm. A held C at 1s, then a tap at 2s.
  const events = Buffer.from([
    0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20,
    0, 0xc0, 0,
    0x81, 0x40, 0x90, 60, 100, 96, 0x80, 60, 0,
    96, 0x90, 60, 100, 24, 0x80, 60, 0,
    96, 0xff, 0x2f, 0,
  ]);
  const buffer = Buffer.concat([
    Buffer.from('MThd'), Buffer.from([0, 0, 0, 6, 0, 0, 0, 1, 0, 96]),
    Buffer.from('MTrk'), Buffer.from([0, 0, 0, events.length]), events,
  ]);
  return { name: title + '.mid', mimeType: 'audio/midi', buffer };
}

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-accelerated-2d-canvas'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.setDefaultTimeout(20_000);
const button = name => page.getByRole('button', { name, exact: true });
const picker = page.locator('.chase-picker');
const band = picker.getByRole('button', { name: 'Race the band', exact: true });
const best = picker.getByRole('button', { name: 'Chase my best', exact: true });
const report = page.locator('.chase-report');
const results = page.locator('[data-session-overlay="results"]');
const difficulty = page.getByRole('combobox', { name: /DIFFICULTY/ });
const song = page.getByRole('heading', { level: 2, name: title, exact: true });
let phase = 'opening Studio';

async function start(demo = false) {
  // The four-beat count-in and 120 ms scheduling lead start at currentTime.
  await page.evaluate(() => { window.chaseOrigin = window.chaseClock + 2.12; });
  await button(demo ? 'Watch the house' : 'Start set').first().click();
  await button('Pause').waitFor();
}
async function at(time, key) {
  await page.evaluate(({ time, key }) => {
    window.chaseClock = window.chaseOrigin + time;
    if (key) document.body.dispatchEvent(new KeyboardEvent(key, { code: 'KeyA', key: 'a', bubbles: true }));
  }, { time, key });
}
async function bar(kind, target, points, score) {
  await page.locator(`.chase-bar[data-kind="${kind}"][data-target="${target}"][data-points="${points}"][data-score="${score}"]`).waitFor();
}
async function withoutChase(demo = false) {
  await start(demo);
  await at(1.7);
  await page.waitForFunction(() => document.querySelector('[aria-label="Elapsed time"]')?.textContent.trim() === '00:01');
  assert.equal(await page.locator('.chase-bar').count(), 0);
}
async function finish() {
  await at(12);
  await results.waitFor();
}
async function expectReport(target, score) {
  await report.waitFor();
  assert.equal(await report.getAttribute('data-target'), String(target));
  assert.equal(await report.getAttribute('data-score'), String(score));
}

try {
  await page.addInitScript(() => {
    window.chaseClock = 1;
    Object.defineProperty(AudioContext.prototype, 'currentTime', { get: () => window.chaseClock });
    AudioContext.prototype.getOutputTimestamp = () => ({
      contextTime: window.chaseClock, performanceTime: performance.now(),
    });
  });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('.pad').first().waitFor();
  phase = 'importing a two-note MIDI file';
  if (!await button('Import songs').isVisible()) await button('Open setlist').click();
  await button('Import songs').click();
  const library = page.getByRole('dialog', { name: 'Your songs', exact: true });
  await library.getByLabel('Choose song file', { exact: true }).setInputFiles(midiFile());
  await library.getByRole('button', { name: 'Add to setlist', exact: true }).click();
  await library.waitFor({ state: 'hidden' });
  await song.waitFor();
  await difficulty.selectOption('standard');
  assert.equal(await band.getAttribute('aria-pressed'), 'false');
  assert.equal(await best.count(), 0);

  phase = 'racing the house through a hold and a late tap';
  await band.click();
  assert.equal(await band.getAttribute('aria-pressed'), 'true');
  const target = Number(await picker.locator('b').innerText());
  assert.ok(target > 0 && target < 250);
  await start();
  await bar('band', target, 0, 0);
  await at(1, 'keydown');
  await bar('band', target, 0, 100);
  await at(1.2);
  await bar('band', target, 75, 100);
  await at(1.55, 'keyup');
  await bar('band', target, 125, 150);
  await at(2.065, 'keydown');
  await at(2.2, 'keyup');
  await bar('band', target, target, 225);
  await finish();
  await expectReport(target, 225);
  await results.getByText('Best take saved on this device.', { exact: true }).waitFor();

  phase = 'challenging the saved performance directly from results';
  await report.getByRole('button', { name: 'Chase my best', exact: true }).click();
  await results.waitFor({ state: 'hidden' });
  assert.equal(await best.getAttribute('aria-pressed'), 'true');
  assert.equal(await band.getAttribute('aria-pressed'), 'false');
  await start();
  await at(.9);
  await bar('best', 225, 0, 0);
  await at(1.1);
  await bar('best', 225, 100, 0);
  await at(1.7);
  await bar('best', 225, 150, 0);
  await at(2.35);
  await bar('best', 225, 225, 0);
  await finish();
  await expectReport(225, 0);

  phase = 'restoring the saved pace after reloading Studio';
  await page.reload({ waitUntil: 'domcontentloaded' });
  await song.waitFor();
  await button('Watch best take').waitFor();
  await best.click();
  assert.match(await picker.innerText(), /Beat 225/);
  await start();
  await at(1.8);
  await bar('best', 225, 150, 0);
  await button('Pause').click();
  await button('Reset set').click();

  phase = 'switching setup and watching an unscored demo';
  await difficulty.selectOption('expert');
  await best.waitFor({ state: 'hidden' });
  assert.equal(await band.getAttribute('aria-pressed'), 'false');
  await withoutChase();
  await button('Pause').click();
  await button('Reset set').click();
  await difficulty.selectOption('standard');
  await button('Watch best take').waitFor();
  await best.click();
  assert.equal(await best.getAttribute('aria-pressed'), 'true');
  await withoutChase(true);
  await finish();
  assert.equal(await report.count(), 0);
  const saved = await page.evaluate(() => Object.keys(localStorage)
    .filter(key => key.startsWith('midi-stage-best/import:')).map(key => localStorage.getItem(key)));
  assert.deepEqual(saved, ['225'], 'Demo must leave the original best intact');

  phase = 'booking the imported opener with the personal target';
  await page.reload({ waitUntil: 'domcontentloaded' });
  await song.waitFor();
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem('midi-stage/song-library')).entries[0].id);
  const edit = async () => {
    await button('Live concert').click();
    await button('Edit setlist').click();
  };
  await button('World Tour Career').click();
  await edit();
  const opener = page.getByRole('combobox', { name: 'Opener', exact: true });
  await opener.selectOption(id);
  const setting = page.locator('.live-race-setting select');
  await setting.selectOption('best');
  await button('Apply setlist').click();
  for (const mode of ['best', 'off', 'band']) {
    phase = 'restoring a custom bill with race setting ' + mode;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await song.waitFor();
    await button('World Tour Career').click();
    await edit();
    assert.equal(await opener.inputValue(), id);
    assert.equal(await setting.inputValue(), mode);
    await button('Apply setlist').click();
    await page.evaluate(() => { window.chaseOrigin = window.chaseClock + 2.12; });
    await button('Start concert').click();
    // The concert poster closes before the recorded target finishes loading.
    await page.locator('.stage-count-in').waitFor();
    await at(1.78);
    if (mode === 'best') await bar('best', 225, 150, 0);
    if (mode === 'band') await bar('band', target, 125, 0);
    if (mode === 'off') {
      await page.waitForFunction(() => document.querySelector('[aria-label="Elapsed time"]')?.textContent.trim() === '00:01');
      assert.equal(await page.locator('.chase-bar').count(), 0);
    }
    await at(3.2);
    await button('Next song').waitFor();
    assert.equal(await page.locator('.live-race-result').count(), mode === 'off' ? 0 : 1);
    await button('Next song').click();
    await page.locator('.stage-count-in').waitFor();
    assert.equal(await page.locator('.chase-bar').count(), 0, 'No import race on the catalog song');
    await page.keyboard.press('Escape');
    await button('End concert').click();
    if (mode !== 'band') {
      await edit();
      await setting.selectOption(mode === 'best' ? 'off' : 'band');
      await button('Apply setlist').click();
    }
  }
  assert.deepEqual(errors, []);
  console.log('PASS: imported MIDI, band and personal races, hold points, reload, setup, demo and concert race settings');
} catch (error) {
  console.error({ phase, errors, screen: (await page.locator('body').innerText()).slice(-900) });
  throw error;
} finally {
  await browser.close();
}
