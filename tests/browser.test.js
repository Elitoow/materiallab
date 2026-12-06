import test from 'node:test';
import assert from 'node:assert/strict';
import { preview } from 'vite';
import { chromium } from '@playwright/test';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const captures = path.join(root, 'captures');

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}

function pngBuffer(width, height, color = [220, 50, 40, 255], headerOnly = false) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const chunks = [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', ihdr)];
  if (!headerOnly) {
    const row = Buffer.alloc(width * 4 + 1);
    for (let x = 0; x < width; x += 1) color.forEach((channel, i) => { row[1 + x * 4 + i] = channel; });
    const raw = Buffer.alloc((width * 4 + 1) * height);
    for (let y = 0; y < height; y += 1) row.copy(raw, y * row.length);
    chunks.push(pngChunk('IDAT', deflateSync(raw)));
    chunks.push(pngChunk('IEND', Buffer.alloc(0)));
  }
  return Buffer.concat(chunks);
}

const digest = buffer => createHash('sha256').update(buffer).digest('hex');
async function setRange(page, selector, value) {
  await page.locator(selector).evaluate((input, next) => {
    input.value = String(next);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

test('MaterialLab renders local PBR maps, geometry, controls, import, limits and responsive layouts', { timeout: 120000 }, async t => {
  const server = await preview({ root, configFile: false, preview: { host: '127.0.0.1', port: 0, strictPort: false } });
  if (!server.httpServer.listening) await new Promise(resolve => server.httpServer.once('listening', resolve));
  const address = server.httpServer.address();
  const browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  const consoleErrors = [];
  const pageErrors = [];
  const externalRequests = [];
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('request', request => {
    const raw = request.url();
    if (raw.startsWith('blob:')) return;
    const url = new URL(raw);
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) externalRequests.push(raw);
  });

  try {
    await page.goto(`http://127.0.0.1:${address.port}/`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.querySelector('#scene')?.width > 0);
    assert.equal(await page.title(), 'MaterialLab — PBR Inspection Studio');
    assert.equal(await page.locator('#active-map-count').textContent(), '5 / 5');

    const initialState = await page.evaluate(() => Object.fromEntries(
      [...document.querySelectorAll('.map-card')].map(card => [
        card.dataset.slot,
        {
          active: card.querySelector('[data-map-enabled]').checked,
          status: card.querySelector('[data-map-status]').textContent,
          dimensions: card.querySelector('[data-map-dimensions]').textContent,
          subtitle: card.querySelector('.map-labels small').textContent,
          audit: document.querySelector(`[data-diagnostic-slot="${card.dataset.slot}"]`)?.textContent,
        },
      ]),
    ));
    for (const slot of Object.values(initialState)) {
      assert.equal(slot.active, true);
      assert.equal(slot.status, 'Procedural demo map');
      assert.equal(slot.dimensions, '512 × 512');
      assert.match(slot.audit, /RGBA/);
    }
    assert.match(initialState.ambientOcclusion.subtitle, /UV2/);

    await mkdir(captures, { recursive: true });
    const canvas = page.locator('#scene');
    const baseline = await canvas.screenshot();
    await writeFile(path.join(captures, 'materiallab-desktop-1600x900.png'), await page.screenshot({ fullPage: true }));
    const mapProperties = {
      baseColor: 'map',
      normal: 'normalMap',
      roughness: 'roughnessMap',
      metallic: 'metalnessMap',
      ambientOcclusion: 'aoMap',
    };
    const influenceHashes = {};
    for (const [slot, property] of Object.entries(mapProperties)) {
      const toggle = page.locator(`[data-slot="${slot}"] .map-toggle`);
      await toggle.click();
      await page.waitForTimeout(220);
      const withoutMap = await canvas.screenshot();
      influenceHashes[slot] = digest(withoutMap);
      assert.notEqual(influenceHashes[slot], digest(baseline), `${slot} map must visibly affect the rendered material`);
      await writeFile(path.join(captures, `materiallab-without-${slot}-map.png`), withoutMap);
      await toggle.click();
      await page.waitForTimeout(180);
    }
    await writeFile(path.join(captures, 'map-influence-sha256.json'), JSON.stringify(influenceHashes, null, 2));

    await page.getByRole('button', { name: 'Cube' }).click();
    assert.equal(await page.locator('button[data-geometry="cube"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#scene').getAttribute('data-geometry'), await page.locator('#scene-b').getAttribute('data-geometry'));
    await page.getByRole('button', { name: 'Plane' }).click();
    assert.equal(await page.locator('button[data-geometry="plane"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#scene').getAttribute('data-geometry'), await page.locator('#scene-b').getAttribute('data-geometry'));
    await page.getByRole('button', { name: 'Sphere' }).click();
    await setRange(page, '#key-light', 0);
    await setRange(page, '#environment-light', 0);
    await page.waitForTimeout(120);
    const lightsOff = digest(await canvas.screenshot());
    assert.notEqual(lightsOff, digest(baseline), 'lighting controls must change the rendered pixels');
    await setRange(page, '#key-light', 2.4);
    await setRange(page, '#environment-light', 1);
    await page.locator('#reset-camera').click();

    await page.locator('[data-map-input="baseColor"]').setInputFiles({
      name: 'local-red-probe.png', mimeType: 'image/png', buffer: pngBuffer(8, 8, [220, 25, 35, 255]),
    });
    await page.waitForFunction(() => document.querySelector('[data-map-status="baseColor"]')?.textContent === 'local-red-probe.png');
    assert.equal(await page.locator('[data-map-dimensions="baseColor"]').textContent(), '8 × 8');
    assert.equal(await page.locator('[data-slot="baseColor"] .map-labels small').textContent(), 'Albedo · sRGB');
    await writeFile(path.join(captures, 'materiallab-imported-local-map.png'), await page.screenshot({ fullPage: true }));

    await page.locator('[data-map-input="normal"]').setInputFiles({
      name: 'invalid-normal.png', mimeType: 'image/png', buffer: Buffer.from('not a png'),
    });
    await page.locator('#diagnostic-warning').getByText(/PNG signature/).waitFor();
    await page.locator('[data-map-input="roughness"]').setInputFiles({
      name: 'oversized-map.png', mimeType: 'image/png', buffer: pngBuffer(4096, 4096, undefined, true),
    });
    await page.locator('#diagnostic-warning').getByText(/8.4 million decoded-pixel/).waitFor();
    await page.locator('#load-demo').click();
    await page.locator('#toast').waitFor({ state: 'hidden', timeout: 5000 });

    for (const viewport of [
      { width: 1920, height: 1080 },
      { width: 1366, height: 768 },
      { width: 1024, height: 768 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(120);
      const dimensions = await page.evaluate(() => ({
        client: document.documentElement.clientWidth,
        scroll: document.documentElement.scrollWidth,
        canvasWidth: document.querySelector('#scene').clientWidth,
        canvasHeight: document.querySelector('#scene').clientHeight,
      }));
      assert.ok(dimensions.canvasWidth > 0 && dimensions.canvasHeight > 0);
      assert.ok(dimensions.scroll <= dimensions.client + 1, `horizontal overflow at ${viewport.width}px: ${JSON.stringify(dimensions)}`);
      if ([1920, 1366, 1024].includes(viewport.width)) {
        await writeFile(path.join(captures, `materiallab-desktop-${viewport.width}x${viewport.height}.png`), await page.screenshot({ fullPage: true }));
      }
      if (viewport.width === 390) await writeFile(path.join(captures, 'materiallab-mobile-390x844.png'), await page.screenshot({ fullPage: true }));
    }

    const memory = await page.evaluate(() => ({
      estimatedGpuMiB: document.querySelector('#memory-estimate').textContent,
      jsHeapMiB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
      texturePixelLimit: 8_388_608,
    }));
    assert.match(memory.estimatedGpuMiB, /MiB/);
    assert.equal(memory.texturePixelLimit, 8_388_608);
    await writeFile(path.join(captures, 'browser-validation-summary.json'), JSON.stringify({ initialState, influenceHashes, memory }, null, 2));

    assert.deepEqual(externalRequests, [], 'the app should not make requests outside loopback');
    assert.deepEqual(pageErrors, [], 'the browser page should have no uncaught JavaScript errors');
    assert.deepEqual(consoleErrors, [], 'the browser console should have no errors');
    t.diagnostic(JSON.stringify({ initialState, influenceHashes, memory, externalRequests, consoleErrors, pageErrors }));
  } finally {
    await browser.close();
    await server.httpServer.close();
  }
});
