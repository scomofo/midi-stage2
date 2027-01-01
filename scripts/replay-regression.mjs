#!/usr/bin/env node
// Score a deliberately imperfect take through the Studio keyboard path. Only
// the live take and demo use a controlled clock. Replay uses real Web Audio.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { checkedUrl } from './browser-guard.mjs';

const url = checkedUrl(new URL('/studio', process.argv[2] || 'http://127.0.0.1:8082').href);
const output = process.env.SESSION_SCREENSHOT_DIR ? resolve(process.env.SESSION_SCREENSHOT_DIR) : null;
if (output) {
  assert.ok(output === '/workspace/screenshots' || output.startsWith('/workspace/screenshots/'));
  await mkdir(output, { recursive: true });
}

// Draw through the real browser path. A correctly solved tip can still
// appear to go through a wrist if the shaft is on the wrong layer.
async function inspectGrips() {
  const { makeDrumGrip, paintDrumGrip } = await import('/src/lib/midi-stage/drum-grip.ts');
  const { DrumPerformance } = await import('/src/lib/midi-stage/drum-performance.ts');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 144;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const grip = { ...makeDrumGrip(ctx), wood: '#00ff00' };
  const draw = (a, hand, flip, art = grip) => {
    ctx.resetTransform();
    ctx.clearRect(0, 0, 144, 144);
    ctx.translate(72, 72);
    ctx.scale(2, flip ? -2 : 2);
    ctx.translate(-a.dx, -a.dy);
    paintDrumGrip(ctx, art, a, hand);
    return ctx.getImageData(0, 0, 144, 144).data;
  };
  for (let i = -25; i <= 100; i++) {
    const drums = new DrumPerformance();
    [42, 38, 48, 41, 49, 51].forEach((pitch, j) => drums.note(i / 100 - j * .13, pitch, j, 1, .95));
    for (const [hand, a] of drums.pose(.04, 1, 0, 4, -.6).entries()) {
      const pixels = draw(a, hand, false);
      for (const [x, y] of [[0, 0], [a.wx - a.dx, a.wy - a.dy]]) {
        const k = 4 * (Math.round(72 + 2 * y) * 144 + Math.round(72 + 2 * x));
        if (pixels[k + 1] > pixels[k] || pixels[k + 3] < 250) throw Error(`Exposed shaft or gap, hand ${hand} at ${i * 10} ms`);
      }
    }
  }
  // The thumb used to fade completely on the outside reach. Measure
  // its visible nail against the same pose without that highlight.
  const withoutNail = { ...grip, nail: new Path2D() };
  for (const pitch of [38, 42, 49, 51]) {
    const drums = new DrumPerformance();
    drums.note(0, pitch, 1, 1, 1);
    for (const time of [-.11, 0, .06]) {
      for (const [hand, pose] of drums.pose(time, 0).entries()) {
        const withThumb = draw(pose, hand, false);
        const plain = draw(pose, hand, false, withoutNail);
        let visible = 0;
        for (let k = 1; k < plain.length; k += 4) {
          if (Math.abs(withThumb[k] - plain[k]) > 10) visible++;
        }
        if (visible < 20) throw Error(`Thumb lost on hand ${hand} at ${time}s for pitch ${pitch} (${visible} pixels)`);
      }
    }
  }
  // A signed scale used to flatten the index at the centre of the turn.
  // Check the painted finger at and around that crossing on both hands.
  const withoutIndex = { ...grip, index: new Path2D() };
  for (const [hand, arm] of new DrumPerformance().pose(0, 0).entries()) {
    for (const outside of [.4, .5, .6]) {
      const pose = { ...arm, outside };
      const all = draw(pose, hand, false);
      const rest = draw(pose, hand, false, withoutIndex);
      let visible = 0;
      for (let k = 1; k < all.length; k += 4) {
        if (Math.abs(all[k] - rest[k]) > 10) visible++;
      }
      if (visible < 40) throw Error(`Index lost on hand ${hand} during turn at ${outside}`);
    }
  }
  // Isolate the left stick's pivot at the crash. The tip should swing
  // freely while the back of the hand stays with the forearm.
  const crash = new DrumPerformance();
  crash.note(0, 49, 1, 1, 1);
  const left = crash.pose(0, 0)[1];
  const down = draw(left, 1, false);
  const up = draw({ ...left, angle: left.angle - Math.PI / 3 }, 1, false);
  let knuckles = 0, shaft = 0;
  for (let y = 0; y < 144; y++) for (let x = 0; x < 144; x++) {
    const k = 4 * (y * 144 + x);
    const distance = Math.hypot(x - 72, y - 72);
    if (distance < 22 && Math.abs(down[k] - up[k]) > 12) knuckles++;
    if (distance > 42 && Math.abs(down[k + 3] - up[k + 3]) > 128) shaft++;
  }
  if (knuckles > 20 || shaft < 100) throw Error(`Crash pivot moved ${knuckles} hand pixels and ${shaft} shaft pixels`);

  // Give the left and right hands exactly reflected poses. Compare
  // the ink over the handle, excluding the wood's lighting at the ends.
  const a = new DrumPerformance().pose(0, 0)[0];
  const one = draw(a, 0, false);
  const other = draw({ ...a, dy: -a.dy, wy: -a.wy, angle: -a.angle, palm: -a.palm }, 1, true);
  let changed = 0;
  for (let y = 50; y < 94; y++) for (let x = 50; x < 94; x++) {
    const k = 4 * (y * 144 + x);
    if (Math.abs(one[k] - other[k]) > 12) changed++;
  }
  if (changed > 20) throw Error(`Thumb and finger placement did not mirror across the grips (${changed} pixels)`);
}

async function observeStudio() {
  const loaded = path => performance.getEntriesByType('resource')
    .find(entry => entry.name.startsWith(location.origin + path))?.name ?? path;
  const { AudioEngine } = await import(loaded('/src/lib/midi-stage/audio.ts'));
  const { KEYS } = await import(loaded('/src/lib/midi-stage/engine.ts'));
  const { StageRenderer } = await import(loaded('/src/lib/midi-stage/renderer.ts'));
  const probe = window.replayCheck = { highways: 0 };
  const draw = StageRenderer.prototype.draw;
  StageRenderer.prototype.draw = function (state) {
    draw.call(this, state);
    if (this.canvas.matches('.stage-canvas')) probe.live = state;
  };
  const drawReplay = StageRenderer.prototype.drawReplay;
  StageRenderer.prototype.drawReplay = function (state) {
    drawReplay.call(this, state);
    probe.frame = { t: state.t, status: state.status, keys: state.strikes?.keys, ovation: state.ovation, pit: state.crowdView };
  };
  const highways = StageRenderer.prototype.paintHighways;
  StageRenderer.prototype.paintHighways = function (...args) {
    if (this.canvas.matches('.replay-canvas')) probe.highways++;
    return highways.apply(this, args);
  };
  // Arm one start, then immediately restore begin. Never replace a replay
  // engine's clock, even if the viewer creates several engines while seeking.
  const begin = AudioEngine.prototype.begin;
  probe.arm = () => {
    probe.time = -1;
    AudioEngine.prototype.begin = function (...args) {
      AudioEngine.prototype.begin = begin;
      probe.audio = this;
      this.songAt = () => probe.time;
      return begin.apply(this, args);
    };
  };
  probe.playChorus = () => {
    const judge = probe.live.judges.get('keys');
    const events = [];
    // A delayed entrance in the middle of the song distinguishes a captured
    // performance from a fresh autoplay run, even after a seek or reload.
    for (const note of judge.notes) {
      if (note.time < 30 || note.time >= 45) continue;
      const code = KEYS.keys[note.lane];
      // Four centred chords, then let the rest of the chorus run late.
      events.push({ type: 'keydown', time: note.time + (note.time < 35 ? 0 : 0.0625), code });
      events.push({ type: 'keyup', time: note.time + note.duration, code });
    }
    for (const { type, time, code } of events.sort((a, b) => a.time - b.time)) {
      probe.time = time;
      document.body.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
    }
    const hit = judge.notes.find(note => note.time === 36.25);
    if (!judge.stats.miss || judge.stats.great < 20 || hit?.grade !== 'great') throw Error('Expected a late chorus and a missed intro');
    return { score: judge.stats.score, hitAt: hit.hitAt };
  };
}

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-accelerated-2d-canvas'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(60_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (msg.type() !== 'error') return;
    if (msg.location().url === 'https://grok.com/grok-app-builder/extensions.js' &&
        msg.text().startsWith('Failed to load resource:')) return;
    errors.push(msg.text());
  });
  await page.addInitScript(() => performance.setResourceTimingBufferSize(2000));
  const load = async () => {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.locator('.pad').first().waitFor();
    await page.evaluate(observeStudio);
    await page.waitForFunction(() => window.replayCheck.live?.status === 'ready');
  };
  const button = name => page.getByRole('button', { name, exact: true });
  const results = page.locator('[data-session-overlay="results"]');
  const viewer = page.getByRole('dialog', { name: 'Concert replay', exact: true });
  const canvas = viewer.locator('.replay-canvas');
  const position = viewer.getByRole('slider', { name: 'Replay position' });
  const progress = () => page.evaluate(() => Object.fromEntries(Object.keys(localStorage)
    .filter(k => k === 'midi-stage-career-v1' || k.startsWith('midi-stage-best/'))
    .map(k => [k, localStorage.getItem(k)])));
  const frame = () => page.evaluate(() => window.replayCheck.frame);
  // Wake the fading controls by moving the pointer onto the target. A
  // stationary pointer elsewhere in the film can let the deck fade again.
  const clickDuringPlayback = async name => {
    const control = button(name);
    await control.waitFor();
    const box = await control.boundingBox();
    assert.ok(box);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await control.click();
  };
  const finish = async demo => {
    await page.evaluate(() => window.replayCheck.arm());
    await button(demo ? 'Watch the house' : 'Start set').first().click();
    await page.waitForFunction(() => window.replayCheck.live.status === 'playing');
    const played = demo ? null : await page.evaluate(() => window.replayCheck.playChorus());
    await page.evaluate(() => {
      const probe = window.replayCheck;
      probe.time = probe.live.song.duration + 1;
    });
    await results.waitFor();
    await page.evaluate(() => { delete window.replayCheck.audio.songAt; });
    return played;
  };
  const openPaused = async name => {
    await button(name).click();
    await canvas.waitFor();
    await page.waitForFunction(() => window.replayCheck.frame?.status === 'playing' && window.replayCheck.frame.t > 0);
    await clickDuringPlayback('Pause replay');
    await button('Resume replay').waitFor();
    await page.waitForFunction(() => window.replayCheck.frame?.status === 'paused');
  };
  const seek = async time => {
    await position.fill(String(time));
    await page.waitForFunction(t => Math.abs(window.replayCheck.frame.t - t) < 0.1, time);
    return frame();
  };
  const verifyChorus = async hitAt => {
    const { keys, status } = await seek(36.5);
    assert.equal(status, 'paused');
    assert.equal(keys?.grade, 'great');
    assert.equal(keys.pitches?.length, 3, 'A replayed chord should include all three keys');
    assert.ok(Math.abs(keys.time - hitAt) < 0.005, 'Replay must preserve the actual attack time');
    assert.equal(await page.evaluate(() => window.replayCheck.highways), 0, 'Gameplay lanes entered the concert view');
    const painted = await canvas.evaluate(source => {
      const thumbnail = document.createElement('canvas');
      const ctx = thumbnail.getContext('2d');
      ctx.drawImage(source, 0, 0, 64, 36);
      return new Set(new Uint32Array(ctx.getImageData(0, 0, 64, 36).data.buffer)).size;
    });
    assert.ok(painted > 32, 'The replay canvas is blank');
  };

  await load();
  await page.evaluate(inspectGrips);
  assert.equal(await button('Watch best take').count(), 0);
  const played = await finish(false);
  await results.getByText('Best take saved on this device.', { exact: true }).waitFor();
  const score = await results.locator('.session-score').innerText();
  const saved = await progress();
  assert.ok(played.score > 0 && Object.values(saved).includes(String(played.score)));
  assert.equal(Number(score.replace(/\D/g, '')), played.score);
  if (output) await page.screenshot({ path: join(output, 'replay-results.png') });

  await openPaused('Watch performance');
  const view = button('Crowd view');
  const parked = await seek(5);
  const pixels = () => canvas.evaluate(source => {
    const thumbnail = document.createElement('canvas');
    thumbnail.width = 64;
    thumbnail.height = 36;
    const ctx = thumbnail.getContext('2d');
    ctx.drawImage(source, 0, 0, 64, 36);
    return [...new Uint32Array(ctx.getImageData(0, 0, 64, 36).data.buffer)];
  });
  const solo = await pixels();
  await view.click();
  assert.equal(await view.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await frame(), { ...parked, pit: true }, 'Changing lens changed playback');
  assert.notDeepEqual(await pixels(), solo, 'The audience lens did not redraw the paused frame');
  if (output) await page.screenshot({ path: join(output, 'replay-audience.png') });
  await page.keyboard.press('c');
  assert.deepEqual(await frame(), parked);
  assert.deepEqual(await pixels(), solo, 'The original camera did not return to the same pose');
  const lens = page.getByRole('combobox', { name: 'Band camera' });
  await lens.selectOption('drums');
  assert.deepEqual(await frame(), parked, 'The drummer camera must leave the transport and played notes alone');
  const drums = await pixels();
  assert.notDeepEqual(drums, solo);
  if (output) await page.screenshot({ path: join(output, 'replay-drums.png') });
  await view.click();
  assert.equal(await lens.inputValue(), 'crowd');
  await page.keyboard.press('c');
  assert.equal(await lens.inputValue(), 'drums');
  assert.deepEqual(await pixels(), drums, 'Leaving the pit should return to the selected player');
  await lens.selectOption('kit');
  assert.deepEqual(await frame(), parked, 'The full kit lens changed a paused take');
  assert.notDeepEqual(await pixels(), drums, 'The full kit should reveal the pedals below the drum portrait');
  if (output) await page.screenshot({ path: join(output, 'replay-kit.png') });
  await lens.selectOption('band');
  assert.notDeepEqual(await pixels(), drums);
  await lens.selectOption('');
  assert.deepEqual(await pixels(), solo);
  assert.deepEqual(await frame(), parked);
  await view.click();
  await button('Jump to finale').click();
  await page.waitForFunction(() => window.replayCheck.frame.status === 'playing' && window.replayCheck.frame.t >= 86.24);
  const ending = await frame();
  assert.ok(ending.pit && ending.t < 90);
  await clickDuringPlayback('Pause replay');
  await seek(88.75);
  if (output) await page.screenshot({ path: join(output, 'replay-finale.png') });
  await view.click();
  await seek(0);
  await button('Jump to crowd response').click();
  await page.waitForFunction(() => window.replayCheck.frame.t >= 32.8);
  await clickDuringPlayback('Pause replay');
  await button('Resume replay').waitFor();
  assert.equal((await seek(32.5)).ovation, undefined, 'three chords cannot earn four claps');
  const earned = (await seek(34.375)).ovation;
  assert.deepEqual(earned, { id: 'keys', time: 33.75, beats: [34.375, 35, 35.625, 36.25] });
  if (output) await page.screenshot({ path: join(output, 'replay-clap.png') });
  assert.equal((await seek(37)).ovation, undefined);
  assert.deepEqual((await seek(34.375)).ovation, earned, 'rewinding restores the same crowd response');
  await seek(1);
  const frozen = await frame();
  assert.ok(await viewer.evaluate(el => el.contains(document.activeElement)), 'Replay must own keyboard focus');
  await page.keyboard.press('Control+k');
  await page.keyboard.press('Shift+r');
  await page.keyboard.press('a');
  assert.equal(await page.getByRole('dialog', { name: 'Stage finder' }).count(), 0);
  assert.deepEqual(await frame(), frozen, 'The replay must stay parked during unrelated Studio shortcuts');
  assert.equal(await page.evaluate(() => window.replayCheck.audio.running), false, 'Live playback restarted behind the dialog');
  if (output) {
    for (const t of [0, 5, 15, 25]) {
      await seek(t);
      await page.screenshot({ path: join(output, 'replay-shot-' + t + '.png') });
    }
  }
  await button('Jump to highlight').click();
  await page.waitForFunction(() => window.replayCheck.frame.t >= 15);
  assert.ok((await frame()).t < 45, 'The highlight should lead into the played chorus');
  await verifyChorus(played.hitAt);
  if (output) await page.screenshot({ path: join(output, 'replay-highlight.png') });
  assert.equal((await seek(4)).keys, undefined, 'Returning to the missed intro must clear future gestures');
  await button('Resume replay').click();
  await page.waitForFunction(() => window.replayCheck.frame.t > 4.12 && window.replayCheck.frame.status === 'playing');
  await clickDuringPlayback('Restart replay');
  await page.waitForFunction(() => window.replayCheck.frame.t < 2);
  await page.keyboard.press('Escape');
  await viewer.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Watch performance');
  assert.equal(await results.locator('.session-score').innerText(), score);
  assert.ok(await button('Play again').isEnabled());
  assert.deepEqual(await progress(), saved, 'Watching a performance cannot update personal bests or World Tour');

  await button('Play again').click();
  await page.waitForFunction(() => window.replayCheck.live.status === 'playing');
  await button('Reset set').click();
  await page.waitForFunction(() => window.replayCheck.live.status === 'ready');
  await finish(true);
  assert.match(await results.innerText(), /AUTOPLAY/);
  assert.equal(await button('Watch performance').count(), 0, 'Autoplay cannot earn a recording');
  assert.deepEqual(await progress(), saved);

  await load();
  await openPaused('Watch best take');
  assert.deepEqual((await seek(34.375)).ovation, earned, 'the saved performance retains crowd timing');
  await verifyChorus(played.hitAt);
  await button('Mute replay').click();
  await button('Unmute replay').click();
  await seek(Number(await position.getAttribute('max')) - 0.5);
  await button('Resume replay').click();
  await button('Play replay again').waitFor();
  await button('Play replay again').click();
  await page.waitForFunction(() => window.replayCheck.frame.t < 3 && window.replayCheck.frame.status === 'playing');
  await clickDuringPlayback('Close replay');
  await viewer.waitFor({ state: 'hidden' });
  assert.deepEqual(await progress(), saved);
  assert.ok(await button('Start set').first().isEnabled());
  assert.deepEqual(errors, []);
  console.log('Replay passed: played timing, highlight, pause, seek, restart, controls, score isolation, autoplay and best take after reload.');
} finally {
  await browser.close();
}
