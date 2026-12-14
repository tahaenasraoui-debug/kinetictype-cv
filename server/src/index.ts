import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createApiApp } from './app.ts';
import { KineticTypeStore } from './store.ts';

const port = Number(process.env.PORT ?? '8787') || 8787;
const host = process.env.HOST ?? '127.0.0.1';
const sqlitePath = process.env.SQLITE_PATH ?? './data/kinetictype-cv.sqlite';
const allowedOrigins = (
  process.env.ALLOWED_ORIGINS ??
  'http://localhost:5173,http://127.0.0.1:5173,https://tahaenasraoui-debug.github.io'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

if (sqlitePath !== ':memory:') {
  mkdirSync(dirname(sqlitePath), { recursive: true });
}

const store = new KineticTypeStore(sqlitePath);
const isSecureCookie =
  process.env.COOKIE_SECURE !== undefined
    ? process.env.COOKIE_SECURE === 'true'
    : process.env.NODE_ENV === 'production';
const { server, cleanup } = createApiApp({
  store,
  allowedOrigins,
  isSecureCookie,
  trustProxy: process.env.TRUST_PROXY === 'true',
  donationWebhookSecret: process.env.DONATION_WEBHOOK_SECRET ?? '',
});

server.listen(port, host, () => {
  console.log(`[kinetictype-api] listening on http://${host}:${port} (db: ${sqlitePath})`);
});

const shutdown = () => {
  cleanup();
  server.close(() => {
    store.close();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
