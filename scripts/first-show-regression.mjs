#!/usr/bin/env node
// A full take against Web Audio time, using only the public player controls.
// The same journey runs on a dev server or a production build.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const origin = process.argv[2] || 'http://127.0.0.1:8082';
const output = process.env.SESSION_SCREENSHOT_DIR ? resolve(process.env.SESSION_SCREENSHOT_DIR) : null;
if (output) {
  assert.ok(output.startsWith('/workspace/screenshots/'));
  await mkdir(output, { recursive: true });
}

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().startsWith('Failed to load resource:')) errors.push(msg.text());
  });
  const snap = async (name) => {
    if (output) await page.screenshot({ path: join(output, name + '.png') });
  };
  const button = (name) => page.getByRole('button', { name, exact: true });
  const status = (s) => page.locator(`main.house-lights[data-status="${s}"]`).waitFor();
  const bar = (n) => page.locator(`main.house-lights[data-bar="${n}"]`).waitFor({ timeout: 18000 });
  const notes = () => page.getByRole('img', { name: /^Notes, eight steps/ }).getAttribute('aria-label');
  const main = page.locator('main.house-lights');
  await page.goto(new URL('/', origin).href, { waitUntil: 'domcontentloaded' });
  await status('ready');
  await page.evaluate(() => document.fonts.ready);
  await snap('house-lights');
  await button('Hear example').click();
  await status('playing');
  assert.equal(await main.getAttribute('data-reply'), 'demo');
  await button('Reset').click();
  await status('ready');
  await button('Start take').click();
  await status('playing');
  await page.keyboard.press('Escape');
  await status('paused');
  await button('Resume').click();
  await bar(3);
  await page.keyboard.press('s');
  assert.equal(await main.getAttribute('data-reply'), 'house', 'warm-up is never scored or copied');
  await bar(5);
  await page.keyboard.press('a');
  await bar(6);
  await page.keyboard.press('s');
  await page.waitForTimeout(570);
  await page.keyboard.press('a');
  await page.waitForTimeout(570);
  await button('Play G with S').click();
  await snap('write');
  const phrase = await notes();
  const encoded = phrase.split('. ')[1].split(' ').map((n) => ({ rest: 0, A: 1, S: 2 })[n]).join('');
  assert.match(encoded, /^0*20*10*20*$/);
  await bar(8);
  assert.equal(await main.getAttribute('data-reply'), 'player');
  assert.equal(await notes(), phrase);
  await snap('guitar-answer');
  await bar(10);
  assert.equal(await notes(), phrase);
  await status('complete');
  await snap('take-complete');
  await button('Replay my riff').click();
  await bar(8);
  assert.equal(await notes(), phrase);
  await status('complete');
  assert.equal(await page.evaluate(() => localStorage.getItem('midi-stage-career-v1')), null);
  await button('Play first gig').click();
  const ready = page.locator('[data-session-overlay="ready"]');
  const verifyGig = async () => {
    await ready.locator('.session-song', { hasText: 'House Lights Live' }).waitFor();
    assert.deepEqual(await ready.locator('.session-keys kbd').allTextContents(), ['A · E', 'S · G']);
    const expected = Array.from(encoded, (key) => ['–', 'E', 'G'][Number(key)]);
    assert.deepEqual(await page.locator('.riff-strip span').allTextContents(), expected);
    assert.equal(new URL(page.url()).hash, '', 'the handoff is consumed once');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('midi-stage/session-preferences'))?.songId === 'house-lights-live');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('midi-stage/session-preferences')));
    assert.equal(saved.difficulty, 'chill');
    assert.equal(saved.guide, true);
    assert.equal(saved.metronome, true);
    assert.deepEqual(saved.enabledPlayers, ['keys']);
    assert.equal(saved.speed, 0.75);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  };
  await verifyGig();
  await snap('first-gig');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await verifyGig();
  await page.getByRole('link', { name: 'House Lights' }).click();
  await status('ready');
  await button('Open Studio').click();
  await verifyGig();
  assert.deepEqual(errors, []);
  console.log('House Lights passed: real-time input, demo, reset, pause, reply, replay, two-key gig, reload and saved setup.');
} finally {
  await browser.close();
}
