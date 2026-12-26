import { buildPrototype } from './prototype';
import { preview } from 'vite';
import { readFile, readdir } from 'node:fs/promises';
import { startDatabase } from './database';
import { household, openApp } from './household';
import { migrateDatabase } from '../../packages/database/src/migrate';
import { betaCookie, localIdentity } from './access';

const host = '127.0.0.1';
const port = 4179;
const origin = 'http://' + host + ':' + port;
const db = await startDatabase(true);
let web: Awaited<ReturnType<typeof preview>> | undefined;
let api: Awaited<ReturnType<typeof openApp>> | undefined;
let timer: NodeJS.Timeout | undefined;
let saving: Promise<void> | undefined;
let closing: Promise<void> | undefined;
// Vite may initiate shutdown itself on SIGTERM. Its close hook must wait
// for the final snapshot and container shutdown before the process exits.
function closeResources() {
  closing ??= (async () => {
    clearInterval(timer);
    try {
      await api?.app.close();
      if (web) {
        await saving;
        await snapshot();
      }
    } finally {
      await db.stop();
    }
  })();
  return closing;
}
function snapshot() {
  saving ??= db
    .backup()
    .then((file) => {
      console.log('Backup', file);
    })
    .catch(() => {
      console.error(
        'Säkerhetskopiering misslyckades. Kontrollera Docker och ledigt utrymme.',
      );
    })
    .finally(() => {
      saving = undefined;
    });
  return saving;
}
try {
  const fresh = await db.isNew();
  if (fresh) await migrateDatabase(db.ownerUrl);
  else
    await db.upgrade(async (url) => {
      const candidate = await openApp(url, origin);
      try {
        await candidate.app.ready();
      } finally {
        await candidate.app.close();
      }
    });
  api = await openApp(db.runtime, origin);
  if (fresh) await household(api.pool);
  const { app } = api;
  app.addHook('preValidation', async (req, reply) => {
    if (
      req.routeOptions.url === '/api/development/accounts' &&
      !localIdentity(req.body)
    ) {
      return reply.code(403).send({ code: 'FORBIDDEN' });
    }
  });
  const target = await app.listen({ host, port: 0 });
  const photo = (await readdir('apps/web/dist/assets')).find((name) =>
    /^warm-journal-[\w-]+\.jpg$/.test(name),
  );
  const welcome = (
    await readFile('infrastructure/beta/start.html', 'utf8')
  ).replaceAll('PHOTO_URL', photo ? '/assets/' + photo : '');
  const prototype = await buildPrototype();
  web = await preview({
    configFile: false,
    root: 'apps/web',
    envDir: false,
    plugins: [
      {
        name: 'private-local-preview',
        closePreviewServer: closeResources,
        configurePreviewServer(server) {
          server.middlewares.use((req, res, next) => {
            if (req.headers.host !== host + ':' + port) {
              res.statusCode = 403;
              res.end();
              return;
            }
            const experiment = req.url === '/ansvar.html';
            if (!experiment && req.url !== '/beta' && req.url !== '/') {
              next();
              return;
            }
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('Referrer-Policy', 'no-referrer');
            res.setHeader('X-Frame-Options', 'DENY');
            res.end(experiment ? prototype : welcome);
          });
        },
      },
    ],
    preview: {
      host,
      port,
      strictPort: true,
      cors: false,
      proxy: {
        '^/(api|auth|health)/': {
          target,
          configure(proxy) {
            proxy.on('proxyReq', (upstream, request) => {
              upstream.setHeader('cookie', betaCookie(request.headers.cookie));
            });
            proxy.on('proxyRes', (response) => {
              const cookies = response.headers['set-cookie'];
              if (cookies)
                response.headers['set-cookie'] = cookies.map((c) =>
                  c.replace(/^kompass-session=/, 'kompass-beta='),
                );
            });
          },
        },
      },
    },
  });
  if (fresh) await snapshot();
  timer = setInterval(snapshot, 60 * 60 * 1000);
  console.log('Samtid · lokal beta · endast testdata', origin + '/beta');
  await new Promise<void>((resolve) => {
    process.once('SIGINT', resolve);
    process.once('SIGTERM', resolve);
  });
} finally {
  try {
    await web?.close();
  } finally {
    await closeResources();
  }
}
