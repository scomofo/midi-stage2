#!/usr/bin/env node
// Test World Tour on the real desktop session and replay one chart against each stage.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const url = new URL('/studio', process.argv[2] || 'http://127.0.0.1:8082').href;
const output = process.env.SESSION_SCREENSHOT_DIR ? resolve(process.env.SESSION_SCREENSHOT_DIR) : null;
if (output) {
  assert.ok(output.startsWith('/workspace/screenshots/'));
  await mkdir(output, { recursive: true });
}

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-accelerated-2d-canvas'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(2000);
    // Seed an unlocked career once. A reload must use what the real UI saved.
    const key = 'midi-stage-career-v1';
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      songStars: { 'first-rehearsal': 5, 'open-stage': 5, 'after-hours': 5, 'voltage-run': 5 },
    }));
  });
  const observeStage = async () => {
    await page.locator('.pad').first().waitFor();
    await page.evaluate(async () => {
      // Vite can append a version after a hot update. Patch the module the app loaded.
      const path = '/src/lib/midi-stage/renderer.ts';
      const resource = performance.getEntriesByType('resource').find((item) =>
        item.name.startsWith(location.origin + path));
      const { StageRenderer } = await import(resource?.name ?? path);
      const draw = StageRenderer.prototype.draw;
      StageRenderer.prototype.draw = function (state) {
        draw.call(this, state);
        if (this.canvas.matches('.stage-canvas')) window.liveTour = { state, art: this.clubArt };
      };
    });
    await page.waitForFunction(() => window.liveTour?.art);
  };
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await observeStage();
  assert.equal(await page.evaluate(() => window.liveTour.state.activeVenue.id), 'garage');
  await page.evaluate(() => { window.garage = window.liveTour.art; });
  await page.getByRole('button', { name: 'World Tour Career' }).click();
  const arena = page.getByRole('button', { name: /World Arena Stadium/i });
  await arena.click();
  await page.waitForFunction(() => window.liveTour.state.activeVenue.id === 'world-arena' &&
    window.liveTour.art !== window.garage);
  assert.equal(await arena.getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'The room', exact: true }).click();
  const tour = page.getByRole('checkbox', { name: /Tour scenery/i });
  assert.ok(await tour.isChecked(), 'new installations default to the tour');
  await page.evaluate(() => { window.arena = window.liveTour.art; });
  await tour.uncheck();
  await page.waitForFunction(() => window.liveTour.state.tour === false &&
    window.liveTour.art !== window.arena && JSON.parse(localStorage.getItem('midi-stage-feel'))?.tour === false);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await observeStage();
  await page.waitForFunction(() => window.liveTour.state.tour === false);
  assert.equal(await page.evaluate(() => window.liveTour.state.activeVenue.id), 'world-arena');
  await page.locator('.tour-bill h1', { hasText: 'World Arena Stadium' }).waitFor();
  assert.match(await page.locator('.session-ticket-label').textContent(), /World Arena Stadium/);
  await page.getByRole('button', { name: 'The room', exact: true }).click();
  await tour.check();
  await page.waitForFunction(() => window.liveTour.state.tour !== false);
  await page.keyboard.press('Escape');

  const captures = await page.evaluate(async (save) => {
    const { StageRenderer } = await import('/src/lib/midi-stage/renderer.ts');
    const { defaultPlayers, makeChart, Judge } = await import('/src/lib/midi-stage/engine.ts');
    const { makeOpenStage } = await import('/src/lib/midi-stage/songs.ts');
    const { makeBacklineDrive } = await import('/src/lib/midi-stage/guitar-song.ts');
    const { VENUES } = await import('/src/lib/midi-stage/career.ts');
    const { withPreset } = await import('/src/lib/midi-stage/feel.ts');
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;inset:0;width:1440px;height:790px';
    document.body.append(canvas);
    const renderer = new StageRenderer(canvas);
    renderer.resize();
    await renderer.bandAtlas.ready;
    const { ctx } = renderer;
    const images = {};
    const rooms = new Set();
    const sample = document.createElement('canvas');
    sample.width = 144;
    sample.height = 24;
    let targets, reference;
    const song = makeOpenStage('standard');
    const keys = defaultPlayers().find((player) => player.id === 'keys');
    const state = { song, players: [keys], status: 'playing', tour: true, speed: 1,
      t: 30, now: 10, energy: 0.6, trauma: 1, bloom: 1, combo: 0, demo: false,
      particles: [], flashes: [], callouts: [], pressed: new Map() };

    // hitTest alone cannot detect a camera transform applied after computing lane geometry.
    const paintHighways = renderer.paintHighways;
    renderer.paintHighways = function (frame) {
      if (!ctx.getTransform().isIdentity) throw Error('Camera shake or punch moved the playfield');
      return paintHighways.call(this, frame);
    };
    // Sample above the highway so scrolling notes can never count as stage motion.
    const backdrop = () => new Uint32Array(ctx.getImageData(0, 0, canvas.width, 240).data.buffer);
    for (const activeVenue of VENUES) {
      let cached;
      for (const mode of ['arena', 'calm', 'reduced']) {
        const grades = [];
        const judge = new Judge(makeChart(song, keys, state.t, 40), {
          speed: 1, difficulty: 'standard', drums: false, onJudge: (result) => grades.push(result.grade),
        });
        const frame = { ...state, activeVenue, judges: new Map([['keys', judge]]),
          reduced: mode === 'reduced', feel: withPreset(mode === 'calm' ? 'calm' : 'arena') };
        renderer.draw(frame);
        const before = backdrop();
        if (mode === 'arena') {
          cached = renderer.clubArt;
          sample.getContext('2d').drawImage(cached, 0, 0, 1440, 240, 0, 0, 144, 24);
          rooms.add(sample.toDataURL());
          if (save) images[activeVenue.id] = canvas.toDataURL('image/png').split(',')[1];
          renderer.draw({ ...frame, overdriveActive: true, overdriveMeter: 80 });
          if (backdrop().every((pixel, i) => pixel === before[i])) throw Error('Overdrive did not light the stage');
          if (save && activeVenue.id === 'world-arena') images.overdrive = canvas.toDataURL('image/png').split(',')[1];
        }
        renderer.draw({ ...frame, t: frame.t + 0.3, music: { bass: 1, level: 1 } });
        if (renderer.clubArt !== cached) throw Error('Unchanged venue rebuilt its scenery');
        const moved = backdrop().some((pixel, i) => pixel !== before[i]);
        if (moved !== (mode === 'arena')) throw Error(activeVenue.id + ' stage motion incorrect under ' + mode);
        const geometry = renderer.geom.get('keys');
        const lanes = judge.lanes.map((_, i) => geometry.point(i + 0.5, 1));
        targets ??= lanes;
        if (JSON.stringify(targets) !== JSON.stringify(lanes)) throw Error('Venue changed target geometry');
        const inputs = targets.map(({ x, y }, lane) => {
          const hit = renderer.hitTest(x, y);
          if (hit?.player.id !== 'keys' || hit.lane !== lane) throw Error('Pointer missed lane ' + lane);
          return hit.lane;
        });
        for (const note of judge.notes) judge.hit(note.time, inputs[note.lane], String(note.id));
        judge.tick(40);
        const take = JSON.stringify([grades, judge.stats]);
        if (judge.stats.perfect !== judge.notes.length || !judge.stats.score) throw Error('Replay missed an attack');
        reference ??= take;
        if (reference !== take) throw Error('Grades or score changed with venue or motion mode');
      }
    }
    if (rooms.size !== 5) throw Error('Expected five distinct cached backdrops');

    const guitar = { ...defaultPlayers().find((player) => player.id === 'guitar'), enabled: true };
    const riff = makeBacklineDrive('expert');
    const judge = new Judge(makeChart(riff, guitar), { speed: 1, difficulty: 'expert', drums: false, onJudge() {} });
    const attack = riff.sections[2].time;
    const frets = [];
    const fillText = ctx.fillText;
    ctx.fillText = function (text, x, y, ...args) {
      if (/^\d+$/.test(text)) frets.push({ text, x, y });
      return fillText.call(this, text, x, y, ...args);
    };
    renderer.draw({ ...state, song: riff, t: attack, players: [guitar], judges: new Map([['guitar', judge]]),
      feel: withPreset('arena'), activeVenue: VENUES.at(-1), strumGuide: true, reduced: false });
    const chord = judge.notes.filter((n) => n.time === attack);
    if (chord.length !== 3 || !chord.some((note) => note.guitarPosition.fret === 0)) {
      throw Error('Backline Drive fixture must include a three-note chord with an open string');
    }
    for (const note of chord) {
      const { x, y } = renderer.geom.get('guitar').point(note.lane + 0.5, 1);
      if (!frets.some((f) => f.text === String(note.guitarPosition.fret) && f.x === x && f.y === y)) {
        throw Error('Picking guide hid a real fret or open zero');
      }
    }
    canvas.remove();
    return images;
  }, Boolean(output));
  for (const [id, bytes] of Object.entries(captures)) {
    await writeFile(`${output}/${id}.png`, Buffer.from(bytes, 'base64'));
  }
  assert.deepEqual(errors, []);
  console.log('World Tour passed: live selection, saved fallback, five backdrops, anchored hits, replay scores, quiet modes and guitar frets.');
} finally {
  await browser.close();
}
