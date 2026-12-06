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
process.stdout.write(`Validated ${assets.length} local JS/CSS asset references in dist/index.html; no external references found.\n`);
