import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MIME_TYPES = Object.freeze({
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
});

const SECURITY_HEADERS = Object.freeze({
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self' blob:; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
});

function sendText(response, status, message, extraHeaders = {}) {
  response.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(message),
    ...extraHeaders,
  });
  response.end(message);
}

export function createLocalServer(root, { host = '127.0.0.1' } = {}) {
  if (host !== '127.0.0.1' && host !== '::1' && host !== 'localhost') {
    throw new Error('MaterialLab local server can bind only to loopback.');
  }
  const allowedRoot = path.resolve(root);
  return createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      sendText(response, 405, 'Method not allowed.', { Allow: 'GET, HEAD' });
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url || '/', 'http://127.0.0.1').pathname);
    } catch {
      sendText(response, 400, 'Invalid request path.');
      return;
    }
    if (pathname.includes('\0') || pathname.includes('\\')) {
      sendText(response, 400, 'Invalid request path.');
      return;
    }

    const relative = pathname === '/' ? 'index.html' : pathname.startsWith('/') ? pathname.slice(1) : pathname;
    let target = path.resolve(allowedRoot, relative);
    if (target !== allowedRoot && !target.startsWith(`${allowedRoot}${path.sep}`)) {
      sendText(response, 404, 'Not found.');
      return;
    }
    try {
      if (statSync(target).isDirectory()) target = path.join(target, 'index.html');
      const fileStat = statSync(target);
      if (!fileStat.isFile()) {
        sendText(response, 404, 'Not found.');
        return;
      }
      const extension = path.extname(target).toLowerCase();
      response.writeHead(200, {
        ...SECURITY_HEADERS,
        'Content-Type': MIME_TYPES[extension] || 'application/octet-stream',
        'Content-Length': fileStat.size,
      });
      if (request.method === 'HEAD') response.end();
      else createReadStream(target).pipe(response);
    } catch {
      sendText(response, 404, 'Not found.');
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
  const server = createLocalServer(root);
  server.listen(4173, '127.0.0.1', () => {
    process.stdout.write('MaterialLab is serving static files at http://127.0.0.1:4173/\nPress Ctrl+C to stop.\n');
  });
  server.on('error', error => {
    process.stderr.write(`MaterialLab local server failed: ${error.message}\\n`);
    process.exitCode = 1;
  });
}
