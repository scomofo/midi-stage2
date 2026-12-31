#!/usr/bin/env node
// Drive Open Stage through the desktop keyboard path. Only song time is
// controlled; the judgments, band, audience and stage camera are the real ones.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { checkedUrl } from './browser-guard.mjs';
import { checkBandSound } from './band-sound.mjs';

const url = checkedUrl(new URL('/studio', process.argv[2] || 'http://127.0.0.1:8082').href);
const output = process.env.SESSION_SCREENSHOT_DIR ? resolve(process.env.SESSION_SCREENSHOT_DIR) : null;
if (output) {
  assert.ok(output === '/workspace/screenshots' || output.startsWith('/workspace/screenshots/'));
  await mkdir(output, { recursive: true });
}

async function observeConcert() {
  // Import the same modules as the live app, including any Vite version suffix.
  const loaded = (path) => performance.getEntriesByType('resource')
    .find(entry => entry.name.startsWith(location.origin + path))?.name ?? path;
  const { AudioEngine } = await import(loaded('/src/lib/midi-stage/audio.ts'));
  const { StageRenderer } = await import(loaded('/src/lib/midi-stage/renderer.ts'));
  const { KEYS } = await import(loaded('/src/lib/midi-stage/engine.ts'));
  const probe = window.concert = { t: -1, StageRenderer };
  AudioEngine.prototype.songAt = function () {
    probe.audio = this;
    return probe.t;
  };
  const cheer = AudioEngine.prototype.crowdCheer;
  AudioEngine.prototype.crowdCheer = function (...args) {
    cheer.apply(this, args);
    if (this.audience && this.activeCrowd?.voice.source.buffer === this.audience) probe.heardApplause = true;
  };
  const draw = StageRenderer.prototype.draw;
  StageRenderer.prototype.draw = function (state) {
    draw.call(this, state);
    if (this.canvas.matches('.stage-canvas')) probe.frame = state;
  };
  probe.playThrough = (end) => {
    const start = probe.t;
    const events = [];
    for (const [id, judge] of probe.frame.judges) {
      // The three successful grades should all reach their own performer.
      const lag = id === 'guitar' ? 0.125 : id === 'bass' ? 0.0625 : 0;
      for (const note of judge.notes) {
        if (note.time > end) break;
        const code = KEYS[id][note.lane];
        events.push({ time: note.time + lag, type: 'keydown', code });
        events.push({ time: note.time + lag + note.duration, type: 'keyup', code });
      }
    }
    for (const event of events.sort((a, b) => a.time - b.time)) {
      if (event.time <= start || event.time > end) continue;
      probe.t = event.time;
      document.body.dispatchEvent(new KeyboardEvent(event.type, { code: event.code, bubbles: true }));
    }
    probe.t = end;
  };
}

async function checkCanvas() {
  const { StageRenderer, frame } = window.concert;
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:1440px;height:790px;visibility:hidden';
  document.body.append(canvas);
  const renderer = new StageRenderer(canvas);
  renderer.resize();
  await renderer.bandAtlas.ready;
  if (!renderer.bandAtlas.image) throw Error('Performer artwork failed to decode');
  const { ctx } = renderer;
  // Isolate the song-driven camera from transient punch, shake and hit flashes.
  const scene = { ...frame, t: 5, now: 10, bloom: 0, trauma: 0, music: undefined, crowdReaction: null,
    particles: [], flashes: [], callouts: [], pressed: new Map() };
  let camera, feature, targets, wallPlane, lipPlane;
  const drawImage = ctx.drawImage;
  ctx.drawImage = function (image, ...args) {
    if (image === renderer.clubArt) wallPlane = ctx.getTransform();
    if (image === renderer.apron) lipPlane = ctx.getTransform();
    return drawImage.call(this, image, ...args);
  };
  const paintBand = renderer.paintBand;
  renderer.paintBand = function (state) {
    camera = ctx.getTransform();
    feature = state.feature;
    return paintBand.call(this, state);
  };
  const paintHighways = renderer.paintHighways;
  renderer.paintHighways = function (state) {
    if (!ctx.getTransform().isIdentity) throw Error('Camera transform reached the highways');
    return paintHighways.call(this, state);
  };
  function render(changes = {}) {
    camera = wallPlane = lipPlane = null;
    renderer.draw({ ...scene, ...changes });
    const points = [];
    for (const [id, judge] of scene.judges) {
      for (let lane = 0; lane < judge.lanes.length; lane++) {
        const { x, y } = renderer.geom.get(id).point(lane + 0.5, 1);
        const hit = renderer.hitTest(x, y);
        if (hit?.player.id !== id || hit.lane !== lane) throw Error('Camera broke pointer input on ' + id);
        points.push([x, y]);
      }
    }
    targets ??= JSON.stringify(points);
    if (targets !== JSON.stringify(points)) throw Error('Strike positions changed with the camera');
    if (!camera) throw Error('Expected the band to be drawn');
    return camera;
  }
  const moving = render();
  if (!(wallPlane?.a > 1 && wallPlane.a < moving.a && lipPlane?.a > moving.a)) {
    throw Error('Expected a slower wall and faster stage lip during the camera push');
  }
  const depth = () => [wallPlane, lipPlane].join('/');
  const planes = depth();
  if (feature?.id !== 'keys' || !(feature.amount > 0)) throw Error('Intro did not feature the keyboard player');
  if (moving.isIdentity || render({ t: 6 }).toString() === moving.toString()) throw Error('Camera never moved');
  if (render({ status: 'paused', now: 100 }).toString() !== moving.toString()) throw Error('Camera drifted on pause');
  if (depth() !== planes) throw Error('Stage depth drifted on pause');
  for (const changes of [{ feel: { ...scene.feel, camera: false } }, { t: -1 }, { status: 'ready' },
    { tour: false }, { reduced: true }, { feel: { ...scene.feel, preset: 'calm' } }]) {
    if (!render(changes).isIdentity) throw Error('Camera moved when parked: ' + JSON.stringify(changes));
    if (changes.tour !== false && (!wallPlane?.isIdentity || !lipPlane?.isIdentity)) throw Error('Depth moved while parked');
  }

  const atlas = renderer.bandAtlas.image;
  const rim = renderer.rim;
  const exposed = rim.texture(atlas, 'neon-club', 1);
  if (!exposed || exposed === atlas || rim.texture(atlas, 'neon-club', 1) !== exposed) throw Error('Missing cached rim light');
  if (new rim.constructor().texture(atlas, 'neon-club', 1) !== exposed) throw Error('Film recreated matching rim light');
  if (rim.texture(atlas, 'neon-club', 0) || rim.texture(atlas, 'music-hall', 1) === exposed) throw Error('Stale rim light');

  // The intro features keys, the top-left atlas cell. Only count that
  // musician, regardless of how the other players' legs are articulated.
  let portraits = 0;
  ctx.drawImage = function (image, ...args) {
    if (image === atlas && args[0] === 0 && args[1] === 0) portraits++;
    return drawImage.call(this, image, ...args);
  };
  const wall = (id, expected, changes = {}) => {
    portraits = 0;
    render({ activeVenue: { ...scene.activeVenue, id }, ...changes });
    if (portraits !== (expected ? 2 : 1)) throw Error('Unexpected keyboard portraits in ' + id + ': ' + portraits);
  };
  wall('garage', false);
  wall('amphitheater', true);
  wall('world-arena', true);
  wall('world-arena', true, { status: 'paused' });
  wall('world-arena', false, { feel: { ...scene.feel, lights: 0 } });
  wall('world-arena', false, { feel: { ...scene.feel, camera: false } });
  wall('world-arena', false, { reduced: true });
  wall('world-arena', false, { t: 35 });
  ctx.drawImage = drawImage;

  // Inspect each layer without the changing highway, camera or ambient lights
  // being able to pass as a performer playing or a fan joining in.
  render();
  const layer = (method, changes) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    renderer[method]({ ...scene, ...changes });
    return new Uint32Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
  };
  const equal = (a, b) => a.every((pixel, i) => pixel === b[i]);
  const resting = layer('paintBand', { strikes: {} });
  for (const [id, strike] of Object.entries(frame.strikes)) {
    const strikes = { [id]: { ...strike, time: scene.t - 0.05 } };
    const playing = layer('paintBand', { strikes });
    if (equal(resting, playing)) throw Error(id + ' did not respond to its strike');
    if (!equal(playing, layer('paintBand', { strikes, status: 'paused', now: 123 }))) {
      throw Error(id + ' pose drifted on pause');
    }
  }
  const audience = layer('paintCrowd', {});
  if (equal(audience, layer('paintCrowd', { applause: undefined }))) throw Error('Applause never reached the crowd');
  if (!equal(audience, layer('paintCrowd', { status: 'paused', now: 123 }))) throw Error('Crowd drifted on pause');
  // Force a slow presentation clock independently of song time. Every
  // callback still has to redraw the native note lanes, even on a reused
  // stage frame. The checks above already established their hit locations.
  const size = [canvas.width, canvas.height].join();
  const automatic = { ...scene.feel, quality: 'auto' };
  const performanceMode = { ...scene.feel, quality: 'performance' };
  let rooms = 0, highways = 0;
  renderer.paintBand = function (...args) {
    rooms++;
    return paintBand.apply(this, args);
  };
  renderer.paintHighways = function (state) {
    if (this.ctx !== ctx || !ctx.getTransform().isIdentity) throw Error('Downsampled note highway');
    highways++;
    return paintHighways.call(this, state);
  };
  const paint = (stamp, feel, t = 5 + stamp / 1000, changes = {}) => {
    renderer.draw({ ...scene, frameStamp: stamp, t, feel, ...changes });
    const points = [];
    for (const [id, judge] of scene.judges) {
      for (let lane = 0; lane < judge.lanes.length; lane++) {
        const { x, y } = renderer.geom.get(id).point(lane + .5, 1);
        const hit = renderer.hitTest(x, y);
        if (hit?.player.id !== id || hit.lane !== lane) throw Error('Stage quality changed a lane');
        points.push([x, y]);
      }
    }
    if (targets !== JSON.stringify(points) || [canvas.width, canvas.height].join() !== size) {
      throw Error('Stage quality changed the projection');
    }
  };
  for (let i = 0; i <= 10; i++) paint(i * 40, automatic);
  if (renderer.stageQuality !== 'performance' || !(renderer.stageLayer.canvas.width < canvas.width)) {
    throw Error('Sustained slow frames did not reduce stage resolution');
  }
  paint(500, performanceMode);
  if (rooms !== 12 || highways !== 12) throw Error('Missing room or lane on a slow frame');
  paint(516, performanceMode);
  if (rooms !== 12 || highways !== 13) throw Error('Cached frame stopped the highway');
  paint(521, performanceMode, 4);
  paint(525, performanceMode, 4.004, { overdriveActive: true });
  paint(527, performanceMode, 4.006, { status: 'paused' });
  if (rooms !== 15) throw Error('Stage missed a seek, boost or pause');
  paint(530, { ...scene.feel, quality: 'full' });
  if (renderer.stageQuality !== 'full' || rooms !== 16 || highways !== 17) throw Error('Full quality did not return');
  // Check a full pressure/recovery cycle. Neither compact backdrop may
  // destroy the sharp deck, while a real layout change must invalidate it.
  const decks = renderer.decks.map(slot => slot.image);
  if (decks.length !== 4 || renderer.resize()) throw Error('Duplicate resize cleared an active stage');
  for (let i = 0; i <= 6; i++) paint(600 + i * 40, performanceMode);
  if (renderer.stageLayer.canvas.width !== 640 || renderer.clubArt.width !== 800) {
    throw Error('Repeated slow frames did not lower scenery cost');
  }
  if (!decks.every((image, i) => image === renderer.decks[i].image)) throw Error('Rebuilt a matching deck');
  const loaded = renderer.decks[0].key;
  paint(900, { ...performanceMode, highContrast: !performanceMode.highContrast });
  if (renderer.decks[0].key === loaded) throw Error('Contrast change kept stale lane art');
  paint(960, { ...scene.feel, quality: 'full' });
  if (renderer.clubArt.width !== canvas.width) throw Error('Did not restore full stage art');
  canvas.style.width = '1200px';
  if (!renderer.resize() || renderer.decks.length) throw Error('Real resize kept stale deck geometry');
  canvas.remove();
}

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-accelerated-2d-canvas'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (msg.type() !== 'error') return;
    if (msg.location().url === 'https://grok.com/grok-app-builder/extensions.js' &&
      msg.text().startsWith('Failed to load resource:')) return;
    errors.push(msg.text());
  });
  await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(2000);
    localStorage.setItem('midi-stage/session-preferences', JSON.stringify({
      songId: 'open-stage', enabledPlayers: ['keys', 'bass', 'guitar', 'drums'],
    }));
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const room = button('The room');
  const camera = page.getByRole('checkbox', { name: 'Concert camera', exact: true });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.locator('.pad').first().waitFor();
  await room.click();
  assert.ok(await camera.isChecked(), 'concert camera defaults on');
  const quality = page.getByRole('radiogroup', { name: 'Graphics quality' });
  assert.ok(await quality.getByRole('radio', { name: 'Auto' }).isChecked());
  await quality.getByRole('radio', { name: 'Performance' }).check();
  await camera.uncheck();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('midi-stage-feel'))?.camera === false);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.pad').first().waitFor();
  await page.evaluate(observeConcert);
  await page.waitForFunction(() => window.concert.frame?.status === 'ready');
  assert.equal(await page.evaluate(() => window.concert.frame.feel.camera), false);
  await room.click();
  assert.ok(!await camera.isChecked(), 'camera preference must survive reload');
  assert.ok(await quality.getByRole('radio', { name: 'Performance' }).isChecked(), 'quality must survive reload');
  await quality.getByRole('radio', { name: 'Auto' }).check();
  await camera.check();
  await page.waitForFunction(() => window.concert.frame.feel.camera === true);
  if (output) await page.screenshot({ path: join(output, 'concert-room.png') });
  await page.keyboard.press('Escape');

  const status = value => page.waitForFunction(value => window.concert.frame.status === value, value);
  const snapshot = () => page.evaluate(() => {
    const { strikes = {}, applause, t } = window.concert.frame;
    return { t, strikes, applause };
  });
  const play = async end => {
    await page.evaluate(end => window.concert.playThrough(end), end);
    await page.waitForFunction(end => window.concert.frame.t === end, end);
    return snapshot();
  };
  const level = data => data.applause?.level ?? 0;
  await button('Start set').first().click();
  await status('playing');
  await page.keyboard.press('a');
  const countIn = await snapshot();
  assert.equal(countIn.t, -1);
  assert.deepEqual(countIn.strikes, {});
  assert.equal(level(countIn), 0);
  const opening = await play(0.04);
  await page.waitForFunction(() => window.concert.audio?.audience?.numberOfChannels === 2);
  assert.equal(opening.strikes.keys.count, 1, 'a triad is one gesture');
  assert.equal(opening.strikes.drums.count, 1, 'a simultaneous crash and kick are one gesture');
  assert.equal(opening.strikes.keys.pitches.length, 3, 'each chord tone reaches the hand animation');
  assert.ok(opening.strikes.drums.pitches.includes(36), 'the kick pedal moves during a crash');
  const live = await play(5.125);
  assert.ok(await page.evaluate(() => window.concert.heardApplause), 'a clean phrase should play the decoded stereo audience');
  assert.ok(level(live) > level(opening), 'a clean run should build applause');
  assert.ok(Math.abs(live.applause.side) <= 1 && live.applause.lift > 0);
  assert.deepEqual(Object.keys(live.strikes).sort(), ['bass', 'drums', 'guitar', 'keys']);
  await page.evaluate(() => {
    const { judges, strikes, t } = window.concert.frame;
    for (const [id, judge] of judges) {
      const played = judge.notes.filter(note => note.time <= t);
      const strike = strikes[id];
      const grade = id === 'guitar' ? 'good' : id === 'bass' ? 'great' : 'perfect';
      if (judge.stats[grade] !== played.length || judge.stats.extra || judge.stats.holdBreaks ||
          strike.count !== new Set(played.map(note => note.time)).size ||
          strike.grade !== grade || strike.time !== played.at(-1).hitAt ||
          !played.some(n => n.hitAt === strike.time && n.lane === strike.lane && n.pitch === strike.pitch)) {
        throw Error('Latest gesture does not match the scored part: ' + id);
      }
    }
  });
  if (output) await page.screenshot({ path: join(output, 'concert-full-band.png') });
  await page.evaluate(checkCanvas);
  await button('Pause').click();
  await status('paused');
  assert.deepEqual(await snapshot(), live, 'pause must preserve the performance');
  await button('Resume set').click();
  await status('playing');
  assert.deepEqual(await snapshot(), live, 'resume must keep the same song position');
  await page.keyboard.press('g'); // No tom on the opening pattern.
  const extra = await play(5.14);
  assert.deepEqual(extra.strikes, live.strikes, 'an extra press cannot replace the latest strike');
  assert.ok(level(extra) < level(live) * 0.9, 'an extra press should cool the crowd');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => window.concert.frame.reduced);
  assert.equal(level(await play(6.30)), 0, 'reduced motion parks applause');
  await button('Reset set').click();
  await status('ready');
  assert.deepEqual((await snapshot()).strikes, {});
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.waitForFunction(() => !window.concert.frame.reduced);
  await button('Watch the house').click();
  await status('playing');
  await page.waitForFunction(() => window.concert.frame.demo && window.concert.frame.t > 6);
  const demo = await snapshot();
  assert.equal(demo.strikes.keys.grade, 'perfect', 'the house band plays in demo');
  assert.equal(level(demo), 0, 'demo cannot earn applause');
  assert.deepEqual(errors, []);
  await page.close();
  const soundPage = await browser.newPage();
  await soundPage.goto(new URL('/art/venues/garage.jpg', url).href);
  await checkBandSound(soundPage);
  console.log('Concert passed: band dynamics, kit, room audio, four live parts, stereo applause, video walls, pause, demo, reduced motion, saved camera and fixed lane targets.');
} finally {
  await browser.close();
}
