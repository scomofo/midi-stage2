#!/usr/bin/env node
// Desktop Studio keyboard routes, including the moments when a focused
// button disappears or a file picker changes the contents of a drawer.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://127.0.0.1:8082';
const url = base.startsWith('file:') ? base : new URL('/studio', base).href;
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-accelerated-2d-canvas'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const button = (name, scope = page) => scope.getByRole('button', { name, exact: true });
const focused = locator => locator.and(page.locator(':focus')).waitFor({ state: 'attached' });
const press = key => page.keyboard.press(key);
async function activate(locator) {
  await locator.focus();
  await focused(locator);
  await press('Enter');
}

try {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('.pad').first().waitFor();
  await button('Start set').and(page.locator(':enabled')).waitFor();
  await press('Tab');

  const soundcheck = button('Soundcheck');
  await activate(soundcheck);
  await focused(page.getByRole('heading', { name: 'Soundcheck', exact: true }));
  await press('Enter');
  await press('Tab');
  await focused(button('Close soundcheck'));
  await activate(button('Enable sound'));
  await focused(button('Sound enabled'));
  await press('Enter');
  await press('Escape');
  await focused(soundcheck);
  assert.equal(await button('Pause').isDisabled(), true, 'Soundcheck keys must not start playback');
  await soundcheck.click();
  await button('Close soundcheck').waitFor();
  await focused(soundcheck);
  await button('Close soundcheck').click();
  await focused(soundcheck);

  const room = button('The room');
  await activate(room);
  const closeRoom = button('Close the room');
  await focused(closeRoom);
  await press('Shift+Tab');
  await focused(button('Try a miss'));
  await press('Tab');
  await focused(closeRoom);
  await press('Escape');
  await focused(room);

  const worldTour = button('World Tour Career');
  const tour = page.getByRole('dialog', { name: 'Hall of Fame & Venues', exact: true });
  const closeTour = button('Close World Tour');
  await activate(worldTour);
  await focused(closeTour);
  const artist = tour.getByRole('region', { name: 'Meet the band' }).getByRole('button', { name: /^Meet Mira/ });
  await activate(artist);
  await focused(button('Close band'));
  await press('Escape');
  await focused(artist);
  await activate(button('Save & restore', tour));
  await closeTour.focus();
  await press('Shift+Tab');
  const openFile = button('Open tour file', tour);
  await focused(openFile);
  const [download] = await Promise.all([page.waitForEvent('download'), activate(button('Save tour file', tour))]);
  const file = await download.path();
  for (const target of ['Cancel', 'Combine progress']) {
    await tour.locator('input[type="file"]').setInputFiles(file);
    const preview = tour.getByRole('region', { name: 'Tour file preview' });
    await focused(preview.getByRole('heading'));
    await press('Tab');
    await focused(button('Combine progress', preview));
    if (target === 'Cancel') {
      await press('Tab');
      await focused(button('Cancel', preview));
      await press('Tab');
      await focused(closeTour);
      await press('Shift+Tab');
      await focused(button('Cancel', preview));
    }
    await press('Enter');
    await focused(openFile);
  }
  // Simulate focus dropping to the body after a control is removed.
  await openFile.blur();
  await press('Escape');
  await focused(worldTour);

  const importSongs = button('Import songs');
  const library = page.getByRole('dialog', { name: 'Your songs', exact: true });
  await activate(importSongs);
  await focused(button('Close song library', library));
  await library.getByLabel('Choose song file', { exact: true }).setInputFiles({
    name: 'focus.midistage.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      schema: 'midi-stage-chart', version: 1, id: 'fixture-focus', title: 'Focus Check', bpm: 120, duration: 4,
      parts: ['drums', 'keys', 'guitar', 'bass'].map(type => ({
        type, notes: type === 'keys' ? [{ time: 1, duration: 0.5, pitch: 60, velocity: 105 }] : [],
      })),
    })),
  });
  await focused(library.getByRole('heading', { name: 'Focus Check', exact: true }));
  await press('Tab');
  await focused(button('Add to setlist', library));
  await press('Enter');
  await library.waitFor({ state: 'hidden' });
  await activate(importSongs);
  const remove = button('Remove Focus Check', library);
  await activate(remove);
  await focused(button('Keep', library));
  await press('Escape');
  await focused(remove);
  await press('Enter');
  await focused(button('Keep', library));
  await press('Shift+Tab');
  await focused(button('Remove song', library));
  await press('Enter');
  await focused(library.getByRole('heading', { name: 'Imported songs', exact: true }));
  await press('Escape');
  await focused(importSongs);
  assert.equal(await button('Pause').isDisabled(), true);
  assert.deepEqual(errors, []);
  console.log('Desktop keyboard checks passed for Soundcheck, The room, World Tour and Your songs.');
} catch (error) {
  console.error('Focused element:', await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 250)), errors);
  throw error;
} finally {
  await browser.close();
}
