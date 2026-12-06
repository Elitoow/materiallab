import test from 'node:test';
import assert from 'node:assert/strict';
import { preview } from 'vite';
import { chromium } from '@playwright/test';

test('production build serves the working comparison app below /materiallab/', { timeout: 120000 }, async () => {
  const server = await preview({ root: process.cwd(), configFile: false, base: '/materiallab/', preview: { host: '127.0.0.1', port: 0 } });
  if (!server.httpServer.listening) await new Promise(resolve => server.httpServer.once('listening', resolve));
  const address = server.httpServer.address();
  const browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  const failures = [];
  page.on('console', message => { if (message.type() === 'error') failures.push(`console ${message.text()}`); });
  page.on('pageerror', error => failures.push(error.message));
  page.on('response', response => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`); });
  page.on('request', request => {
    const url = new URL(request.url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) failures.push(`external request ${url.href}`);
  });
  try {
    await page.goto(`http://127.0.0.1:${address.port}/materiallab/`, { waitUntil: 'networkidle' });
    try {
      await page.waitForFunction(() => document.querySelector('#scene')?.dataset.geometry === 'sphere'
        && document.querySelector('#scene-b')?.dataset.geometry === 'sphere'
        && document.querySelector('#scene')?.width > 0
        && document.querySelector('#scene-b')?.width > 0
        && document.querySelector('#webgl-error')?.hidden === true
        && document.querySelector('.render-state')?.textContent.includes('WEBGL READY'), { timeout: 8000 });
    } catch {
      throw new Error('The WebGL canvases did not initialize on the Pages subpath.');
    }
    assert.equal(await page.locator('[data-material-panel]').count(), 2);
    assert.deepEqual(failures, []);
  } finally {
    await browser.close();
    await server.httpServer.close();
  }
});
