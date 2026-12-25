// Optional offline regression suite. Supply a local playwright-core path or
// install it in the test environment. Chrome runs with a disposable profile.
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_CORE || 'playwright-core');
await mkdir('checks', { recursive: true });
import { pathToFileURL } from 'node:url';
import { strict as assert } from 'node:assert';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--enable-unsafe-swiftshader'] });
const warnings = [];
try {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 }, offline: true });
  page.setDefaultTimeout(3500);
  page.on('console', (m) => {
    if (/INVALID|超真实模式不可用|GL_ERROR|Error/.test(m.text())) warnings.push(m.text());
  });
  page.on('pageerror', (e) => warnings.push(e.message));
  const target = pathToFileURL(
    process.cwd() + (process.argv.includes('--dist') ? '/dist/index.html' : '/index.html'),
  ).href;
  await page.goto(target);
  const look = () => page.locator('#look').inputValue();
  const press = (key) => page.evaluate((key) => document.getElementById(key).click(), key);
  const value = (k, v) =>
    page.evaluate(
      ([k, v]) => {
        const o = document.getElementById(k);
        o.value = v;
        o.dispatchEvent(new Event('input'));
        o.dispatchEvent(new Event('change'));
      },
      [k, v],
    );
  assert.equal(await look(), 'ultra');
  await page.waitForFunction(() => hanabiLake.naturalWidth > 0);
  const contrast = await page.evaluate(() => {
    const stage = new FireworkStage(document.createElement('canvas'), { width: 960, height: 540 });
    const track = PIANO_TRACKS.find((t) => t.id === 'prayer');
    function measure(look) {
      stage.select(track, Fireworks.normalize({ look }));
      const run = stage.script.list.filter((s) => s.noteBurst && s.t >= 40.7 && s.t < 41.7);
      function light(s, offset) {
        stage.render(s.t + offset);
        if (look === 'ultra' && (!stage.hanabi || stage.gpuFailed || stage.hanabi.lost())) throw Error('No GPU');
        const drift = stage.liftDrift(s.lead);
        const [x, y] = stage.project(s.cx + drift * stage.windX, s.cy, s.z + drift * stage.windZ);
        const pixels = stage.ctx.getImageData(Math.round(x) - 5, Math.round(y) - 5, 10, 10).data;
        let sum = 0;
        for (let i = 0; i < pixels.length; i += 4)
          sum += 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
        return sum / 100;
      }
      const gains = run.map((s) => light(s, 0.016) - light(s, -0.016)).sort((a, b) => a - b);
      const mid = gains.length / 2;
      return Math.round((gains[Math.ceil(mid) - 1] + gains[Math.floor(mid)]) / 2);
    }
    const result = { classic: measure('classic'), ultra: measure('ultra') };
    stage.dispose();
    return result;
  });
  console.log('Fast passage onset contrast', contrast);
  assert.ok(contrast.classic > 0);
  assert.ok(contrast.ultra >= contrast.classic, 'Ultra onsets are lost in the previous blooms');
  const flash = await page.evaluate(() => {
    const stage = new FireworkStage(document.createElement('canvas'), { width: 640, height: 360 });
    const track = PIANO_TRACKS.find((t) => t.id === 'prayer');
    stage.select(track, Fireworks.normalize({ launch: false, decay: 3, offset: 100 }));
    const onset = track.notes[0][0] + 0.1;
    function frame(t, attack) {
      stage.config.attack = attack;
      stage.render(t);
      return stage.canvas.toDataURL();
    }
    const visible = [-0.016, 0.016, 0.121].map((dt) => frame(onset + dt, 0) !== frame(onset + dt, 100));
    stage.dispose();
    return visible;
  });
  assert.deepEqual(flash, [false, true, false], 'The attack must follow the calibrated note clock');
  await page.screenshot({ path: 'checks/desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.querySelector('#scene').width === 390);
  await page.screenshot({ path: 'checks/mobile.png' });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.click('#railTuning');
  await page.waitForTimeout(170);
  await page.screenshot({ path: 'checks/tuning.png' });
  for (const mode of ['live', 'classic', 'ultra']) {
    await page
      .locator('[name="preview-look"][value="' + mode + '"]')
      .locator('..')
      .click();
    assert.equal(await look(), mode);
  }
  await press('slotB');
  assert.equal(await look(), 'classic');
  await press('slotA');
  assert.equal(await look(), 'ultra');
  await page.keyboard.press('Escape');
  await page.evaluate(() =>
    localStorage.setItem(
      'piano-fireworks.tuning.v1',
      JSON.stringify({
        A: { look: 'live', windSpeed: 11, decay: 2.1 },
        B: { look: 'classic', height: 90 },
        slot: 'A',
      }),
    ),
  );
  await page.reload();
  assert.equal(await look(), 'ultra');
  assert.equal(await page.locator('#windSpeed').inputValue(), '11');
  await value('look', 'live');
  await page.reload();
  assert.equal(await look(), 'live');
  await press('slotB');
  assert.equal(await page.locator('#height').inputValue(), '90');
  await press('slotA');
  await press('resetMix');
  assert.equal(await look(), 'ultra');
  await page.reload();
  assert.equal(await look(), 'ultra');
  await page.click('#play');
  await page.waitForFunction(() => document.querySelector('#audio').currentTime > 0.15);
  await value('seek', 40);
  await page.waitForFunction(() => document.querySelector('#audio').currentTime > 40.1);
  console.log(
    'live playback',
    await page.evaluate(async () => {
      const start = performance.now();
      let n = 0;
      while (performance.now() - start < 2500) {
        await new Promise(requestAnimationFrame);
        n++;
      }
      return { frames: n, seconds: document.querySelector('#audio').currentTime };
    }),
  );
  await page.click('#play');
  await page.screenshot({ path: 'checks/live.png' });
  const results = await page.evaluate(() => {
    const test = new FireworkStage(document.createElement('canvas'), { width: 864, height: 486 });
    const tr = PIANO_TRACKS.find((t) => t.id === 'prayer');
    const render = (t) => {
      test.render(t);
      if (!test.hanabi || test.gpuFailed || test.hanabi.lost()) throw Error('No GPU');
    };
    test.select(tr);
    render(5.61);
    const first = test.canvas.toDataURL();
    render(40.55);
    render(0.2);
    render(5.61);
    const same = first === test.canvas.toDataURL();
    const imgs = new Set();
    for (const kind of Object.keys(Fireworks.kinds)) {
      test.select(tr, Fireworks.normalize({ shapes: [kind] }));
      render(0.94);
      imgs.add(test.canvas.toDataURL());
    }
    for (const backdrop of Object.keys(Landscapes.scenes))
      for (const view of ['near', 'ground', 'mid', 'drone', 'closeup']) {
        test.select(tr, Fireworks.normalize({ backdrop, view }));
        render(2.7);
      }
    for (const track of PIANO_TRACKS) {
      test.select(track, Fireworks.normalize());
      render((test.script.peak ?? track.duration * 0.5) + 0.52);
    }
    test.dispose();
    return { same, unique: imgs.size, tracks: PIANO_TRACKS.length };
  });
  console.log('render checks', results, warnings.slice(0, 3));
  assert.equal(results.same, true);
  assert.equal(results.unique, 12);
  assert.equal(results.tracks, 55);
  assert.deepEqual(warnings, []);
  if (process.argv.includes('--export')) {
    assert.ok(!process.argv.includes('--dist'), 'Use source files for offline video export');
    const data = await page.evaluate(async () => {
      const track = PIANO_TRACKS.find((t) => t.id === 'original');
      const blob = await exportConcert(track, Fireworks.normalize(), new AbortController().signal, () => {});
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    });
    assert.deepEqual(warnings, []);
    await writeFile('preview-ultra.mp4', Buffer.from(data, 'base64'));
  }
  await page.close();
  const basic = await b.newPage({ offline: true, viewport: { width: 900, height: 500 } });
  await basic.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (name, ...opts) {
      return name === 'webgl2' ? null : original.call(this, name, ...opts);
    };
  });
  await basic.goto(target);
  await basic.waitForTimeout(350);
  const fallback = await basic.evaluate(() => {
    const t = new FireworkStage(document.createElement('canvas'), { width: 800, height: 450 });
    t.select(PIANO_TRACKS[0]);
    t.render(3);
    return t.gpuFailed && t.canvas.toDataURL().length > 9000;
  });
  assert.ok(fallback);
  assert.equal(await basic.locator('#renderFallback').evaluate((el) => el.hidden), false);
  console.log('WebGL disabled fallback OK');
} finally {
  await b.close();
}
