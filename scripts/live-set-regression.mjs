#!/usr/bin/env node
// Play full concerts using the keyboard handlers. Only the song clock and
// external MIDI device are controlled. The intermission uses real elapsed time.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { checkedUrl } from './browser-guard.mjs';
import { installMidiInputs } from './fixtures/midi-inputs.mjs';

const url = checkedUrl(new URL('/studio', process.argv[2] || 'http://127.0.0.1:8082').href);
const output = process.env.SESSION_SCREENSHOT_DIR ? resolve(process.env.SESSION_SCREENSHOT_DIR) : null;
if (output) {
  assert.ok(output.startsWith('/workspace/screenshots/'));
  await mkdir(output, { recursive: true });
}

async function observe() {
  const loaded = path => performance.getEntriesByType('resource').find(e => e.name.startsWith(location.origin + path))?.name ?? path;
  const { AudioEngine } = await import(loaded('/src/lib/midi-stage/audio.ts'));
  const { StageRenderer } = await import(loaded('/src/lib/midi-stage/renderer.ts'));
  const { KEYS } = await import(loaded('/src/lib/midi-stage/engine.ts'));
  const p = window.concert = { time: -1, starts: [], stomps: [] };
  const begin = AudioEngine.prototype.begin;
  AudioEngine.prototype.begin = function (opts) {
    if (opts.countIn) {
      p.starts.push(opts.song.id);
      p.time = -1;
    }
    return begin.call(this, opts);
  };
  const songAt = AudioEngine.prototype.songAt;
  AudioEngine.prototype.songAt = function (...args) {
    return this.song?.id === 'concert-film' ? songAt.apply(this, args) : p.time;
  };
  const drawReplay = StageRenderer.prototype.drawReplay;
  StageRenderer.prototype.drawReplay = function (frame) {
    p.film = frame;
    return drawReplay.call(this, frame);
  };
  const stomp = AudioEngine.prototype.crowdStomp;
  AudioEngine.prototype.crowdStomp = function (...args) {
    p.stomps.push(args[0]);
    return stomp.apply(this, args);
  };
  const draw = StageRenderer.prototype.draw;
  StageRenderer.prototype.draw = function (state) {
    draw.call(this, state);
    if (this.canvas.matches('.stage-canvas')) p.stage = state;
  };
  p.play = (until = p.stage.song.duration + 1) => {
    const start = p.time;
    const events = [];
    for (const [id, judge] of p.stage.judges) {
      for (const { time, lane, duration } of judge.notes) {
        const code = KEYS[id][lane];
        events.push({ time, code, down: true }, { time: time + duration, code, down: false });
      }
    }
    for (const hit of events.sort((a, b) => a.time - b.time || Number(a.down) - Number(b.down))) {
      if (hit.time <= start || hit.time > until) continue;
      p.time = hit.time;
      document.body.dispatchEvent(new KeyboardEvent(hit.down ? 'keydown' : 'keyup', { code: hit.code, bubbles: true }));
    }
    p.time = until;
  };
}

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-accelerated-2d-canvas'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() !== 'error') return;
    const src = message.location().url;
    if (src === 'https://grok.com/grok-app-builder/extensions.js' && message.text().startsWith('Failed to load resource:')) {
      console.warn('Platform extension unavailable:', message.text());
    } else errors.push(src + ' ' + message.text());
  });
  await page.addInitScript(installMidiInputs);
  await page.addInitScript(() => performance.setResourceTimingBufferSize(2000));
  const snap = async name => { if (output) await page.screenshot({ animations: 'disabled', path: join(output, 'live-' + name + '.png') }); };
  const button = name => page.getByRole('button', { name, exact: true });
  const card = page.locator('.live-set-card');
  const film = page.locator('.replay-viewer[data-film=true]');
  const scrub = film.getByRole('slider', { name: 'Replay position' });
  const pauseFilm = async label => {
    await button(label).click();
    await page.waitForFunction(() => window.concert.film?.status === 'playing' && window.concert.film.t > 0);
    await button('Pause replay').click();
    await button('Resume replay').waitFor();
  };
  const jump = async (title, n) => {
    await button('Jump to ' + title).click();
    await film.locator('.replay-slate h2').filter({ hasText: title }).waitFor();
    assert.equal(await film.getAttribute('data-chapter'), String(n));
    assert.equal(await film.getAttribute('data-break'), 'false');
  };
  const read = key => page.evaluate(k => localStorage.getItem(k), key);
  const career = async () => JSON.parse(await read('midi-stage-career-v1'));
  const open = async () => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('.pad').first().waitFor();
    await page.evaluate(observe);
    await button('Connect MIDI').click();
    await button('MIDI connected').waitFor();
    await button('World Tour Career').click();
    await button('Live concert').click();
    await page.locator('[data-phase="ready"].live-set-card').waitFor();
    await page.evaluate(() => document.fonts.ready);
  };
  const playing = async id => {
    await page.waitForFunction(id => {
      const frame = window.concert.stage;
      return frame?.song.id === id && frame.status === 'playing' && !frame.demo;
    }, id);
    await page.locator('.live-crowd').waitFor();
    console.log('Playing', id);
  };
  const finish = async (phase = 'break') => {
    await page.evaluate(() => window.concert.play());
    await page.locator('.live-set-card[data-phase="' + phase + '"]').waitFor();
    assert.equal(await page.locator('[data-session-overlay="results"]').count(), 0);
    assert.equal(await card.locator('.live-set-talk > div').count(), 2);
    assert.ok(await card.evaluate(c => c.scrollWidth <= c.clientWidth && c.scrollHeight <= c.clientHeight));
  };
  await page.addInitScript(() => {
    if (localStorage.getItem('midi-stage/session-preferences')) return;
    localStorage.setItem('midi-stage/session-preferences', JSON.stringify({
      songId: 'first-rehearsal', difficulty: 'chill', speed: 1, enabledPlayers: ['keys'],
      volume: 35, guide: true, metronome: false, focusStage: false, strumGuide: false,
    }));
  });
  await open();
  const setup = await read('midi-stage/session-preferences');
  await snap('bill');
  await button('Edit setlist').click();
  await page.getByLabel('Opener', {exact: true}).selectOption('copper-wire');
  assert.equal(await page.getByLabel('Closer', {exact: true}).inputValue(), 'first-rehearsal');
  await page.keyboard.press('Escape');
  await button('Start concert').waitFor();
  await page.keyboard.press('Escape');
  await button('Live concert').click();
  assert.equal(await career(), null);
  await button('Start concert').click();
  await playing('first-rehearsal');
  await page.keyboard.press('Escape');
  await page.locator('.live-pause').waitFor();
  await page.keyboard.press('Control+k');
  assert.equal(await page.getByRole('dialog').count(), 0);
  await button('Resume').click();
  await playing('first-rehearsal');
  await finish();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await button('Resume').waitFor();
  const earned = await career();
  assert.equal(earned.songStars['first-rehearsal'], 5);
  assert.deepEqual(earned.encoreSongIds, ['encore-ignition']);
  assert.equal(await card.locator('.live-running-order [data-cue="played"]').count(), 1);
  assert.equal(await card.locator('.live-running-order [data-cue="next"]').count(), 1);
  const energy = () => card.locator('.live-set-energy b').textContent();
  assert.equal(await energy(), '72%');
  await page.keyboard.press('a');
  assert.equal(await energy(), '72%');
  await button('Resume').click();
  await page.keyboard.press('a');
  await page.waitForTimeout(140);
  await page.evaluate(() => {
    for (const pitch of [60, 64, 67]) {
      window.fakeMidi.send('qa-keys', 1, pitch);
      window.fakeMidi.send('qa-keys', 1, pitch, 0);
    }
  });
  await page.waitForTimeout(140);
  await button('Rally the crowd').click();
  await page.waitForTimeout(140);
  await page.keyboard.press('a');
  await button('Pause').click();
  assert.equal(await energy(), '88%');
  assert.equal(await card.locator('.live-set-rally i[data-lit=true]').count(), 4);
  assert.deepEqual(await page.evaluate(() => window.concert.stomps), Array(4).fill('garage'));
  assert.deepEqual(await career(), earned);
  await snap('break');
  await button('Resume').click();
  await playing('paper-planes'); // automatic advance
  await page.locator('.live-crowd[aria-valuenow="88"]').waitFor();
  await finish();
  await button('Next song').click();
  await playing('copper-wire');
  await finish('complete');
  assert.deepEqual(await page.evaluate(() => window.concert.starts), ['first-rehearsal', 'paper-planes', 'copper-wire']);
  assert.equal(await card.locator('[aria-label="5 out of 5 stars"]').count(), 3);
  assert.equal(await card.locator('.live-curtain-call').textContent(), 'Take a bow');
  assert.equal(await read('midi-stage/session-preferences'), setup);
  const total = (await career()).totalScore;
  assert.equal(await card.locator('figcaption strong').innerText(), total.toLocaleString('en-US'));
  await snap('bow');
  await pauseFilm('Watch concert');
  const ledger = await career();
  await button('Mute replay').click();
  await jump('Paper Planes', 2);
  const paper = Number(await scrub.inputValue());
  await scrub.fill(String(paper - .75));
  await film.locator('.replay-intertitle').waitFor();
  assert.equal(await film.getAttribute('data-break'), 'true');
  assert.equal(await film.locator('.replay-cue i[data-lit=true]').count(), 4);
  assert.match(await film.innerText(), /88%/);
  await snap('interval');
  await button('Resume replay').click();
  await page.waitForFunction(() => window.concert.film.song.id === 'paper-planes' && window.concert.film.t > 0);
  await button('Pause replay').click();
  await button('Unmute replay').click();
  await jump('First Rehearsal', 1);
  // The first of sixteen perfect attacks lands at t=0, adding 2% immediately.
  assert.equal(await page.evaluate(() => Math.round(100 * window.concert.film.concertEnergy)), 42);
  await scrub.press('End');
  await film.locator('[aria-label="Final bow"]').waitFor();
  await button('Close replay').click();
  await button('Watch concert').waitFor();
  assert.deepEqual(await career(), ledger);
  await button('Play again').click();
  await playing('first-rehearsal');
  await page.locator('.live-crowd[aria-valuenow="40"]').waitFor();
  await button('Pause').click();
  await button('End concert').click();
  await button('Live concert').waitFor();
  assert.equal((await career()).totalScore, total);

  // Older save at the stadium. Keep the first real take independent of a
  // newer Studio arrangement, including its high score and guide strip.
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('midi-stage-career-v1'));
    data.songStars['open-stage'] = 5;
    data.clearedVenueIds = ['garage', 'neon-club', 'music-hall', 'amphitheater', 'world-arena'];
    data.encoreSongIds = ['encore-ignition', 'encore-afterglow', 'encore-velvet', 'encore-sundown', 'encore-headliner'];
    data.selectedVenueId = 'world-arena';
    data.band.partner = 'drums';
    localStorage.setItem('midi-stage-career-v1', JSON.stringify(data));
    localStorage.setItem('midi-stage/first-house-riff-v1', '20100002');
    localStorage.setItem('midi-stage/house-riff-v1', '10000001');
  });
  await page.setViewportSize({ width: 1024, height: 768 });
  await open();
  assert.match(await card.innerText(), /House Lights Live/);
  await snap('stadium');
  await button('Edit setlist').click();
  assert.equal(await card.locator('select').count(), 3);
  assert.match(await card.locator('.live-set-locked').innerText(), /House Lights Live/);
  await button('Move Voltage Run up').click();
  await page.getByLabel('Middle', {exact: true}).selectOption('encore-ignition');
  await snap('editor');
  await button('Apply setlist').click();
  await button('Back to tour').click();
  await button('Live concert').click();
  assert.deepEqual(await card.locator('li strong').allTextContents().then(t => t.slice(0, 3)), ['Voltage Run', 'First Sparks', 'Last Light']);
  await button('Start concert').click();
  for (const id of ['voltage-run', 'encore-ignition', 'encore-headliner']) {
    await playing(id);
    await finish();
    if (id === 'encore-headliner') {
      assert.equal((await career()).finaleCleared, true);
      assert.match(await card.innerText(), /first riff/i);
      await snap('encore');
    }
    await button('Next song').click();
  }
  await playing('house-lights-live');
  assert.deepEqual(await page.locator('.riff-strip span').allTextContents(), ['G', '–', 'E', '–', '–', '–', '–', 'G']);
  await page.evaluate(() => window.concert.play(10));
  await page.waitForFunction(() => window.concert.stage.t === 10 && document.querySelector('.riff-strip [data-current=true]'));
  await snap('riff');
  await finish('complete');
  assert.equal(await card.locator('[aria-label="5 out of 5 stars"]').count(), 4);
  assert.ok(Number(await read('midi-stage-best/house-lights-live/20100002/chill/1/keys')) > 0);
  assert.equal(await read('midi-stage-best/house-lights-live/10000001/chill/1/keys'), null);
  assert.equal(await read('midi-stage/house-riff-v1'), '10000001');
  await snap('final');
  await button('Back to tour').click();
  await button('Watch last concert').waitFor();
  await snap('tour');
  const final = await career();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.pad').first().waitFor();
  await page.evaluate(observe);
  await button('World Tour Career').click();
  await pauseFilm('Watch last concert');
  assert.equal(await film.locator('.replay-chapters button').count(), 4);
  await jump('House Lights Live', 4);
  assert.equal(await page.evaluate(() => window.concert.film.song.variation), '20100002');
  await jump('First Sparks', 2);
  await snap('film');
  await page.keyboard.press('Escape');
  await button('Watch last concert').waitFor();
  assert.deepEqual(await career(), final);
  await button('Live concert').click();
  await button('Edit setlist').click();
  assert.equal(await page.getByLabel('Middle', {exact: true}).inputValue(), 'encore-ignition');
  await button('Venue default').click();
  await button('Apply setlist').click();
  assert.equal(await card.locator('li strong').first().textContent(), 'Daybreak');
  await button('Back to tour').click();
  await page.keyboard.press('Escape');
  await page.locator('[data-session-overlay="ready"]').waitFor();
  assert.equal(await read('midi-stage/session-preferences'), setup);
  assert.deepEqual(errors, []);
  console.log('Live concerts passed. Garage, stadium, crowd, interruption, restart, scoring, first riff and return to Studio.');
} finally {
  await browser.close();
}
