#!/usr/bin/env node
// Exercise the real session and controls with a controlled song clock. No app hooks.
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
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('.pad').first().waitFor();
  const connect = page.getByRole('button', { name: 'Connect MIDI', exact: true }).first();
  const typography = await connect.evaluate(async (button) => {
    const faces = await document.fonts.load('italic 700 32px "Barlow Condensed"');
    await document.fonts.ready;
    const expected = document.createElement('span');
    expected.style.color = 'var(--color-accent-fg)';
    button.append(expected);
    const foreground = getComputedStyle(expected).color;
    expected.remove();
    const style = getComputedStyle(button);
    return { loaded: faces.length, size: parseFloat(style.fontSize), color: style.color, foreground };
  });
  assert.ok(typography.loaded > 0, 'the concert heading font must load');
  assert.ok(typography.size >= 13, 'a compact primary action must stay legible');
  assert.equal(typography.color, typography.foreground, 'custom type sizes must preserve the dark primary button text');
  await page.evaluate(async () => {
    const loaded = path => performance.getEntriesByType('resource')
      .find(entry => entry.name.startsWith(location.origin + path))?.name ?? path;
    const { AudioEngine } = await import(loaded('/src/lib/midi-stage/audio.ts'));
    const { StageRenderer } = await import(loaded('/src/lib/midi-stage/renderer.ts'));
    const probe = window.hudProbe = { time: -1, live: null, stings: 0 };
    AudioEngine.prototype.songAt = function () { return probe.time; };
    AudioEngine.prototype.overdriveSting = function () { probe.stings++; };
    const draw = StageRenderer.prototype.draw;
    StageRenderer.prototype.draw = function (state) {
      probe.live = state;
      draw.call(this, state);
      probe.lanes = this.geom.size;
    };
  });
  const boost = page.getByRole('button', { name: 'Activate Overdrive', exact: true });
  const camera = page.getByRole('combobox', { name: 'Band camera', exact: true });
  const solo = page.getByRole('button', { name: 'Take solo', exact: true });
  const meter = page.getByRole('meter', { name: 'Overdrive charge', exact: true });
  const transport = page.getByRole('group', { name: 'Playback controls', exact: true });
  const settle = () => page.waitForTimeout(180);
  const charge = async (value, active = false) => {
    await page.evaluate(([value, active]) => {
      for (const judge of window.hudProbe.live.judges.values()) {
        judge.overdriveMeter = value;
        judge.overdriveActive = active;
      }
    }, [value, active]);
    // Wait for the displayed value. A busy renderer can take several frames
    // to commit the next HUD sample, especially when capturing screenshots.
    await page.waitForFunction(([charge, running]) => {
      const panel = document.querySelector('.stage-overdrive');
      return panel?.querySelector('meter')?.value === charge && panel.dataset.active === String(running);
    }, [value, active]);
  };
  const active = () => page.evaluate(() => [...window.hudProbe.live.judges.values()].some((j) => j.overdriveActive));
  const stings = () => page.evaluate(() => window.hudProbe.stings);
  const readCareer = () => page.evaluate(() => JSON.parse(localStorage.getItem('midi-stage-career-v1')));
  const finishScoredSet = async () => {
    await page.waitForFunction(() => window.hudProbe.live?.status === 'playing');
    const score = await page.evaluate(() => {
      const { live } = window.hudProbe;
      const judges = [...live.judges.values()];
      for (const judge of judges) judge.updateOverdrive(10);
      const judge = judges.find((candidate) => candidate.notes.some((note) => !note.state));
      const note = judge.notes.find((candidate) => !candidate.state);
      judge.hit(note.time, note.lane, 'career-check', note.pitch);
      judge.release('career-check', note.time + note.duration);
      window.hudProbe.time = live.song.duration + 1;
      return judge.stats.score;
    });
    assert.ok(score > 0, 'scored set earned points');
    await page.locator('[data-session-overlay="results"]').waitFor();
    return score;
  };
  assert.equal(await boost.isDisabled(), true, 'ready cannot activate');
  await transport.getByRole('button', { name: 'Start set', exact: true }).click();
  await page.waitForFunction(() => window.hudProbe.live?.status === 'playing');
  await charge(40);
  assert.equal(await camera.count(), 0, 'a scored take always shows the highway');
  assert.equal(await boost.isDisabled(), true, 'count-in cannot activate');
  assert.equal(await solo.isDisabled(), true);
  await page.keyboard.press('q');
  assert.equal(Number(await meter.getAttribute('value')), 40);
  await page.locator('h2').first().click();
  await page.keyboard.press('Shift+Enter');
  assert.equal(await active(), false, 'shortcut cannot activate during count-in');
  await page.evaluate(() => { window.hudProbe.time = 0.1; });
  await charge(29.9);
  assert.equal(await boost.isDisabled(), true, 'charge below 30 cannot activate');
  assert.equal(await solo.isDisabled(), true);
  await charge(30);
  assert.equal(await boost.isEnabled(), true, '30 percent enables activation');
  assert.equal(await boost.getAttribute('aria-keyshortcuts'), 'Shift+Enter');
  await page.keyboard.press('Shift+Enter');
  await settle();
  assert.equal(await active(), true, 'shortcut activates boost');
  assert.equal(await solo.isDisabled(), true, 'boost excludes solo');
  assert.equal(await stings(), 1);
  assert.equal(await page.evaluate(() => window.hudProbe.live.status), 'playing', 'shortcut does not pause');
  const boostedMultiplier = await page.evaluate(() => [...window.hudProbe.live.judges.values()][0].multiplier);
  assert.equal(boostedMultiplier, 2, 'boost doubles the current base multiplier, not always 8x');
  assert.match(await page.locator('.stage-overdrive').innerText(), /Double your current multiplier/);
  await page.keyboard.press('Shift+Enter');
  assert.equal(await stings(), 1, 'active boost cannot retrigger');
  await transport.getByRole('button', { name: 'Pause', exact: true }).click();
  await charge(47, true);
  assert.equal(Number(await meter.getAttribute('value')), 47, 'paused meter retains real charge');
  await page.waitForTimeout(400);
  assert.equal(Number(await meter.getAttribute('value')), 47, 'pause does not drain charge');
  assert.match(await page.locator('.stage-overdrive').innerText(), /Boost paused/);
  await boost.evaluate((button) => button.blur());
  await page.keyboard.press('Shift+Enter');
  assert.equal(await page.evaluate(() => window.hudProbe.live.status), 'paused', 'shortcut does not resume');
  await charge(40);
  assert.equal(await boost.isDisabled(), true);
  assert.match(await page.locator('.stage-overdrive').innerText(), /Charge saved/);
  await transport.getByRole('button', { name: 'Resume', exact: true }).click();
  await settle();
  assert.equal(await boost.isEnabled(), true);

  // The shortcut must not submit a form, activate a dialog or steal a playing key.
  await page.getByLabel('Open stage finder', { exact: true }).click();
  await page.keyboard.press('Shift+Enter');
  assert.equal(await active(), false, 'finder owns its keyboard input');
  await page.keyboard.press('Escape');
  await transport.getByRole('button', { name: 'Resume', exact: true }).click();
  await charge(40);
  await page.getByRole('slider', { name: 'Master volume', exact: true }).focus();
  await page.keyboard.press('Shift+Enter');
  assert.equal(await active(), false, 'form controls keep their keyboard input');

  for (const width of [1440, 1280, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await charge(40);
    await boost.scrollIntoViewIfNeeded();
    const bounds = await boost.boundingBox();
    assert.ok(bounds.width >= 44 && bounds.height >= 44, `${width}: clear activation target`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `${width}: no horizontal overflow`);
    const tops = await page.locator('.stage-hud > .hud-chip').evaluateAll((chips) => chips
      .filter((chip) => getComputedStyle(chip).display !== 'none').map((chip) => chip.getBoundingClientRect().top));
    assert.ok(Math.max(...tops) - Math.min(...tops) < 2, `${width}: score stats stay on one row`);
    const labels = await page.locator('.stage-hud > .hud-chip > span:visible').evaluateAll((items) =>
      items.map((item) => parseFloat(getComputedStyle(item).fontSize)));
    assert.ok(labels.length >= 4 && Math.min(...labels) >= 12, `${width}: keep score labels readable`);
    if (output) await page.screenshot({ path: `${output}/overdrive-ready-${width}.png` });
  }
  await boost.focus();
  await page.keyboard.press('Enter');
  await settle();
  assert.equal(await active(), true, 'focused button activates with ordinary Enter');
  await transport.getByRole('button', { name: 'Pause', exact: true }).click();
  await charge(47, true);
  if (output) {
    await page.locator('.stage-overdrive').screenshot({ path: `${output}/overdrive-paused-control.png` });
    await page.screenshot({ path: `${output}/overdrive-paused-laptop.png` });
  }
  await transport.getByRole('button', { name: 'Resume', exact: true }).click();
  const firstScore = await finishScoredSet();
  const firstCareer = await readCareer();
  assert.equal(firstCareer.totalScore, firstScore);
  assert.ok(firstCareer.unlockedAchievements.includes('overdrive_master'), 'expired boost earns the career achievement');
  await settle();
  assert.equal(Number(await meter.getAttribute('value')), 0, 'completed sets do not advertise a live boost');
  assert.equal(await page.locator('.stage-overdrive').getAttribute('data-active'), 'false');
  await page.getByRole('button', { name: 'Reset set', exact: true }).click();
  await settle();
  assert.equal(Number(await meter.getAttribute('value')), 0, 'reset clears charge');
  await page.evaluate(() => { window.hudProbe.time = 0.1; });
  await transport.getByRole('button', { name: 'Start set', exact: true }).click();
  const secondScore = await finishScoredSet();
  const secondCareer = await readCareer();
  assert.equal(secondCareer.totalScore, firstScore + secondScore, 'consecutive sets accumulate career points');
  assert.ok(secondCareer.unlockedAchievements.includes('overdrive_master'));
  await page.getByRole('button', { name: 'Reset set', exact: true }).click();
  await page.evaluate(() => { window.hudProbe.time = 0.1; });
  await page.getByRole('button', { name: 'Watch the house', exact: true }).click();
  await page.waitForFunction(() => window.hudProbe.live?.demo && window.hudProbe.live.status === 'playing');
  await camera.waitFor();
  assert.equal(await camera.inputValue(), '');
  await page.evaluate(() => {
    for (const judge of window.hudProbe.live.judges.values()) judge.overdriveMeter = 100;
  });
  assert.equal(await boost.count(), 0, 'the camera replaces boost in autoplay');
  assert.equal(await solo.count(), 0);
  await camera.selectOption('director');
  await page.waitForFunction(() => window.hudProbe.live.bandView === 'director' && !window.hudProbe.lanes);
  assert.equal(await page.evaluate(() => window.hudProbe.live.t), .1);
  await camera.selectOption('drums');
  await page.waitForFunction(() => window.hudProbe.live.bandView === 'drums' && !window.hudProbe.lanes);
  assert.equal(await page.evaluate(() => window.hudProbe.live.t), .1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
  if (output) await page.screenshot({ path: `${output}/house-drums.png` });
  await camera.selectOption('kit');
  await page.waitForFunction(() => window.hudProbe.live.bandView === 'kit' && !window.hudProbe.lanes);
  assert.equal(await page.evaluate(() => window.hudProbe.live.t), .1);
  if (output) await page.screenshot({ path: `${output}/house-kit.png` });
  await camera.selectOption('');
  await page.waitForFunction(() => window.hudProbe.lanes > 0 && !window.hudProbe.live.bandView);
  await camera.evaluate(control => control.blur());
  await page.keyboard.press('Shift+Enter');
  assert.equal(await active(), false);
  await page.evaluate(() => { window.hudProbe.time = window.hudProbe.live.song.duration + 1; });
  await page.locator('[data-session-overlay="results"]').waitFor();
  assert.deepEqual(await readCareer(), secondCareer, 'autoplay cannot award performance credit');

  // Earn the meter through the real keyboard path. The ninth hit opens
  // the choice. The solo includes attacks 10–14 and their sustain tails.
  const clock = time => page.evaluate(t => { window.hudProbe.time = t; }, time);
  // Advance the test clock and dispatch each note in the same browser task.
  // A slow paint between Playwright calls must not age a scripted attack.
  const playKey = (time, key, type) => page.evaluate(([time, key, type]) => {
    const { live } = window.hudProbe;
    window.hudProbe.time = time;
    document.activeElement.dispatchEvent(new KeyboardEvent(type, {
      code: 'Key' + key.toUpperCase(), key, bubbles: true, cancelable: true,
    }));
    return live.status;
  }, [time, key, type]);
  const results = page.locator('[data-session-overlay="results"]');
  await page.getByRole('button', { name: 'Reset set', exact: true }).click();
  await page.setViewportSize({ width: 1280, height: 900 });
  // Enter in the stage finder can switch the session to focus mode.
  const showSetlist = page.getByRole('button', { name: 'Show setlist', exact: true });
  if (await showSetlist.isVisible()) await showSetlist.click();
  const setlist = page.getByRole('complementary', { name: 'Setlist and lineup' });
  await setlist.getByRole('button', { name: /^First Rehearsal/ }).click();
  await page.getByRole('combobox', { name: /DIFFICULTY/ }).selectOption('standard');
  await clock(-1);
  await transport.getByRole('button', { name: 'Start set', exact: true }).click();
  await page.waitForFunction(() => window.hudProbe.live?.status === 'playing' &&
    window.hudProbe.live.song.id === 'first-rehearsal' && !window.hudProbe.live.demo);
  const notes = await page.evaluate(() => window.hudProbe.live.judges.get('keys').notes.map(n =>
    ({ time: n.time, duration: n.duration })));
  assert.equal(notes.length, 16);
  for (const [index, n] of notes.entries()) {
    const key = index % 2 ? 's' : 'a';
    assert.equal(await playKey(n.time, key, 'keydown'), 'playing');
    if (index === 8) {
      await clock(n.time + .3);
      await page.locator('.stage-solo-button:enabled').waitFor();
      await page.keyboard.press('q');
      await page.locator('.stage-overdrive[data-solo="playing"]').waitFor();
      assert.equal(Number(await meter.getAttribute('value')), 1.5);
      await page.keyboard.press('q');
      assert.equal(await boost.isDisabled(), true);
    }
    if (index === 13) {
      await page.waitForFunction(() => window.hudProbe.live.solo?.view.next === 'hold');
      assert.equal(await page.evaluate(() => window.hudProbe.live.solo.view.done), 4);
      if (output) await page.screenshot({ path: output + '/solo-last-hold.png' });
    }
    assert.equal(await playKey(n.time + n.duration, key, 'keyup'), 'playing');
    if (index === 10) {
      await transport.getByRole('button', { name: 'Pause' }).click();
      await page.waitForFunction(() => window.hudProbe.live.status === 'paused');
      await page.keyboard.press('q');
      assert.equal(await solo.isDisabled(), true);
      await transport.getByRole('button', { name: 'Resume' }).click();
      await page.waitForFunction(() => window.hudProbe.live.status === 'playing');
    }
    if (index === 13) await page.locator('.stage-overdrive[data-solo="won"]').waitFor();
  }
  const [base, duration] = await page.evaluate(() => [
    window.hudProbe.live.judges.get('keys').stats.score, window.hudProbe.live.song.duration]);
  await clock(duration + 1);
  await results.locator('.session-solo-report[data-won="true"]').waitFor();
  const earned = await readCareer();
  assert.equal(earned.totalScore, secondCareer.totalScore + base + 1000);
  assert.equal(earned.songStars['first-rehearsal'], 5);
  await results.getByRole('button', { name: 'Challenge Mira' }).waitFor();
  assert.equal(earned.rivals, undefined, 'an invitation alone does not grant a win');
  await results.getByRole('button', { name: 'Watch performance', exact: true }).click();
  await page.getByRole('button', { name: 'Pause replay' }).waitFor();
  await page.getByRole('button', { name: 'Jump to solo' }).click();
  await page.waitForFunction(() => Number(document.querySelector('[aria-label="Replay position"]')?.value) >= 10);
  await page.getByRole('button', { name: 'Close replay' }).click();
  assert.deepEqual(await readCareer(), earned, 'replay must not spend charge or award points');
  await results.getByRole('button', { name: 'Try Expert solo' }).click();
  await page.locator('[data-session-overlay="ready"]').waitFor();
  assert.equal(await page.getByRole('combobox', { name: /DIFFICULTY/ }).inputValue(), 'expert');
  assert.equal(await solo.isDisabled(), true);
  console.log('Solo passed. Earned charge, sustain, pause, bonus, replay and difficulty progression.');

  // Accept the invitation from the tour. Booking restores Standard at
  // full speed. Neither the old personal best nor the replay is a duel.
  await page.getByRole('button', { name: 'World Tour Career' }).click();
  await page.getByRole('button', { name: 'Head to Head', exact: true }).click();
  await page.locator('.rival-board').getByRole('button', { name: 'Challenge Mira' }).click();
  for (const signature of [false, true]) {
    console.log('Starting Mira ' + (signature ? 'signature' : 'duel') + '.');
    const ready = page.locator('.rival-ready');
    await ready.waitFor();
    assert.match(await ready.innerText(), signature ? /3,100.*12 Perfect/ : /2,260/);
    await clock(-1);
    await transport.getByRole('button', { name: 'Start set', exact: true }).click();
    await page.waitForFunction(() => window.hudProbe.live.status === 'playing');
    for (const [index, n] of notes.entries()) {
      const key = index % 2 ? 's' : 'a';
      await playKey(n.time, key, 'keydown');
      await playKey(n.time + n.duration, key, 'keyup');
      if (index === 7) {
        await page.waitForFunction(() => document.querySelector('.rival-race em')?.textContent.startsWith('Ahead'));
        if (output) await page.screenshot({ path: output + '/rival-lead.png' });
      }
    }
    await clock(duration + 1);
    const report = results.locator('.rival-report[data-won=true]');
    await report.waitFor();
    const saved = await readCareer();
    console.log('Saved Mira scores', saved.rivals?.keys);
    assert.equal(saved.rivals.keys.duel, base);
    assert.equal(saved.rivals.keys.signature, signature ? base : undefined);
    assert.equal(saved.totalScore, earned.totalScore + base * (signature ? 2 : 1));
    if (!signature) await report.getByRole('button', { name: 'Mira’s signature' }).click();
    else await report.getByRole('button', { name: 'Save Mira poster' }).waitFor();
  }
  console.log('Head to Head passed. Invitation, matchup, live score, signature and poster.');
  assert.deepEqual(errors, []);
  console.log('Performance HUD: charge threshold, count-in, shortcut, pause/resume, focus ownership, desktop/laptop layout, keyboard button activation, completion, reset, autoplay and career credit passed.');
} finally {
  await browser.close();
}
