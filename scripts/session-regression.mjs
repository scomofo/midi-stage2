#!/usr/bin/env node
// Run against npm run dev. Control the song clock and delay audio initialization;
// the real React component, Judge, input, Web Audio and persistence stay in use.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const url = new URL('/studio', process.argv[2] || 'http://127.0.0.1:8082').href;
const screenshotDir = process.env.SESSION_SCREENSHOT_DIR ? resolve(process.env.SESSION_SCREENSHOT_DIR) : null;
if (screenshotDir) {
  assert.ok(screenshotDir === '/workspace/screenshots' || screenshotDir.startsWith('/workspace/screenshots/'),
    'Session screenshots must be stored under /workspace/screenshots');
  await mkdir(screenshotDir, { recursive: true });
}
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const screenshot = async (name) => {
    if (screenshotDir) await page.screenshot({ path: join(screenshotDir, name), fullPage: true });
  };
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  page.setDefaultTimeout(10000);
  await page.locator('.pad').first().waitFor(); // Wait for the hydrated session, not just SSR controls.
  await page.evaluate(async () => {
    // After a live edit Vite may serve a timestamped module. Patch the
    // classes used by this session instead of loading a second audio engine.
    const loaded = path => performance.getEntriesByType('resource')
      .find(entry => entry.name.startsWith(location.origin + path))?.name ?? path;
    const { AudioEngine } = await import(loaded('/src/lib/midi-stage/audio.ts'));
    const { Judge, KEYS } = await import(loaded('/src/lib/midi-stage/engine.ts'));
    const { StageRenderer } = await import(loaded('/src/lib/midi-stage/renderer.ts'));
    const probe = window.sessionProbe = {
      time: -1, ticks: 0, judge: null, audio: null, keys: KEYS.keys,
      beginCalls: 0, beginSettled: 0, blockInit: false, pendingInit: [], tones: [], clicks: [],
      controlCountInSchedule: false,
    };
    const draw = StageRenderer.prototype.draw;
    StageRenderer.prototype.draw = function (state) {
      probe.live = state;
      return draw.call(this, state);
    };
    AudioEngine.prototype.songAt = function () { probe.audio = this; return probe.time; };
    const init = AudioEngine.prototype.init;
    AudioEngine.prototype.init = async function () {
      await init.call(this);
      if (probe.blockInit) await new Promise((resolve) => probe.pendingInit.push(resolve));
    };
    const begin = AudioEngine.prototype.begin;
    AudioEngine.prototype.begin = async function (options) {
      probe.audio = this;
      probe.beginCalls++;
      probe.lastOptions = options;
      try { return await begin.call(this, options); }
      finally { probe.beginSettled++; }
    };
    const tone = AudioEngine.prototype.tone;
    AudioEngine.prototype.tone = function (...args) {
      probe.tones.push({ generation: this.generation, at: args[3], backing: args[6] === this.buses.backing });
      return tone.apply(this, args);
    };
    const click = AudioEngine.prototype.click;
    AudioEngine.prototype.click = function (at, accent) {
      probe.clicks.push({ generation: this.generation, at });
      return click.call(this, at, accent);
    };
    const schedule = AudioEngine.prototype.schedule;
    AudioEngine.prototype.schedule = function () {
      if (!probe.controlCountInSchedule) schedule.call(this);
    };
    probe.scheduleAt = (time) => {
      const ctx = probe.audio.ctx;
      const ownClock = Object.getOwnPropertyDescriptor(ctx, 'currentTime');
      Object.defineProperty(ctx, 'currentTime', { configurable: true, value: time });
      try { schedule.call(probe.audio); }
      finally {
        if (ownClock) Object.defineProperty(ctx, 'currentTime', ownClock);
        else delete ctx.currentTime;
      }
    };
    const tick = Judge.prototype.tick;
    Judge.prototype.tick = function (time) {
      probe.judge = this;
      probe.ticks++;
      return tick.call(this, time);
    };
  });
  const start = page.getByRole('button', { name: 'Start set', exact: true });
  const pause = page.getByRole('button', { name: 'Pause', exact: true });
  const resume = page.getByRole('button', { name: 'Resume', exact: true });
  const elapsed = page.getByLabel('Elapsed time', { exact: true });
  const remaining = page.getByLabel('Remaining time', { exact: true });
  const frames = () => page.evaluate(() => new Promise((resolve) => {
    let count = 0;
    const next = () => ++count === 12 ? resolve() : requestAnimationFrame(next);
    requestAnimationFrame(next);
  }));
  const assertReady = async () => {
    await frames();
    assert.equal(await start.isEnabled(), true, 'ready session must have an enabled Start set');
    assert.equal(await pause.isEnabled(), false, 'ready session must not offer Pause');
    assert.equal(await elapsed.innerText(), '00:00', 'ready clock must remain at zero');
    assert.equal(await page.evaluate(() => window.sessionProbe.audio?.running ?? false), false,
      'ready session must not have a live audio scheduler');
  };
  const assertResultsFocus = async () => {
    const results = page.locator('[data-session-overlay="results"]');
    const heading = results.locator('h2');
    await page.waitForFunction(() => document.activeElement?.matches('[data-session-overlay="results"] h2'));
    assert.match(await heading.getAttribute('aria-describedby'), /session-result-summary/);
    await heading.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      if (bounds.top < 0 || bounds.bottom > innerHeight) throw Error('Completed set heading must be in view');
    });
    await page.keyboard.press('Tab');
    assert.equal(await page.getByRole('button', { name: 'Play again', exact: true }).evaluate((button) => button === document.activeElement), true,
      'Tab from the result heading must reach Play again before the detailed report');
    await page.getByRole('button', { name: 'Play again', exact: true }).evaluate((button) => {
      const bounds = button.getBoundingClientRect();
      if (bounds.top < 0 || bounds.bottom > innerHeight) throw Error('Replay must be visible when focused');
    });
    await frames();
    assert.equal(await page.getByRole('button', { name: 'Play again', exact: true }).evaluate((button) => button === document.activeElement), true,
      'HUD updates must not steal focus from a results action');
    await page.keyboard.press('Tab');
    const next = results.getByRole('button', { name: 'Next song', exact: true });
    assert.equal(await next.evaluate((button) => button === document.activeElement), true,
      'Next song must follow Play again');
    const invitation = results.getByRole('region', { name: 'World Tour progress' })
      .getByRole('button', { name: /^Go to / });
    if (await invitation.count()) {
      await page.keyboard.press('Tab');
      assert.equal(await invitation.evaluate((button) => button === document.activeElement), true,
        'The venue invitation must follow Next song when available');
    }
    const recommendedPractice = results.getByRole('button', { name: 'Practice this passage', exact: true });
    if (await recommendedPractice.count()) {
      await page.keyboard.press('Tab');
      assert.equal(await recommendedPractice.evaluate((button) => button === document.activeElement), true,
        'The recommended passage must remain keyboard-accessible after the main results actions');
      await frames();
      assert.equal(await recommendedPractice.evaluate((button) => button === document.activeElement), true,
        'HUD updates must not steal focus from the recommended passage action');
    }
    await results.getByRole('button', { name: 'Play again', exact: true }).focus();
  };
  await assertReady();
  // Observe long enough for the decorative highway loop to move independently
  // of the player clock (a frame-only check can miss a clock rounded to seconds).
  await page.waitForTimeout(2700);
  await assertReady();

  // Hold a real audio begin open: repeated shortcuts must not spawn competing
  // starts, and restarting during initialization must not revive a stale set.
  await page.evaluate(() => { window.sessionProbe.blockInit = true; });
  await start.click(); // A trusted gesture unlocks Web Audio before delaying init.
  await page.evaluate(() => {
    for (let i = 0; i < 2; i++) {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true }));
      document.body.dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter', bubbles: true }));
    }
  });
  await page.waitForFunction(() => window.sessionProbe.pendingInit.length > 0);
  assert.equal(await page.evaluate(() => window.sessionProbe.beginCalls), 1,
    'rapid Start shortcuts must share one pending start');
  await page.getByRole('button', { name: 'Reset set', exact: true }).click();
  await page.evaluate(() => {
    const p = window.sessionProbe;
    p.blockInit = false;
    p.pendingInit.splice(0).forEach((resolve) => resolve());
  });
  await page.waitForFunction(() => window.sessionProbe.beginSettled === 1);
  await assertReady();

  // A focused button owns Enter. A global shortcut must not also fire it.
  await start.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.sessionProbe.judge !== null, null, { timeout: 10000 }).catch(async (error) => {
    console.error(await page.locator('body').innerText(), errors);
    throw error;
  });
  assert.equal(await page.evaluate(() => window.sessionProbe.beginCalls), 2,
    'Enter on Start must begin exactly one set');
  for (const count of [4, 3, 2, 1]) {
    await page.evaluate((count) => {
      const p = window.sessionProbe;
      p.time = -(count - 0.2) * 60 / p.audio.song.bpm;
    }, count);
    await page.waitForFunction((count) => document.querySelector('.stage-count-in')?.getAttribute('data-count') === String(count), count);
    assert.equal(await page.locator('.stage-playback-state').innerText(), 'Count-in');
    assert.match(await page.getByRole('progressbar', { name: 'Song progress', exact: true }).getAttribute('aria-valuetext'), /0%, Count-in/);
    if (count === 4) {
      await page.evaluate(() => { window.countInAnnouncement = document.querySelector('.stage-count-in [role="status"]'); });
      await screenshot('session-count-in.png');
    } else {
      assert.equal(await page.evaluate(() => window.countInAnnouncement === document.querySelector('.stage-count-in [role="status"]')), true,
        'count-in must not remount its phase announcement each beat');
    }
  }
  await page.evaluate(() => {
    const p = window.sessionProbe;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: p.keys[0], bubbles: true }));
    document.body.dispatchEvent(new KeyboardEvent('keyup', { code: p.keys[0], bubbles: true }));
    if (p.judge.stats.extra !== 0 || p.judge.stats.miss !== 0 || p.judge.stats.score !== 0)
      throw Error('Count-in practice must not score or penalize stray input');
  });
  // Pausing before the first note must retain the remaining audible count-in
  // and keep the first backing notes aligned with the same song-time origin.
  await page.evaluate(() => {
    const p = window.sessionProbe;
    p.countInJudge = p.judge;
    p.countInBeat = 60 / p.audio.song.bpm;
    p.time = -2.4 * p.countInBeat;
    p.countInPosition = p.time;
  });
  await pause.click();
  await page.evaluate(() => { window.sessionProbe.controlCountInSchedule = true; });
  await resume.click();
  await page.waitForFunction(() => window.sessionProbe.audio.running);
  await page.evaluate(() => {
    const p = window.sessionProbe;
    const negativeClicks = p.audio.events.filter((event) => event.click && event.time < 0).map((event) => event.time);
    const expected = [-2 * p.countInBeat, -p.countInBeat];
    if (negativeClicks.length !== expected.length || negativeClicks.some((time, index) => Math.abs(time - expected[index]) > 1e-6))
      throw Error('Resuming the count-in must schedule only its remaining beats');
    if (p.lastOptions.countIn !== false || p.lastOptions.seek !== p.countInPosition)
      throw Error('Count-in resume must preserve the frozen timeline without a new lead-in');
    if (p.judge !== p.countInJudge || p.judge.stats.score || p.judge.stats.miss || p.judge.stats.extra)
      throw Error('Count-in resume must preserve the untouched scoring session');
    const firstBacking = p.audio.events.find((event) => event.destination === p.audio.buses.backing);
    if (!firstBacking) throw Error('Count-in regression needs backing notes');
    p.countInFirstBacking = p.audio.origin + firstBacking.time / p.audio.speed;
    p.countInClickTimes = expected.map((time) => p.audio.origin + time / p.audio.speed);
    p.countInGeneration = p.audio.generation;
    // Exercise the real scheduler and Web Audio dispatch at each look-ahead
    // boundary. A loaded CI host can intentionally skip callbacks >70ms late;
    // callback punctuality is separate from count-in scheduling correctness.
    try {
      for (const time of [...p.countInClickTimes, p.countInFirstBacking]) p.scheduleAt(time - 0.06);
    } finally {
      // scheduleAt restores the native clock synchronously. The existing timer
      // can now continue from the real scheduler's advanced event cursor.
      p.controlCountInSchedule = false;
    }
  });
  await page.evaluate(() => {
    const p = window.sessionProbe;
    const backing = p.tones.find((tone) => tone.generation === p.countInGeneration && tone.backing);
    const clicks = p.clicks.filter((click) => click.generation === p.countInGeneration);
    if (!backing || Math.abs(backing.at - p.countInFirstBacking) > 1e-6 || clicks.length !== p.countInClickTimes.length ||
      clicks.some((click, index) => Math.abs(click.at - p.countInClickTimes[index]) > 1e-6))
      throw Error(`Resumed count-in clicks and backing notes must share the original playback origin: ${JSON.stringify({
        backingAt: backing?.at, expectedBackingAt: p.countInFirstBacking,
        clicks: clicks.map((click) => click.at), expectedClicks: p.countInClickTimes,
        generation: p.countInGeneration, origin: p.audio.origin, now: p.audio.ctx.currentTime,
      })}`);
  });
  await page.evaluate(() => {
    const p = window.sessionProbe;
    p.originalJudge = p.judge;
    const note = p.judge.notes.find((n) => n.duration >= 0.35);
    if (!note) throw Error('Fixture needs a sustained note');
    p.note = note;
    p.time = note.time;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: p.keys[note.lane], bubbles: true }));
    p.score = p.judge.stats.score;
    if (p.score <= 0 || p.judge.activeHolds.size !== 1) throw Error('Input must score and start a hold');
  });
  for (const value of ['20', '85', '0', '55']) {
    const ticks = await page.evaluate(() => window.sessionProbe.ticks);
    await page.getByRole('slider', { name: 'Master volume' }).fill(value);
    await page.waitForFunction((before) => window.sessionProbe.ticks > before + 2, ticks, { timeout: 3000 });
    await page.evaluate((value) => {
      const p = window.sessionProbe;
      if (p.judge !== p.originalJudge || p.judge.stats.score !== p.score || p.judge.activeHolds.size !== 1)
        throw Error('Volume changed the scoring session');
      if (p.audio.volume !== Number(value) / 100) throw Error('Volume did not reach the audio engine');
    }, value);
  }
  await pause.focus();
  await page.keyboard.press('Enter');
  await resume.waitFor();
  await page.getByRole('button', { name: 'Resume set', exact: true }).waitFor();
  await page.waitForFunction(() => document.activeElement?.matches('[data-session-overlay="paused"] h2'));
  await page.keyboard.press('Tab');
  assert.equal(await page.getByRole('button', { name: 'Resume set', exact: true }).evaluate((button) => button === document.activeElement), true,
    'Tab from the paused heading must reach Resume');
  await frames();
  assert.equal(await page.getByRole('button', { name: 'Resume set', exact: true }).evaluate((button) => button === document.activeElement), true,
    'HUD updates must not steal pause action focus');
  assert.equal(await page.evaluate(() => window.sessionProbe.audio.running), false,
    'Enter on Pause must pause once without toggling back to play');
  // Listening options may change while paused without resetting the session.
  await page.getByLabel('Guide part', { exact: true }).check();
  await page.getByLabel('Click', { exact: true }).check();
  await page.getByRole('slider', { name: 'Master volume' }).fill('70');
  await resume.focus();
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.sessionProbe.audio.running);
  // Live accessibility changes must not restart the clock or lose a held note.
  const callsBeforeMotion = await page.evaluate(() => window.sessionProbe.beginCalls);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => window.sessionProbe.live.reduced === true);
  await page.evaluate(() => {
    const p = window.sessionProbe;
    if (p.judge !== p.originalJudge || p.judge.stats.score !== p.score || p.note.hold !== 'held')
      throw Error('Changing reduced motion must preserve the active scoring session and hold');
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForFunction(() => window.sessionProbe.live.reduced === false);
  assert.equal(await page.evaluate(() => window.sessionProbe.beginCalls), callsBeforeMotion,
    'motion preference changes must not restart audio');
  await page.evaluate(() => {
    const p = window.sessionProbe;
    if (p.judge !== p.originalJudge || p.judge.stats.score !== p.score || p.note.hold !== 'held')
      throw Error('Pause/resume lost score or held note');
    if (!p.audio.events.some((e) => e.click)) throw Error('Paused click option was not applied on resume');
    p.time = p.note.time + p.note.duration;
    document.body.dispatchEvent(new KeyboardEvent('keyup', { code: p.keys[p.note.lane], bubbles: true }));
    if (p.note.hold !== 'complete') throw Error('Held note did not complete');
    p.finalScore = p.judge.stats.score;
    p.time = p.audio.song.duration + 2;
  });
  await page.getByText('SET COMPLETE', { exact: true }).waitFor();
  await frames();
  await assertResultsFocus();
  assert.equal(await remaining.innerText(), '00:00', 'finished session must show no remaining time');
  const duration = await page.evaluate(() => {
    const seconds = Math.floor(window.sessionProbe.audio.song.duration);
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  });
  assert.equal(await elapsed.innerText(), duration, 'results must retain the completed song clock');
  const result = await page.evaluate(() => {
    const p = window.sessionProbe;
    const stored = Object.keys(localStorage).filter((k) => k.startsWith('midi-stage-best/'));
    return { score: p.finalScore, saved: stored.map((k) => Number(localStorage.getItem(k))) };
  });
  assert.ok(result.score > 0 && result.saved.includes(result.score), 'completed score must persist');
  assert.match(await page.locator('.session-run-context').innerText(), /Standard · 100% tempo · Keys/);
  assert.match(await page.locator('.session-timing-part[data-part="keys"]').innerText(), /Not enough hits yet/,
    'one successful hit must not produce a confident timing diagnosis');
  assert.match(await page.locator('.session-timing-part[data-part="keys"]').innerText(), /1 recent hit/);
  assert.equal(await page.getByRole('meter', { name: 'Keys near centre hits', exact: true }).getAttribute('max'), '1');
  await screenshot('session-results.png');
  // A genuine scored replay must still finish when durable best storage fails.
  await page.evaluate(() => {
    window.sessionProbe.time = 0;
    window.savedBeforeQuota = Object.keys(localStorage).filter((key) => key.startsWith('midi-stage-best/'))
      .sort().map((key) => [key, localStorage.getItem(key)]);
    const original = Storage.prototype.setItem;
    window.restoreBestStorage = () => { Storage.prototype.setItem = original; };
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('midi-stage-best/')) throw new DOMException('Fixture quota exhausted', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  try {
    await page.getByRole('button', { name: 'Play again', exact: true }).click();
    await page.waitForFunction(() => window.sessionProbe.audio.running);
    await page.evaluate(() => {
      const p = window.sessionProbe;
      for (const note of p.judge.notes.slice(0, 24)) {
        if (note.state !== 0) continue;
        p.time = note.time;
        document.body.dispatchEvent(new KeyboardEvent('keydown', { code: p.keys[note.lane], bubbles: true }));
        document.body.dispatchEvent(new KeyboardEvent('keyup', { code: p.keys[note.lane], bubbles: true }));
      }
      if (p.judge.stats.score <= p.finalScore) throw Error('Quota check must earn a higher score');
      p.time = p.audio.song.duration + 2;
    });
    await page.getByText('Score not saved', { exact: true }).waitFor();
    assert.match(await page.locator('[data-session-overlay="results"]').innerText(), /Could not save your personal best/);
    assert.equal(await page.getByText('New personal best', { exact: false }).count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Play again', exact: true }).isEnabled(), true);
    const unchanged = await page.evaluate(() => JSON.stringify(window.savedBeforeQuota) === JSON.stringify(
      Object.keys(localStorage).filter((key) => key.startsWith('midi-stage-best/')).sort().map((key) => [key, localStorage.getItem(key)])));
    assert.equal(unchanged, true, 'failed best save must preserve existing records');
    await screenshot('session-score-not-saved.png');
  } finally {
    await page.evaluate(() => window.restoreBestStorage());
  }
  await page.evaluate(() => { window.sessionProbe.time = 0; });
  await start.click();
  await page.waitForFunction(() => window.sessionProbe.audio.running);
  await pause.click();
  await page.getByRole('combobox', { name: /TEMPO/ }).selectOption('0.75');
  await page.waitForFunction(() => {
    const buttons = [...document.querySelectorAll('button')];
    return buttons.some((b) => b.textContent.trim() === 'Start set' && !b.disabled);
  });
  assert.equal(await page.getByRole('button', { name: 'Resume', exact: true }).count(), 0,
    'chart-changing settings must explicitly reset a paused session');
  await assertReady();

  // The beginner action must configure and actually start the promised session.
  await page.evaluate(() => { window.sessionProbe.beforeBeginnerJudge = window.sessionProbe.judge; });
  await page.getByRole('button', { name: 'Try beginner rehearsal', exact: true }).click();
  await page.waitForFunction(() => {
    const p = window.sessionProbe;
    return p.audio.running && p.audio.song.id === 'first-rehearsal' && p.judge !== p.beforeBeginnerJudge;
  });
  assert.equal(await page.getByRole('combobox', { name: /DIFFICULTY/ }).inputValue(), 'chill');
  assert.equal(await page.getByRole('combobox', { name: /TEMPO/ }).inputValue(), '0.75');
  assert.equal(await page.getByLabel('Guide part', { exact: true }).isChecked(), true);
  await page.evaluate(() => {
    const p = window.sessionProbe;
    if (p.lastOptions.players.filter((player) => player.enabled).map((player) => player.id).join() !== 'keys')
      throw Error('First rehearsal must configure a solo keys session');
    if (!p.audio.events.some((event) => event.destination === p.audio.buses.guide))
      throw Error('First rehearsal must have an audible guide part');
    const note = p.judge.notes.find((n) => n.duration >= 0.35);
    if (!note) throw Error('First rehearsal needs a sustained note for interruption coverage');
    p.time = note.time;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: p.keys[note.lane], bubbles: true }));
    if (p.judge.activeHolds.size !== 1) throw Error('Interruption check needs an active hold');
    p.beforeBlur = p.judge;
    window.dispatchEvent(new Event('blur'));
  });
  await resume.waitFor();
  await page.evaluate(() => {
    const p = window.sessionProbe;
    if (p.audio.running || p.audio.monitorVoices.size || p.judge.activeHolds.size)
      throw Error('Losing focus must pause playback and release held input');
    if (p.judge !== p.beforeBlur) throw Error('Losing focus must preserve the scoring session');
  });
  await page.getByRole('button', { name: 'Resume set', exact: true }).click();
  await page.waitForFunction(() => window.sessionProbe.audio.running);
  await pause.click();
  await page.getByRole('button', { name: 'Reset set', exact: true }).click();
  const careerBeforeDemo = await page.evaluate(() => localStorage.getItem('midi-stage-career-v1'));
  const savedBeforeDemo = await page.evaluate(() => {
    window.sessionProbe.time = 0;
    return Object.keys(localStorage).filter((key) => key.startsWith('midi-stage-best/'))
      .sort().map((key) => [key, localStorage.getItem(key)]);
  });
  await page.getByRole('button', { name: 'Watch the house', exact: true }).last().click();
  await page.waitForFunction(() => {
    const p = window.sessionProbe;
    return p.audio.running && p.lastOptions.demo;
  });
  await page.evaluate(() => { window.sessionProbe.time = window.sessionProbe.audio.song.duration + 2; });
  await page.getByText('AUTOPLAY · NOT SAVED', { exact: true }).waitFor();
  assert.equal(await page.getByRole('region', { name: 'Recent hit timing', exact: true }).count(), 0,
    'autoplay timing must not be presented as player coaching');
  const savedAfterDemo = await page.evaluate(() => Object.keys(localStorage)
    .filter((key) => key.startsWith('midi-stage-best/')).sort().map((key) => [key, localStorage.getItem(key)]));
  assert.deepEqual(savedAfterDemo, savedBeforeDemo, 'autoplay must not create or replace a personal best');
  assert.equal(await page.evaluate(() => localStorage.getItem('midi-stage-career-v1')), careerBeforeDemo,
    'autoplay must not earn World Tour stars or achievements');

  // Settings must pause an active take, and focus mode must not hide the
  // mobile drawer after the player explicitly requests the setlist.
  await page.evaluate(() => { window.sessionProbe.time = 0; });
  await start.click();
  await page.waitForFunction(() => window.sessionProbe.audio.running);
  await page.getByRole('button', { name: 'The room', exact: true }).click();
  await page.getByRole('dialog').waitFor();
  await resume.waitFor();
  await frames();
  assert.equal(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))), true,
    'pause handoff must not steal focus from room settings');
  assert.equal(await page.evaluate(() => window.sessionProbe.audio.running), false,
    'opening room settings during play must pause the set');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.equal(await resume.isEnabled(), true, 'closing settings must preserve the paused set');
  await page.getByRole('button', { name: 'Focus stage', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Show setlist', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.locator('.stage-setup').scrollIntoViewIfNeeded();
  const desktopTransport = await page.getByRole('group', { name: 'Playback controls', exact: true }).boundingBox();
  assert.ok(desktopTransport && desktopTransport.y >= -1 && desktopTransport.y <= 1,
    'focused playback controls must stay at the top when setup is in view');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.stage-setup').scrollIntoViewIfNeeded();
  const mobileTransport = await page.getByRole('group', { name: 'Playback controls', exact: true }).boundingBox();
  assert.ok(mobileTransport && mobileTransport.y >= -1 && mobileTransport.y <= 1 && mobileTransport.width <= 390,
    'focused playback controls must remain usable after a phone resize');
  await page.getByRole('button', { name: 'Open setlist', exact: true }).click();
  const setlist = page.getByRole('complementary', { name: 'Setlist and lineup', exact: true });
  await setlist.waitFor();
  await page.waitForFunction(() => {
    const bounds = document.querySelector('aside[aria-label="Setlist and lineup"]').getBoundingClientRect();
    return bounds.left >= -1 && bounds.right <= window.innerWidth + 1;
  });
  assert.equal(await page.getByRole('button', { name: 'Focus stage', exact: true }).getAttribute('aria-pressed'), 'false',
    'opening the mobile setlist must leave focus mode');
  await screenshot('session-mobile-setlist.png');
  await page.keyboard.press('Escape');
  await setlist.waitFor({ state: 'hidden' });
  await screenshot('session-mobile-paused.png');
  await page.getByRole('button', { name: 'Resume set', exact: true }).click();
  await page.waitForFunction(() => window.sessionProbe.audio.running);
  await page.locator('.pad').last().scrollIntoViewIfNeeded();
  await page.locator('.pad').last().focus();
  await page.evaluate(() => { window.sessionProbe.time = window.sessionProbe.audio.song.duration + 2; });
  await page.getByText('SET COMPLETE', { exact: true }).waitFor();
  await frames();
  await assertResultsFocus();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false,
    'mobile results must not overflow horizontally');
  await screenshot('session-mobile-results.png');
  const emptyTiming = page.locator('.session-timing-part[data-part="keys"]');
  assert.match(await emptyTiming.innerText(), /Not enough hits yet/);
  assert.match(await emptyTiming.innerText(), /No successful hits to review\./,
    'a no-hit take must not report perfect timing or a trend');
  assert.equal(await emptyTiming.getByRole('meter').count(), 0, 'empty timing must not draw misleading meters');

  // Finish genuine keyboard takes at known offsets. The probe observes the
  // same judges drawn by the stage; scores and timing samples are never seeded.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole('button', { name: 'Reset set', exact: true }).click();
  await page.getByRole('button', { name: /^Open Stage\b/ }).click();
  await page.getByRole('combobox', { name: /DIFFICULTY/ }).selectOption('standard');
  await page.getByRole('combobox', { name: /TEMPO/ }).selectOption('1');
  const completeTimingTake = async (offsetsByPart, replay = false) => {
    await page.evaluate(() => {
      const p = window.sessionProbe;
      p.time = -1;
      p.beforeTimingJudge = p.live.judges.get('keys');
    });
    await (replay ? page.getByRole('button', { name: 'Play again', exact: true }) : start).click();
    await page.waitForFunction(() => {
      const p = window.sessionProbe;
      return p.audio.running && p.live.status === 'playing' && p.live.judges.get('keys') !== p.beforeTimingJudge;
    });
    const offsets = await page.evaluate(async (offsetsByPart) => {
      const { KEYS } = await import('/src/lib/midi-stage/engine.ts');
      const p = window.sessionProbe;
      const events = [];
      for (const [id, milliseconds] of Object.entries(offsetsByPart)) {
        const judge = p.live.judges.get(id);
        if (!judge || judge.stats.offsets.length) throw Error(`New ${id} take must start with empty timing samples`);
        if (judge.notes.length < milliseconds.length) throw Error(`Timing fixture needs more ${id} notes`);
        for (const [index, ms] of milliseconds.entries()) {
          const note = judge.notes[index];
          events.push({ id, note, time: note.time + ms * judge.speed / 1000 });
        }
      }
      events.sort((a, b) => a.time - b.time);
      for (const { id, note, time } of events) {
        p.time = time;
        const code = KEYS[id][note.lane];
        document.body.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
        document.body.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
        if (note.state !== 1) throw Error(`Timing fixture failed to hit ${id} note at ${note.time}`);
      }
      const captured = Object.fromEntries([...p.live.judges].map(([id, judge]) => [id, [...judge.stats.offsets]]));
      p.time = p.audio.song.duration + 2;
      return captured;
    }, offsetsByPart);
    for (const [id, expected] of Object.entries(offsetsByPart)) {
      assert.equal(offsets[id].length, expected.length, `${id} timing must contain only this take's successful hits`);
      for (const [index, ms] of expected.entries()) {
        assert.ok(Math.abs(offsets[id][index] - ms) < 1e-6, `${id} timing must use real milliseconds at the selected tempo`);
      }
    }
    await page.getByText('SET COMPLETE', { exact: true }).waitFor();
    await frames();
  };
  const timingPart = (id) => page.locator(`.session-timing-part[data-part="${id}"]`);
  await completeTimingTake({ keys: [-50, -50, -50, -50, -50, -50, 0, 0] });
  assert.match(await page.locator('.session-run-context').innerText(), /Standard · 100% tempo · Keys/);
  assert.match(await timingPart('keys').innerText(), /Mostly early/);
  assert.match(await timingPart('keys').innerText(), /8 recent hits · 6 early · 2 near centre · 0 late/);
  for (const [band, count] of [['early', 6], ['near centre', 2], ['late', 0]]) {
    const meter = page.getByRole('meter', { name: `Keys ${band} hits`, exact: true });
    assert.equal(await meter.getAttribute('value'), String(count));
    assert.equal(await meter.getAttribute('max'), '8');
    assert.equal(await meter.getAttribute('aria-valuetext'), `${count} of 8 recent successful hits`);
  }
  assert.equal(await page.locator('.session-timing-part').count(), 1, 'solo results must contain only the active part');
  await assertResultsFocus();
  await screenshot('session-timing-early.png');

  await completeTimingTake({ keys: [50, 50, 50, 50, 50, 50, 0, 0] }, true);
  assert.match(await timingPart('keys').innerText(), /Mostly late/);
  assert.match(await timingPart('keys').innerText(), /8 recent hits · 0 early · 2 near centre · 6 late/,
    'a replay must replace the previous early trend rather than pool both takes');

  // Perfect grading has a wider window than the coaching target. An all-hit
  // short chart must not pair mixed timing advice with "raise the difficulty".
  await page.getByRole('button', { name: 'Import songs', exact: true }).click();
  const timingLibrary = page.getByRole('dialog', { name: 'Your songs', exact: true });
  await timingLibrary.getByLabel('Choose song file', { exact: true }).setInputFiles({
    name: 'timing-practice.midistage.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      schema: 'midi-stage-chart', version: 1, id: 'timing-practice', title: 'Timing practice', bpm: 120, duration: 10,
      parts: ['drums', 'keys', 'guitar', 'bass'].map((type) => ({ type,
        notes: type === 'keys' ? Array.from({ length: 8 }, (_, i) => ({ time: i + 1, duration: 0.1, pitch: 60, velocity: 100 })) : [],
      })),
    })),
  });
  await timingLibrary.getByRole('button', { name: 'Add to setlist', exact: true }).click();
  await timingLibrary.waitFor({ state: 'hidden' });
  await completeTimingTake({ keys: [-30, 30, -30, 30, -30, 30, -30, 30] });
  assert.match(await timingPart('keys').innerText(), /Mixed timing/);
  assert.match(await page.locator('.session-practice-tip').innerText(), /Every note earned Perfect/);
  assert.doesNotMatch(await page.locator('.session-practice-tip').innerText(), /raise the difficulty/);

  await page.getByRole('button', { name: 'Reset set', exact: true }).click();
  await page.getByRole('button', { name: /^Open Stage\b/ }).click();
  await page.getByRole('combobox', { name: /DIFFICULTY/ }).selectOption('expert');
  await page.getByRole('combobox', { name: /TEMPO/ }).selectOption('0.75');
  for (const label of ['Drums', 'Guitar', 'Bass']) {
    await setlist.getByRole('button', { name: new RegExp(`^${label}\\s+OFF$`) }).click();
  }
  await completeTimingTake({
    keys: Array(8).fill(-25),
    guitar: Array(8).fill(25),
    drums: Array(8).fill(0),
    bass: [-50, 50, -50, 50, -50, 50, -50, 50],
  });
  const context = await page.locator('.session-run-context').innerText();
  assert.match(context, /Expert · 75% tempo/);
  for (const label of ['Drums', 'Keys', 'Guitar', 'Bass']) assert.ok(context.includes(label));
  assert.equal(await page.locator('.session-timing-part').count(), 4);
  assert.match(await timingPart('keys').innerText(), /Mostly early/);
  assert.match(await timingPart('keys').innerText(), /8 recent hits · 8 early · 0 near centre · 0 late/);
  assert.match(await timingPart('guitar').innerText(), /Mostly late/);
  assert.match(await timingPart('guitar').innerText(), /8 recent hits · 0 early · 0 near centre · 8 late/,
    'opposite band timing trends must remain distinct at slower tempos');
  assert.match(await timingPart('drums').innerText(), /Near the centre/);
  assert.match(await timingPart('bass').innerText(), /Mixed timing/,
    'opposing early and late hits must not cancel into an on-time takeaway');
  await assertResultsFocus();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
  await screenshot('session-timing-band.png');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-session-overlay="results"] h2').focus();
  await assertResultsFocus();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false,
    'four-part timing and run context must fit mobile results without horizontal overflow');
  assert.equal(await page.getByRole('button', { name: 'Play again', exact: true }).isEnabled(), true);
  await screenshot('session-timing-band-mobile.png');
  assert.deepEqual(errors, []);
  console.log('PASS: ready clock; duplicate/cancelled start; count-in input and resumed audible beats; native button keys; hit/hold through volume and pause; finish/save; results focus and keyboard actions; chart reset; first rehearsal; focus-loss pause/release; autoplay never saves or coaches; room pauses; mobile setlist and results discovery; per-part early/late/centred/mixed timing; replay clears samples; empty/few-hit coaching; tempo-normalized timing and run context; desktop/mobile four-part results');
} finally {
  await browser.close();
}
