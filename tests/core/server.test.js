import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { test } from 'node:test';

test('the server serves local web gzip bytes with explicit MIME and path/method restrictions', async () => {
  const root = await mkdtemp(join(tmpdir(), 'scamshield-server-test-'));
  const compressed = gzipSync('fictional model fixture');
  let child;
  try {
    await mkdir(join(root, 'scripts'));
    await mkdir(join(root, 'src/web/vendor/ocr'), { recursive: true });
    await mkdir(join(root, 'src/analysis'), { recursive: true });
    await writeFile(join(root, 'package.json'), '{"type":"module"}');
    const homepage = '<!doctype html><title>Home fixture</title><a href="/fraud-checker">Check</a>';
    const checker = '<!doctype html><title>Checker fixture</title><form id="check-form"></form>';
    await writeFile(join(root, 'src/web/home.html'), homepage);
    await writeFile(join(root, 'index.html'), checker);
    await copyFile(new URL('../../scripts/serve.js', import.meta.url), join(root, 'scripts/serve.js'));
    await cp(new URL('../../src/server/', import.meta.url), join(root, 'src/server'), { recursive: true });
    await cp(new URL('../../src/analysis/', import.meta.url), join(root, 'src/analysis'), { recursive: true });
    await copyFile(new URL('../../src/web/gemini-contract.js', import.meta.url), join(root, 'src/web/gemini-contract.js'));
    await writeFile(join(root, 'src/web/vendor/ocr/eng.traineddata.gz'), compressed);
    await writeFile(join(root, 'src/web/vendor/ocr/other.gz'), compressed);
    await writeFile(join(root, 'src/web/vendor/example.gz'), compressed);
    await writeFile(join(root, 'src/web/.hidden.gz'), compressed);
    await writeFile(join(root, 'src/analysis/example.gz'), compressed);
    child = spawn(process.execPath, [join(root, 'scripts/serve.js')], {
      env: { ...process.env, PORT: '0', SCAMSHIELD_HOST: '127.0.0.1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const port = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Static server startup timed out')), 5_000);
      let output = '';
      child.stdout.on('data', chunk => {
        output += chunk;
        const match = /127\.0\.0\.1:(\d+)/.exec(output);
        if (match) {
          clearTimeout(timer);
          resolve(Number(match[1]));
        }
      });
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('exit', code => { clearTimeout(timer); reject(new Error('Static server exited with ' + code)); });
    });
    const base = 'http://127.0.0.1:' + port;
    for (const [path, expected] of [['/', homepage], ['/index.html', homepage], ['/fraud-checker', checker], ['/fraud-checker/', checker], ['/fraud-checker/index.html', checker]]) {
      const page = await fetch(base + path);
      assert.equal(page.status, 200, path);
      assert.equal(await page.text(), expected, path);
    }
    const response = await fetch(base + '/src/web/vendor/ocr/eng.traineddata.gz');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'application/gzip');
    assert.equal(response.headers.get('content-encoding'), null);
    const body = Buffer.from(await response.arrayBuffer());
    assert.deepEqual(body, compressed);
    assert.equal(gunzipSync(body).toString(), 'fictional model fixture');
    const head = await fetch(base + '/src/web/vendor/ocr/eng.traineddata.gz', { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-encoding'), null);
    assert.equal((await head.arrayBuffer()).byteLength, 0);

    for (const path of ['/src/web/.hidden.gz', '/src/analysis/example.gz', '/src/web/vendor/example.gz', '/src/web/vendor/ocr/other.gz', '/package.json', '/src/server/gemini.js', '/api/gemini.js']) {
      assert.equal((await fetch(base + path)).status, 404, path);
    }
    assert.equal((await fetch(base + '/src/web/vendor/ocr/eng.traineddata.gz', { method: 'POST' })).status, 405);
    const traversal = await new Promise((resolve, reject) => {
      const call = request({ hostname: '127.0.0.1', port, path: '/src/web/../analysis/example.gz' }, result => {
        result.resume();
        resolve(result.statusCode);
      });
      call.on('error', reject);
      call.end();
    });
    assert.equal(traversal, 404);
  } finally {
    if (child?.pid && child.exitCode === null) {
      const exited = once(child, 'exit');
      child.kill('SIGTERM');
      await exited;
    }
    await rm(root, { recursive: true, force: true });
  }
});
