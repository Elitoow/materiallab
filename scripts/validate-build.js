import { access, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('dist');
const html = await readFile(path.join(root, 'index.html'), 'utf8');
const references = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1]);
const external = references.filter(url => /^(?:https?:)?\/\//i.test(url));
if (external.length) throw new Error(`External build references: ${external.join(', ')}`);
const assets = references.filter(url => url.startsWith('/') || url.startsWith('./'));
if (assets.length !== 2) throw new Error(`Expected exactly two local JS/CSS build references; found ${assets.length}.`);
for (const url of assets) {
  const relativeUrl = url.replace(/^\/materiallab\//, '').replace(/^\.\//, '').replace(/^\//, '');
  const localPath = path.resolve(root, decodeURIComponent(relativeUrl));
  if (!localPath.startsWith(`${root}${path.sep}`)) throw new Error(`Build path escapes dist: ${url}`);
  await access(localPath);
}
const notices = [
  ['LICENSE', 'LICENSE'],
  ['THIRD_PARTY_NOTICES.md', 'THIRD_PARTY_NOTICES.md'],
  ['licenses/THREE-MIT.txt', 'licenses/THREE-MIT.txt'],
];
for (const [distPath, sourcePath] of notices) {
  const outputPath = path.join(root, distPath);
  const sourceFile = path.resolve(sourcePath);
  await access(outputPath);
  const [outputBytes, sourceBytes] = await Promise.all([readFile(outputPath), readFile(sourceFile)]);
  if (!outputBytes.equals(sourceBytes)) throw new Error(`Distribution notice differs from source: ${distPath}`);
}
process.stdout.write(`Validated ${assets.length} local JS/CSS asset references in dist/index.html; no external references found.\n`);
process.stdout.write('Validated project MIT license, third-party notices, and Three.js license in dist.\n');
