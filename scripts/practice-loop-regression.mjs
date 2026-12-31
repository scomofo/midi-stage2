#!/usr/bin/env node
// Desktop Studio journey. Hold the song clock while the real UI, judges,
// audio count-in, practice repeats and saved rehearsal run.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const url = new URL('/studio', process.argv[2] || 'http://127.0.0.1:8082').href;
const output = process.env.SESSION_SCREENSHOT_DIR ? resolve(process.env.SESSION_SCREENSHOT_DIR) : null;
if (output) {
  assert.ok(output === '/workspace/screenshots' || output.startsWith('/workspace/screenshots/'));
  await mkdir(output, { recursive: true });
}

// Index 4 starts at the tempo change. Index 7 is a full three seconds
// later. [2, 5) crosses the named section boundary inside the long hold.
const fixture = {
  schema: 'midi-stage-chart', version: 1, id: 'loop-check', title: 'Loop Check', bpm: 120, duration: 8,
  tempoMap: [{ time: 0, bpm: 120 }, { time: 2, bpm: 60 }],
  sections: [{ time: 0, name: 'First' }, { time: 4.5, name: 'Second' }],
  parts: ['keys', 'drums', 'guitar', 'bass'].map(type => ({ type, notes: type === 'keys' ? [
    { time: 1.5, duration: 1, pitch: 62, velocity: 90 },
    { time: 2, duration: 0.25, pitch: 60, velocity: 90 },
    { time: 4, duration: 2, pitch: 60, velocity: 90 },
    { time: 5, duration: 0.25, pitch: 62, velocity: 90 },
  ] : [] })),
};

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const button = name => page.getByRole('button', { name, exact: true });
const section = page.getByRole('combobox', { name: 'Practice section', exact: true });
const repeat = page.getByRole('checkbox', { name: 'Repeat section', exact: true });
const editor = page.getByRole('region', { name: 'Custom practice loop' });
const a = editor.getByRole('slider', { name: 'Loop start' });
const b = editor.getByRole('slider', { name: 'Loop end' });
const bookmark = () => page.evaluate(() => JSON.parse(localStorage.getItem('midi-stage/rehearsal-bookmark')));
const records = () => page.evaluate(() => ({
  tour: localStorage.getItem('midi-stage-career-v1'),
  bests: Object.keys(localStorage).filter(key => key.startsWith('midi-stage-best/')).map(key => [key, localStorage.getItem(key)]),
}));

async function watchStudio() {
  await page.locator('.pad').first().waitFor();
  await page.evaluate(async () => {
    const loaded = path => performance.getEntriesByType('resource')
      .find(entry => entry.name.startsWith(location.origin + path))?.name ?? path;
    const { StageRenderer } = await import(loaded('/src/lib/midi-stage/renderer.ts'));
    const { AudioEngine } = await import(loaded('/src/lib/midi-stage/audio.ts'));
    const probe = window.loopCheck = { starts: 0 };
    const draw = StageRenderer.prototype.draw;
    StageRenderer.prototype.draw = function (state) {
      if (this.canvas.matches('.stage-canvas')) probe.live = state;
      return draw.call(this, state);
    };
    const begin = AudioEngine.prototype.begin;
    AudioEngine.prototype.begin = function (options) {
      probe.starts++;
      probe.time = -1;
      probe.audio = this;
      this.songAt = () => probe.time;
      return begin.call(this, options);
    };
  });
  await page.waitForFunction(() => window.loopCheck.live?.status === 'ready');
}

async function checkReady(duration) {
  await page.waitForFunction(seconds => window.loopCheck.live.status === 'ready'
    && window.loopCheck.live.song.duration === seconds, duration);
  assert.equal(await page.evaluate(() => window.loopCheck.starts), 0, 'Choosing a range must not start audio');
}

async function checkPass(pass) {
  await page.waitForFunction(index => window.loopCheck.starts === index
    && window.loopCheck.live.status === 'playing', pass);
  assert.deepEqual(await page.evaluate(() => {
    const { live, audio } = window.loopCheck;
    const keys = live.judges.get('keys');
    return {
      duration: live.song.duration, notes: keys.notes.map(note => [note.time, note.duration]),
      countIn: audio.events.filter(event => event.click && event.time < 0).map(event => event.time),
      score: keys.stats.score,
    };
  }), { duration: 3, notes: [[0, 0.25], [2, 1]], countIn: [-4, -3, -2, -1], score: 0 });
}

try {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await watchStudio();
  await button('Import songs').click();
  const library = page.getByRole('dialog', { name: 'Your songs' });
  await library.getByLabel('Choose song file', { exact: true }).setInputFiles({
    name: 'loop.midistage.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await library.getByRole('button', { name: 'Add to setlist', exact: true }).click();
  await library.waitFor({ state: 'hidden' });
  await checkReady(8);
  const before = await records();
  await section.selectOption({ index: 1 });
  await repeat.uncheck();
  await button('Full song').click();
  await checkReady(8);
  await button('Custom loop').click();
  await b.press('End');
  await a.press('End');
  assert.equal(await button('Use loop').isDisabled(), true, 'An empty tail has no playable targets');
  await a.press('Home');
  for (let i = 0; i < 4; i++) await a.press('ArrowRight');
  for (let i = 0; i < 3; i++) await b.press('ArrowLeft');
  assert.equal(await a.inputValue(), '4');
  assert.equal(await b.inputValue(), '7');
  await button('Next loop').click();
  assert.equal(await a.inputValue(), '7');
  assert.equal(await b.inputValue(), '10');
  await button('Previous loop').click();
  assert.equal(await a.getAttribute('aria-valuetext'), '00:02.000');
  assert.equal(await b.getAttribute('aria-valuetext'), '00:05.000');
  await checkReady(8);
  if (output) await editor.screenshot({ path: `${output}/loop-editor.png` });
  await button('Use loop').click();
  await editor.waitFor({ state: 'hidden' });
  await checkReady(3);
  const selected = await section.inputValue();
  assert.ok(selected);
  assert.equal(await repeat.isChecked(), true);
  assert.equal(await bookmark(), null);

  await button('Custom loop').click();
  assert.equal(await a.inputValue(), '4');
  assert.equal(await b.inputValue(), '7');
  const track = editor.locator('.loop-track');
  await track.scrollIntoViewIfNeeded();
  const { width } = await track.boundingBox();
  async function drag(target, seconds) {
    const box = await target.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + width * seconds / fixture.duration, y, { steps: 5 });
    await page.mouse.up();
  }
  const markers = track.locator('.loop-marker span');
  await drag(markers.filter({ hasText: /^A$/ }), -0.5);
  assert.equal(await a.inputValue(), '3', 'Dragging A back half a second should snap to the preceding beat');
  await drag(markers.filter({ hasText: /^B$/ }), 1);
  assert.equal(await b.inputValue(), '8', 'Dragging B forward one second should snap to the following beat');
  // Five intervals still fit when the end of the selection hits the
  // song edge, even though the tempo change alters its elapsed length.
  await drag(track.locator('.loop-fill'), 3);
  assert.equal(await a.inputValue(), '5');
  assert.equal(await b.inputValue(), '10');
  assert.equal(await button('Next loop').isDisabled(), true);
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
  await checkReady(3);
  assert.equal(await section.inputValue(), selected, 'Cancel must leave the previous loop active');
  await button('Start set').click();
  await checkPass(1);
  assert.deepEqual((await bookmark()).section, { id: selected, start: 2, end: 5 });
  await page.evaluate(() => { window.loopCheck.time = 0; });
  await page.keyboard.press('KeyA');
  assert.ok(await page.evaluate(() => window.loopCheck.live.judges.get('keys').stats.score > 0));
  await page.evaluate(() => { window.loopCheck.time = 4; });
  await checkPass(2);
  await repeat.uncheck();
  await page.evaluate(() => { window.loopCheck.time = 4; });
  await page.locator('[data-session-overlay="results"]').waitFor();
  assert.equal(await page.evaluate(() => window.loopCheck.starts), 2);
  assert.deepEqual(await records(), before, 'A scored loop must leave personal bests and tour progress alone');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await watchStudio();
  await checkReady(8);
  assert.equal(await section.inputValue(), '');
  await page.getByRole('button', { name: /^Continue rehearsal:/ }).click();
  await checkReady(3);
  assert.equal(await section.inputValue(), selected);
  assert.equal(await repeat.isChecked(), true);
  await button('Full song').click();
  await checkReady(8);
  assert.equal(await section.inputValue(), '');
  assert.deepEqual(errors, []);
  console.log('PASS custom practice loop, tempo change, clipped hold, repeat, records, reload and full song');
} catch (error) {
  console.error(await page.locator('.practice-controls').innerText().catch(() => 'Practice unavailable'), errors);
  if (output) await page.screenshot({ path: `${output}/loop-failure.png`, fullPage: true }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
