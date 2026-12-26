import { build } from 'vite';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// A self-contained local experiment. It never imports the account router or the API client.
export async function buildPrototype() {
  const root = resolve('apps/web');
  const output = await build({
    root,
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    define: { 'process.env.NODE_ENV': '"production"' },
    build: {
      write: false,
      lib: {
        name: 'HouseholdPreview',
        entry: resolve(root, 'src/responsibilities/entry.tsx'),
        formats: ['iife'],
      },
    },
  });
  const bundle = Array.isArray(output) ? output[0] : output;
  if (!bundle || !('output' in bundle)) throw Error('Missing prototype output');
  const files = bundle.output;
  const js = files.find((f) => f.type === 'chunk');
  const css = files.find(
    (f) => f.type === 'asset' && f.fileName.endsWith('.css'),
  );
  if (!js || css?.type !== 'asset') throw Error('Missing prototype bundle');
  const svg = await readFile(resolve(root, 'public/samtid.svg'));
  const html = await readFile(resolve(root, 'ansvar.html'), 'utf8');
  return html
    .replace('</head>', () => '<style>' + css.source + '</style></head>')
    .replace(
      /<script type="module".*?<\/script>/,
      () =>
        '<script>' + js.code.replaceAll('</script', '<\\/script') + '</script>',
    )
    .replaceAll(
      '/samtid.svg',
      () => 'data:image/svg+xml;base64,' + svg.toString('base64'),
    );
}
