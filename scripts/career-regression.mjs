#!/usr/bin/env node
// Earn the first invitation from an empty browser. Only the song clock is
// controlled. Keyboard input, judgment, results and writes all use the app.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const url = new URL('/studio', process.argv[2] || 'http://127.0.0.1:8082').href;
const output = process.env.SESSION_SCREENSHOT_DIR ? resolve(process.env.SESSION_SCREENSHOT_DIR) : null;
if (output) {
  assert.ok(output === '/workspace/screenshots' || output.startsWith('/workspace/screenshots/'));
  await mkdir(output, { recursive: true });
}
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  const platformErrors = new Set();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const source = message.location().url;
    // The platform injects a remote script that can be unreachable in CI.
    // Report its network failure separately. All runtime errors remain fatal.
    if (source === 'https://grok.com/grok-app-builder/extensions.js' && message.text().startsWith('Failed to load resource:')) {
      platformErrors.add(`${source} · ${message.text()}`);
    } else errors.push(`${source} · ${message.text()}`);
  });
  await page.addInitScript(() => performance.setResourceTimingBufferSize(2000));
  const observeStage = async () => {
    await page.locator('.pad').first().waitFor();
    await page.evaluate(async () => {
      // Use the same module instance as Vite, including any version query.
      const loaded = (path) => performance.getEntriesByType('resource')
        .find((entry) => entry.name.startsWith(location.origin + path))?.name ?? path;
      const { AudioEngine } = await import(loaded('/src/lib/midi-stage/audio.ts'));
      const { StageRenderer } = await import(loaded('/src/lib/midi-stage/renderer.ts'));
      const probe = window.careerProbe = { time: -1 };
      AudioEngine.prototype.songAt = () => probe.time;
      const draw = StageRenderer.prototype.draw;
      StageRenderer.prototype.draw = function (state) {
        draw.call(this, state);
        if (this.canvas.matches('.stage-canvas')) probe.stage = state;
      };
    });
    await page.waitForFunction(() => window.careerProbe.stage?.activeVenue);
  };
  const readCareer = () => page.evaluate(() => JSON.parse(localStorage.getItem('midi-stage-career-v1')));
  const clock = (time) => page.evaluate((value) => { window.careerProbe.time = value; }, time);
  const results = page.locator('[data-session-overlay="results"]');
  const progress = results.getByRole('region', { name: 'World Tour progress' });
  const invitation = progress.getByRole('button', { name: 'Go to Neon Circuit Club' });
  const playRehearsal = async (sustain) => {
    await clock(-1);
    await page.getByRole('button', { name: sustain ? 'Play again' : 'Try beginner rehearsal', exact: true }).click();
    await page.waitForFunction(() => {
      const { stage } = window.careerProbe;
      return stage.status === 'playing' && stage.song.id === 'first-rehearsal' && !stage.demo;
    });
    const { notes, end } = await page.evaluate(() => {
      const { stage } = window.careerProbe;
      return {
        notes: stage.judges.get('keys').notes.map(({ time, duration }) => ({ time, duration })),
        end: stage.song.duration,
      };
    });
    assert.equal(notes.length, 16);
    for (const [index, note] of notes.entries()) {
      const key = index % 2 ? 's' : 'a';
      await clock(note.time);
      await page.keyboard.down(key);
      await clock(note.time + (sustain ? note.duration : 0.02));
      await page.keyboard.up(key);
    }
    await clock(end + 1);
    await progress.waitFor();
    const stats = await results.locator('.session-headline-stats').textContent();
    assert.match(stats, /Attack accuracy100%/);
    assert.ok(stats.includes(`Holds completed${sustain ? 16 : 0} / 16`), stats);
    if (output) await results.locator('.session-panel').screenshot({
      path: join(output, sustain ? 'career-invitation.png' : 'career-broken-holds.png'),
    });
  };

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await observeStage();
  assert.equal(await readCareer(), null);
  assert.equal(await page.evaluate(() => window.careerProbe.stage.activeVenue.id), 'garage');
  await playRehearsal(false);
  assert.equal(await readCareer(), null, 'perfect attacks alone must not save tour progress');
  assert.equal(await results.locator('.session-stars').getAttribute('aria-label'), '0 out of 5 stars');
  assert.match(await progress.innerText(), /No tour credit/);
  assert.equal(await invitation.count(), 0);
  assert.match(await results.locator('.session-next-song').textContent(), /Paper Planes/);

  await playRehearsal(true);
  assert.equal(await results.locator('.session-stars').getAttribute('aria-label'), '5 out of 5 stars');
  const earned = await readCareer();
  assert.deepEqual(earned.songStars, { 'first-rehearsal': 5 });
  assert.deepEqual(earned.clearedVenueIds, ['garage']);
  assert.ok(earned.unlockedAchievements.includes('first_gig'));
  assert.ok(earned.unlockedAchievements.includes('flawless_virtuoso'));
  assert.equal(earned.selectedVenueId, 'garage', 'the player chooses when to change venue');
  await invitation.click();
  await page.locator('[data-session-overlay="ready"] .session-ticket-label', { hasText: 'Neon Circuit Club' }).waitFor();
  await page.waitForFunction(() => window.careerProbe.stage.activeVenue.id === 'neon-club');
  const saved = await readCareer();
  assert.deepEqual(saved, { ...earned, selectedVenueId: 'neon-club' });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await observeStage();
  assert.deepEqual(await readCareer(), saved);
  assert.equal(await page.evaluate(() => window.careerProbe.stage.activeVenue.id), 'neon-club');
  assert.match(await page.locator('.session-ticket-label').textContent(), /Neon Circuit Club/);
  await page.getByRole('button', { name: 'World Tour Career' }).click();
  const panel = page.getByRole('dialog', { name: 'Hall of Fame & Venues' });
  assert.equal(await panel.getByRole('button', { name: /Neon Circuit Club/ }).getAttribute('aria-pressed'), 'true');
  assert.equal(await panel.getByRole('button', { name: /Metropolis Music Hall/ }).isDisabled(), true);
  assert.match(await panel.locator('.tour-objective').innerText(), /5\/7 stars/);
  if (output) await page.screenshot({ path: join(output, 'career-reloaded.png') });
  for (const message of platformErrors) console.warn('Platform extension unavailable:', message);
  assert.deepEqual(errors, []);
  console.log('Career passed: broken sustains, full retry, first invitation, venue selection and clean reload.');
} finally {
  await browser.close();
}
