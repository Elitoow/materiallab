import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createLocalServer } from '../scripts/serve-local.js';

test('serves only static files from the selected root on loopback with read-only HTTP methods', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'materiallab-server-'));
  const outside = path.join(path.dirname(root), `${path.basename(root)}-outside.txt`);
  await mkdir(path.join(root, 'assets'));
  await writeFile(path.join(root, 'index.html'), '<h1>MaterialLab</h1>');
  await writeFile(path.join(root, 'assets', 'bundle.js'), 'export const ready=true;');
  await writeFile(outside, 'must stay private');
  const server = createLocalServer(root, { port: 0 });

  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    assert.equal(address.address, '127.0.0.1');
    const origin = `http://127.0.0.1:${address.port}`;
    const home = await fetch(origin);
    assert.equal(home.status, 200);
    assert.equal(await home.text(), '<h1>MaterialLab</h1>');
    assert.equal(home.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
    assert.match(home.headers.get('content-security-policy'), /connect-src 'self'/);

    const script = await fetch(`${origin}/assets/bundle.js`);
    assert.equal(script.status, 200);
    assert.match(script.headers.get('content-type'), /javascript/);
    assert.equal(await script.text(), 'export const ready=true;');

    const post = await fetch(origin, { method: 'POST', body: 'private texture data' });
    assert.equal(post.status, 405);
    assert.equal(post.headers.get('allow'), 'GET, HEAD');

    const traversal = await fetch(`${origin}/%2e%2e%2f${path.basename(outside)}`);
    assert.equal(traversal.status, 404);
    assert.notEqual(await traversal.text(), 'must stay private');
  } finally {
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
    await rm(outside, { force: true });
  }
});
