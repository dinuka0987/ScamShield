import { cp, lstat, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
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
  const endpoint = process.env.SCAMSHIELD_GEMINI_ENDPOINT?.trim();
  if (endpoint) {
    if (endpoint !== '/api/gemini') {
      const url = new URL(endpoint);
      if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error('SCAMSHIELD_GEMINI_ENDPOINT must be an HTTPS backend URL without credentials, query or fragment, or /api/gemini.');
    }
    const checker = join(output, 'fraud-checker/index.html');
    const html = await readFile(checker, 'utf8');
    if (!html.includes('<meta name="scamshield-gemini-endpoint" content="">')) throw new Error('The checker is missing its public Gemini endpoint setting.');
    const escaped = endpoint.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    await writeFile(checker, html.replace('<meta name="scamshield-gemini-endpoint" content="">', `<meta name="scamshield-gemini-endpoint" content="${escaped}">`));
  }
} catch (error) {
  await rm(output, { recursive: true, force: true });
  throw error;
}
console.log('Static application built in dist/.');
