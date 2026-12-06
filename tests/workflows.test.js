import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('CI and Pages workflows pin actions and deploy the uploaded build artifact', async () => {
  const [ci, pages] = await Promise.all([
    readFile(path.join(root, '.github/workflows/ci.yml'), 'utf8'),
    readFile(path.join(root, '.github/workflows/pages.yml'), 'utf8'),
  ]);
  const uses = `${ci}\n${pages}`.split(/\r?\n/).filter(line => /^\s+uses:\s/.test(line));
  assert.equal(uses.length, 6, 'the two workflows use only the six explicitly pinned actions');
  for (const line of uses) assert.match(line, /uses:\s+[^\s]+@[a-f0-9]{40}\s+#\s+v\d/i, `action must use a full SHA pin: ${line}`);
  assert.match(ci, /run: npm test/);
  assert.match(ci, /run: npm run test:browser/);
  assert.match(ci, /contents: read/);
  assert.match(pages, /build:/);
  assert.match(pages, /deploy:/);
  assert.match(pages, /needs: build/);
  assert.match(pages, /uses: actions\/upload-pages-artifact@[a-f0-9]{40}/);
  assert.match(pages, /uses: actions\/deploy-pages@[a-f0-9]{40}/);
  assert.match(pages, /name: github-pages\s+path: dist/, 'build must upload the named Pages artifact');
  assert.match(pages, /artifact_name: github-pages/, 'deploy must consume the named Pages artifact');
  assert.match(pages, /pages: write/);
  assert.match(pages, /id-token: write/);
});
