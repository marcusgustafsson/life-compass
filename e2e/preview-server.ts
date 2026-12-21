import { createServer } from 'node:net';
import { preview } from 'vite';
export async function reservePort() {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No port');
  return {
    port: address.port,
    release: () =>
      new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      ),
  };
}
export async function startPreview(
  apiPort: number,
  root = 'apps/web',
  port = 0,
) {
  const server = await preview({
    configFile: false,
    root,
    preview: {
      host: '127.0.0.1',
      port,
      strictPort: false,
      proxy: Object.fromEntries(
        ['/health', '/api', '/auth'].map((path) => [
          path,
          'http://127.0.0.1:' + apiPort,
        ]),
      ),
    },
  });
  const address = server.httpServer.address();
  if (!address || typeof address === 'string')
    throw new Error('No preview port');
  return { server, origin: 'http://127.0.0.1:' + address.port };
}
