#!/usr/bin/env node
// Two separate desktop browser profiles. Use the actual song picker, controls,
// downloadable file, both browser stores and a real decoded audio fixture.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { checkedUrl } from './browser-guard.mjs';

const base = new URL(process.argv[2] || 'http://127.0.0.1:8082');
const url = checkedUrl(base.hash === '#studio' ? base.href : new URL('/studio', base).href);
const recording = await readFile(new URL('../tests/fixtures/audio/rehearsal-pulse.wav', import.meta.url));
const song = 'Travel Check';
const pulse = 'Travel Pulse';
const privateValue = 'unrelated browser data must stay on this machine';
const libraryKey = 'midi-stage/song-library';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-accelerated-2d-canvas'] });
const errors = [];
let phase = 'opening the source profile';
let page;
const button = name => page.getByRole('button', { name, exact: true });
const track = name => page.locator('.setlist-track').filter({ hasText: name });
async function ready() {
  await page.locator('[data-session-overlay="ready"]').waitFor();
  await page.locator('[aria-label="World Tour Career"]:enabled').waitFor();
}
const preview = () => page.getByRole('region', { name: 'Backup preview', exact: true });

// Format 0, 96 ticks per quarter at 120 BPM. Two attacks on the first key,
// including a half-second hold whose points appear between the attacks.
function midiFile() {
  const events = Buffer.from([
    0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, 0, 0xc0, 0,
    0x81, 0x40, 0x90, 60, 100, 96, 0x80, 60, 0,
    96, 0x90, 60, 100, 24, 0x80, 60, 0, 96, 0xff, 0x2f, 0,
  ]);
  const buffer = Buffer.concat([
    Buffer.from('MThd'), Buffer.from([0, 0, 0, 6, 0, 0, 0, 1, 0, 96]),
    Buffer.from('MTrk'), Buffer.from([0, 0, 0, events.length]), events,
  ]);
  return { name: song + '.mid', mimeType: 'audio/midi', buffer };
}

async function openProfile() {
  page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(30_000);
  await page.addInitScript(() => {
    window.testTime = 1;
    Object.defineProperty(AudioContext.prototype, 'currentTime', { get: () => window.testTime });
    AudioContext.prototype.getOutputTimestamp = () => ({
      contextTime: window.testTime, performanceTime: performance.now(),
    });
    const start = AudioBufferSourceNode.prototype.start;
    window.backingStarts = [];
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer) window.backingStarts.push(this.buffer.duration);
      return start.apply(this, args);
    };
  });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await ready();
}

async function add(file) {
  await button('Import songs').click();
  const dialog = page.getByRole('dialog', { name: 'Your songs', exact: true });
  await dialog.getByLabel('Choose song file', { exact: true }).setInputFiles(file);
  await button('Add to setlist').waitFor();
  const part = dialog.getByLabel('Play as', { exact: true });
  if (await part.count()) await part.selectOption('keys');
  await button('Add to setlist').click();
  await dialog.waitFor({ state: 'hidden' });
}

async function start() {
  // Four 120 BPM beats plus the engine's 120 ms scheduling lead.
  await page.evaluate(() => { window.downbeat = window.testTime + 2.12; });
  await button('Start set').first().click();
  await page.locator('.stage-count-in').waitFor();
}

async function at(time, type) {
  await page.evaluate(({ time, type }) => {
    window.testTime = window.downbeat + time;
    if (type) document.body.dispatchEvent(new KeyboardEvent(type, { key: 'a', code: 'KeyA', bubbles: true }));
  }, { time, type });
}

async function scoreTake(secondHit) {
  await page.getByRole('combobox', { name: /DIFFICULTY/ }).selectOption('standard');
  await start();
  await at(1, 'keydown');
  await at(1.55, 'keyup');
  await at(secondHit, 'keydown');
  await at(2.2, 'keyup');
  await at(3.4);
  await page.getByText('Best take saved on this device.', { exact: true }).waitFor();
}

async function readProgress() {
  return page.evaluate(key => ({
    entries: JSON.parse(localStorage.getItem(key))?.entries ?? [],
    career: JSON.parse(localStorage.getItem('midi-stage-career-v1')),
    setlist: JSON.parse(localStorage.getItem('midi-stage/setlist-v1/garage')),
    scores: Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('midi-stage-best/'))
      .map(k => [k, Number(localStorage.getItem(k))])),
  }), libraryKey);
}

async function storedKeys() {
  return page.evaluate(async () => {
    const keys = [];
    for (const { name } of await indexedDB.databases()) {
      if (!['midi-stage-concert-replays', 'midi-stage-audio'].includes(name)) continue;
      const db = await new Promise((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      try {
        for (const table of db.objectStoreNames) {
          const rows = await new Promise((resolve, reject) => {
            const request = db.transaction(table).objectStore(table).getAllKeys();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          for (const key of rows) keys.push([name, table, key]);
        }
      } finally { db.close(); }
    }
    return keys.sort();
  });
}

async function openSave() {
  await button('World Tour Career').click();
  await button('Save & restore').click();
}

async function openBackup(file) {
  const choosing = page.waitForEvent('filechooser');
  await button('Open full backup').click();
  const picker = await choosing;
  assert.equal(await picker.element().getAttribute('aria-label'), 'Choose full backup');
  await picker.setFiles(file);
}

async function restore() {
  await preview().waitFor();
  await button('Restore backup').click();
  await page.getByRole('status').filter({ hasText: /Backup restored/i }).waitFor();
}

async function checkRace(target) {
  await page.reload({ waitUntil: 'domcontentloaded' });
  await ready();
  await track(song).click();
  await page.getByRole('combobox', { name: /DIFFICULTY/ }).selectOption('standard');
  await button('Watch best take').waitFor();
  await button('Chase my best').click();
  await start();
  for (const [time, points] of [[1.1, 100], [1.7, 150], [2.3, target]]) {
    await at(time);
    await page.locator(`.chase-bar[data-kind="best"][data-target="${target}"][data-points="${points}"]`).waitFor();
  }
  await button('Pause').click();
  await button('Reset set').click();
}

try {
  await openProfile();
  phase = 'importing a WAV and MIDI, then scoring the MIDI';
  await add({ name: pulse + '.wav', mimeType: 'audio/wav', buffer: recording });
  await add(midiFile());
  await scoreTake(2.065);
  const { entries, scores, career } = await readProgress();
  const midi = entries.find(entry => entry.chart.title === song);
  const wav = entries.find(entry => entry.chart.title === pulse);
  assert.ok(midi && wav?.audio);
  assert.deepEqual(Object.values(scores), [225]);
  assert.equal(career.totalScore, 225);
  assert.equal(career.songStars[midi.id], 3);
  assert.equal(career.tourPasses.garage.songId, midi.id);

  phase = 'saving a concert with two imports and a personal race';
  await button('World Tour Career').click();
  await button('Live concert').click();
  await button('Edit setlist').click();
  const slot = name => page.getByRole('combobox', { name, exact: true });
  await slot('Opener').selectOption(midi.id);
  await slot('Middle').selectOption(wav.id);
  await page.locator('.live-race-setting select').selectOption('best');
  await button('Apply setlist').click();
  await button('Back to tour').click();
  const source = await readProgress();
  const sourceKeys = await storedKeys();
  assert.equal(source.setlist.chase, 'best');
  assert.deepEqual(source.setlist.tracks.slice(0, 2), [midi.id, wav.id]);
  assert.ok(sourceKeys.some(([, , key]) => key === wav.id));

  phase = 'downloading a real backup';
  await page.evaluate(value => localStorage.setItem('outside-the-game', value), privateValue);
  await button('Save & restore').click();
  const downloading = page.waitForEvent('download');
  await button('Save full backup').click();
  const download = await downloading;
  const bytes = await readFile(await download.path());
  const file = { name: download.suggestedFilename(), mimeType: 'application/octet-stream', buffer: bytes };
  assert.match(file.name, /\.midistage$/i);
  assert.ok(bytes.includes(recording));
  assert.equal(bytes.includes(privateValue), false);
  await page.context().close();

  phase = 'rejecting a damaged file in a fresh profile';
  await openProfile();
  await openSave();
  const empty = await readProgress();
  assert.equal(empty.entries.length, 0);
  assert.deepEqual(await storedKeys(), []);
  const damaged = Buffer.from(bytes);
  damaged[damaged.length - 1] ^= 1;
  await openBackup({ ...file, buffer: damaged });
  await page.locator('.tour-panel [role=alert]').waitFor();
  assert.equal(await preview().count(), 0);
  assert.deepEqual(await readProgress(), empty);
  assert.deepEqual(await storedKeys(), []);

  phase = 'preview and cancel without writes';
  await openBackup(file);
  await preview().waitFor();
  await button('Cancel restore').click();
  await preview().waitFor({ state: 'hidden' });
  assert.deepEqual(await readProgress(), empty);
  assert.deepEqual(await storedKeys(), []);

  phase = 'rolling back a storage failure without leaving recordings or replays';
  await openBackup(file);
  await preview().waitFor();
  await page.evaluate(key => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) {
        Storage.prototype.setItem = write;
        window.blockedBackupWrite = true;
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      return write.call(this, name, value);
    };
  }, libraryKey);
  await button('Restore backup').click();
  await page.locator('.tour-panel [role=alert]').waitFor();
  assert.equal(await page.evaluate(() => window.blockedBackupWrite), true);
  assert.deepEqual(await readProgress(), empty);
  assert.deepEqual(await storedKeys(), []);

  phase = 'retrying the same preview to restore songs, scores, career and concert';
  await restore();
  await button('Close World Tour').click();
  await track(song).waitFor();
  await track(pulse).waitFor();

  phase = 'restored MIDI best rises after attack, hold and second attack';
  await checkRace(225);
  const restored = await readProgress();
  assert.deepEqual(restored.entries, source.entries);
  assert.deepEqual(restored.setlist, source.setlist);
  assert.deepEqual(restored.scores, source.scores);
  assert.deepEqual(restored.career.songStars, source.career.songStars);
  assert.deepEqual(restored.career.tourPasses, source.career.tourPasses);
  assert.equal(restored.career.totalScore, source.career.totalScore);
  assert.deepEqual(await storedKeys(), sourceKeys);

  phase = 'the restored recording decodes and reaches Web Audio';
  await track(pulse).click();
  assert.equal(await page.locator('.pad').count(), 1);
  await page.evaluate(() => { window.backingStarts = []; });
  await start();
  await page.waitForFunction(() => window.backingStarts.some(t => Math.abs(t - 8) < .01));
  await button('Pause').click();
  await button('Reset set').click();

  phase = 'keep a newer local score and custom race setting when restoring again';
  await track(song).click();
  await scoreTake(2);
  await button('World Tour Career').click();
  await button('Live concert').click();
  await button('Edit setlist').click();
  assert.equal(await slot('Opener').inputValue(), midi.id);
  assert.equal(await slot('Middle').inputValue(), wav.id);
  const mode = page.locator('.live-race-setting select');
  assert.equal(await mode.inputValue(), 'best');
  await mode.selectOption('off');
  await button('Apply setlist').click();
  await button('Back to tour').click();
  const local = await readProgress();
  assert.deepEqual(Object.values(local.scores), [250]);
  assert.equal(local.setlist.chase, 'off');
  await button('Save & restore').click();
  await openBackup(file);
  await restore();
  assert.deepEqual(await readProgress(), local);
  assert.deepEqual(await storedKeys(), sourceKeys);
  await checkRace(250);
  assert.deepEqual(errors, []);
  console.log('PASS portable tour, two profiles, MIDI score race, WAV playback, setlist, cancel, corruption, rollback and merge');
} catch (error) {
  console.error({ phase, errors, screen: (await page.locator('body').innerText().catch(() => '')).slice(-900) });
  throw error;
} finally { await browser.close(); }
