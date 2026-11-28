import { cp, lstat, mkdir, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'dist');
const assets = ['index.html', 'styles', 'src/analysis', 'src/web'];

async function includeAsset(path) {
  if (basename(path).startsWith('.')) return false;
  if ((await lstat(path)).isSymbolicLink()) {
    throw new Error('Replace the symbolic link at ' + path + ' with a local application asset before building.');
  }
  return true;
}

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
try {
  for (const asset of assets) {
    await cp(join(root, asset), join(output, asset), {
      recursive: true,
      filter: includeAsset,
    });
  }
  // Keep one source for each page while publishing conventional static routes.
  await mkdir(join(output, 'fraud-checker'), { recursive: true });
  await cp(join(output, 'index.html'), join(output, 'fraud-checker/index.html'));
  await cp(join(output, 'src/web/home.html'), join(output, 'index.html'));
} catch (error) {
  await rm(output, { recursive: true, force: true });
  throw error;
}
console.log('Static application built in dist/.');
