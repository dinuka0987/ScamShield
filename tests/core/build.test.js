import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { access, copyFile, mkdir, mkdtemp, readFile, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

test('static deployment copies application assets and recovers after a failed build', async () => {
  const root = await mkdtemp(join(tmpdir(), 'scamshield-static-test-'));
  const output = join(root, 'dist');
  const assets = {
    'index.html': '<!doctype html><title>Checker fixture</title><meta name="scamshield-gemini-endpoint" content="">',
    'src/web/home.html': '<!doctype html><title>Home fixture</title><a href="/fraud-checker">Check</a>',
    'styles/main.css': 'body { color: black; }',
    'src/analysis/analyze.js': 'export const example = true;',
    'src/web/app.js': 'export const example = true;',
    'src/web/vendor/example.wasm': Buffer.from([0, 97, 115, 109]),
    'src/web/vendor/example.gz': Buffer.from([31, 139, 8, 0]),
    'src/web/vendor/LICENSE': 'Fictional asset licence fixture.',
  };

  try {
    for (const [path, content] of Object.entries(assets)) {
      const target = join(root, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, content);
    }
    await mkdir(join(root, 'scripts'));
    await copyFile(new URL('../../scripts/build.js', import.meta.url), join(root, 'scripts/build.js'));
    await writeFile(join(root, 'package.json'), '{"type":"module"}');
    await writeFile(join(root, 'README.md'), 'Development documentation fixture.');
    await mkdir(join(root, 'src/server'), { recursive: true });
    await mkdir(join(root, 'api'));
    await writeFile(join(root, 'src/server/gemini.js'), 'Fictional server-only fixture.');
    await writeFile(join(root, 'api/gemini.js'), 'Fictional backend fixture.');
    await writeFile(join(root, '.env.local'), 'GEMINI_API_KEY=fictional-private-fixture');
    await writeFile(join(root, 'src/web/.private-fixture'), 'Fictional private marker.');

    const build = (endpoint = '') => execFileSync(process.execPath, [join(root, 'scripts/build.js')], {
      encoding: 'utf8',
      stdio: 'pipe',
      env: { ...process.env, SCAMSHIELD_GEMINI_ENDPOINT: endpoint, GEMINI_API_KEY: 'fictional-not-for-static-output' },
    });
    build();
    for (const [path, content] of Object.entries(assets)) {
      const publishedPath = path === 'index.html' ? 'fraud-checker/index.html' : path;
      assert.deepEqual(await readFile(join(output, publishedPath)), Buffer.from(content));
    }
    assert.equal(await readFile(join(output, 'index.html'), 'utf8'), assets['src/web/home.html']);
    for (const path of ['README.md', 'package.json', 'scripts/build.js', 'src/web/.private-fixture', 'src/server/gemini.js', 'api/gemini.js', '.env.local']) {
      await assert.rejects(access(join(output, path)), { code: 'ENOENT' });
    }

    await writeFile(join(output, 'stale-output.txt'), 'Old generated output.');
    build();
    await assert.rejects(access(join(output, 'stale-output.txt')), { code: 'ENOENT' });

    const link = join(root, 'src/web/linked-analysis');
    await symlink(join(root, 'src/analysis'), link, 'junction');
    assert.throws(build, /symbolic link/);
    await assert.rejects(access(output), { code: 'ENOENT' });
    await unlink(link);
    build();
    assert.deepEqual(await readFile(join(output, 'index.html')), Buffer.from(assets['src/web/home.html']));
    assert.deepEqual(await readFile(join(output, 'fraud-checker/index.html')), Buffer.from(assets['index.html']));
    build('https://ai.scamshield.example/api/gemini');
    const configured = await readFile(join(output, 'fraud-checker/index.html'), 'utf8');
    assert.ok(configured.includes('content="https://ai.scamshield.example/api/gemini"'));
    assert.ok(!configured.includes('fictional-not-for-static-output'));
    build('/api/gemini');
    assert.match(await readFile(join(output, 'fraud-checker/index.html'), 'utf8'), /content="\/api\/gemini"/);
    for (const endpoint of ['javascript:alert(1)', 'https://user:password@ai.example/api/gemini', 'https://ai.example/api/gemini?key=private']) {
      assert.throws(() => build(endpoint));
      await assert.rejects(access(output), { code: 'ENOENT' });
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('GitHub Pages build supports the project prefix without changing local OCR assets', async () => {
  const root = await mkdtemp(join(tmpdir(), 'scamshield-pages-test-'));
  const files = {
    'package.json': '{"type":"module"}',
    'index.html': '<meta name="scamshield-gemini-endpoint" content=""><link href="/styles/main.css"><script src="/src/web/app.js"></script><a href="/">Home</a><a href="#check">Check</a><a href="https://example.org/">External</a>',
    'styles/main.css': 'body { color: black; }',
    'src/analysis/analyze.js': 'export const example = true;',
    'src/web/app.js': 'import "../analysis/analyze.js";',
    'src/web/home.html': '<a href="/fraud-checker/">Check</a>',
    'src/web/ocr-frame.html': '<script type="module" src="./ocr-runner.js"></script>',
    'src/web/vendor/ocr/eng.traineddata.gz': Buffer.from([31, 139, 8, 0]),
    'src/web/vendor/ocr/LICENSE': 'Fictional licence fixture.',
  };
  try {
    for (const [path, content] of Object.entries(files)) {
      const target = join(root, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, content);
    }
    await mkdir(join(root, 'scripts'));
    for (const name of ['build.js', 'build-pages.js']) {
      await copyFile(new URL('../../scripts/' + name, import.meta.url), join(root, 'scripts', name));
    }
    execFileSync(process.execPath, [join(root, 'scripts/build-pages.js')], { stdio: 'pipe', env: { ...process.env, SCAMSHIELD_GEMINI_ENDPOINT: '' } });
    const html = await readFile(join(root, 'dist/fraud-checker/index.html'), 'utf8');
    assert.match(html, /href="\/ScamShield\/styles\/main.css"/);
    assert.match(html, /src="\/ScamShield\/src\/web\/app.js"/);
    assert.match(html, /href="\/ScamShield\/"/);
    assert.match(html, /href="#check"/);
    assert.match(html, /href="https:\/\/example.org\/"/);
    assert.equal(await readFile(join(root, 'dist/src/web/home.html'), 'utf8'), '<a href="/ScamShield/fraud-checker/">Check</a>');
    assert.equal(await readFile(join(root, 'dist/index.html'), 'utf8'), '<a href="/ScamShield/fraud-checker/">Check</a>');
    await access(join(root, 'dist/.nojekyll'));
    for (const name of ['src/web/app.js', 'src/web/ocr-frame.html', 'src/web/vendor/ocr/eng.traineddata.gz', 'src/web/vendor/ocr/LICENSE']) {
      assert.deepEqual(await readFile(join(root, 'dist', name)), Buffer.from(files[name]));
    }
    await assert.rejects(access(join(root, 'dist/package.json')), { code: 'ENOENT' });
    execFileSync(process.execPath, [join(root, 'scripts/build-pages.js')], { stdio: 'pipe', env: { ...process.env, SCAMSHIELD_GEMINI_ENDPOINT: 'https://ai.example/api/gemini' } });
    assert.match(await readFile(join(root, 'dist/fraud-checker/index.html'), 'utf8'), /content="https:\/\/ai.example\/api\/gemini"/);
    assert.throws(() => execFileSync(process.execPath, [join(root, 'scripts/build-pages.js')], { stdio: 'pipe', env: { ...process.env, SCAMSHIELD_GEMINI_ENDPOINT: '/api/gemini' } }));
    await assert.rejects(access(join(root, 'dist')), { code: 'ENOENT' });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
