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
    'index.html': '<!doctype html><title>Checker fixture</title>',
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
    await writeFile(join(root, 'src/web/.private-fixture'), 'Fictional private marker.');

    const build = () => execFileSync(process.execPath, [join(root, 'scripts/build.js')], {
      encoding: 'utf8',
      stdio: 'pipe',
    });
    build();
    for (const [path, content] of Object.entries(assets)) {
      const publishedPath = path === 'index.html' ? 'fraud-checker/index.html' : path;
      assert.deepEqual(await readFile(join(output, publishedPath)), Buffer.from(content));
    }
    assert.equal(await readFile(join(output, 'index.html'), 'utf8'), assets['src/web/home.html']);
    for (const path of ['README.md', 'package.json', 'scripts/build.js', 'src/web/.private-fixture']) {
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
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
