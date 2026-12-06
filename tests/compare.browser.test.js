import test from 'node:test';
import assert from 'node:assert/strict';
import { preview } from 'vite';
import { chromium } from '@playwright/test';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type), length = Buffer.alloc(4), checksum = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}

function pngBuffer(width, height, color) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 6;
  const row = Buffer.alloc(width * 4 + 1);
  for (let x = 0; x < width; x += 1) color.forEach((value, i) => { row[1 + x * 4 + i] = value; });
  const raw = Buffer.alloc(row.length * height);
  for (let y = 0; y < height; y += 1) row.copy(raw, y * row.length);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
async function setRange(page, selector, value) {
  await page.locator(selector).evaluate((input, next) => {
    input.value = String(next);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

test('two-material comparison syncs camera and geometry while keeping maps and controls independent', { timeout: 120000 }, async () => {
  const server = await preview({ root: process.cwd(), configFile: false, preview: { host: '127.0.0.1', port: 0 } });
  if (!server.httpServer.listening) await new Promise(resolve => server.httpServer.once('listening', resolve));
  const address = server.httpServer.address();
  const browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1720, height: 1040 } });
  const external = [];
  page.on('request', request => {
    const raw = request.url();
    if (raw.startsWith('blob:')) return;
    const url = new URL(raw);
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) external.push(url.href);
  });
  try {
    const captures = path.join(process.cwd(), 'captures');
    await mkdir(captures, { recursive: true });
    await page.goto(`http://127.0.0.1:${address.port}/`, { waitUntil: 'networkidle' });
    const left = page.locator('#scene'), right = page.locator('#scene-b');
    await page.waitForFunction(() => document.querySelector('#scene')?.dataset.geometry === 'sphere'
      && document.querySelector('#scene-b')?.dataset.geometry === 'sphere'
      && document.querySelector('#scene')?.width > 300
      && document.querySelector('#scene-b')?.width > 300
      && document.querySelector('.render-state')?.textContent.includes('WEBGL READY'));
    assert.equal(await page.locator('[data-material-panel]').count(), 2);
    assert.notEqual(await page.locator('#material-a-title').textContent(), await page.locator('#material-b-title').textContent());
    await writeFile(path.join(captures, 'materiallab-comparison-desktop-1720x1040.png'), await page.screenshot({ fullPage: true }));

    const initialA = hash(await left.screenshot()), initialB = hash(await right.screenshot());
    const leftBox = await left.boundingBox();
    await page.mouse.move(leftBox.x + leftBox.width * 0.55, leftBox.y + leftBox.height * 0.55);
    await page.mouse.down();
    await page.mouse.move(leftBox.x + leftBox.width * 0.78, leftBox.y + leftBox.height * 0.42, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    assert.notEqual(hash(await left.screenshot()), initialA, 'material A camera orbit should move its render');
    assert.notEqual(hash(await right.screenshot()), initialB, 'camera orbit should synchronize to material B');

    await page.getByRole('button', { name: 'Cube' }).click();
    assert.equal(await page.locator('button[data-geometry="cube"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#scene').evaluate(node => node.dataset.geometry), await page.locator('#scene-b').evaluate(node => node.dataset.geometry));

    await page.locator('[data-target="B"]').click();
    await page.locator('[data-sample="B"]').selectOption('plastic');
    await setRange(page, '#roughness-value', 0.41);
    await page.locator('[data-target="A"]').click();
    assert.notEqual(await page.locator('#roughness-value').inputValue(), '0.41', 'material A keeps its independent roughness');
    await page.locator('[data-target="B"]').click();
    assert.equal(await page.locator('#roughness-value').inputValue(), '0.41');

    const beforeOrm = hash(await right.screenshot());
    await page.locator('#orm-input').setInputFiles({ name: 'orm-channel-probe.png', mimeType: 'image/png', buffer: pngBuffer(8, 8, [35, 150, 230, 255]) });
    await page.waitForFunction(() => document.querySelector('#orm-status')?.textContent === 'orm-channel-probe.png');
    await page.waitForTimeout(300);
    assert.notEqual(hash(await right.screenshot()), beforeOrm, 'packed ORM channels should change the actual material render');
    assert.match(await page.locator('[data-diagnostic-warning]').textContent(), /packed ORM/i);
    await page.locator('[data-map-view="roughness"]').click();
    assert.equal(await page.locator('#map-preview').evaluate(dialog => dialog.open), true);
    assert.match(await page.locator('#map-preview-info').textContent(), /green/i);
    await writeFile(path.join(captures, 'materiallab-packed-orm-preview.png'), await page.locator('#map-preview').screenshot());
    await page.locator('#map-preview').getByRole('button', { name: 'Close preview' }).click();
    const withFirstOrm = hash(await right.screenshot());
    await page.locator('#orm-input').setInputFiles({ name: 'orm-replacement.png', mimeType: 'image/png', buffer: pngBuffer(8, 8, [220, 25, 75, 255]) });
    await page.waitForFunction(() => document.querySelector('#orm-status')?.textContent === 'orm-replacement.png');
    await page.waitForTimeout(250);
    assert.notEqual(hash(await right.screenshot()), withFirstOrm, 'replacing a packed map should update the render and release the old map');

    const downloadPromise = page.waitForEvent('download');
    await page.locator('#export-config').click();
    const download = await downloadPromise;
    const stream = await download.createReadStream();
    let exported = '';
    for await (const part of stream) exported += part.toString();
    const config = JSON.parse(exported);
    assert.equal(config.texturePayloadsIncluded, false);
    assert.equal(config.materials.B.parameters.roughness, 0.41);
    await setRange(page, '#roughness-value', 0.18);
    await page.locator('#import-config-file').setInputFiles({ name: 'materiallab-config.json', mimeType: 'application/json', buffer: Buffer.from(exported) });
    await page.waitForFunction(() => document.querySelector('#roughness-value')?.value === '0.41');
    assert.equal(await page.locator('#roughness-value').inputValue(), '0.41');

    const diagnosticsDownloadPromise = page.waitForEvent('download');
    await page.locator('#export-diagnostics').click();
    const diagnosticsDownload = await diagnosticsDownloadPromise;
    const diagnosticsStream = await diagnosticsDownload.createReadStream();
    let diagnosticsJson = '';
    for await (const part of diagnosticsStream) diagnosticsJson += part.toString();
    const diagnostics = JSON.parse(diagnosticsJson);
    assert.equal(diagnostics.materials.B.maps.roughness.source, 'ORM');
    assert.equal(diagnostics.materials.B.maps.roughness.channelUsed, 'green channel · linear');
    assert.equal(diagnostics.materials.B.maps.ambientOcclusion.channelUsed, 'red channel · linear');

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    await writeFile(path.join(captures, 'materiallab-comparison-mobile-390x844.png'), await page.screenshot({ fullPage: true }));
    await page.locator('#clear-orm').click();
    assert.match(await page.locator('#diagnostic-warning').textContent(), /Missing maps: Roughness, Metallic, Ambient occlusion/i);

    const contextLossSupported = await left.evaluate(canvas => {
      const context = canvas.getContext('webgl2') || canvas.getContext('webgl');
      const extension = context?.getExtension('WEBGL_lose_context');
      if (!extension) return false;
      canvas.__materiallabLossExtension = extension;
      extension.loseContext();
      return true;
    });
    assert.equal(contextLossSupported, true, 'Chromium WebGL context-loss testing is required for this candidate');
    await page.waitForFunction(() => document.querySelector('.render-state')?.textContent.includes('CONTEXT LOST'), { timeout: 5000 });
    await left.evaluate(canvas => canvas.__materiallabLossExtension.restoreContext());
    await page.waitForFunction(() => document.querySelector('.render-state')?.textContent === 'WEBGL READY', { timeout: 10000 });
    assert.deepEqual(external, []);
  } finally {
    await browser.close();
    await server.httpServer.close();
  }
});
