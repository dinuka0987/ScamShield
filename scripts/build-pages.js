import './build.js';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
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

try {
  if (process.env.SCAMSHIELD_GEMINI_ENDPOINT?.trim() === '/api/gemini') throw new Error('GitHub Pages needs an absolute HTTPS SCAMSHIELD_GEMINI_ENDPOINT for its separately hosted backend.');
  await prepareDirectory(output);
  await writeFile(join(output, '.nojekyll'), '');
} catch (error) {
  await rm(output, { recursive: true, force: true });
  throw error;
}
console.log('GitHub Pages output prepared for ' + projectPath);
