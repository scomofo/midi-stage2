#!/usr/bin/env node
// Play the tour from an empty browser to platinum. Only the song clock is
// controlled. Keyboard input, judgment, results and writes all use the app.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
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
  await page.addInitScript(installMidiInputs);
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
  const goBackstage = results.getByRole('button', { name: 'Go backstage', exact: true });
  const highlights = page.getByRole('dialog', { name: 'Tour highlights' });
  const watchHighlights = root => root.getByRole('button', { name: 'Watch tour highlights' });
  const finish = () => results.locator('.session-panel').getAttribute('data-finish');
  const shot = id => highlights.and(page.locator(`[data-stop="${id}"]`)).waitFor();
  const backstage = page.getByRole('dialog', { name: 'Backstage', exact: true });
  const band = page.getByRole('dialog', { name: 'Meet the band', exact: true });
  const meet = name => band.locator('nav').getByRole('button', { name: new RegExp(name) });
  const chapter = number => backstage.getByRole('button', { name: new RegExp(`^Chapter ${number}\\b`) });
  const expectChapter = id => backstage.and(page.locator(`[data-chapter="${id}"]`)).waitFor();
  const leaveBackstage = async (opener, career) => {
    await page.keyboard.press('Escape');
    await backstage.waitFor({ state: 'hidden' });
    await opener.and(page.locator(':focus')).waitFor();
    assert.deepEqual(await readCareer(), career, 'browsing the tour must leave progress and the active stage unchanged');
  };
  const checkDownload = async (button, dimensions, filename) => {
    const downloading = page.waitForEvent('download');
    await button.click();
    const download = await downloading;
    const bytes = await readFile(await download.path());
    assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], dimensions);
    if (output) await download.saveAs(join(output, filename ?? download.suggestedFilename()));
  };
  const playRehearsal = async (sustain, start = sustain ? 'Play again' : 'Try beginner rehearsal') => {
    await clock(-1);
    await page.getByRole('button', { name: start, exact: true }).click();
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
      path: join(output, start === 'Start set' ? 'career-b-side.png' : sustain ? 'career-invitation.png' : 'career-broken-holds.png'),
    });
  };

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await observeStage();
  assert.equal(await readCareer(), null);
  assert.equal(await page.getByRole('button', { name: 'Download tour poster' }).count(), 0);
  assert.equal(await page.evaluate(() => window.careerProbe.stage.activeVenue.id), 'garage');
  await playRehearsal(false);
  assert.equal(await readCareer(), null, 'perfect attacks alone must not save tour progress');
  assert.equal(await finish(), 'retry');
  assert.equal(await watchHighlights(results).count(), 0);
  assert.equal(await results.locator('.session-stars').getAttribute('aria-label'), '0 out of 5 stars');
  assert.match(await progress.innerText(), /No tour credit/);
  assert.equal(await invitation.count(), 0);
  assert.equal(await goBackstage.count(), 0, 'broken holds should not open a chapter');
  assert.match(await results.locator('.band-reply').innerText(), /Sol/);
  assert.match(await results.locator('.session-next-song').textContent(), /Paper Planes/);

  await playRehearsal(true);
  assert.equal(await results.locator('.session-stars').getAttribute('aria-label'), '5 out of 5 stars');
  const earned = await readCareer();
  assert.equal(await finish(), 'clear');
  assert.equal(await watchHighlights(results).count(), 0);
  assert.deepEqual(earned.encoreSongIds, ['encore-ignition']);
  assert.match(await results.locator('.session-encore').innerText(), /First Sparks/);
  assert.deepEqual(earned.songStars, { 'first-rehearsal': 5 });
  assert.deepEqual(earned.clearedVenueIds, ['garage']);
  assert.equal(earned.bSideSongIds, undefined, 'the first performance opens the return show');
  await results.getByRole('button', { name: 'Load return show' }).waitFor();
  assert.ok(earned.unlockedAchievements.includes('first_gig'));
  assert.ok(earned.unlockedAchievements.includes('flawless_virtuoso'));
  assert.equal(earned.selectedVenueId, 'garage', 'the player chooses when to change venue');
  const firstScore = await results.locator('.session-score').innerText();
  assert.deepEqual(earned.tourPasses, {
    garage: { songId: 'first-rehearsal', stars: 5, score: Number(firstScore.replace(/\D/g, '')),
      maxCombo: 16, accuracy: 100, holds: 16, holdTargets: 16 },
  });
  await goBackstage.click();
  await expectChapter('garage');
  assert.equal(await chapter(1).isEnabled(), true);
  for (let i = 2; i <= 6; i++) assert.equal(await chapter(i).isDisabled(), true);
  await page.keyboard.press('ArrowRight');
  assert.equal(await backstage.getAttribute('data-chapter'), 'garage', 'arrow keys cannot skip a locked chapter');
  await checkDownload(backstage.getByRole('button', { name: 'Save pass', exact: true }), [1800, 900], 'career-garage-pass.png');
  if (output) await page.screenshot({ path: join(output, 'career-backstage.png') });
  await leaveBackstage(goBackstage, earned);
  assert.equal(await results.locator('.session-score').innerText(), firstScore);
  assert.deepEqual(earned.band.songs, { keys: ['first-rehearsal'], drums: ['first-rehearsal'], bass: ['first-rehearsal'] });
  assert.equal(earned.band.partner, undefined);
  const reply = results.locator('.band-reply');
  await reply.click();
  await band.getByRole('heading', { name: 'Mira' }).waitFor();
  assert.match(await band.locator('.band-note').innerText(), /First Rehearsal/);
  await page.keyboard.press('ArrowLeft');
  await band.getByRole('heading', { name: 'Jules' }).waitFor();
  assert.equal(await band.locator('.band-pair').isDisabled(), true);
  await meet('Dex').click();
  await band.getByRole('button', { name: 'Pair with Dex' }).click();
  await band.getByRole('button', { name: 'Unpair Dex' }).waitFor();
  await meet('Mira').click();
  await band.getByRole('button', { name: /Watch move with Dex/ }).click();
  await band.locator('canvas').waitFor();
  await page.keyboard.press('Escape');
  await band.waitFor({ state: 'hidden' });
  await reply.and(page.locator(':focus')).waitFor();
  const paired = { ...earned, band: { ...earned.band, partner: 'drums' } };
  assert.deepEqual(await readCareer(), paired);
  await invitation.click();
  await page.locator('.session-song', { hasText: 'First Sparks' }).waitFor();
  await page.locator('[data-session-overlay="ready"] .session-ticket-label', { hasText: 'Neon Circuit Club' }).waitFor();
  await page.waitForFunction(() => window.careerProbe.stage.activeVenue.id === 'neon-club');
  const saved = await readCareer();
  assert.deepEqual(saved, { ...paired, selectedVenueId: 'neon-club' });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await observeStage();
  assert.deepEqual(await readCareer(), saved);
  assert.equal(await page.evaluate(() => window.careerProbe.stage.activeVenue.id), 'neon-club');
  assert.match(await page.locator('.session-ticket-label').textContent(), /Neon Circuit Club/);
  assert.equal(await page.locator('.session-song').textContent(), 'First Sparks');
  await page.getByRole('button', { name: 'World Tour Career' }).click();
  const panel = page.getByRole('dialog', { name: 'Hall of Fame & Venues' });
  assert.equal(await panel.getByRole('button', { name: /Neon Circuit Club/ }).getAttribute('aria-pressed'), 'true');
  assert.equal(await panel.getByRole('button', { name: /Metropolis Music Hall/ }).isDisabled(), true);
  assert.match(await panel.locator('.tour-objective').innerText(), /5\/7 stars/);
  if (output) await page.screenshot({ path: join(output, 'career-reloaded.png') });
  await panel.getByRole('button', { name: 'Load First Sparks' }).click();
  const ready = page.locator('[data-session-overlay="ready"]');
  const journey = [
    ['First Sparks', 'neon-club', 'encore-afterglow', 'Metropolis Music Hall'],
    ['Neon Relay', 'music-hall', 'encore-velvet', 'Sunburst Amphitheater'],
    ['Velvet Hour', 'amphitheater', 'encore-sundown', 'World Arena Stadium'],
    ['Daybreak', 'world-arena', 'encore-headliner'],
    ['Last Light', 'world-arena'],
  ];
  const collected = ['encore-ignition'];
  const passes = { ...earned.tourPasses };
  for (const [title, venueId, reward, next] of journey) {
    await ready.locator('.session-song', { hasText: title }).waitFor();
    await clock(-1);
    await ready.locator('[data-session-primary]').click();
    await page.waitForFunction(([name, id]) => {
      const { stage } = window.careerProbe;
      return stage.status === 'playing' && !stage.demo && stage.song.name === name && stage.activeVenue.id === id;
    }, [title, venueId]);
    const events = await page.evaluate(() => {
      const notes = window.careerProbe.stage.judges.get('keys').notes;
      return notes.flatMap(({ time, duration, lane }) => {
        const key = ['a', 's', 'w', 'e'][lane];
        return [{ time, key, down: true }, { time: time + duration, key, down: false }];
      }).sort((a, b) => a.time - b.time || Number(a.down) - Number(b.down));
    });
    assert.ok(events.length >= 48 && events.every((event) => event.key), title);
    // Keep using the window's keyboard handlers. Dispatch short phrases
    // between frames so slow CI runners don't need 1,300 protocol trips.
    for (let i = 0; i < events.length;) {
      // Freeze on the fourth attack so we see the actual pose and partner
      // even when the next note is more than a second away.
      const end = venueId === 'neon-club' && i === 0 ? 7 : i === 7 ? 10 : i + 10;
      await page.evaluate((phrase) => {
        for (const { time, down, key } of phrase) {
          window.careerProbe.time = time;
          document.body.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', {
            code: 'Key' + key.toUpperCase(), key, bubbles: true, cancelable: true,
          }));
        }
      }, events.slice(i, end));
      if (i === 0 && venueId === 'neon-club') {
        await page.waitForFunction(() => window.careerProbe.stage.signature?.id === 'keys');
        assert.equal(await page.evaluate(() => window.careerProbe.stage.signature.partner), 'drums');
      }
      if (i === 20 && reward) {
        if (venueId === 'amphitheater') await page.keyboard.press('Shift+Enter');
        await page.locator('[data-encore-goal].accent').waitFor();
        if (venueId === 'neon-club') {
          await page.getByRole('button', { name: 'World Tour Career' }).click();
          await panel.getByRole('button', { name: /Rehearsal Garage/ }).click();
          await page.keyboard.press('Escape');
          assert.equal((await readCareer()).selectedVenueId, 'garage');
          const paused = page.locator('[data-session-overlay="paused"]');
          await paused.locator('.session-ticket-label', { hasText: 'Neon Circuit Club' }).waitFor();
          await paused.getByRole('button', { name: 'Resume set', exact: true }).click();
          await page.waitForFunction(() => window.careerProbe.stage.status === 'playing');
          assert.equal(await page.evaluate(() => window.careerProbe.stage.activeVenue.id), venueId);
        }
      }
      i = end;
    }
    if (output && !reward) await page.screenshot({ path: join(output, 'career-stadium.png') });
    await clock(await page.evaluate(() => window.careerProbe.stage.song.duration + 1));
    await progress.waitFor();
    assert.equal(await results.locator('.session-stars').getAttribute('aria-label'), '5 out of 5 stars', title);
    const data = await readCareer();
    if (reward) collected.push(reward);
    assert.deepEqual(data.encoreSongIds, collected);
    assert.equal(data.finaleCleared, !reward);
    if (reward) {
      const pass = data.tourPasses[venueId];
      assert.equal(pass.songId, await page.evaluate(() => window.careerProbe.stage.song.id));
      assert.equal(pass.stars, 5);
      assert.equal(pass.score, Number((await results.locator('.session-score').innerText()).replace(/\D/g, '')));
      passes[venueId] = pass;
    }
    assert.deepEqual(data.tourPasses, passes, 'new shows must preserve every first-clear pass, including Daybreak at the stadium');
    await goBackstage.waitFor();
    console.log('Played', title, 'at', venueId, '·', collected.length, 'encores collected');
    if (venueId === 'world-arena') {
      assert.equal(await finish(), reward ? 'tour' : 'platinum');
      const watch = watchHighlights(results);
      await watch.click();
      await shot('garage');
      await highlights.getByRole('button', { name: 'Pause' }).click();
      assert.match(await highlights.innerText(), /First Rehearsal/i);
      await page.keyboard.press('ArrowRight');
      await shot('neon-club');
      await highlights.getByRole('button', { name: 'World Arena Stadium' }).click();
      await shot('world-arena');
      assert.match(await highlights.innerText(), /Daybreak/i, 'keep the original stadium pass after platinum');
      await highlights.getByRole('button', { name: 'Play', exact: true }).click();
      await shot('finale');
      assert.equal(await highlights.getAttribute('data-platinum'), String(!reward));
      assert.match(await highlights.innerText(), reward ? /You did it/i : /You went platinum/i);
      await highlights.getByRole('button', { name: 'Replay' }).click();
      await shot('garage');
      await page.keyboard.press('Escape');
      await watch.and(page.locator(':focus')).waitFor();
      assert.deepEqual(await readCareer(), data);
    }
    if (venueId === 'music-hall') {
      await goBackstage.click();
      await expectChapter(venueId);
      await backstage.getByRole('button', { name: 'Continue tour', exact: true }).click();
      await backstage.waitFor({ state: 'hidden' });
      assert.deepEqual(await readCareer(), { ...data, selectedVenueId: 'amphitheater' });
    } else if (next) await progress.getByRole('button', { name: 'Go to ' + next }).click();
    else if (reward) await results.getByRole('button', { name: 'Load Last Light' }).click();
    else {
      await results.getByRole('heading', { name: 'You went platinum.' }).waitFor();
      if (output) await results.locator('.session-panel').screenshot({ path: join(output, 'career-platinum.png') });
      await goBackstage.click();
      await expectChapter('platinum');
      await leaveBackstage(goBackstage, data);
      await checkDownload(results.getByRole('button', { name: 'Download tour poster' }), [2400, 3600]);
    }
  }
  const complete = await readCareer();
  assert.equal(complete.band.partner, 'drums');
  assert.equal(complete.band.songs.keys.length, 5);
  assert.deepEqual(complete.band.songs.guitar, ['encore-velvet']);
  assert.equal(complete.clearedVenueIds.length, 5);
  assert.equal(Object.keys(complete.songStars).length, 6);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await ready.locator('.session-song', { hasText: 'Last Light' }).waitFor();
  await page.getByRole('button', { name: 'Connect MIDI', exact: true }).first().click();
  await page.waitForFunction(() => window.fakeMidi.listeners().every(n => n === 1));
  await page.getByRole('button', { name: 'World Tour Career' }).click();
  await panel.locator('.tour-record[data-platinum="true"]').waitFor();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await watchHighlights(panel).click();
  await shot('finale');
  assert.equal(await highlights.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
  await page.keyboard.press('ArrowLeft');
  await shot('world-arena');
  await page.keyboard.press('Escape');
  await watchHighlights(panel).and(page.locator(':focus')).waitFor();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await panel.getByRole('button', { name: 'Download tour poster' }).waitFor();
  assert.deepEqual(await readCareer(), complete);
  const mira = panel.getByRole('button', { name: /^Meet Mira/ });
  await mira.click();
  await band.getByRole('heading', { name: 'Mira' }).waitFor();
  await band.getByRole('button', { name: /Memory 1/ }).click();
  assert.match(await band.locator('.band-note').innerText(), /First Rehearsal/);
  await band.getByRole('button', { name: /Memory 5/ }).click();
  assert.match(await band.locator('.band-note').innerText(), /Daybreak/);
  await checkDownload(band.getByRole('button', { name: 'Save signed card' }), [1200, 1500], 'career-mira.png');
  if (output) await page.screenshot({ path: join(output, 'career-band.png') });
  await page.keyboard.press('Escape');
  await mira.and(page.locator(':focus')).waitFor();
  assert.deepEqual(await readCareer(), complete);
  const scrapbook = panel.getByRole('button', { name: 'Backstage', exact: true });
  await scrapbook.click();
  await expectChapter('platinum');
  for (let i = 1; i <= 6; i++) assert.equal(await chapter(i).isEnabled(), true);
  if (output) await page.screenshot({ path: join(output, 'career-scrapbook.png') });
  await chapter(1).click();
  await expectChapter('garage');
  assert.match(await backstage.textContent(), /First Rehearsal/i);
  assert.ok((await backstage.textContent()).includes(firstScore), 'the original garage score should survive a reload');
  // Observe the actual Web Audio schedule. Simulate only the external MIDI device.
  await page.evaluate(() => {
    const start = AudioBufferSourceNode.prototype.start;
    // The player taps in wall time. The audio clock may still be
    // suspended on the first tap or advance in larger blocks under load.
    const input = [];
    const mark = () => input.push(performance.now() / 1000);
    const key = event => { if (event.code === 'KeyA') mark(); };
    document.querySelector('.knock-pad').addEventListener('click', mark, { once: true });
    window.addEventListener('keydown', key, true);
    window.knockTest = { times: [], start, input, key, mark };
    AudioBufferSourceNode.prototype.start = function (time, ...args) {
      window.knockTest.context = this.context;
      window.knockTest.times.push(time);
      return start.call(this, time, ...args);
    };
  });
  const pad = backstage.getByRole('button', { name: 'Knock four times' });
  await pad.click();
  await page.waitForTimeout(90);
  await page.keyboard.press('a');
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    window.knockTest.mark();
    for (const key of [60, 64, 67]) {
      window.fakeMidi.send('qa-keys', 1, key);
      window.fakeMidi.send('qa-keys', 1, key, 0);
    }
  });
  assert.equal(await pad.getAttribute('data-step'), '3', 'a MIDI chord counts as one knock');
  await page.waitForTimeout(240);
  await page.keyboard.press('a');
  const { taps, input } = await page.evaluate(() => {
    AudioBufferSourceNode.prototype.start = window.knockTest.start;
    window.removeEventListener('keydown', window.knockTest.key, true);
    return { taps: window.knockTest.times, input: window.knockTest.input };
  });
  assert.equal(input.length, 4);
  assert.equal(taps.length, 8, 'the room answers four knocks with four more');
  assert.ok(taps[4] - taps[3] >= 0.44);
  for (const i of [1, 2, 3]) {
    const gap = input[i] - input[i - 1];
    const reply = taps[i + 4] - taps[i + 3];
    assert.ok(Math.abs(reply - gap) < 0.06, `knock ${i + 1} interval ${gap}s answered with ${reply}s`);
  }
  await pad.getByText('The room answers').waitFor();
  await page.keyboard.press('ArrowRight');
  await expectChapter('neon-club');
  await page.waitForFunction(() => window.knockTest.context.state === 'closed');
  assert.equal(await pad.getAttribute('data-step'), '0');
  await page.keyboard.press('ArrowLeft');
  await expectChapter('garage');
  await leaveBackstage(scrapbook, complete);
  await panel.getByRole('button', { name: /Rehearsal Garage/ }).click();
  await panel.getByRole('button', { name: 'Load First Sparks' }).click();
  await ready.locator('.session-song', { hasText: 'First Sparks' }).waitFor();
  assert.equal((await readCareer()).selectedVenueId, 'garage');
  const section = page.getByRole('combobox', { name: 'Practice section', exact: true });
  await section.selectOption({ index: 1 });
  const passage = await section.inputValue();
  await ready.locator('[data-session-primary]').click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('midi-stage/rehearsal-bookmark'))?.songId === 'encore-ignition');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /^Continue rehearsal:/ }).click();
  await ready.locator('.session-song', { hasText: 'First Sparks' }).waitFor();
  assert.equal(await section.inputValue(), passage);
  assert.deepEqual((await readCareer()).songStars, complete.songStars);
  assert.deepEqual((await readCareer()).band, complete.band);
  // Revisit a completed tour. A tied best earns the record without more stars.
  await observeStage();
  const openRecords = async () => {
    await page.getByRole('button', { name: 'World Tour Career' }).click();
    await panel.getByRole('button', { name: /^Return shows/ }).click();
  };
  await openRecords();
  assert.equal(await panel.locator('.return-shelf button[data-state="ready"]').count(), 5);
  const garage = panel.getByRole('button', { name: /Basement Tapes/ });
  await garage.press('ArrowLeft');
  assert.equal(await panel.locator('.return-detail h3').textContent(), 'Victory Lap');
  await panel.getByRole('button', { name: /Victory Lap/ }).press('Home');
  await panel.getByRole('button', { name: 'Load First Rehearsal' }).click();
  await ready.locator('[data-return-show]').waitFor();
  await playRehearsal(true, 'Start set');
  const returnSave = await readCareer();
  assert.deepEqual(returnSave.bSideSongIds, ['b-side-garage']);
  assert.deepEqual(returnSave.tourPasses, complete.tourPasses);
  assert.deepEqual(returnSave.songStars, complete.songStars);
  await results.getByRole('button', { name: 'Load Basement Tapes' }).click();
  await ready.locator('.session-song', { hasText: 'Basement Tapes' }).waitFor();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await ready.locator('.session-song', { hasText: 'Basement Tapes' }).waitFor();
  await openRecords();
  assert.equal(await garage.getAttribute('data-state'), 'owned');
  await panel.getByRole('button', { name: 'Save & restore' }).click();
  const saving = page.waitForEvent('download');
  await panel.getByRole('button', { name: 'Save tour file' }).click();
  await panel.locator('input[type=file]').setInputFiles(await (await saving).path());
  await panel.getByRole('button', { name: 'Combine progress' }).click();
  assert.deepEqual(await readCareer(), returnSave, 'restoring twice must not duplicate credit');
  for (const message of platformErrors) console.warn('Platform extension unavailable:', message);
  assert.deepEqual(errors, []);
  console.log('Career passed: retry, five tour passes, backstage navigation, Overdrive, platinum, downloads, return show, B-side and portable save.');
} finally {
  await browser.close();
}
