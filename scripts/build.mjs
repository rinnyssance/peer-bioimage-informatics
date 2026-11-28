import { cp, mkdir, readdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist');
await mkdir(output, { recursive: true });
for (const entry of await readdir(path.join(root, 'src'))) {
  if (!entry.includes('.test.')) await copyFile(path.join(root, 'src', entry), path.join(output, entry));
}
for (const dir of ['assets', 'research']) {
  await cp(path.join(root, dir), path.join(output, dir), { recursive: true, filter: p => !p.includes('__pycache__') && !p.endsWith('.pyc') });
}
await copyFile(path.join(root, 'README.md'), path.join(output, 'README.md'));
console.log('Built Peer into dist/ with research materials and complete attribution.');
