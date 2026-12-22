import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

export async function compressAssets(dir: string) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.(js|css)$/.test(entry.name)) continue;
    const path = join(dir, entry.name);
    const bytes = await readFile(path);
    await writeFile(path + '.br', brotliCompressSync(bytes));
    await writeFile(path + '.gz', gzipSync(bytes, { level: 9 }));
  }
}
if (import.meta.main)
  await compressAssets('infrastructure/pilot/dist/site/assets');
