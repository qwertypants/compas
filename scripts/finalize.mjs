import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const dist = new URL('../dist/', import.meta.url).pathname;
const base = process.env.VITE_BASE_PATH || '/';
async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map(entry => entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]));
  return nested.flat();
}
const paths = (await files(dist)).filter(path => !path.endsWith('/sw.js'));
const urls = paths.map(path => base + relative(dist, path)).concat(base);
const version = createHash('sha256').update((await Promise.all(paths.map(path => readFile(path)))).map(buffer => createHash('sha256').update(buffer).digest('hex')).join('')).digest('hex').slice(0, 12);
const swPath = join(dist, 'sw.js');
const source = await readFile(swPath, 'utf8');
await writeFile(swPath, source.replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(urls)));
