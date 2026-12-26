import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
const web = new URL('..', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, web), 'utf8');
it('can be installed on a phone home screen as a standalone app', () => {
  const page = read('index.html');
  expect(page).toContain('<link rel="manifest" href="/manifest.json" />');
  expect(page).toContain(
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
  );
  const manifest = JSON.parse(read('public/manifest.json')) as {
    name: string;
    display: string;
    start_url: string;
    icons: { src: string; sizes: string }[];
  };
  expect(manifest).toMatchObject({
    name: 'Samtid',
    display: 'standalone',
    start_url: '/overview',
  });
  expect(manifest.icons.map((icon) => icon.sizes)).toEqual([
    '192x192',
    '512x512',
  ]);
  for (const path of [
    '/apple-touch-icon.png',
    ...manifest.icons.map((icon) => icon.src),
  ]) {
    expect(existsSync(new URL('public' + path, web))).toBe(true);
    // PNG signature and IHDR width: a renamed SVG would not install on iOS.
    const png = readFileSync(new URL('public' + path, web));
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(
      path === '/apple-touch-icon.png' ? 180 : Number(path.match(/\d+/)![0]),
    );
  }
});
