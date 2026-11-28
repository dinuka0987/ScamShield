import './build.js';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const output = fileURLToPath(new URL('../dist/', import.meta.url));
const projectPath = '/ScamShield/';

async function prepareDirectory(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await prepareDirectory(path);
    } else if (entry.name.endsWith('.html')) {
      const html = await readFile(path, 'utf8');
      // Project Pages lives below /ScamShield/. Preserve fragment links,
      // external URLs, module-relative imports and the original OCR bytes.
      await writeFile(path, html.replace(/(\s(?:href|src|action)\s*=\s*["'])\/(?!\/)/gi,
        '$1' + projectPath));
    }
  }
}

await prepareDirectory(output);
await writeFile(join(output, '.nojekyll'), '');
console.log('GitHub Pages output prepared for ' + projectPath);
