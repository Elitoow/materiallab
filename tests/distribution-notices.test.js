import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('static distribution includes the app license and applicable third-party notices', async () => {
  const [sourceLicense, distLicense, sourceNotices, distNotices, sourceThree, distThree] = await Promise.all([
    readFile(path.join(root, 'LICENSE'), 'utf8'),
    readFile(path.join(root, 'dist', 'LICENSE'), 'utf8'),
    readFile(path.join(root, 'THIRD_PARTY_NOTICES.md'), 'utf8'),
    readFile(path.join(root, 'dist', 'THIRD_PARTY_NOTICES.md'), 'utf8'),
    readFile(path.join(root, 'licenses', 'THREE-MIT.txt'), 'utf8'),
    readFile(path.join(root, 'dist', 'licenses', 'THREE-MIT.txt'), 'utf8'),
  ]);
  assert.equal(distLicense, sourceLicense, 'the project MIT license must be copied byte-for-byte');
  assert.equal(distNotices, sourceNotices, 'third-party notices must be copied byte-for-byte');
  assert.equal(distThree, sourceThree, 'the bundled Three.js MIT license must be copied byte-for-byte');
  assert.match(distLicense, /MIT License/);
  assert.match(distNotices, /three.*0\.187\.0.*MIT/i);
});
