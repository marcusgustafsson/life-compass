import { mkdtemp, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { test, expect } from 'vitest';
import { compressAssets } from './assets';

test('prepares lossless Brotli and gzip variants only for built scripts and styles', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kompass-assets-'));
  try {
    const body = 'Överblick'.repeat(500);
    for (const file of ['app.js', 'style.css', 'image.jpg'])
      await writeFile(join(dir, file), body);
    await compressAssets(dir);
    await compressAssets(dir);
    for (const file of ['app.js', 'style.css']) {
      const path = join(dir, file);
      expect(await readFile(path, 'utf8')).toBe(body);
      expect(
        brotliDecompressSync(await readFile(path + '.br')).toString(),
      ).toBe(body);
      expect(gunzipSync(await readFile(path + '.gz')).toString()).toBe(body);
    }
    expect(await readdir(dir)).toHaveLength(7);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
