import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { geminiHandler } from '../src/server/gemini.js';

const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.SCAMSHIELD_HOST ?? '127.0.0.1';
const pages = new Map([
  ['/', 'src/web/home.html'],
  ['/index.html', 'src/web/home.html'],
  ['/fraud-checker', 'index.html'],
  ['/fraud-checker/', 'index.html'],
  ['/fraud-checker/index.html', 'index.html'],
]);
const contentTypes = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.jpg', 'image/jpeg'],
  ['.ico', 'image/x-icon'],
  ['.woff2', 'font/woff2'],
  ['.gz', 'application/gzip'],
]);

function isApplicationAsset(path) {
  const extension = extname(path);
  return (path === 'index.html' || /^(?:styles|src\/(?:analysis|web))\//.test(path))
    && path.split('/').every(segment => segment && !segment.startsWith('.'))
    && contentTypes.has(extension)
    && (extension !== '.gz' || path === 'src/web/vendor/ocr/eng.traineddata.gz');
}

export const server = createServer(async (request, response) => {
  if (request.url.split('?')[0] === '/api/gemini') {
    await geminiHandler(request, response);
    return;
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  try {
    const requestedPath = decodeURIComponent(request.url.split('?')[0]);
    const asset = pages.get(requestedPath) ?? requestedPath.slice(1);
    if (!requestedPath.startsWith('/') || requestedPath.includes('\\') || !isApplicationAsset(asset)) {
      response.writeHead(404).end();
      return;
    }

    const path = await realpath(join(root, asset));
    const resolvedAsset = relative(root, path).split(sep).join('/');
    if (resolvedAsset !== asset) {
      response.writeHead(404).end();
      return;
    }

    let body = await readFile(path);
    if (asset === 'index.html') body = Buffer.from(body.toString('utf8').replace('<meta name="scamshield-gemini-endpoint" content="">', '<meta name="scamshield-gemini-endpoint" content="/api/gemini">'));
    response.writeHead(200, {
      'Content-Type': contentTypes.get(extname(asset)),
      'X-Content-Type-Options': 'nosniff',
    }).end(request.method === 'HEAD' ? undefined : body);
  } catch {
    response.writeHead(404).end();
  }
});

server.listen(port, hostname, () => {
  console.log(`ScamShield is listening on ${hostname}:${server.address().port}`);
});
